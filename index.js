// Server hội trường Trading 3D (multiplayer M1):
// 1 cổng duy nhất phục vụ cả web tĩnh (client) lẫn websocket Colyseus.
const http = require('http');
const path = require('path');
const express = require('express');
const { Server } = require('colyseus');
const { HallRoom } = require('./hallRoom');
const accounts = require('./accounts');
const { db, initDb } = require('./db');
const dbAccounts = require('./dbAccounts');
const paperLedger = require('./paperLedger');
const telegramBot = require('./telegramBot');
const gameBot = require('./gameBot');
const feedback = require('./feedback');
const npcBridge = require('./npcBridge');
const npcMay = require('./npcMay');
const perfStats = require('./perfStats');

const PORT = process.env.PORT || 2567;

const app = express();
app.use(express.json({ limit: '16kb' })); // 16kb đủ cho góp ý 1000 ký tự tiếng Việt + token
// Chống cache cũ trên điện thoại: html/js/css luôn kiểm tra lại với server
// (no-cache) để mỗi lần deploy là máy khách nhận ngay bản mới.
// Chạy được cả 2 bố cục: dev (server/ + client/) và repo phẳng trên Render (mọi file ở gốc)
const STATIC_ROOT = require('fs').existsSync(path.join(__dirname, '..', 'client', 'index.html'))
  ? path.join(__dirname, '..', 'client')
  : __dirname;
// SẢNH 3D ĐÃ ĐÓNG (Diego chốt 14/12/2026): MẶC ĐỊNH, mọi đường vào
// client cũ (/, /index.html, file js/css/ảnh) đều trả trang thông báo
// chuyển sang bot Telegram @ThanTai_ToDai_bot — code sảnh vẫn nằm
// trong repo, chỉ tắt đường vào của người chơi. Mở lại sảnh (nếu Diego
// đổi ý) bằng HALL_OPEN=1 — test dùng cờ này để giữ các test phòng cũ.
// API/webhook/health không bị chặn (đường không có đuôi file thì next).
const HALL_OPEN = process.env.HALL_OPEN === '1';
const HALL_CLOSED_HTML = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sảnh 3D đã chuyển sang Telegram</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;background:#17130c;color:#f5ead2;margin:0;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center;padding:24px}main{max-width:420px}h1{font-size:22px;margin:0 0 12px}p{line-height:1.6;margin:0 0 8px}a{display:inline-block;margin-top:16px;padding:12px 22px;background:#2a9d8f;color:#fff;border-radius:10px;text-decoration:none;font-weight:700}</style>
</head>
<body><main>
<h1>Sảnh 3D đã chuyển nhà</h1>
<p>Sảnh 3D đã đóng. Thắp hương, xin quẻ và chơi tiếp trên bot Telegram <b>Thần Tài Tổ Đại</b>.</p>
<a href="https://t.me/ThanTai_ToDai_bot">Mở bot @ThanTai_ToDai_bot</a>
</main></body></html>`;
if (!HALL_OPEN) {
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    const p = req.path;
    if (p === '/' || p === '/index.html' || /\.(html|js|css|png|jpg|jpeg|gif|svg|ico|woff2?|ttf|map)$/i.test(p)) {
      res.setHeader('Cache-Control', 'no-cache');
      return res.type('html').send(HALL_CLOSED_HTML);
    }
    next();
  });
}
app.use(express.static(STATIC_ROOT, {
  setHeaders: (res, filePath) => {
    if (/\.(html|js|css)$/i.test(filePath)) res.setHeader('Cache-Control', 'no-cache');
  },
}));
app.get('/health', (req, res) => res.json({ ok: true, room: 'hall' }));

// Đăng nhập: tra tài khoản cố định TRƯỚC (server/accounts.js), không khớp
// thì tra tài khoản DB do bot Telegram cấp (dbAccounts). Đúng -> token phiên
// (giữ trong RAM phía server); sai -> 401. Tài khoản DB chưa có tên hiển thị
// -> response kèm needsName=true, client bắt chọn tên trước khi vào sảnh.
app.post('/login', async (req, res) => {
  const body = req.body || {};
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!username || !password || username.length > 32 || password.length > 128) {
    return res.status(400).json({ error: 'Dữ liệu đăng nhập không hợp lệ' });
  }
  const hard = accounts.login(username, password);
  // canTrade: tài khoản DB (Telegram) + ADMIN được giao dịch paper (admin
  // dùng sổ bền khóa theo dòng bóng trong bảng accounts — adminPaper.js).
  if (hard) return res.json({ ...hard, canTrade: hard.role === 'admin' });
  try {
    const viaDb = await dbAccounts.verifyLogin(username, password);
    if (viaDb) {
      // Kích hoạt sổ paper bền ngay ở lần đăng nhập web đầu tiên (cấp 500)
      // + kiểm tra trợ cấp — không chặn đăng nhập nếu sổ lỗi.
      try {
        const accRow = await db.getAccountByUsername(username.toLowerCase());
        if (accRow) {
          await paperLedger.ensure(accRow.id);
          await paperLedger.checkRescue(accRow.id);
        }
      } catch (e) {
        console.error('[login] kích hoạt sổ paper lỗi:', e.message);
      }
      return res.json({ ...viaDb, canTrade: true });
    }
  } catch (e) {
    console.error('[login] tra DB lỗi:', e.message);
  }
  return res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu' });
});

// Trạng thái online của 5 tài khoản test cho màn hình đăng nhập (không gồm
// admin): [{ username, online }]. Trang đăng nhập poll mỗi 3 giây.
app.get('/accounts-status', (req, res) => res.json(accounts.accountsStatus()));

// Xác thực token phiên + trả thông tin tài khoản của CHÍNH token đó.
// Client dùng để khôi phục phiên "ghi nhớ đăng nhập" lúc mở trang: token
// còn hiệu lực -> 200 kèm role/canTrade/needsName để vào thẳng sảnh;
// sai/hết hạn (TTL 30 ngày ở accounts.js) -> 401 để client xóa bản lưu
// trong localStorage và hiện form đăng nhập bình thường.
app.get('/me', (req, res) => {
  const acc = accounts.auth(tokenFrom(req));
  if (!acc) return res.status(401).json({ error: 'Phiên đăng nhập không còn hiệu lực' });
  return res.json({
    username: acc.username,
    displayName: acc.displayName,
    role: acc.role,
    needsName: !!acc.needsName,
    canTrade: acc.isDb ? true : acc.role === 'admin',
  });
});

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
  res.json({ ...result, canTrade: false });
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

// --- Cầu nối NPC Mây <-> Muse (chế độ não NPC_BRAIN=claude, kế hoạch mục 8) ---
// Cả 3 endpoint đều CHỈ admin (chưa đăng nhập -> 401, member -> 403), đúng
// mẫu auth của /feedback ở trên: token qua header X-Auth-Token.
function requireAdmin(req, res) {
  const acc = accounts.auth(tokenFrom(req));
  if (!acc) { res.status(401).json({ error: 'Chưa đăng nhập' }); return null; }
  if (acc.role !== 'admin') { res.status(403).json({ error: 'Chỉ admin mới dùng được cầu nối NPC' }); return null; }
  return acc;
}

// Muse đọc các phong bì đang chờ trả lời (kèm ngữ cảnh sống đã đóng gói).
// brain=true CHỈ ở chế độ claude; brainMode luôn cho biết não đang chạy là
// 'mwapi' | 'claude' | 'scripted' để chẩn đoán (kể cả khi chưa có phòng nào).
app.get('/npc/inbox', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const may = npcBridge.get();
  res.json({
    brain: !!(may && may.brainEnabled),
    brainMode: may && may.brainMode ? may.brainMode : npcMay.BRAIN_MODE,
    envelopes: may ? may.brainList() : [],
  });
});

// Muse trả lời một lượt: text được đưa vào phiên như tin của Mây. Phiên đã
// đóng/không còn -> 410 để Muse biết mà bỏ qua phong bì đó.
app.post('/npc/reply', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const body = req.body || {};
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId : '';
  const text = typeof body.text === 'string' ? body.text : '';
  if (!sessionId || !text.trim()) return res.status(400).json({ ok: false, error: 'Thiếu sessionId hoặc text' });
  const may = npcBridge.get();
  if (!may) return res.status(410).json({ ok: false, error: 'session-gone' });
  const r = may.brainReply(sessionId, text);
  if (!r.ok) return res.status(410).json({ ok: false, error: r.error });
  res.json({ ok: true });
});

// Muse ghi/gộp một dòng tóm tắt vào trí nhớ của khách sau phiên (chỉ thêm
// vào, không ghi đè dữ liệu cũ — xem addMemoryNote trong npcMay.js).
// Khóa trí nhớ: ưu tiên userKey trong phong bì ('db:<account_id>' cho tài
// khoản Telegram — trí nhớ bền trong DB); thiếu thì rơi về username (cũ).
app.post('/npc/memory', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const body = req.body || {};
  const userKey = typeof body.userKey === 'string' ? body.userKey.trim() : '';
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const note = typeof body.note === 'string' ? body.note : '';
  const key = userKey || username;
  if (!key || !note.trim()) return res.status(400).json({ ok: false, error: 'Thiếu username hoặc note' });
  try {
    res.json({ ok: await npcMay.addMemoryNote(key, note) });
  } catch (e) {
    console.error('[npc/memory] lỗi:', e.message);
    res.status(500).json({ ok: false, error: 'Ghi trí nhớ thất bại' });
  }
});

// Đặt tên hiển thị cho tài khoản DB — BẤT BIẾN: chỉ khi tên đang trống;
// đã có tên / trùng tên / sai quy tắc -> lỗi rõ ràng, không đường nào sửa.
app.post('/set-display-name', async (req, res) => {
  const acc = accounts.auth(tokenFrom(req));
  if (!acc) return res.status(401).json({ error: 'Chưa đăng nhập' });
  if (!acc.isDb) return res.status(403).json({ error: 'Tài khoản này đã có tên hiển thị cố định' });
  const name = req.body && typeof req.body.name === 'string' ? req.body.name : '';
  try {
    const updated = await dbAccounts.setDisplayName(acc.accountId, name);
    accounts.updateDbSession(tokenFrom(req), { displayName: updated.display_name });
    return res.json({ ok: true, displayName: updated.display_name });
  } catch (e) {
    if (e.code === 'INVALID_NAME') return res.status(400).json({ error: e.message });
    if (e.code === 'BAD_NAME') return res.status(400).json({ error: e.message });
    if (e.code === 'UNIQUE_NAME') return res.status(409).json({ error: 'Tên hiển thị này đã có người dùng, chọn tên khác' });
    if (e.code === 'ALREADY_SET') return res.status(409).json({ error: 'Tài khoản đã có tên hiển thị và không đổi được' });
    console.error('[set-display-name] lỗi:', e.message);
    return res.status(500).json({ error: 'Đặt tên thất bại, thử lại sau' });
  }
});

// --- Quản trị tài khoản DB (chỉ admin): xem danh sách + xóa/reset ---
// GET: metadata tài khoản DB (TUYỆT ĐỐI không kèm password_hash) để Muse/
// Diego đối chiếu. DELETE /admin/db-accounts/:id: xóa tài khoản VÀ toàn bộ
// dữ liệu gắn theo (sổ paper, lệnh/vị thế, sự kiện) — dùng khi cần cho
// người dùng đăng ký lại từ đầu qua bot. Tài khoản cứng (admin/test) không
// nằm trong DB nên không xóa qua đường này được.
app.get('/admin/db-accounts', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    const rows = await db.listAccounts();
    res.json(rows.map((a) => ({
      id: a.id, tg_id: a.tg_id, tg_username: a.tg_username,
      login_username: a.login_username, display_name: a.display_name,
      created_at: a.created_at,
    })));
  } catch (e) {
    console.error('[admin] list db-accounts lỗi:', e.message);
    res.status(500).json({ error: 'Đọc danh sách thất bại' });
  }
});

app.delete('/admin/db-accounts/:id', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID tài khoản không hợp lệ' });
  }
  try {
    const ok = await db.deleteAccount(id);
    if (!ok) return res.status(404).json({ error: 'Không thấy tài khoản DB này' });
    res.json({ ok: true, deletedId: id });
  } catch (e) {
    console.error('[admin] delete db-account lỗi:', e.message);
    res.status(500).json({ error: 'Xóa tài khoản thất bại' });
  }
});

// --- Đo hiệu năng (chỉ admin): bộ nhớ tiến trình, độ trễ event loop,
// số phòng/người online, kích thước các store chính. Chỉ đọc tại chỗ,
// không ghi log ra file. ---
perfStats.startMonitor();
app.get('/admin/perf', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const mem = process.memoryUsage();
  const mb = (n) => Math.round((n / 1048576) * 100) / 100;
  const snap = perfStats.roomsSnapshot();
  const stores = { ...snap.stores };
  try {
    stores.chatMessages = (await db.listChatMessages(200)).length;
    stores.dbAccounts = (await db.listAccounts()).length;
  } catch { /* DB lỗi -> bỏ 2 số này, phần còn lại vẫn trả */ }
  res.json({
    rssMB: mb(mem.rss),
    heapUsedMB: mb(mem.heapUsed),
    heapTotalMB: mb(mem.heapTotal),
    uptimeSec: Math.round(process.uptime()),
    eventLoopLag: perfStats.eventLoopLag(),
    rooms: snap.rooms,
    clientsOnline: snap.clients,
    playersOnline: snap.players,
    loginSessions: accounts.sessionCount(),
    stores,
  });
});

// Bot Telegram cấp tài khoản: chỉ dựng webhook khi đủ env (token + DB).
let tgBot = null;
if (telegramBot.botEnabled()) {
  tgBot = telegramBot.createTelegramBot({
    db, dbAccounts,
    token: process.env.TELEGRAM_BOT_TOKEN,
    apiBase: process.env.TELEGRAM_API_BASE,
    publicBaseUrl: process.env.PUBLIC_BASE_URL,
  });
  app.post('/telegram/webhook', (req, res) => tgBot.webhookHandler(req, res));
} else {
  console.log('[telegram] bot chưa kích hoạt (thiếu TELEGRAM_BOT_TOKEN hoặc DATABASE_URL)');
}

// Bot game Telegram MỚI (thắp hương — Diego chốt 14/12/2026): webhook
// RIÊNG, token riêng TELEGRAM_GAME_BOT_TOKEN; không đụng bot đăng ký
// (@Dangki_tradinghall_bot) hay bot cảnh báo/long-poll @Muse_xau_btc_bot.
let gameBotInst = null;
if (gameBot.gameBotEnabled()) {
  gameBotInst = gameBot.createGameBot({
    db, dbAccounts, paperLedger,
    token: process.env.TELEGRAM_GAME_BOT_TOKEN,
    apiBase: process.env.TELEGRAM_GAME_API_BASE,
    publicBaseUrl: process.env.PUBLIC_BASE_URL,
  });
  app.post('/telegram/game/webhook', (req, res) => gameBotInst.webhookHandler(req, res));
} else {
  console.log('[telegram-game] bot game chưa kích hoạt (thiếu TELEGRAM_GAME_BOT_TOKEN)');
}

const httpServer = http.createServer(app);
const gameServer = new Server({ server: httpServer });
gameServer.define('hall', HallRoom);

httpServer.listen(PORT, async () => {
  console.log(`[server] Hội trường chạy tại http://localhost:${PORT} (web + websocket cùng cổng)`);
  await initDb();
  if (tgBot) {
    try { await tgBot.start(); } catch (e) { console.error('[telegram] setWebhook lỗi:', e.message); }
  }
  if (gameBotInst) {
    try { await gameBotInst.start(); } catch (e) { console.error('[telegram-game] setWebhook lỗi:', e.message); }
  }
});
