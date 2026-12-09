// Tài khoản cố định cho hội trường (M2 — auth đơn giản).
// Mật khẩu CHỈ lưu dạng hash scrypt (định dạng scrypt$N$r$p$saltB64$hashB64),
// tuyệt đối không lưu mật khẩu thô. Sessions giữ trong RAM: server restart là
// mọi token hết hiệu lực, client tự đăng nhập lại.
const crypto = require('crypto');

const ACCOUNTS = {
  test1: {
    hash: 'scrypt$16384$8$1$XCQpvxdj7iULe1ivfL9+aQ==$y0G56fe9cRnnhXk+EEDMFTJQjDI8eG3PRvzAvHp1iqaOj1mZT/M+0yDDMSOx6K6DmkjhvttBQbDnZLJ4p+W85Q==',
    displayName: 'Khách vãng lai 1', role: 'member',
  },
  test2: {
    hash: 'scrypt$16384$8$1$k35/v4mNPlbSGXEIlpOXRw==$lkq+MvjNhwby9deGwa7GdDgX2uUDD0BuUQWMQK0IAISBWcnZFWQKIFokBF3nMZe1pBRkFNMYeH9CqhQdniOmPg==',
    displayName: 'Khách vãng lai 2', role: 'member',
  },
  test3: {
    hash: 'scrypt$16384$8$1$r1hVjVJvzmhjl7Blf69EHw==$0ptpg+m65J6oZF1yEhvRXGcdS2gDSNdZv0tpa5zD8dSNmoBxFR5ZQ95SkUniJWmnF9aytFJYWPCv55CkTTGMgw==',
    displayName: 'Khách vãng lai 3', role: 'member',
  },
  test4: {
    hash: 'scrypt$16384$8$1$JSL+JrZrCICxY0AOJyg9oA==$PWJkVauPXwYaym7tkdBm/cf9Nj7eMykSJlgQpfiglCg4UFj3z62pXeCK9hSjIkegjzQJiFmAMm296xvjGqyIMQ==',
    displayName: 'Khách vãng lai 4', role: 'member',
  },
  test5: {
    hash: 'scrypt$16384$8$1$v1wPHuOohpCVvtdXta5jLQ==$FDiCXKbBbrrr+8nmQGSFAwW5v1p/eKZU37BBborBApEQatXSvYzmK2kAP7bDlNC+Clu5ChVyy9HNLnxTov5U9w==',
    displayName: 'Khách vãng lai 5', role: 'member',
  },
  admin: {
    hash: 'scrypt$16384$8$1$lM6LZnxE8DN5tNstcYuq1w==$Wlb+gfp10u6Xe0u4Z3BzS6hK+D3dp6J6mpyM98uATDixI/NHXXE13ENn6ksw3oKjl2PEsv/fVtp9nmA11Dly7Q==',
    displayName: 'nomikk', role: 'admin',
  },
};

// token (hex 64 ký tự) -> bản ghi phiên:
//  tài khoản cứng: { kind: 'hard', username, createdAt }
//  tài khoản DB (Telegram): { kind: 'db', accountId, username, displayName, needsName, createdAt }
// Phiên có hạn 30 ngày: trước đây token không bao giờ hết hạn/xóa (không
// có logout) -> Map lớn dần theo số lần đăng nhập trong suốt vòng đời
// tiến trình. Quá hạn -> auth() tự xóa và coi như chưa đăng nhập (client
// đăng nhập lại, đúng hành vi khi server restart từ trước tới nay).
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const sessions = new Map();

function pruneSessions(now = Date.now()) {
  for (const [token, s] of sessions) {
    if (!s.createdAt || now - s.createdAt > SESSION_TTL_MS) sessions.delete(token);
  }
}

// Username bị cấm dùng cho tài khoản DB (trùng tài khoản cứng thì rối đăng nhập).
const RESERVED_USERNAMES = new Set(['admin', 'test1', 'test2', 'test3', 'test4', 'test5']);

function hashPassword(password) {
  const N = 16384, r = 8, p = 1;
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, { N, r, p });
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

// Tài khoản test được phép đăng nhập nhanh (không mật khẩu) — KHÔNG gồm admin.
const TEST_USERNAMES = ['test1', 'test2', 'test3', 'test4', 'test5'];

// Username đang online trong phòng — nguồn sự thật duy nhất, do hallRoom cập
// nhật khi join/leave; index.js đọc qua accountsStatus() cho trang đăng nhập.
const onlineUsers = new Set();
function markOnline(username) { onlineUsers.add(username); }
function markOffline(username) { onlineUsers.delete(username); }
function isOnline(username) { return onlineUsers.has(username); }
function isTestAccount(username) { return TEST_USERNAMES.includes(username); }
function accountsStatus() {
  return TEST_USERNAMES.map((u) => ({ username: u, online: onlineUsers.has(u) }));
}

function verifyPassword(password, stored) {
  try {
    const parts = String(stored).split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
    const N = parseInt(parts[1], 10), r = parseInt(parts[2], 10), p = parseInt(parts[3], 10);
    const salt = Buffer.from(parts[4], 'base64');
    const expected = Buffer.from(parts[5], 'base64');
    if (!salt.length || !expected.length) return false;
    const derived = crypto.scryptSync(password, salt, expected.length, { N, r, p });
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

// Cấp token phiên cho 1 username có thật -> { token, displayName, role }.
function createSession(username) {
  const acc = ACCOUNTS[username];
  if (!acc) return null;
  pruneSessions();
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { kind: 'hard', username, createdAt: Date.now() });
  return { token, displayName: acc.displayName, role: acc.role, needsName: false };
}

// Cấp token phiên cho tài khoản DB (Telegram). displayName có thể null ->
// needsName=true: client bắt buộc qua màn hình chọn tên, onAuth chặn join.
function createDbSession({ accountId, username, displayName, needsName }) {
  pruneSessions();
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, {
    kind: 'db', accountId, username,
    displayName: displayName || null, needsName: !!needsName,
    createdAt: Date.now(),
  });
  return { token, displayName: displayName || null, role: 'member', needsName: !!needsName };
}

// Sau khi tài khoản DB đặt tên xong: cập nhật phiên để auth() thấy tên mới
// và needsName=false (join phòng được mở).
function updateDbSession(token, { displayName }) {
  const s = sessions.get(token);
  if (!s || s.kind !== 'db') return false;
  s.displayName = displayName;
  s.needsName = false;
  return true;
}

// Đăng nhập: đúng -> { token, displayName, role }; sai -> null.
function login(username, password) {
  if (typeof username !== 'string' || typeof password !== 'string') return null;
  const acc = ACCOUNTS[username];
  if (!acc) {
    // Chạy scrypt giả để thời gian phản hồi không lộ user có tồn tại hay không.
    try { crypto.scryptSync(password, Buffer.alloc(16, 7), 64, { N: 16384, r: 8, p: 1 }); } catch { /* bỏ qua */ }
    return null;
  }
  if (!verifyPassword(password, acc.hash)) return null;
  return createSession(username);
}

// Kiểm tra token: hợp lệ -> { username, displayName, role, needsName, ... };
// không -> null. Tài khoản DB kèm accountId + isDb để /set-display-name dùng.
function auth(token) {
  if (typeof token !== 'string' || !token) return null;
  const s = sessions.get(token);
  if (!s) return null;
  if (!s.createdAt || Date.now() - s.createdAt > SESSION_TTL_MS) {
    sessions.delete(token);
    return null;
  }
  if (s.kind === 'db') {
    return {
      username: s.username, displayName: s.displayName, role: 'member',
      needsName: s.needsName, accountId: s.accountId, isDb: true,
    };
  }
  const acc = ACCOUNTS[s.username];
  if (!acc) return null;
  return { username: s.username, displayName: acc.displayName, role: acc.role, needsName: false };
}

function sessionCount() { return sessions.size; }

module.exports = {
  login, auth, verifyPassword, hashPassword, createSession, createDbSession, updateDbSession,
  markOnline, markOffline, isOnline, isTestAccount, accountsStatus, TEST_USERNAMES,
  RESERVED_USERNAMES,
  sessionCount, pruneSessions, SESSION_TTL_MS, _sessions: sessions,
};
