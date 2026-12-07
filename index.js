// Server hội trường Trading 3D (multiplayer M1):
// 1 cổng duy nhất phục vụ cả web tĩnh (client) lẫn websocket Colyseus.
const http = require('http');
const path = require('path');
const express = require('express');
const { Server } = require('colyseus');
const { HallRoom } = require('./hallRoom');
const accounts = require('./accounts');

const PORT = process.env.PORT || 2567;

const app = express();
app.use(express.json({ limit: '4kb' }));
app.use(express.static(path.join(__dirname, '..', 'client')));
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

const httpServer = http.createServer(app);
const gameServer = new Server({ server: httpServer });
gameServer.define('hall', HallRoom);

httpServer.listen(PORT, () => {
  console.log(`[server] Hội trường chạy tại http://localhost:${PORT} (web + websocket cùng cổng)`);
});
