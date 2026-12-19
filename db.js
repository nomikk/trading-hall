// Adapter database cho tài khoản thật (bind Telegram — backlog Mục 5).
//
// Hai backend dùng CHUNG một interface async:
//  - Có env DATABASE_URL  -> Postgres qua package `pg` (Neon). Migration tự
//    chạy lúc boot (CREATE TABLE IF NOT EXISTS ...).
//  - Không có DATABASE_URL -> adapter in-memory (Map), để dev/test chạy không
//    cần DB thật và để server KHÔNG BAO GIỜ vỡ khi chưa đặt env mới: thiếu
//    DATABASE_URL thì tài khoản DB đơn giản là chưa tồn tại, đăng nhập bằng
//    tài khoản cứng vẫn chạy như cũ.
//
// Lỗi ràng buộc duy nhất ném ra kèm .code để tầng trên map sang thông điệp:
//  'UNIQUE_TG' | 'UNIQUE_USERNAME' | 'UNIQUE_NAME' | 'ALREADY_SET'.
// Mật khẩu DB chỉ tồn tại trong cột password_hash (scrypt) — module này không
// bao giờ thấy mật khẩu thô.
const crypto = require('crypto');

function dbError(code, message) {
  const e = new Error(message || code);
  e.code = code;
  return e;
}

const MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS accounts (
     id SERIAL PRIMARY KEY,
     tg_id BIGINT UNIQUE NOT NULL,
     tg_username TEXT,
     login_username TEXT UNIQUE NOT NULL,
     password_hash TEXT NOT NULL,
     display_name TEXT NULL,
     display_name_norm TEXT UNIQUE NULL,
     created_at TIMESTAMPTZ DEFAULT now(),
     password_changed_at TIMESTAMPTZ
   )`,
  `CREATE TABLE IF NOT EXISTS settings (
     key TEXT PRIMARY KEY,
     value TEXT
   )`,
  // Sổ paper BỀN cho tài khoản DB (Diego chốt 08/12/2026): cấp 500 lần đầu,
  // trợ cấp < $10 về 500 tối đa 1 lần/ngày — cùng quy tắc welfare.js bản RAM.
  `CREATE TABLE IF NOT EXISTS paper_accounts (
     account_id INTEGER PRIMARY KEY REFERENCES accounts(id),
     balance NUMERIC NOT NULL,
     contributions NUMERIC NOT NULL,
     last_rescue_date DATE NULL,
     created_at TIMESTAMPTZ DEFAULT now()
   )`,
  // Nhật ký lệnh paper: status 'open' chính là vị thế đang mở (khôi phục
  // canh SL/TP khi server boot lại); đóng lệnh ghi exit/pnl/close_reason.
  `CREATE TABLE IF NOT EXISTS trades (
     id SERIAL PRIMARY KEY,
     account_id INTEGER NOT NULL REFERENCES accounts(id),
     symbol TEXT NOT NULL,
     side TEXT NOT NULL,
     lot NUMERIC NOT NULL,
     entry_price NUMERIC NOT NULL,
     exit_price NUMERIC NULL,
     sl NUMERIC NULL,
     tp NUMERIC NULL,
     status TEXT NOT NULL DEFAULT 'open',
     opened_at TIMESTAMPTZ DEFAULT now(),
     closed_at TIMESTAMPTZ NULL,
     close_reason TEXT NULL,
     pnl NUMERIC NULL
   )`,
  // Sự kiện sổ paper (init/rescue/trade) để panel trợ cấp hiện nhật ký cho
  // tài khoản DB giống hệt bản RAM.
  `CREATE TABLE IF NOT EXISTS paper_events (
     id SERIAL PRIMARY KEY,
     account_id INTEGER NOT NULL REFERENCES accounts(id),
     type TEXT NOT NULL,
     amount NUMERIC NOT NULL DEFAULT 0,
     ts TIMESTAMPTZ DEFAULT now()
   )`,
  // Lịch sử chat sảnh BỀN (Diego chốt 08/12/2026): giữ 200 tin gần nhất,
  // cắt tỉa ngay khi ghi. kind: 'user' | 'system' (tin nhắc hệ thống 15p).
  `CREATE TABLE IF NOT EXISTS chat_messages (
     id SERIAL PRIMARY KEY,
     sender_key TEXT NOT NULL,
     sender_name TEXT,
     is_admin BOOLEAN NOT NULL DEFAULT false,
     kind TEXT NOT NULL DEFAULT 'user',
     text TEXT NOT NULL,
     created_at TIMESTAMPTZ DEFAULT now()
   )`,
  // Trí nhớ NPC Mây cho tài khoản DB: khóa theo định danh ổn định
  // 'db:<account_id>', data là JSON của bản ghi trí nhớ — Render restart
  // không quên khách quen. Tài khoản cứng vẫn lưu file như cũ (npcMay.js).
  `CREATE TABLE IF NOT EXISTS npc_memory (
     account_key TEXT PRIMARY KEY,
     data TEXT NOT NULL,
     updated_at TIMESTAMPTZ DEFAULT now()
   )`,
  // Log dâng hương của tài khoản DB (Diego chốt 09/12/2026): 1 dòng mỗi
  // lần bắt đầu nghi lễ THẬT SỰ (sau khi chọn lời khấn, cùng lúc cooldown
  // chạy). Bảng điểm danh trên bảng thông báo tính UNIQUE theo
  // (account_id, ngày VN) từ log này — dâng nhiều lần cùng ngày chỉ tính
  // 1 điểm danh. Tài khoản cứng không bao giờ có dòng ở đây.
  `CREATE TABLE IF NOT EXISTS incense_logs (
     id SERIAL PRIMARY KEY,
     account_id INTEGER NOT NULL REFERENCES accounts(id),
     created_at TIMESTAMPTZ DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS idx_incense_logs_account ON incense_logs (account_id, created_at)`,
  // Log thắp hương ảnh của bot game (Diego chốt 19/12/2026): 1 dòng mỗi
  // lần /thaphuong trả ảnh THẬT SỰ. Sổ RIÊNG với incense_logs — cooldown
  // 30 phút ĐỘC LẬP với lượt khấn /khan (khấn rồi vẫn xem ảnh được và
  // ngược lại); không động streak điểm danh của incense_logs.
  `CREATE TABLE IF NOT EXISTS incense_photo_logs (
     id SERIAL PRIMARY KEY,
     account_id INTEGER NOT NULL REFERENCES accounts(id),
     created_at TIMESTAMPTZ DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS idx_incense_photo_logs_account ON incense_photo_logs (account_id, created_at)`,
  // Log rút quẻ của bot game (Diego chốt 14/12/2026): 1 dòng mỗi lần rút
  // quẻ THẬT SỰ. Sổ RIÊNG với incense_logs — giới hạn 1 quẻ/ngày VN
  // ĐỘC LẬP với lượt thắp hương (khấn rồi vẫn rút quẻ được và ngược
  // lại); chỉ tính UNIQUE theo (account_id, ngày VN).
  `CREATE TABLE IF NOT EXISTS fortune_logs (
     id SERIAL PRIMARY KEY,
     account_id INTEGER NOT NULL REFERENCES accounts(id),
     created_at TIMESTAMPTZ DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS idx_fortune_logs_account ON fortune_logs (account_id, created_at)`,
];

const CHAT_KEEP = 200;

function normChat(r) {
  if (!r) return null;
  return {
    id: Number(r.id),
    sender_key: r.sender_key,
    sender_name: r.sender_name || null,
    is_admin: !!r.is_admin,
    kind: r.kind === 'system' ? 'system' : 'user',
    text: r.text,
    ts: r.created_at ? new Date(r.created_at).getTime() : Date.now(),
  };
}

const numOrNull = (v) => (v === null || v === undefined ? null : Number(v));

function normPaper(r) {
  if (!r) return null;
  return {
    account_id: Number(r.account_id),
    balance: Number(r.balance),
    contributions: Number(r.contributions),
    // pg trả DATE thành chuỗi 'YYYY-MM-DD' hoặc Date — chuẩn hóa về chuỗi.
    last_rescue_date: r.last_rescue_date
      ? (r.last_rescue_date instanceof Date
        ? r.last_rescue_date.toISOString().slice(0, 10)
        : String(r.last_rescue_date).slice(0, 10))
      : null,
    created_at: r.created_at || null,
  };
}

function normTrade(r) {
  if (!r) return null;
  return {
    id: Number(r.id),
    account_id: Number(r.account_id),
    symbol: r.symbol,
    side: r.side,
    lot: Number(r.lot),
    entry_price: Number(r.entry_price),
    exit_price: numOrNull(r.exit_price),
    sl: numOrNull(r.sl),
    tp: numOrNull(r.tp),
    status: r.status,
    opened_at: r.opened_at ? new Date(r.opened_at).getTime() : null,
    closed_at: r.closed_at ? new Date(r.closed_at).getTime() : null,
    close_reason: r.close_reason || null,
    pnl: numOrNull(r.pnl),
  };
}

function normIncense(r) {
  if (!r) return null;
  return {
    account_id: Number(r.account_id),
    name: r.display_name || r.login_username || '?',
    ts: r.created_at ? new Date(r.created_at).getTime() : Date.now(),
  };
}

function normRow(r) {
  if (!r) return null;
  return {
    id: r.id,
    tg_id: String(r.tg_id),
    tg_username: r.tg_username || null,
    login_username: r.login_username,
    password_hash: r.password_hash,
    display_name: r.display_name || null,
    display_name_norm: r.display_name_norm || null,
    created_at: r.created_at || null,
    password_changed_at: r.password_changed_at || null,
  };
}

// ---------------- Backend Postgres (Neon) ----------------
function createPgDb(connectionString) {
  // require lười: bản in-memory không cần package pg tồn tại.
  const { Pool } = require('pg');
  const pool = new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false }, // Neon yêu cầu SSL; cert chain của Neon dùng CA công cộng nhưng Render free hay lỗi verify -> nới như thông lệ Neon
    max: 4,
  });
  pool.on('error', (err) => console.error('[db] pg pool error:', err.message));

  async function query(text, params) {
    const r = await pool.query(text, params);
    return r.rows;
  }

  return {
    mode: 'pg',
    async init() {
      for (const sql of MIGRATIONS) await pool.query(sql);
    },
    async getAccountByTgId(tgId) {
      const rows = await query('SELECT * FROM accounts WHERE tg_id = $1', [String(tgId)]);
      return normRow(rows[0]);
    },
    async getAccountByUsername(loginUsername) {
      const rows = await query('SELECT * FROM accounts WHERE login_username = $1', [loginUsername]);
      return normRow(rows[0]);
    },
    async getAccountById(id) {
      const rows = await query('SELECT * FROM accounts WHERE id = $1', [id]);
      return normRow(rows[0]);
    },
    async createAccount({ tgId, tgUsername, loginUsername, passwordHash }) {
      try {
        const rows = await query(
          `INSERT INTO accounts (tg_id, tg_username, login_username, password_hash, password_changed_at)
           VALUES ($1, $2, $3, $4, now()) RETURNING *`,
          [String(tgId), tgUsername || null, loginUsername, passwordHash],
        );
        return normRow(rows[0]);
      } catch (e) {
        if (e && e.code === '23505') {
          if (String(e.constraint || '').includes('tg_id')) throw dbError('UNIQUE_TG', 'tg_id đã tồn tại');
          if (String(e.constraint || '').includes('login_username')) throw dbError('UNIQUE_USERNAME', 'login_username đã tồn tại');
          throw dbError('UNIQUE_USERNAME', 'trùng dữ liệu duy nhất');
        }
        throw e;
      }
    },
    async updatePassword(id, passwordHash) {
      await query('UPDATE accounts SET password_hash = $1, password_changed_at = now() WHERE id = $2', [passwordHash, id]);
    },
    // Chỉ đặt tên khi display_name đang NULL; nguyên tử bằng điều kiện WHERE.
    async setDisplayName(id, displayName, displayNameNorm) {
      let rows;
      try {
        rows = await query(
          `UPDATE accounts SET display_name = $1, display_name_norm = $2
           WHERE id = $3 AND display_name IS NULL RETURNING *`,
          [displayName, displayNameNorm, id],
        );
      } catch (e) {
        if (e && e.code === '23505') throw dbError('UNIQUE_NAME', 'tên hiển thị đã có người dùng');
        throw e;
      }
      if (rows[0]) return normRow(rows[0]);
      const cur = await this.getAccountById(id);
      if (!cur) throw dbError('NOT_FOUND', 'không thấy tài khoản');
      throw dbError('ALREADY_SET', 'tài khoản đã có tên hiển thị');
    },
    async getSetting(key) {
      const rows = await query('SELECT value FROM settings WHERE key = $1', [key]);
      return rows[0] ? rows[0].value : null;
    },
    async setSetting(key, value) {
      await query(
        `INSERT INTO settings (key, value) VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [key, value],
      );
    },
    // ---- Sổ paper + lệnh (tài khoản DB) ----
    async getPaperAccount(accountId) {
      const rows = await query('SELECT * FROM paper_accounts WHERE account_id = $1', [accountId]);
      return normPaper(rows[0]);
    },
    async createPaperAccount(accountId, balance, contributions) {
      const rows = await query(
        `INSERT INTO paper_accounts (account_id, balance, contributions)
         VALUES ($1, $2, $3)
         ON CONFLICT (account_id) DO NOTHING RETURNING *`,
        [accountId, balance, contributions],
      );
      return rows[0] ? normPaper(rows[0]) : this.getPaperAccount(accountId);
    },
    async updatePaperAccount(accountId, { balance, contributions, lastRescueDate }) {
      const rows = await query(
        `UPDATE paper_accounts SET balance = $1, contributions = $2, last_rescue_date = $3
         WHERE account_id = $4 RETURNING *`,
        [balance, contributions, lastRescueDate || null, accountId],
      );
      return normPaper(rows[0]);
    },
    async insertTrade({ accountId, symbol, side, lot, entryPrice, sl, tp }) {
      const rows = await query(
        `INSERT INTO trades (account_id, symbol, side, lot, entry_price, sl, tp)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [accountId, symbol, side, lot, entryPrice, sl || null, tp || null],
      );
      return normTrade(rows[0]);
    },
    async getTrade(id) {
      const rows = await query('SELECT * FROM trades WHERE id = $1', [id]);
      return normTrade(rows[0]);
    },
    async closeTrade(id, { exitPrice, pnl, closeReason }) {
      const rows = await query(
        `UPDATE trades SET status = 'closed', exit_price = $1, pnl = $2,
           close_reason = $3, closed_at = now()
         WHERE id = $4 AND status = 'open' RETURNING *`,
        [exitPrice, pnl, closeReason, id],
      );
      return normTrade(rows[0]);
    },
    async listOpenTrades() {
      const rows = await query(`SELECT * FROM trades WHERE status = 'open' ORDER BY id`);
      return rows.map(normTrade);
    },
    async listOpenTradesByAccount(accountId) {
      const rows = await query(
        `SELECT * FROM trades WHERE status = 'open' AND account_id = $1 ORDER BY id`, [accountId]);
      return rows.map(normTrade);
    },
    // Lệnh chờ Limit: cùng bảng trades, status 'pending'; entry_price lưu
    // GIÁ KÍCH HOẠT (chính là giá vào khi khớp). GTC — không hết hạn.
    async insertPendingTrade({ accountId, symbol, side, lot, triggerPrice, sl, tp }) {
      const rows = await query(
        `INSERT INTO trades (account_id, symbol, side, lot, entry_price, sl, tp, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending') RETURNING *`,
        [accountId, symbol, side, lot, triggerPrice, sl || null, tp || null],
      );
      return normTrade(rows[0]);
    },
    async listPendingTrades() {
      const rows = await query(`SELECT * FROM trades WHERE status = 'pending' ORDER BY id`);
      return rows.map(normTrade);
    },
    async listPendingTradesByAccount(accountId) {
      const rows = await query(
        `SELECT * FROM trades WHERE status = 'pending' AND account_id = $1 ORDER BY id`, [accountId]);
      return rows.map(normTrade);
    },
    async activateTrade(id) {
      const rows = await query(
        `UPDATE trades SET status = 'open', opened_at = now()
         WHERE id = $1 AND status = 'pending' RETURNING *`,
        [id],
      );
      return normTrade(rows[0]);
    },
    async cancelPendingTrade(id) {
      const rows = await query(
        `UPDATE trades SET status = 'cancelled', closed_at = now(), close_reason = 'cancelled'
         WHERE id = $1 AND status = 'pending' RETURNING *`,
        [id],
      );
      return normTrade(rows[0]);
    },
    async addPaperEvent(accountId, type, amount) {
      await query('INSERT INTO paper_events (account_id, type, amount) VALUES ($1, $2, $3)',
        [accountId, type, amount || 0]);
    },
    // Nhật ký paper toàn sảnh (mới nhất trước) kèm tên hiển thị.
    async listRecentPaperEvents(limit = 20) {
      const rows = await query(
        `SELECT e.ts, e.type, e.amount, a.display_name, a.login_username
         FROM paper_events e JOIN accounts a ON a.id = e.account_id
         ORDER BY e.id DESC LIMIT $1`, [limit]);
      return rows.map((r) => ({
        ts: r.ts ? new Date(r.ts).getTime() : Date.now(),
        name: r.display_name || r.login_username,
        type: r.type, amount: Number(r.amount),
      }));
    },
    // Bảng PnL phần DB: mọi paper_accounts kèm tên.
    async paperBoard() {
      const rows = await query(
        `SELECT p.account_id, p.balance, p.contributions, a.display_name, a.login_username
         FROM paper_accounts p JOIN accounts a ON a.id = p.account_id`);
      return rows.map((r) => ({
        account_id: Number(r.account_id),
        name: r.display_name || r.login_username,
        balance: Number(r.balance), contributions: Number(r.contributions),
      }));
    },
    // ---- Chat sảnh bền (giữ 200 tin gần nhất) ----
    async addChatMessage({ senderKey, senderName, isAdmin, kind, text }) {
      const rows = await query(
        `INSERT INTO chat_messages (sender_key, sender_name, is_admin, kind, text)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [senderKey, senderName || null, !!isAdmin, kind === 'system' ? 'system' : 'user', text],
      );
      // Cắt tỉa: chỉ giữ CHAT_KEEP tin mới nhất (theo id tăng dần).
      await query(
        `DELETE FROM chat_messages WHERE id NOT IN (
           SELECT id FROM chat_messages ORDER BY id DESC LIMIT $1)`,
        [CHAT_KEEP],
      );
      return normChat(rows[0]);
    },
    async listChatMessages(limit = CHAT_KEEP) {
      const rows = await query(
        `SELECT * FROM (SELECT * FROM chat_messages ORDER BY id DESC LIMIT $1) t
         ORDER BY id ASC`,
        [Math.max(1, Math.min(CHAT_KEEP, limit))],
      );
      return rows.map(normChat);
    },
    // ---- Trí nhớ NPC Mây (tài khoản DB) ----
    async getNpcMemory(accountKey) {
      const rows = await query('SELECT data FROM npc_memory WHERE account_key = $1', [accountKey]);
      if (!rows[0]) return null;
      try { return JSON.parse(rows[0].data); } catch { return null; }
    },
    async setNpcMemory(accountKey, data) {
      await query(
        `INSERT INTO npc_memory (account_key, data, updated_at) VALUES ($1, $2, now())
         ON CONFLICT (account_key) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
        [accountKey, JSON.stringify(data || {})],
      );
    },
    // ---- Log dâng hương (điểm danh theo ngày VN — incenseBoard.js) ----
    // tsMs tùy chọn: đường production để trống (DB tự now()); test truyền
    // tay để dựng các mốc ngày/streak.
    async addIncenseLog(accountId, tsMs) {
      if (tsMs) {
        await query('INSERT INTO incense_logs (account_id, created_at) VALUES ($1, to_timestamp($2 / 1000.0))',
          [accountId, tsMs]);
      } else {
        await query('INSERT INTO incense_logs (account_id) VALUES ($1)', [accountId]);
      }
    },
    // Toàn bộ log kèm tên hiển thị (chưa đặt tên -> login_username), cũ -> mới.
    async listIncenseLogs() {
      const rows = await query(
        `SELECT l.account_id, l.created_at, a.display_name, a.login_username
         FROM incense_logs l JOIN accounts a ON a.id = l.account_id
         ORDER BY l.id ASC`);
      return rows.map(normIncense);
    },
    // ---- Log thắp hương ảnh bot game (sổ riêng với incense_logs) ----
    async addIncensePhotoLog(accountId, tsMs) {
      if (tsMs) {
        await query('INSERT INTO incense_photo_logs (account_id, created_at) VALUES ($1, to_timestamp($2 / 1000.0))',
          [accountId, tsMs]);
      } else {
        await query('INSERT INTO incense_photo_logs (account_id) VALUES ($1)', [accountId]);
      }
    },
    async listIncensePhotoLogs() {
      const rows = await query(
        'SELECT account_id, created_at FROM incense_photo_logs ORDER BY id ASC');
      return rows.map((r) => ({
        account_id: Number(r.account_id),
        ts: r.created_at ? new Date(r.created_at).getTime() : Date.now(),
      }));
    },
    // ---- Log rút quẻ bot game (sổ riêng với incense_logs) ----
    async addFortuneLog(accountId, tsMs) {
      if (tsMs) {
        await query('INSERT INTO fortune_logs (account_id, created_at) VALUES ($1, to_timestamp($2 / 1000.0))',
          [accountId, tsMs]);
      } else {
        await query('INSERT INTO fortune_logs (account_id) VALUES ($1)', [accountId]);
      }
    },
    async listFortuneLogs() {
      const rows = await query(
        'SELECT account_id, created_at FROM fortune_logs ORDER BY id ASC');
      return rows.map((r) => ({
        account_id: Number(r.account_id),
        ts: r.created_at ? new Date(r.created_at).getTime() : Date.now(),
      }));
    },
    // Xóa tài khoản DB + toàn bộ dữ liệu gắn theo (admin dùng để reset cho
    // Diego test lại luồng bot). Chỉ xóa trong các bảng DB — tài khoản cứng
    // không nằm ở đây nên không bị ảnh hưởng.
    async deleteAccount(id) {
      const acc = await this.getAccountById(id);
      if (!acc) return false;
      await query('DELETE FROM incense_logs WHERE account_id = $1', [id]);
      await query('DELETE FROM incense_photo_logs WHERE account_id = $1', [id]);
      await query('DELETE FROM fortune_logs WHERE account_id = $1', [id]);
      await query('DELETE FROM trades WHERE account_id = $1', [id]);
      await query('DELETE FROM paper_events WHERE account_id = $1', [id]);
      await query('DELETE FROM paper_accounts WHERE account_id = $1', [id]);
      await query('DELETE FROM npc_memory WHERE account_key = $1', ['db:' + id]);
      await query('DELETE FROM accounts WHERE id = $1', [id]);
      return true;
    },
    async listAccounts() {
      const rows = await query('SELECT * FROM accounts ORDER BY id');
      return rows.map(normRow);
    },
    async close() { await pool.end(); },
  };
}

// ---------------- Backend in-memory ----------------
function createMemoryDb() {
  const byId = new Map();
  const settings = new Map();
  const paper = new Map();   // account_id -> paper_accounts row
  const trades = new Map();  // id -> trades row
  const events = [];         // paper_events rows (kèm _seq để sắp xếp)
  const chat = [];           // chat_messages rows (cũ -> mới), cắt ở CHAT_KEEP
  const npcMem = new Map();  // account_key -> object trí nhớ Mây (bản sao sâu)
  const incense = [];        // incense_logs rows {account_id, ts} (cũ -> mới)
  const incensePhotos = [];  // incense_photo_logs rows {account_id, ts} (cũ -> mới)
  const fortune = [];        // fortune_logs rows {account_id, ts} (cũ -> mới)
  let nextId = 1;
  let nextTradeId = 1;
  let nextChatId = 1;
  let eventSeq = 0;

  function findBy(pred) {
    for (const acc of byId.values()) if (pred(acc)) return { ...acc };
    return null;
  }

  return {
    mode: 'memory',
    async init() { /* không có gì để migrate */ },
    async getAccountByTgId(tgId) { return findBy((a) => a.tg_id === String(tgId)); },
    async getAccountByUsername(loginUsername) { return findBy((a) => a.login_username === loginUsername); },
    async getAccountById(id) { const a = byId.get(Number(id)); return a ? { ...a } : null; },
    async createAccount({ tgId, tgUsername, loginUsername, passwordHash }) {
      if (await this.getAccountByTgId(tgId)) throw dbError('UNIQUE_TG', 'tg_id đã tồn tại');
      if (await this.getAccountByUsername(loginUsername)) throw dbError('UNIQUE_USERNAME', 'login_username đã tồn tại');
      const now = new Date().toISOString();
      const acc = {
        id: nextId++,
        tg_id: String(tgId),
        tg_username: tgUsername || null,
        login_username: loginUsername,
        password_hash: passwordHash,
        display_name: null,
        display_name_norm: null,
        created_at: now,
        password_changed_at: now,
      };
      byId.set(acc.id, acc);
      return { ...acc };
    },
    async updatePassword(id, passwordHash) {
      const acc = byId.get(Number(id));
      if (!acc) throw dbError('NOT_FOUND', 'không thấy tài khoản');
      acc.password_hash = passwordHash;
      acc.password_changed_at = new Date().toISOString();
    },
    async setDisplayName(id, displayName, displayNameNorm) {
      const acc = byId.get(Number(id));
      if (!acc) throw dbError('NOT_FOUND', 'không thấy tài khoản');
      if (acc.display_name) throw dbError('ALREADY_SET', 'tài khoản đã có tên hiển thị');
      const dup = findBy((a) => a.display_name_norm && a.display_name_norm === displayNameNorm);
      if (dup) throw dbError('UNIQUE_NAME', 'tên hiển thị đã có người dùng');
      acc.display_name = displayName;
      acc.display_name_norm = displayNameNorm;
      return { ...acc };
    },
    async getSetting(key) { return settings.has(key) ? settings.get(key) : null; },
    async setSetting(key, value) { settings.set(key, String(value)); },
    // ---- Sổ paper + lệnh (mô phỏng đúng interface bản pg) ----
    async getPaperAccount(accountId) {
      const p = paper.get(Number(accountId));
      return p ? { ...p } : null;
    },
    async createPaperAccount(accountId, balance, contributions) {
      const id = Number(accountId);
      if (!paper.has(id)) {
        paper.set(id, {
          account_id: id, balance, contributions,
          last_rescue_date: null, created_at: new Date().toISOString(),
        });
      }
      return { ...paper.get(id) };
    },
    async updatePaperAccount(accountId, { balance, contributions, lastRescueDate }) {
      const p = paper.get(Number(accountId));
      if (!p) return null;
      p.balance = balance; p.contributions = contributions;
      p.last_rescue_date = lastRescueDate || null;
      return { ...p };
    },
    async insertTrade({ accountId, symbol, side, lot, entryPrice, sl, tp }) {
      const t = {
        id: nextTradeId++, account_id: Number(accountId), symbol, side,
        lot, entry_price: entryPrice, exit_price: null,
        sl: sl || null, tp: tp || null, status: 'open',
        opened_at: Date.now(), closed_at: null, close_reason: null, pnl: null,
      };
      trades.set(t.id, t);
      return { ...t };
    },
    async getTrade(id) {
      const t = trades.get(Number(id));
      return t ? { ...t } : null;
    },
    async closeTrade(id, { exitPrice, pnl, closeReason }) {
      const t = trades.get(Number(id));
      if (!t || t.status !== 'open') return null;
      t.status = 'closed'; t.exit_price = exitPrice; t.pnl = pnl;
      t.close_reason = closeReason; t.closed_at = Date.now();
      return { ...t };
    },
    async listOpenTrades() {
      return [...trades.values()].filter((t) => t.status === 'open').map((t) => ({ ...t }));
    },
    async listOpenTradesByAccount(accountId) {
      return [...trades.values()]
        .filter((t) => t.status === 'open' && t.account_id === Number(accountId))
        .map((t) => ({ ...t }));
    },
    async insertPendingTrade({ accountId, symbol, side, lot, triggerPrice, sl, tp }) {
      const t = {
        id: nextTradeId++, account_id: Number(accountId), symbol, side,
        lot, entry_price: triggerPrice, exit_price: null,
        sl: sl || null, tp: tp || null, status: 'pending',
        opened_at: Date.now(), closed_at: null, close_reason: null, pnl: null,
      };
      trades.set(t.id, t);
      return { ...t };
    },
    async listPendingTrades() {
      return [...trades.values()].filter((t) => t.status === 'pending').map((t) => ({ ...t }));
    },
    async listPendingTradesByAccount(accountId) {
      return [...trades.values()]
        .filter((t) => t.status === 'pending' && t.account_id === Number(accountId))
        .map((t) => ({ ...t }));
    },
    async activateTrade(id) {
      const t = trades.get(Number(id));
      if (!t || t.status !== 'pending') return null;
      t.status = 'open'; t.opened_at = Date.now();
      return { ...t };
    },
    async cancelPendingTrade(id) {
      const t = trades.get(Number(id));
      if (!t || t.status !== 'pending') return null;
      t.status = 'cancelled'; t.closed_at = Date.now(); t.close_reason = 'cancelled';
      return { ...t };
    },
    async addPaperEvent(accountId, type, amount) {
      events.push({
        account_id: Number(accountId), type, amount: amount || 0,
        ts: Date.now(), _seq: ++eventSeq,
      });
    },
    async listRecentPaperEvents(limit = 20) {
      return events.slice(-limit).reverse().map((e) => {
        const acc = byId.get(e.account_id);
        return {
          ts: e.ts, name: acc ? (acc.display_name || acc.login_username) : '?',
          type: e.type, amount: e.amount,
        };
      });
    },
    async paperBoard() {
      return [...paper.values()].map((p) => {
        const acc = byId.get(p.account_id);
        return {
          account_id: p.account_id,
          name: acc ? (acc.display_name || acc.login_username) : '?',
          balance: p.balance, contributions: p.contributions,
        };
      });
    },
    // ---- Chat sảnh bền (mô phỏng đúng interface bản pg) ----
    async addChatMessage({ senderKey, senderName, isAdmin, kind, text }) {
      const row = {
        id: nextChatId++, sender_key: senderKey, sender_name: senderName || null,
        is_admin: !!isAdmin, kind: kind === 'system' ? 'system' : 'user',
        text, created_at: new Date().toISOString(),
      };
      chat.push(row);
      if (chat.length > CHAT_KEEP) chat.splice(0, chat.length - CHAT_KEEP);
      return normChat({ ...row });
    },
    async listChatMessages(limit = CHAT_KEEP) {
      const n = Math.max(1, Math.min(CHAT_KEEP, limit));
      return chat.slice(-n).map((r) => normChat({ ...r }));
    },
    // ---- Trí nhớ NPC Mây (mô phỏng đúng interface bản pg) ----
    async getNpcMemory(accountKey) {
      const d = npcMem.get(accountKey);
      return d ? JSON.parse(JSON.stringify(d)) : null;
    },
    async setNpcMemory(accountKey, data) {
      npcMem.set(accountKey, JSON.parse(JSON.stringify(data || {})));
    },
    // ---- Log dâng hương (mô phỏng đúng interface bản pg) ----
    async addIncenseLog(accountId, tsMs) {
      incense.push({ account_id: Number(accountId), ts: tsMs || Date.now() });
    },
    async listIncenseLogs() {
      return incense.map((r) => {
        const acc = byId.get(r.account_id);
        return {
          account_id: r.account_id,
          name: acc ? (acc.display_name || acc.login_username) : '?',
          ts: r.ts,
        };
      });
    },
    // ---- Log thắp hương ảnh bot game (mô phỏng đúng interface bản pg) ----
    async addIncensePhotoLog(accountId, tsMs) {
      incensePhotos.push({ account_id: Number(accountId), ts: tsMs || Date.now() });
    },
    async listIncensePhotoLogs() {
      return incensePhotos.map((r) => ({ account_id: r.account_id, ts: r.ts }));
    },
    // ---- Log rút quẻ bot game (mô phỏng đúng interface bản pg) ----
    async addFortuneLog(accountId, tsMs) {
      fortune.push({ account_id: Number(accountId), ts: tsMs || Date.now() });
    },
    async listFortuneLogs() {
      return fortune.map((r) => ({ account_id: r.account_id, ts: r.ts }));
    },
    async deleteAccount(id) {
      const nid = Number(id);
      if (!byId.has(nid)) return false;
      byId.delete(nid);
      paper.delete(nid);
      npcMem.delete('db:' + nid);
      for (let i = incense.length - 1; i >= 0; i--) {
        if (incense[i].account_id === nid) incense.splice(i, 1);
      }
      for (let i = incensePhotos.length - 1; i >= 0; i--) {
        if (incensePhotos[i].account_id === nid) incensePhotos.splice(i, 1);
      }
      for (let i = fortune.length - 1; i >= 0; i--) {
        if (fortune[i].account_id === nid) fortune.splice(i, 1);
      }
      for (const [tid, t] of trades) if (t.account_id === nid) trades.delete(tid);
      for (let i = events.length - 1; i >= 0; i--) {
        if (events[i].account_id === nid) events.splice(i, 1);
      }
      return true;
    },
    async listAccounts() {
      return [...byId.values()].map((a) => ({ ...a }));
    },
    async close() { /* không có gì để đóng */ },
    _dump() { return [...byId.values()].map((a) => ({ ...a })); }, // chỉ cho test
  };
}

// Factory: options.forceMemory = true -> luôn in-memory (test).
function createDb(options = {}) {
  const url = options.connectionString !== undefined ? options.connectionString : process.env.DATABASE_URL;
  if (!options.forceMemory && url) {
    try {
      return createPgDb(url);
    } catch (e) {
      // Thiếu package pg hoặc URL hỏng: KHÔNG sập server — rơi về in-memory
      // và log thật to. Bot sẽ không kích hoạt vì mode !== 'pg'.
      console.error('[db] Không dựng được Postgres, rơi về in-memory:', e.message);
      return createMemoryDb();
    }
  }
  return createMemoryDb();
}

// Singleton dùng cho server thật; init() chạy migration (pg) — nếu pg chết
// giữa chừng khi init thì cũng rơi về in-memory để server sống tiếp.
const singleton = createDb();
let singletonReady = null;
function initSingleton() {
  if (!singletonReady) {
    singletonReady = (async () => {
      try {
        await singleton.init();
        console.log(`[db] adapter sẵn sàng (mode=${singleton.mode})`);
      } catch (e) {
        console.error('[db] init Postgres lỗi, rơi về in-memory:', e.message);
        const mem = createMemoryDb();
        Object.assign(singleton, mem);
        singleton.mode = 'memory';
      }
      return singleton;
    })();
  }
  return singletonReady;
}

module.exports = { createDb, db: singleton, initDb: initSingleton, dbError, CHAT_KEEP, _crypto: crypto };
