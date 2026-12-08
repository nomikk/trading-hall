// Engine paper trade cho tài khoản DB (Telegram) — XAUUSD, giá spot từ
// feed.js (Swissquote). Mọi lệnh đều ghi bảng trades; vị thế đang mở =
// trades status 'open', được nạp lại (restore) khi server boot để canh
// SL/TP tiếp. Đóng lệnh (tay / SL / TP) đều: tính PnL theo tradeMath ->
// ghi trades -> cộng số dư qua paperLedger -> kiểm tra trợ cấp.
//
// priceOf(symbol) được TIÊM từ ngoài (hallRoom truyền feed thật, test
// truyền feed giả) — engine không tự biết nguồn giá.
const TradeMath = require('./tradeMath');

const SYMBOL = 'XAUUSD';

function tradeError(code, message) {
  const e = new Error(message);
  e.code = code;
  return e;
}

function createTradeEngine({ db, paper, priceOf, onClosed, onFilled }) {
  // Cache vị thế đang mở: tradeId -> trade row. DB là nguồn sự thật lúc
  // boot (restore), cache là nguồn sự thật trong lúc chạy.
  const open = new Map();
  // Cache lệnh chờ Limit: tradeId -> trade row (status 'pending', trường
  // entry_price của hàng pending là GIÁ KÍCH HOẠT). Cũng nạp lại ở restore.
  const pending = new Map();
  let restored = false;

  async function restore() {
    const rows = await db.listOpenTrades();
    open.clear();
    for (const t of rows) open.set(t.id, t);
    const pend = await db.listPendingTrades();
    pending.clear();
    for (const t of pend) pending.set(t.id, t);
    restored = true;
    return rows;
  }

  function openTrades() { return [...open.values()]; }
  function positionsOf(accountId) {
    return openTrades().filter((t) => t.account_id === accountId);
  }
  function pendingTrades() { return [...pending.values()]; }
  function pendingOf(accountId) {
    return pendingTrades().filter((t) => t.account_id === Number(accountId));
  }

  // PnL thả nổi tại giá hiện tại của 1 tài khoản.
  function floatingOf(accountId) {
    const price = priceOf(SYMBOL);
    if (!price) return 0;
    let sum = 0;
    for (const t of positionsOf(accountId)) {
      sum += TradeMath.pnl(t.side, t.lot, t.entry_price, price);
    }
    return TradeMath.round2(sum);
  }

  async function openPosition(accountId, { symbol, side, lots, sl, tp } = {}) {
    if (symbol && symbol !== SYMBOL) {
      throw tradeError('BAD_SYMBOL', 'Tài khoản Telegram hiện chỉ giao dịch XAUUSD');
    }
    if (side !== 'BUY' && side !== 'SELL') {
      throw tradeError('BAD_SIDE', 'Hướng lệnh phải là BUY hoặc SELL');
    }
    const lot = TradeMath.normalizeLots(lots);
    if (lot === null) throw tradeError('BAD_LOT', 'Lot không hợp lệ (0.01 – 10, bước 0.01)');
    const entry = priceOf(SYMBOL);
    if (!entry) throw tradeError('NO_PRICE', 'Chưa có giá XAUUSD, thử lại sau giây lát');
    const acct = await paper.get(accountId);
    if (!acct) throw tradeError('NO_PAPER', 'Tài khoản chưa có sổ paper');
    if (!(acct.balance > 0)) {
      throw tradeError('NO_BALANCE', 'Số dư đã cạn — chờ trợ cấp xã hội cấp lại $500');
    }
    const slN = sl === undefined || sl === null || sl === '' ? null : Number(sl);
    const tpN = tp === undefined || tp === null || tp === '' ? null : Number(tp);
    const invalid = TradeMath.validateSlTp(side, entry, slN, tpN);
    if (invalid) throw tradeError('BAD_SLTP', invalid);
    const trade = await db.insertTrade({
      accountId, symbol: SYMBOL, side, lot, entryPrice: entry,
      sl: slN, tp: tpN,
    });
    open.set(trade.id, trade);
    return trade;
  }

  // Đóng 1 vị thế. reason: 'manual' | 'sl' | 'tp'. Chỉ chủ vị thế đóng tay
  // được vị thế của mình (tick SL/TP gọi nội bộ với đúng accountId của chủ).
  async function closePosition(accountId, tradeId, reason = 'manual') {
    const trade = open.get(Number(tradeId));
    if (!trade) throw tradeError('NOT_FOUND', 'Không thấy vị thế đang mở này');
    if (trade.account_id !== Number(accountId)) {
      throw tradeError('NOT_OWNER', 'Vị thế này không phải của bạn');
    }
    const price = priceOf(trade.symbol);
    if (!price) throw tradeError('NO_PRICE', 'Chưa có giá để chốt lệnh');
    const pnl = TradeMath.pnl(trade.side, trade.lot, trade.entry_price, price);
    const closed = await db.closeTrade(trade.id, {
      exitPrice: price, pnl, closeReason: reason,
    });
    open.delete(trade.id);
    const acct = await paper.applyTrade(trade.account_id, pnl);
    // Số dư vừa đổi -> kiểm tra trợ cấp ngay (có thể vừa rơi xuống < $10).
    const rescue = await paper.checkRescue(trade.account_id);
    const result = {
      trade: closed || { ...trade, status: 'closed', exit_price: price, pnl, close_reason: reason },
      pnl,
      balance: acct ? acct.balance : null,
      rescue,
    };
    if (onClosed) { try { onClosed(result); } catch { /* lỗi callback không được làm hỏng lệnh */ } }
    return result;
  }

  // Đặt lệnh chờ Limit (GTC — không hết hạn, không khóa số dư). Giá kích
  // hoạt phải nằm ĐÚNG PHÍA chờ: BUY dưới giá hiện tại, SELL trên giá hiện
  // tại. SL/TP kiểm tra theo GIÁ KÍCH HOẠT (giá vào thật khi khớp), cùng
  // luật phía như lệnh market.
  async function placeLimit(accountId, { symbol, side, lots, triggerPrice, sl, tp } = {}) {
    if (symbol && symbol !== SYMBOL) {
      throw tradeError('BAD_SYMBOL', 'Tài khoản Telegram hiện chỉ giao dịch XAUUSD');
    }
    if (side !== 'BUY' && side !== 'SELL') {
      throw tradeError('BAD_SIDE', 'Hướng lệnh phải là BUY hoặc SELL');
    }
    const lot = TradeMath.normalizeLots(lots);
    if (lot === null) throw tradeError('BAD_LOT', 'Lot không hợp lệ (0.01 – 10, bước 0.01)');
    const current = priceOf(SYMBOL);
    if (!current) throw tradeError('NO_PRICE', 'Chưa có giá XAUUSD, thử lại sau giây lát');
    const trigger = Number(triggerPrice);
    const limitErr = TradeMath.validateLimit(side, current, trigger);
    if (limitErr) throw tradeError('BAD_LIMIT', limitErr);
    const acct = await paper.get(accountId);
    if (!acct) throw tradeError('NO_PAPER', 'Tài khoản chưa có sổ paper');
    if (!(acct.balance > 0)) {
      throw tradeError('NO_BALANCE', 'Số dư đã cạn — chờ trợ cấp xã hội cấp lại $500');
    }
    const slN = sl === undefined || sl === null || sl === '' ? null : Number(sl);
    const tpN = tp === undefined || tp === null || tp === '' ? null : Number(tp);
    const invalid = TradeMath.validateSlTp(side, trigger, slN, tpN);
    if (invalid) throw tradeError('BAD_SLTP', invalid);
    const trade = await db.insertPendingTrade({
      accountId, symbol: SYMBOL, side, lot, triggerPrice: trigger,
      sl: slN, tp: tpN,
    });
    pending.set(trade.id, trade);
    return trade;
  }

  // Hủy lệnh chờ: chỉ CHỦ lệnh mới hủy được lệnh của mình.
  async function cancelLimit(accountId, tradeId) {
    const trade = pending.get(Number(tradeId));
    if (!trade) throw tradeError('NOT_FOUND', 'Không thấy lệnh đang chờ này');
    if (trade.account_id !== Number(accountId)) {
      throw tradeError('NOT_OWNER', 'Lệnh chờ này không phải của bạn');
    }
    const cancelled = await db.cancelPendingTrade(trade.id);
    pending.delete(trade.id);
    return cancelled || { ...trade, status: 'cancelled' };
  }

  // Một vòng canh giá: (1) khớp lệnh chờ nào giá đã chạm/qua giá kích hoạt
  // -> chuyển thành vị thế mở với giá vào = giá kích hoạt; (2) canh SL/TP
  // cho mọi vị thế đang mở (kể cả vị thế vừa khớp trong cùng vòng).
  // Trả danh sách kết quả đóng.
  async function tick() {
    const price = priceOf(SYMBOL);
    if (!price) return [];
    for (const trade of [...pending.values()]) {
      if (!TradeMath.hitLimit(trade.side, trade.entry_price, price)) continue;
      try {
        const active = await db.activateTrade(trade.id);
        pending.delete(trade.id);
        const row = active || { ...trade, status: 'open' };
        open.set(row.id, row);
        if (onFilled) { try { onFilled(row); } catch { /* lỗi callback không được làm hỏng lệnh */ } }
      } catch (e) { console.error('[trade] tick khớp lệnh chờ lỗi:', e.message); }
    }
    const closed = [];
    for (const trade of [...open.values()]) {
      const hit = TradeMath.hitSlTp(trade.side, trade.sl, trade.tp, price);
      if (hit) {
        try { closed.push(await closePosition(trade.account_id, trade.id, hit)); }
        catch (e) { console.error('[trade] tick đóng lệnh lỗi:', e.message); }
      }
    }
    return closed;
  }

  return {
    SYMBOL, restore, openTrades, positionsOf, floatingOf,
    openPosition, closePosition, tick,
    pendingTrades, pendingOf, placeLimit, cancelLimit,
    get restored() { return restored; },
  };
}

module.exports = { createTradeEngine };
