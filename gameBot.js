// Bot game Telegram MỚI — KHẤN + THẮP HƯƠNG (ẢNH) + XIN QUẺ (Diego chốt
// 14/12/2026; /khan + ảnh thắp hương chốt 19/12/2026). Bot RIÊNG, webhook RIÊNG (POST /telegram/game/webhook),
// KHÔNG dùng chung bot cảnh báo @Muse_xau_btc_bot và KHÔNG đụng đường
// long-poll/rep phân tích của bot đó.
//
// Chỉ SỐNG khi có TELEGRAM_GAME_BOT_TOKEN (+ DATABASE_URL hoặc
// HALL_TEST_TG=1 cho test). Thiếu -> module nằm im, server chạy bình
// thường (xem gameBotEnabled + index.js).
//
// KHẤN (/khan, COOLDOWN 10 PHÚT) + THẮP HƯƠNG (/thaphuong, ẢNH NGẪU
// NHIÊN, COOLDOWN 30 PHÚT) + XIN QUẺ (1 LẦN/NGÀY, chỉ trong khung
// 00:00–19:30 giờ VN — Diego chốt 19/12/2026), theo từng user, ĐỘC
// LẬP nhau — khấn rồi vẫn thắp hương/rút quẻ được và ngược lại;
// /khan nhận vai khấn chữ của /thaphuong cũ, /thaphuong chuyển sang
// trả ảnh (Diego chốt 19/12/2026):
//  - PHẠM VI CHAT DUY NHẤT (Diego chốt 14/12/2026, thay hướng "mọi
//    nơi" trước đó): lệnh game CHỈ thực thi trong chat
//    -1002199771359 (nhóm của Diego). Chat khác (kể cả DM và group
//    "test bot" -1005652834444) -> chỉ trả 1 dòng hướng về nhóm,
//    KHÔNG tạo tài khoản, KHÔNG ghi log. Menu "/" cũng chỉ đăng ký
//    theo scope chat đó (setMyCommands scope chat).
//  - Kích hoạt: (a) lệnh /khan | /thaphuong | /xinque (kèm @tênbot)
//    trong nhóm hoặc DM; (b) tin nhắn bắt đầu bằng @tênbot rồi tới chữ
//    "khan" | "thaphuong" | "xinque"; (c) trong DM, tin chỉ có chữ
//    "khan" | "thaphuong" | "xinque". Không phân biệt hoa/thường. Tin từ tài
//    khoản bot khác và tin không khớp mẫu bị bỏ qua im lặng.
//    /start và /help KHÔNG còn là lệnh — bị bỏ qua im lặng như tin
//    thường (Diego chốt 14/12/2026).
//  - Tự tạo tài khoản THẦM LẶNG (thay đăng ký cũ): gặp tg_id chưa có
//    thì tạo ngay — login 'tg<id>', tên hiển thị lấy từ tên Telegram
//    qua bộ lọc tên nhẹ (bị chặn thì rơi về 'khach<id>' như luồng bot
//    đăng ký), password_hash là hash ngẫu nhiên không dùng được (mẫu
//    dòng bóng của admin). Tài khoản đã tồn tại giữ nguyên.
//  - Luật cooldown (mỗi tính năng sổ RIÊNG, theo từng user): khấn
//    (/khan) tra incense_logs (dùng CHUNG bảng với sảnh để streak
//    thống nhất); thắp hương ảnh (/thaphuong) tra incense_photo_logs
//    RIÊNG (không lẫn incense_logs, không động streak); rút quẻ tra
//    fortune_logs. Khấn: lần dùng gần nhất trong vòng 10 phút ->
//    trả 1 dòng "đợi Ta hiểu xem con đang xin cái gì đã, rồi hẵng
//    khấn tiếp, quay lại sau X phút nhé." (Diego chốt 19/12/2026,
//    nguyên văn); hết 10 phút -> dùng lại được, KHÔNG còn giới hạn
//    1 lần/ngày hay reset 00:00 VN. Thắp hương ảnh: lần dùng gần
//    nhất trong vòng 30 phút -> trả 1 dòng "Khói nghi ngút lắm rồi
//    cho ta thở với, Xp nữa thắp nhang lại nhé." (câu cũ, tối đa
//    30p); hết 30 phút -> xem ảnh tiếp được. Xin quẻ: 1 lần/ngày
//    theo ngày lịch VN, và CHỈ rút được trong khung 00:00–19:30 giờ
//    VN — sau 19:30 thì bot chỉ trả 1 dòng "giờ xin quẻ gì nữa để
//    mai luôn đi con", KHÔNG rút, KHÔNG ghi log; lần 2 trong ngày
//    cũng trả đúng 1 dòng đó. Log ghi TRƯỚC khi gửi nên lần dùng gần
//    nhất sống qua restart (log nằm trong Neon DB). Roll NGAY lúc đó
//    theo TỈ LỆ CỐ ĐỊNH 10% hiếm / 90% thường (không dùng đường cong
//    PnL — đường cong chỉ còn trong SẢNH 3D), KHÔNG dùng cơ chế
//    pending-roll của sảnh. Ảnh thắp hương bốc ngẫu nhiên trong 30
//    ảnh assets/incense (đã resize 1280px/JPEG q82).
//  - Tin trả lời (reply vào tin kích hoạt, parse_mode HTML — CHỨNG
//    THỰC nội dung): mention link tg://user?id=<id> + nội dung LUÔN
//    lấy từ danh sách server (PRAYER_* / FORTUNE_* nguyên văn), không
//    bao giờ lấy từ nội dung người dùng gõ. Khấn thường:
//    `<mention> đã khấn: "xxx"`; khấn hiếm: cùng dòng mở đầu, câu
//    khấn in đậm <b> trong khối <blockquote> + dòng "🔥 Lời khấn
//    hiếm". Thắp hương: CHỈ 1 ảnh ngẫu nhiên, không caption, reply
//    vào tin kích hoạt. Quẻ thường: `<mention> quẻ của con hôm nay:
//    "Tên quẻ" — lời giải`; quẻ Cát: cùng dòng mở đầu, quẻ in đậm
//    <b> trong khối <blockquote> + dòng "🍀 Quẻ Cát".
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { hashPassword } = require('./accounts');
const nameFilter = require('./nameFilter');
const { PRAYER_COMMON, PRAYER_RARE } = require('./prayerMath');
const { drawFortune, FORTUNE_RARE_RATE } = require('./fortuneMath');
const { escHtml } = require('./telegramBot');

// Cooldown mỗi lệnh, theo từng user: khấn (/khan) 10 phút, thắp hương
// ảnh (/thaphuong) 30 phút (Diego chốt 19/12/2026 — /khan nhận vai
// khấn chữ của /thaphuong cũ, /thaphuong chuyển sang trả ảnh ngẫu
// nhiên); xin quẻ 1 LẦN/NGÀY theo ngày lịch VN, chỉ rút trong khung
// 00:00–19:30 giờ VN (Diego chốt 19/12/2026). Lần dùng gần nhất lấy
// từ chính log DB (incense_logs / incense_photo_logs / fortune_logs)
// nên sống qua restart.
const BOT_KHAN_COOLDOWN_MS = 10 * 60 * 1000;
const BOT_THAPHUONG_COOLDOWN_MS = 30 * 60 * 1000;
// Số phút còn lại, làm tròn LÊN, không bao giờ 0, tối đa maxMin
// (mặc định 10 — phòng log ghi giờ tương lai do lệch đồng hồ).
function fmtCooldownMinutes(remainingMs, maxMin = 10) {
  return Math.max(1, Math.min(maxMin, Math.ceil(remainingMs / 60000)));
}
// Số phút trong ngày theo giờ VN (VN = UTC+7 cố định, không DST —
// cùng cách tính ranh giới ngày với welfare.js). Khung xin quẻ:
// 00:00–19:30 VN, tức dưới 19*60+30 phút trong ngày.
const VN_OFFSET_MS = 7 * 3600 * 1000;
const DAY_MS = 24 * 3600 * 1000;
function minutesOfDayVN(tsMs) {
  const intoDay = (((tsMs + VN_OFFSET_MS) % DAY_MS) + DAY_MS) % DAY_MS;
  return Math.floor(intoDay / 60000);
}
// Số ngày lịch VN chứa mốc ms — hai mốc cùng ngày VN thì bằng nhau;
// ranh giới ngày là 00:00 VN (cùng cách tính với dayKeyVN ở welfare.js).
function vnDayKey(tsMs) {
  return Math.floor((tsMs + VN_OFFSET_MS) / DAY_MS);
}
const XINQUE_END_MINUTES_VN = 19 * 60 + 30;
function isXinqueHours(tsMs) {
  return minutesOfDayVN(tsMs) < XINQUE_END_MINUTES_VN;
}
// Sau 19:30 VN, và mọi lần xin quẻ sau lần đầu trong ngày: chỉ nhận
// đúng 1 dòng này (Diego chốt 18/12/2026, nguyên văn; 19/12/2026 chốt
// dùng chung cho cả lần 2 trong ngày, không câu riêng), không rút,
// không ghi log.
const XINQUE_AFTER_HOURS_TEXT = 'giờ xin quẻ gì nữa để mai luôn đi con';
// Đang cooldown thắp hương -> 1 dòng ngắn giọng đùa (Diego chốt
// 18/12/2026): khói nghi ngút, xin cho "ta" thở, báo số phút còn lại
// (dạng "10p", làm tròn lên, không bao giờ 0). Vẫn là reply vào tin
// kích hoạt như trước, không in lại nội dung, không trừ thêm lượt.
function cooldownThaphuongText(remainingMs) {
  return `Khói nghi ngút lắm rồi cho ta thở với, ${fmtCooldownMinutes(remainingMs, 30)}p nữa thắp nhang lại nhé.`;
}
// Đang cooldown khấn (/khan) -> 1 dòng giọng Thần Tài (Diego chốt
// 19/12/2026, nguyên văn): "đợi Ta hiểu..." + số phút còn lại
// (dạng "10 phút", làm tròn lên, không bao giờ 0).
function cooldownKhanText(remainingMs) {
  return `đợi Ta hiểu xem con đang xin cái gì đã, rồi hẵng khấn tiếp, quay lại sau ${fmtCooldownMinutes(remainingMs)} phút nhé.`;
}
// Lần dùng gần nhất (ms) của tài khoản trong log, 0 nếu chưa từng dùng.
function lastUsedTs(logs, accountId) {
  let last = 0;
  for (const l of logs) {
    if (Number(l.account_id) === accountId) {
      const ts = Number(l.ts) || 0;
      if (ts > last) last = ts;
    }
  }
  return last;
}
// Tài khoản đã rút quẻ trong ngày VN chứa nowMs chưa (dựa trên log
// gần nhất — log cũ từ thời cooldown 24 giờ vẫn tính đúng vì chỉ so
// ngày lịch VN).
function drewXinqueToday(logs, accountId, nowMs) {
  const last = lastUsedTs(logs, accountId);
  return last > 0 && vnDayKey(last) === vnDayKey(nowMs);
}
// Chat DUY NHẤT được thực thi lệnh game (Diego chốt 14/12/2026).
const GAME_CHAT_ID = -1002199771359;
// Dòng hướng về nhóm khi lệnh tới từ chat khác (không kèm link, không kèm id).
const REDIRECT_TEXT = 'Lệnh này chỉ dùng trong nhóm của Thần Tài thôi nhé.';

// Tỉ lệ hiếm CỐ ĐỊNH cho BOT (Diego chốt 14/12/2026): 10% / 90%.
// Hai lượt rút: cổng 10% trước, trúng mới chọn đều trong kho hiếm.
const BOT_RARE_RATE = FORTUNE_RARE_RATE; // 0.10 — một hằng số chung cho cả hai tính năng bot
function rollBotPrayer(rng) {
  const rand = typeof rng === 'function' ? rng : Math.random;
  if (rand() < BOT_RARE_RATE) {
    return { prayer: PRAYER_RARE[Math.floor(rand() * PRAYER_RARE.length)], rare: true };
  }
  return { prayer: PRAYER_COMMON[Math.floor(rand() * PRAYER_COMMON.length)], rare: false };
}

// Menu lệnh gõ "/" của bot (Diego chốt 14/12/2026): đăng ký qua
// setMyCommands cùng lúc với setWebhook lúc boot. Mô tả tiếng Việt,
// ngắn gọn. Chỉ còn /khan + /thaphuong + /xinque — /start và /help đã bỏ
// hẳn (Diego chốt 14/12/2026), bot không trả lời hai lệnh này nữa.
const BOT_COMMANDS = [
  { command: 'khan', description: 'Khấn một lời cầu (mỗi 10 phút)' },
  { command: 'thaphuong', description: 'Thắp hương, xem ảnh nhang khói (mỗi 30 phút)' },
  { command: 'xinque', description: 'Rút một quẻ Kinh Dịch (mỗi ngày 1 quẻ, trước 19h30)' },
];

// Nhận diện lệnh bot game (/khan | /thaphuong | /xinque) — hàm thuần để test
// offline. botUsername: tên bot đã biết (qua getMe lúc start); null ->
// dạng mention @tênbot không khớp (an toàn: không trả lời nhầm tin
// nhắc bot khác), hai dạng còn lại vẫn chạy.
function isBotCommandTrigger(text, chatType, botUsername, command) {
  if (typeof text !== 'string') return false;
  const t = text.trim();
  if (!t) return false;
  const first = t.split(/\s+/)[0];
  if (first.startsWith('/')) {
    return first.split('@')[0].toLowerCase() === `/${command}`;
  }
  const m = /^@([A-Za-z0-9_]{5,})\s+(\S+)/i.exec(t);
  if (m) {
    const word = m[2].toLowerCase().replace(/[,.!?;:]+$/, '');
    return !!botUsername && m[1].toLowerCase() === String(botUsername).toLowerCase()
      && word === command;
  }
  // DM, tin chỉ có đúng tên lệnh.
  return chatType === 'private' && t.toLowerCase() === command;
}
function isKhanTrigger(text, chatType, botUsername) {
  return isBotCommandTrigger(text, chatType, botUsername, 'khan');
}
function isThaphuongTrigger(text, chatType, botUsername) {
  return isBotCommandTrigger(text, chatType, botUsername, 'thaphuong');
}
function isXinqueTrigger(text, chatType, botUsername) {
  return isBotCommandTrigger(text, chatType, botUsername, 'xinque');
}

// Tên hiển thị lấy từ Telegram: cho phép tên 2 ký tự (tên Việt 2 chữ
// như 'An' rất thường gặp) — khác quy tắc 3–20 của màn chọn tên trên
// web (tên tự đặt). Còn lại giữ nguyên: chỉ chữ/số/khoảng trắng.
function cleanGameDisplayName(raw) {
  if (typeof raw !== 'string') return null;
  const name = raw.trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 20) return null;
  if (!/^[\p{L}\p{N} ]+$/u.test(name)) return null;
  return name;
}

function createGameBot({ db, dbAccounts, paperLedger, token, apiBase, publicBaseUrl, botUsername, nowFn, rng, sleepFn, incenseDir }) {
  const api = (apiBase || 'https://api.telegram.org').replace(/\/+$/, '');
  const base = (publicBaseUrl || 'https://trading-hall.onrender.com').replace(/\/+$/, '');
  const now = typeof nowFn === 'function' ? nowFn : () => Date.now();
  const rand = typeof rng === 'function' ? rng : Math.random;
  const sleep = typeof sleepFn === 'function' ? sleepFn : (ms) => new Promise((r) => setTimeout(r, ms));
  let secret = null;
  let username = botUsername || null;
  // Ảnh nhang khói cho /thaphuong: đọc 1 lần lúc tạo bot từ thư mục
  // assets/incense trong repo (30 ảnh đã resize sẵn 1280px/JPEG q82 —
  // Diego chốt 19/12/2026). incenseDir cho phép test trỏ sang thư
  // mục khác (kể cả thư mục rỗng để kiểm tra fallback).
  const incensePhotos = (() => {
    try {
      const dir = incenseDir || path.join(__dirname, 'assets', 'incense');
      return fs.readdirSync(dir)
        .filter((f) => /\.jpe?g$/i.test(f))
        .sort()
        .map((f) => ({ name: f, path: path.join(dir, f) }));
    } catch { return []; }
  })();

  async function tgCall(method, payload) {
    const res = await fetch(`${api}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      const err = new Error(`Telegram ${method} lỗi: ${data.description || res.status}`);
      if (data && data.parameters && typeof data.parameters.retry_after === 'number') {
        err.retryAfterSec = data.parameters.retry_after;
      }
      throw err;
    }
    return data.result;
  }

  function sendMessage(chatId, text, opts = {}) {
    const payload = { chat_id: chatId, text };
    if (opts.html) payload.parse_mode = 'HTML';
    if (opts.replyTo) payload.reply_to_message_id = opts.replyTo;
    return tgCall('sendMessage', payload);
  }

  // Gửi ảnh qua Telegram sendPhoto (multipart — tgCall JSON không gửi
  // được file). Dùng FormData/Blob có sẵn từ Node 18+.
  async function sendPhoto(chatId, filePath, opts = {}) {
    const form = new FormData();
    form.append('chat_id', String(chatId));
    const buf = await fs.promises.readFile(filePath);
    form.append('photo', new Blob([buf], { type: 'image/jpeg' }), path.basename(filePath));
    if (opts.replyTo) form.append('reply_to_message_id', String(opts.replyTo));
    const res = await fetch(`${api}/bot${token}/sendPhoto`, { method: 'POST', body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      throw new Error(`Telegram sendPhoto lỗi: ${data.description || res.status}`);
    }
    return data.result;
  }

  async function getOrCreateSecret() {
    if (secret) return secret;
    secret = await db.getSetting('telegram_game_webhook_secret');
    if (!secret) {
      secret = crypto.randomBytes(24).toString('hex');
      await db.setSetting('telegram_game_webhook_secret', secret);
    }
    return secret;
  }

  // Boot: lấy tên bot (để khớp dạng mention) + đăng ký webhook riêng
  // + đăng ký menu lệnh gõ "/". setWebhook dính 429 (Telegram giới hạn
  // gọi API lúc deploy) thì thử lại tối đa 5 lần, tôn trọng số giây
  // "retry after" Telegram trả về; hết 5 lần vẫn lỗi thì log rồi đi
  // tiếp, KHÔNG throw — setMyCommands phía sau luôn chạy độc lập.
  const WEBHOOK_MAX_ATTEMPTS = 5;

  // Trả số ms nên chờ trước lần thử lại khi dính 429, null nếu lỗi
  // không phải 429. Ưu tiên parameters.retry_after Telegram trả trong
  // body, sau đó parse "retry after N" trong message lỗi, cuối cùng
  // mặc định 2 giây khi biết là 429 mà không rõ số giây.
  function parseRetryAfterMs(err) {
    if (!err) return null;
    if (typeof err.retryAfterSec === 'number' && err.retryAfterSec >= 0) {
      return err.retryAfterSec * 1000;
    }
    const m = /retry after (\d+)/i.exec(err.message || '');
    if (m) return Number(m[1]) * 1000;
    if (/429|too many requests/i.test(err.message || '')) return 2000;
    return null;
  }

  async function setWebhookWithRetry(secretToken) {
    const payload = {
      url: `${base}/telegram/game/webhook`,
      secret_token: secretToken,
      allowed_updates: ['message'],
    };
    for (let attempt = 1; attempt <= WEBHOOK_MAX_ATTEMPTS; attempt++) {
      try {
        await tgCall('setWebhook', payload);
        console.log('[telegram-game] bot game đã đăng ký webhook về', `${base}/telegram/game/webhook`);
        return true;
      } catch (e) {
        const waitMs = parseRetryAfterMs(e);
        if (waitMs === null) {
          console.error('[telegram-game] setWebhook lỗi (không phải 429, không thử lại):', e.message);
          return false;
        }
        if (attempt >= WEBHOOK_MAX_ATTEMPTS) {
          console.error(`[telegram-game] setWebhook lỗi: dính 429 cả ${WEBHOOK_MAX_ATTEMPTS} lần thử, bỏ qua — menu lệnh vẫn đăng ký tiếp:`, e.message);
          return false;
        }
        console.error(`[telegram-game] setWebhook dính 429 (lần ${attempt}/${WEBHOOK_MAX_ATTEMPTS}), thử lại sau ${waitMs}ms:`, e.message);
        await sleep(waitMs);
      }
    }
    return false;
  }

  async function start() {
    try {
      const me = await tgCall('getMe');
      if (me && me.username) username = me.username;
    } catch (e) {
      console.error('[telegram-game] getMe lỗi (mention vẫn tắt):', e.message);
    }
    try {
      const s = await getOrCreateSecret();
      await setWebhookWithRetry(s);
    } catch (e) {
      console.error('[telegram-game] setWebhook lỗi (không chặn boot, menu lệnh vẫn đăng ký tiếp):', e.message);
    }
    try {
      await tgCall('setMyCommands', {
        commands: BOT_COMMANDS,
        scope: { type: 'chat', chat_id: GAME_CHAT_ID },
      });
      console.log('[telegram-game] đã đăng ký menu lệnh (scope chat -1002199771359): /thaphuong, /xinque');
    } catch (e) {
      console.error('[telegram-game] setMyCommands lỗi (bot vẫn nhận lệnh gõ tay):', e.message);
    }
  }

  // ---- Tự tạo tài khoản thầm lặng ----
  async function ensureAccount(from) {
    let acc = await db.getAccountByTgId(from.id);
    if (acc) return { account: acc, created: false };
    let login = `tg${from.id}`;
    if (await db.getAccountByUsername(login)) {
      let found = null;
      for (let i = 2; i < 100; i++) {
        const cand = `${login}_${i}`;
        if (!(await db.getAccountByUsername(cand))) { found = cand; break; }
      }
      login = found || `${login}_${Date.now() % 100000}`;
    }
    const passwordHash = hashPassword(crypto.randomBytes(32).toString('hex'));
    try {
      acc = await db.createAccount({
        tgId: from.id, tgUsername: from.username || null,
        loginUsername: login, passwordHash,
      });
    } catch (e) {
      // Hai update gần như đồng thời: người thua cuộc đua nhận tài khoản cũ.
      if (e && e.code === 'UNIQUE_TG') {
        acc = await db.getAccountByTgId(from.id);
        if (acc) return { account: acc, created: false };
      }
      throw e;
    }
    // Tên hiển thị từ tên Telegram: tên đầy đủ -> tên + 4 số cuối tg_id
    // -> 'khach<tg_id>'; mỗi ứng viên qua đúng quy tắc sạch + bộ lọc
    // tên nhẹ; ứng viên nào cũng rớt thì để NULL (web hỏi sau).
    const full = `${from.first_name || ''} ${from.last_name || ''}`.trim().replace(/\s+/g, ' ');
    const candidates = [];
    if (full) candidates.push(full);
    if (full) candidates.push(`${full} ${String(from.id).slice(-4)}`);
    candidates.push(`khach${from.id}`);
    for (const cand of candidates) {
      const clean = cleanGameDisplayName(cand);
      if (!clean) continue;
      if (!nameFilter.checkName(clean).ok) continue;
      try {
        acc = await db.setDisplayName(acc.id, clean, clean.normalize('NFC').toLowerCase());
        break;
      } catch (e) { /* trùng tên hiển thị -> thử ứng viên sau */ }
    }
    return { account: acc, created: true };
  }

  // ---- Khấn (/khan): cooldown 10 phút mỗi user, roll ngay (tỉ lệ CỐ
  // ĐỊNH 10%), ghi log incense_logs, trả nội dung — đúng vai khấn chữ
  // của /thaphuong cũ (Diego chốt 19/12/2026) ----
  async function handleKhan(from, chat, messageId) {
    const nowMs = now();
    const { account } = await ensureAccount(from);
    const logs = await db.listIncenseLogs();
    const remainingMs = BOT_KHAN_COOLDOWN_MS - (nowMs - lastUsedTs(logs, account.id));
    if (remainingMs > 0) {
      await sendMessage(chat.id, cooldownKhanText(remainingMs), { replyTo: messageId });
      return { handled: true, already: true, rare: false, accountId: account.id };
    }
    const { prayer, rare } = rollBotPrayer(rand);
    // Ghi điểm danh TRƯỚC khi gửi (log là nguồn sự thật của luật cooldown 10 phút).
    await db.addIncenseLog(account.id, nowMs);
    const displayName = account.display_name || from.first_name || 'bạn';
    const mention = `<a href="tg://user?id=${from.id}">${escHtml(displayName)}</a>`;
    const reply = rare
      ? `${mention} đã khấn:\n<blockquote><b>${escHtml(prayer)}</b></blockquote>\n🔥 Lời khấn hiếm`
      : `${mention} đã khấn: "${escHtml(prayer)}"`;
    await sendMessage(chat.id, reply, { html: true, replyTo: messageId });
    return { handled: true, already: false, rare, prayer, accountId: account.id };
  }

  // ---- Thắp hương (/thaphuong): trả 1 ảnh nhang khói ngẫu nhiên,
  // CHỈ ảnh, không caption (Diego chốt 19/12/2026). Cooldown 30 phút
  // mỗi user, sổ RIÊNG incense_photo_logs (không lẫn incense_logs
  // của /khan, không động streak điểm danh). Trong cooldown trả câu
  // "Khói nghi ngút..." cũ (tối đa 30p). Hết ảnh trong thư mục thì
  // trả 1 dòng text, không ghi log ----
  async function handleThaphuong(from, chat, messageId) {
    const nowMs = now();
    const { account } = await ensureAccount(from);
    const logs = await db.listIncensePhotoLogs();
    const remainingMs = BOT_THAPHUONG_COOLDOWN_MS - (nowMs - lastUsedTs(logs, account.id));
    if (remainingMs > 0) {
      await sendMessage(chat.id, cooldownThaphuongText(remainingMs), { replyTo: messageId });
      return { handled: true, already: true, accountId: account.id };
    }
    if (incensePhotos.length === 0) {
      await sendMessage(chat.id, 'Ảnh nhang khói đang chuẩn bị, con quay lại sau nhé.', { replyTo: messageId });
      return { handled: true, already: false, noPhoto: true, accountId: account.id };
    }
    const photo = incensePhotos[Math.floor(rand() * incensePhotos.length)];
    // Ghi log TRƯỚC khi gửi (log là nguồn sự thật của luật cooldown 30 phút).
    await db.addIncensePhotoLog(account.id, nowMs);
    await sendPhoto(chat.id, photo.path, { replyTo: messageId });
    return { handled: true, already: false, photo: photo.name, accountId: account.id };
  }

  // ---- Xin quẻ: 1 LẦN/NGÀY mỗi user theo ngày lịch VN, ĐỘC LẬP với
  // thắp hương (sổ fortune_logs riêng), chỉ rút trong khung
  // 00:00–19:30 giờ VN (Diego chốt 19/12/2026, thay cooldown 24 giờ
  // rolling). Đã rút hôm nay, hoặc sau 19:30, đều chỉ trả 1 dòng
  // "để mai", không rút, không ghi log. Tra cứu account không tạo
  // mới để lượt xin sau 19:30 không tạo tài khoản (như cũ) ----
  async function handleXinque(from, chat, messageId) {
    const nowMs = now();
    const existing = await db.getAccountByTgId(from.id);
    const logs = await db.listFortuneLogs();
    const drewToday = existing ? drewXinqueToday(logs, existing.id, nowMs) : false;
    if (drewToday || !isXinqueHours(nowMs)) {
      await sendMessage(chat.id, XINQUE_AFTER_HOURS_TEXT, { replyTo: messageId });
      return { handled: true, already: true, drewToday, afterHours: !isXinqueHours(nowMs) };
    }
    const { account } = await ensureAccount(from);
    const fortune = drawFortune(rand);
    // Ghi log TRƯỚC khi gửi (log là nguồn sự thật của luật 1 lần/ngày).
    await db.addFortuneLog(account.id, nowMs);
    const displayName = account.display_name || from.first_name || 'bạn';
    const mention = `<a href="tg://user?id=${from.id}">${escHtml(displayName)}</a>`;
    const body = `"${escHtml(fortune.name)}" — ${escHtml(fortune.text)}`;
    const reply = fortune.tier === 'cat'
      ? `${mention} quẻ của con hôm nay:\n<blockquote><b>${body}</b></blockquote>\n🍀 Quẻ Cát`
      : `${mention} quẻ của con hôm nay: ${body}`;
    await sendMessage(chat.id, reply, { html: true, replyTo: messageId });
    return { handled: true, already: false, tier: fortune.tier, fortune, accountId: account.id };
  }

  async function handleMessage(msg) {
    const from = msg && msg.from;
    const chat = msg && msg.chat;
    if (!from || !from.id || from.is_bot) return { handled: false };
    const text = typeof msg.text === 'string' ? msg.text : '';
    const chatType = chat && chat.type;
    const isGameCmd = isKhanTrigger(text, chatType, username)
      || isThaphuongTrigger(text, chatType, username)
      || isXinqueTrigger(text, chatType, username);
    if (!isGameCmd) return { handled: false };
    if (!chat || typeof chat.id !== 'number') return { handled: false };
    // Phạm vi chat duy nhất: ngoài GAME_CHAT_ID thì KHÔNG thực thi,
    // KHÔNG tạo tài khoản, KHÔNG ghi log — chỉ trả 1 dòng hướng về nhóm.
    if (chat.id !== GAME_CHAT_ID) {
      await sendMessage(chat.id, REDIRECT_TEXT, { replyTo: msg.message_id });
      return { handled: true, redirected: true };
    }
    if (isKhanTrigger(text, chatType, username)) {
      return handleKhan(from, chat, msg.message_id);
    }
    if (isThaphuongTrigger(text, chatType, username)) {
      return handleThaphuong(from, chat, msg.message_id);
    }
    if (isXinqueTrigger(text, chatType, username)) {
      return handleXinque(from, chat, msg.message_id);
    }
    return { handled: false };
  }

  // Handler cho POST /telegram/game/webhook (express). Sai secret -> 403.
  async function webhookHandler(req, res) {
    try {
      const expected = await getOrCreateSecret();
      const got = req.headers['x-telegram-bot-api-secret-token'];
      if (got !== expected) return res.status(403).json({ ok: false });
      const update = req.body || {};
      if (update.message) await handleMessage(update.message);
      return res.json({ ok: true });
    } catch (e) {
      console.error('[telegram-game] webhook lỗi:', e.message);
      return res.status(500).json({ ok: false });
    }
  }

  return {
    start, webhookHandler, handleMessage, sendMessage,
    _getSecret: getOrCreateSecret,
    _botUsername: () => username,
    _ensureAccount: ensureAccount,
    _handleKhan: handleKhan,
    _handleThaphuong: handleThaphuong,
    _handleXinque: handleXinque,
  };
}

// Kích hoạt hay không do index.js quyết qua env (xem điều kiện ở đó).
function gameBotEnabled() {
  return !!process.env.TELEGRAM_GAME_BOT_TOKEN &&
    (!!process.env.DATABASE_URL || process.env.HALL_TEST_TG === '1');
}

module.exports = {
  createGameBot, gameBotEnabled, isKhanTrigger, isThaphuongTrigger, isXinqueTrigger,
  isBotCommandTrigger, rollBotPrayer,
  BOT_RARE_RATE, BOT_COMMANDS, BOT_KHAN_COOLDOWN_MS, BOT_THAPHUONG_COOLDOWN_MS,
  GAME_CHAT_ID, REDIRECT_TEXT, XINQUE_AFTER_HOURS_TEXT,
  cooldownThaphuongText, cooldownKhanText, fmtCooldownMinutes,
  isXinqueHours, minutesOfDayVN, vnDayKey, drewXinqueToday, cleanGameDisplayName,
};
