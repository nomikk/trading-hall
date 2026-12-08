// Toán giao dịch paper XAUUSD — HÀM THUẦN dùng chung server + client + test.
// Quy ước của Diego: 0.01 lot = 1 oz -> 1 lot = 100 oz ->
//   PnL = (giá thoát − giá vào) × hướng × lot × 100.
// File này tồn tại ở CẢ server/tradeMath.js và client/tradeMath.js với nội
// dung GIỐNG HỆT (repo phẳng trên Render gộp về một file) — sửa thì sửa cả hai.
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.TradeMath = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const OZ_PER_LOT = 100;      // 1 lot = 100 oz (0.01 lot = 1 oz)
  const LOT_MIN = 0.01;
  const LOT_MAX = 10;
  const LOT_STEP = 0.01;

  const round2 = (v) => Math.round(v * 100) / 100;
  const dirOf = (side) => (side === 'BUY' ? 1 : -1);

  // PnL ($) của một vị thế tại giá price. side: 'BUY' | 'SELL'.
  function pnl(side, lots, entry, price) {
    if (!price || !entry) return 0;
    return round2((price - entry) * dirOf(side) * lots * OZ_PER_LOT);
  }

  // Giá TP ứng với mức LÃI mong muốn profitUsd ($, số dương).
  function tpPriceFromPnl(side, entry, lots, profitUsd) {
    const d = profitUsd / (lots * OZ_PER_LOT);
    return round2(side === 'BUY' ? entry + d : entry - d);
  }

  // Giá SL ứng với mức LỖ tối đa lossUsd ($, số dương = số tiền chấp nhận mất).
  function slPriceFromPnl(side, entry, lots, lossUsd) {
    const d = lossUsd / (lots * OZ_PER_LOT);
    return round2(side === 'BUY' ? entry - d : entry + d);
  }

  // PnL ($) nếu giá chạm price — dùng để hiện "mặt còn lại" khi nhập theo giá
  // (SL cho ra số âm, TP cho ra số dương nếu đặt đúng phía).
  function pnlAtPrice(side, entry, lots, price) {
    return pnl(side, lots, entry, price);
  }

  // Chuẩn hóa lot: làm tròn về bội số của bước 0.01, kẹp [0.01, 10].
  // Không phải số hợp lệ -> null.
  function normalizeLots(v) {
    const n = typeof v === 'string' ? parseFloat(v) : v;
    if (typeof n !== 'number' || !isFinite(n)) return null;
    const stepped = Math.round(n / LOT_STEP) * LOT_STEP;
    const clamped = Math.max(LOT_MIN, Math.min(LOT_MAX, stepped));
    return Math.round(clamped * 100) / 100;
  }

  // Kiểm tra SL/TP theo GIÁ so với giá vào. sl/tp = null/undefined/0 nghĩa
  // là "không đặt". Hợp lệ -> null; sai -> câu lỗi tiếng Việt cho người dùng.
  function validateSlTp(side, entry, sl, tp) {
    if (!entry || !isFinite(entry)) return 'Chưa có giá vào hợp lệ';
    const hasSl = sl !== null && sl !== undefined && sl !== '' && +sl > 0;
    const hasTp = tp !== null && tp !== undefined && tp !== '' && +tp > 0;
    if (hasSl && !isFinite(+sl)) return 'Giá cắt lỗ (SL) không hợp lệ';
    if (hasTp && !isFinite(+tp)) return 'Giá chốt lời (TP) không hợp lệ';
    if (side === 'BUY') {
      if (hasSl && +sl >= entry) return 'Lệnh BUY: SL phải THẤP hơn giá vào';
      if (hasTp && +tp <= entry) return 'Lệnh BUY: TP phải CAO hơn giá vào';
    } else if (side === 'SELL') {
      if (hasSl && +sl <= entry) return 'Lệnh SELL: SL phải CAO hơn giá vào';
      if (hasTp && +tp >= entry) return 'Lệnh SELL: TP phải THẤP hơn giá vào';
    } else {
      return 'Hướng lệnh không hợp lệ';
    }
    return null;
  }

  // Kiểm tra GIÁ KÍCH HOẠT của lệnh chờ Limit so với giá hiện tại.
  // Buy Limit: kích hoạt phải THẤP hơn giá hiện tại (chờ giá rơi xuống mới
  // mua). Sell Limit: kích hoạt phải CAO hơn giá hiện tại (chờ giá lên tới
  // mới bán). Hợp lệ -> null; sai -> câu lỗi tiếng Việt.
  function validateLimit(side, currentPrice, triggerPrice) {
    const cur = +currentPrice;
    const trg = +triggerPrice;
    if (!isFinite(cur) || cur <= 0) return 'Chưa có giá hiện tại hợp lệ';
    if (!isFinite(trg) || trg <= 0) return 'Giá kích hoạt không hợp lệ';
    if (side === 'BUY') {
      if (trg >= cur) return 'Buy Limit: giá kích hoạt phải THẤP hơn giá hiện tại (mua khi giá rơi xuống)';
    } else if (side === 'SELL') {
      if (trg <= cur) return 'Sell Limit: giá kích hoạt phải CAO hơn giá hiện tại (bán khi giá lên tới)';
    } else {
      return 'Hướng lệnh không hợp lệ';
    }
    return null;
  }

  // Giá price đã chạm/đi qua giá kích hoạt của lệnh chờ chưa?
  // Buy Limit khớp khi spot <= giá đặt; Sell Limit khi spot >= giá đặt.
  function hitLimit(side, triggerPrice, price) {
    if (!price || !triggerPrice) return false;
    return side === 'BUY' ? price <= triggerPrice : price >= triggerPrice;
  }

  // Vị thế có chạm SL/TP ở giá price không? -> 'sl' | 'tp' | null.
  function hitSlTp(side, sl, tp, price) {
    if (!price) return null;
    if (side === 'BUY') {
      if (sl && price <= sl) return 'sl';
      if (tp && price >= tp) return 'tp';
    } else {
      if (sl && price >= sl) return 'sl';
      if (tp && price <= tp) return 'tp';
    }
    return null;
  }

  return {
    OZ_PER_LOT, LOT_MIN, LOT_MAX, LOT_STEP,
    round2, pnl, tpPriceFromPnl, slPriceFromPnl, pnlAtPrice,
    normalizeLots, validateSlTp, hitSlTp, validateLimit, hitLimit,
  };
});
