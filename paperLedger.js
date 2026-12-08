// Sổ paper BỀN cho tài khoản DB (Telegram) — bản ghi DB của welfare.js.
// Cùng quy tắc Diego chốt 08/12/2026, khác ở chỗ: khóa theo account_id (số),
// mọi thao tác đều async qua adapter db.js (Postgres Neon hoặc in-memory),
// và số dư/vốn/ngày trợ cấp sống trong bảng paper_accounts — server restart
// KHÔNG mất sổ như bản RAM. Tài khoản cứng vẫn dùng welfare.js như cũ.
//
// - ensure(): chưa có sổ -> tạo với balance = contributions = 500 + sự kiện
//   'init'. Đã có -> trả lại, không cấp trùng.
// - checkRescue(): lần đầu trong NGÀY (giờ VN) số dư < 10 -> đặt đúng 500,
//   contributions += phần cấp (PnL không nhảy), tối đa 1 lần/ngày.
// - applyTrade(): cộng PnL lệnh vừa chốt + sự kiện 'trade'.
// - PnL = balance − contributions.
const welfare = require('./welfare');

const { START_BALANCE, RESCUE_BELOW, RESCUE_AMOUNT, dayKeyVN, logText } = welfare;
const round2 = (v) => Math.round(v * 100) / 100;

function createPaperLedger(db) {
  // Chuẩn hóa row DB về cùng hình dạng welfare dùng: lastRescueDay (chuỗi
  // ngày VN) thay cho last_rescue_date của bảng.
  function shape(row) {
    if (!row) return null;
    return {
      accountId: row.account_id,
      balance: row.balance,
      contributions: row.contributions,
      lastRescueDay: row.last_rescue_date || null,
    };
  }

  async function persist(a) {
    const row = await db.updatePaperAccount(a.accountId, {
      balance: a.balance, contributions: a.contributions,
      lastRescueDate: a.lastRescueDay,
    });
    return shape(row) || a;
  }

  async function ensure(accountId) {
    const existing = await db.getPaperAccount(accountId);
    if (existing) return shape(existing);
    const row = await db.createPaperAccount(accountId, START_BALANCE, START_BALANCE);
    await db.addPaperEvent(accountId, 'init', START_BALANCE);
    return shape(row);
  }

  async function get(accountId) {
    return shape(await db.getPaperAccount(accountId));
  }

  function pnlOf(a) { return a ? round2(a.balance - a.contributions) : 0; }

  async function checkRescue(accountId, dayKey = dayKeyVN()) {
    const a = await get(accountId);
    if (!a) return null;
    if (a.balance >= RESCUE_BELOW) return null;
    if (a.lastRescueDay === dayKey) return null;
    const granted = round2(RESCUE_AMOUNT - a.balance);
    a.balance = RESCUE_AMOUNT;
    a.contributions = round2(a.contributions + granted);
    a.lastRescueDay = dayKey;
    await persist(a);
    await db.addPaperEvent(accountId, 'rescue', granted);
    return { granted, balance: a.balance };
  }

  async function applyTrade(accountId, delta) {
    const a = await get(accountId);
    if (!a) return null;
    a.balance = round2(a.balance + delta);
    await persist(a);
    await db.addPaperEvent(accountId, 'trade', round2(delta));
    return a;
  }

  // Bảng PnL phần DB: [{ name, balance, pnl }] — hallRoom gộp với bảng RAM.
  async function board() {
    const rows = await db.paperBoard();
    return rows.map((r) => ({
      name: r.name, balance: r.balance,
      pnl: round2(r.balance - r.contributions),
    }));
  }

  // Nhật ký phần DB theo đúng định dạng welfare.recentLog (kèm text sẵn).
  async function recentLog(n = 20) {
    const rows = await db.listRecentPaperEvents(n);
    return rows.map((e) => ({
      ts: e.ts, name: e.name, type: e.type, amount: e.amount,
      text: logText({ type: e.type, amount: e.amount }),
    }));
  }

  return { ensure, get, pnlOf, checkRescue, applyTrade, board, recentLog };
}

// Singleton cho server thật (dùng db singleton).
const { db } = require('./db');
const singleton = createPaperLedger(db);

module.exports = { createPaperLedger, ...singleton };
