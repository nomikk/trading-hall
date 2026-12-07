// Server hội trường Trading 3D (multiplayer M1):
// 1 cổng duy nhất phục vụ cả web tĩnh (client) lẫn websocket Colyseus.
const http = require('http');
const path = require('path');
const express = require('express');
const { Server } = require('colyseus');
const { HallRoom } = require('./hallRoom');
const accounts = require('./accounts');
const feedback = require('./feedback');

const PORT = process.env.PORT || 2567;

const app = express();
app.use(express.json({ limit: '16kb' })); // 16kb đủ cho góp ý 1000 ký tự tiếng Việt + token
// Chống cache cũ trên điện thoại: html/js/css luôn kiểm tra lại với server
// (no-cache) để mỗi lần deploy là máy khách nhận ngay bản mới.
// Chạy được cả 2 bố cục: dev (server/ + client/) và repo phẳng trên Render (mọi file ở gốc)
const STATIC_ROOT = require('fs').existsSync(path.join(__dirname, '..', 'client', 'index.html'))
  ? path.join(__dirname, '..', 'client')
  : __dirname;
app.use(express.static(STATIC_ROOT, {
  setHeaders: (res, filePath) => {
    if (/\.(html|js|css)$/i.test(filePath)) res.setHeader('Cache-Control', 'no-cache');
  },
}));
app.get('/health', (req, res) => res.json({ ok: true, room: 'hall' }));

// Đăng nhập bằng tài khoản cố định (server/accounts.js). Đúng -> token phiên
// (giữ trong RAM phía server); sai -> 401.
app.post('/login', (req, res) => {
  const body = req.body || {};
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!username || !password || username.length > 32 || password.length > 128) {
    return res.status(400).json({ error: 'Dữ liệu đăng nhập không hợp lệ' });
  }
  const result = accounts.login(username, password);
  if (!result) return res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu' });
  res.json(result);
});

// Trạng thái online của 5 tài khoản test cho màn hình đăng nhập (không gồm
// admin): [{ username, online }]. Trang đăng nhập poll mỗi 3 giây.
app.get('/accounts-status', (req, res) => res.json(accounts.accountsStatus()));

// Đăng nhập nhanh 1 chạm cho tài khoản test: CHỈ test1..test5 (admin -> 403),
// tài khoản đang online -> 409. Vẫn phải qua onAuth chống trùng khi join.
app.post('/quick-login', (req, res) => {
  const body = req.body || {};
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  if (!accounts.isTestAccount(username)) {
    return res.status(403).json({ error: 'Tài khoản này không dùng đăng nhập nhanh' });
  }
  if (accounts.isOnline(username)) {
    return res.status(409).json({ error: 'Tài khoản đang online ở nơi khác' });
  }
  const result = accounts.createSession(username);
  if (!result) return res.status(401).json({ error: 'Đăng nhập nhanh thất bại' });
  res.json(result);
});

// Token phiên: ưu tiên header X-Auth-Token, dự phòng body.token.
function tokenFrom(req) {
  const h = req.headers['x-auth-token'];
  if (typeof h === 'string' && h) return h;
  return req.body && typeof req.body.token === 'string' ? req.body.token : '';
}

// Báo lỗi / góp ý: phải đăng nhập; server tự lấy danh tính từ token.
app.post('/feedback', (req, res) => {
  const acc = accounts.auth(tokenFrom(req));
  if (!acc) return res.status(401).json({ error: 'Chưa đăng nhập' });
  const body = req.body || {};
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 1000) : '';
  if (!text) return res.status(400).json({ error: 'Nội dung góp ý trống' });
  const rec = feedback.add({ username: acc.username, displayName: acc.displayName, text });
  res.json({ ok: true, id: rec.id });
});

// Đọc góp ý: CHỈ admin (member -> 403).
app.get('/feedback', (req, res) => {
  const acc = accounts.auth(tokenFrom(req));
  if (!acc) return res.status(401).json({ error: 'Chưa đăng nhập' });
  if (acc.role !== 'admin') return res.status(403).json({ error: 'Chỉ admin mới xem được góp ý' });
  res.json(feedback.list());
});

const httpServer = http.createServer(app);
const gameServer = new Server({ server: httpServer });
gameServer.define('hall', HallRoom);

httpServer.listen(PORT, () => {
  console.log(`[server] Hội trường chạy tại http://localhost:${PORT} (web + websocket cùng cổng)`);
});
