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
];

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
    async close() { await pool.end(); },
  };
}

// ---------------- Backend in-memory ----------------
function createMemoryDb() {
  const byId = new Map();
  const settings = new Map();
  let nextId = 1;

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

module.exports = { createDb, db: singleton, initDb: initSingleton, dbError, _crypto: crypto };
