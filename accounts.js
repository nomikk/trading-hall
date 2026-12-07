// Tài khoản cố định cho hội trường (M2 — auth đơn giản).
// Mật khẩu CHỈ lưu dạng hash scrypt (định dạng scrypt$N$r$p$saltB64$hashB64),
// tuyệt đối không lưu mật khẩu thô. Sessions giữ trong RAM: server restart là
// mọi token hết hiệu lực, client tự đăng nhập lại.
const crypto = require('crypto');

const ACCOUNTS = {
  test1: {
    hash: 'scrypt$16384$8$1$XCQpvxdj7iULe1ivfL9+aQ==$y0G56fe9cRnnhXk+EEDMFTJQjDI8eG3PRvzAvHp1iqaOj1mZT/M+0yDDMSOx6K6DmkjhvttBQbDnZLJ4p+W85Q==',
    displayName: 'test1', role: 'member',
  },
  test2: {
    hash: 'scrypt$16384$8$1$k35/v4mNPlbSGXEIlpOXRw==$lkq+MvjNhwby9deGwa7GdDgX2uUDD0BuUQWMQK0IAISBWcnZFWQKIFokBF3nMZe1pBRkFNMYeH9CqhQdniOmPg==',
    displayName: 'test2', role: 'member',
  },
  test3: {
    hash: 'scrypt$16384$8$1$r1hVjVJvzmhjl7Blf69EHw==$0ptpg+m65J6oZF1yEhvRXGcdS2gDSNdZv0tpa5zD8dSNmoBxFR5ZQ95SkUniJWmnF9aytFJYWPCv55CkTTGMgw==',
    displayName: 'test3', role: 'member',
  },
  test4: {
    hash: 'scrypt$16384$8$1$JSL+JrZrCICxY0AOJyg9oA==$PWJkVauPXwYaym7tkdBm/cf9Nj7eMykSJlgQpfiglCg4UFj3z62pXeCK9hSjIkegjzQJiFmAMm296xvjGqyIMQ==',
    displayName: 'test4', role: 'member',
  },
  test5: {
    hash: 'scrypt$16384$8$1$v1wPHuOohpCVvtdXta5jLQ==$FDiCXKbBbrrr+8nmQGSFAwW5v1p/eKZU37BBborBApEQatXSvYzmK2kAP7bDlNC+Clu5ChVyy9HNLnxTov5U9w==',
    displayName: 'test5', role: 'member',
  },
  admin: {
    hash: 'scrypt$16384$8$1$lM6LZnxE8DN5tNstcYuq1w==$Wlb+gfp10u6Xe0u4Z3BzS6hK+D3dp6J6mpyM98uATDixI/NHXXE13ENn6ksw3oKjl2PEsv/fVtp9nmA11Dly7Q==',
    displayName: 'nomikk', role: 'admin',
  },
};

// token (hex 64 ký tự) -> username
const sessions = new Map();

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
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, username);
  return { token, displayName: acc.displayName, role: acc.role };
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

// Kiểm tra token: hợp lệ -> { username, displayName, role }; không -> null.
function auth(token) {
  if (typeof token !== 'string' || !token) return null;
  const username = sessions.get(token);
  if (!username) return null;
  const acc = ACCOUNTS[username];
  if (!acc) return null;
  return { username, displayName: acc.displayName, role: acc.role };
}

module.exports = {
  login, auth, verifyPassword, createSession,
  markOnline, markOffline, isOnline, isTestAccount, accountsStatus, TEST_USERNAMES,
};
