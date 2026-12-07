// Server hội trường Trading 3D (multiplayer M1):
// 1 cổng duy nhất phục vụ cả web tĩnh (client) lẫn websocket Colyseus.
const http = require('http');
const path = require('path');
const express = require('express');
const { Server } = require('colyseus');
const { HallRoom } = require('./hallRoom');

const PORT = process.env.PORT || 2567;

const app = express();
app.use(express.static(path.join(__dirname, '..', 'client')));
app.get('/health', (req, res) => res.json({ ok: true, room: 'hall' }));

const httpServer = http.createServer(app);
const gameServer = new Server({ server: httpServer });
gameServer.define('hall', HallRoom);

httpServer.listen(PORT, () => {
  console.log(`[server] Hội trường chạy tại http://localhost:${PORT} (web + websocket cùng cổng)`);
});
