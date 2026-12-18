// Bot game Telegram MỚI — THẮP HƯƠNG + XIN QUẺ (Diego chốt
// 14/12/2026). Bot RIÊNG, webhook RIÊNG (POST /telegram/game/webhook),
// KHÔNG dùng chung bot cảnh báo @Muse_xau_btc_bot và KHÔNG đụng đường
// long-poll/rep phân tích của bot đó.
//
// Chỉ SỐNG khi có TELEGRAM_GAME_BOT_TOKEN (+ DATABASE_URL hoặc
// HALL_TEST_TG=1 cho test). Thiếu -> module nằm im, server chạy bình
// thường (xem gameBotEnabled + index.js).
//
// THẮP HƯƠNG (COOLDOWN 10 PHÚT) + XIN QUẺ (COOLDOWN 24 GIỜ, chỉ
// trong khung 00:00–19:30 giờ VN — Diego chốt 18/12/2026), theo từng
// user, ĐỘC LẬP nhau — khấn rồi vẫn rút quẻ được và ngược lại; KHÔNG
// còn giới hạn 1 lần/ngày cho thắp hương:
//  - PHẠM VI CHAT DUY NHẤT (Diego chốt 14/12/2026, thay hướng "mọi
//    nơi" trước đó): lệnh game CHỈ thực thi trong chat
//    -1002199771359 (nhóm của Diego). Chat khác (kể cả DM và group
//    "test bot" -1005652834444) -> chỉ trả 1 dòng hướng về nhóm,
//    KHÔNG tạo tài khoản, KHÔNG ghi log. Menu "/" cũng chỉ đăng ký
//    theo scope chat đó (setMyCommands scope chat).
//  - Kích hoạt: (a) lệnh /thaphuong | /xinque (kèm @tênbot) trong
//    nhóm hoặc DM; (b) tin nhắn bắt đầu bằng @tênbot rồi tới chữ
//    "thaphuong" | "xinque"; (c) trong DM, tin chỉ có chữ
//    "thaphuong" | "xinque". Không phân biệt hoa/thường. Tin từ tài
//    khoản bot khác và tin không khớp mẫu bị bỏ qua im lặng.
//    /start và /help KHÔNG còn là lệnh — bị bỏ qua im lặng như tin
//    thường (Diego chốt 14/12/2026).
//  - Tự tạo tài khoản THẦM LẶNG (thay đăng ký cũ): gặp tg_id chưa có
//    thì tạo ngay — login 'tg<id>', tên hiển thị lấy từ tên Telegram
//    qua bộ lọc tên nhẹ (bị chặn thì rơi về 'khach<id>' như luồng bot
//    đăng ký), password_hash là hash ngẫu nhiên không dùng được (mẫu
//    dòng bóng của admin). Tài khoản đã tồn tại giữ nguyên.
//  - Luật cooldown (mỗi tính năng sổ RIÊNG, theo từng user): khấn
//    tra incense_logs (dùng CHUNG bảng với sảnh để streak thống
//    nhất), rút quẻ tra fortune_logs. Thắp hương: lần dùng gần nhất
//    trong vòng 10 phút -> trả lời 1 dòng ngắn kèm số phút còn lại
//    (làm tròn lên, không bao giờ 0), KHÔNG in lại nội dung; hết
//    10 phút -> dùng lại được, KHÔNG còn giới hạn 1 lần/ngày hay
//    reset 00:00 VN (Diego chốt 15/12/2026). Xin quẻ: cooldown 24
//    GIỜ rolling tính từ lần rút gần nhất (Diego chốt 18/12/2026),
//    và CHỈ rút được trong khung 00:00–19:30 giờ VN — sau 19:30 thì
//    bot chỉ trả 1 dòng "giờ xin quẻ gì nữa để mai luôn đi con",
//    KHÔNG rút, KHÔNG ghi log. Đang cooldown (trong khung giờ) thì
//    trả 1 dòng ngắn kèm thời gian còn lại dạng giờ+phút. Log ghi
//    TRƯỚC khi gửi nên lần dùng gần nhất sống qua restart (log nằm
//    trong Neon DB). Roll NGAY lúc đó theo TỈ LỆ CỐ ĐỊNH 10% hiếm /
//    90% thường (không dùng đường cong PnL — đường cong chỉ còn
//    trong SẢNH 3D), KHÔNG dùng cơ chế pending-roll của sảnh.
//  - Tin trả lời (reply vào tin kích hoạt, parse_mode HTML — CHỨNG
//    THỰC nội dung): mention link tg://user?id=<id> + nội dung LUÔN
//    lấy từ danh sách server (PRAYER_* / FORTUNE_* nguyên văn), không
//    bao giờ lấy từ nội dung người dùng gõ. Khấn thường:
//    `<mention> đã khấn: "xxx"`; khấn hiếm: cùng dòng mở đầu, câu
//    khấn in đậm <b> trong khối <blockquote> + dòng "🔥 Lời khấn
//    hiếm". Quẻ thường: `<mention> quẻ của con hôm nay: "Tên quẻ" —
//    lời giải`; quẻ Cát: cùng dòng mở đầu, quẻ in đậm <b> trong khối
//    <blockquote> + dòng "🍀 Quẻ Cát".
const crypto = require('crypto');
const { hashPassword } = require('./accounts');
const nameFilter = require('./nameFilter');
const { PRAYER_COMMON, PRAYER_RARE } = require('./prayerMath');
const { drawFortune, FORTUNE_RARE_RATE } = require('./fortuneMath');
const { escHtml } = require('./telegramBot');

// Cooldown mỗi lệnh, theo từng user: thắp hương 10 phút (Diego chốt
// 15/12/2026, thay giới hạn 1 lần/ngày); xin quẻ 24 GIỜ rolling tính
// từ lần rút gần nhất, và chỉ rút trong khung 00:00–19:30 giờ VN
// (Diego chốt 18/12/2026). Lần dùng gần nhất lấy từ chính log DB
// (incense_logs / fortune_logs) nên sống qua restart.
// Số phút còn lại, làm tròn LÊN, không bao giờ 0, tối đa 10 (phòng
// log ghi giờ tương lai do lệch đồng hồ).
const BOT_COOLDOWN_MS = 10 * 60 * 1000;
const BOT_XINQUE_COOLDOWN_MS = 24 * 60 * 60 * 1000;
function fmtCooldownMinutes(remainingMs) {
  return Math.max(1, Math.min(10, Math.ceil(remainingMs / 60000)));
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
const XINQUE_END_MINUTES_VN = 19 * 60 + 30;
function isXinqueHours(tsMs) {
  return minutesOfDayVN(tsMs) < XINQUE_END_MINUTES_VN;
}
// Thời gian còn lại của cooldown xin quẻ, dạng "X giờ Y phút" (dưới
// 1 giờ chỉ "Y phút"); làm tròn LÊN theo phút, không bao giờ 0,
// tối đa 24 giờ.
function fmtCooldownXinque(remainingMs) {
  const totalMin = Math.max(1, Math.min(24 * 60, Math.ceil(remainingMs / 60000)));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} phút`;
  if (m === 0) return `${h} giờ`;
  return `${h} giờ ${m} phút`;
}
// Sau 19:30 VN: xin quẻ chỉ nhận đúng 1 dòng này (Diego chốt
// 18/12/2026, nguyên văn), không rút, không ghi log.
const XINQUE_AFTER_HOURS_TEXT = 'giờ xin quẻ gì nữa để mai luôn đi con';
// Đang cooldown thắp hương -> 1 dòng ngắn giọng đùa (Diego chốt
// 18/12/2026): khói nghi ngút, xin cho "ta" thở, báo số phút còn lại
// (dạng "10p", làm tròn lên, không bao giờ 0). Vẫn là reply vào tin
// kích hoạt như trước, không in lại nội dung, không trừ thêm lượt.
function cooldownThaphuongText(remainingMs) {
  return `Khói nghi ngút lắm rồi cho ta thở với, ${fmtCooldownMinutes(remainingMs)}p nữa thắp nhang lại nhé.`;
}
function cooldownXinqueText(remainingMs) {
  return `Bạn vừa rút quẻ rồi — còn ${fmtCooldownXinque(remainingMs)} nữa mới rút lại được nhé.`;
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
// ngắn gọn. Chỉ còn /thaphuong + /xinque — /start và /help đã bỏ
// hẳn (Diego chốt 14/12/2026), bot không trả lời hai lệnh này nữa.
const BOT_COMMANDS = [
  { command: 'thaphuong', description: 'Dâng hương nhận lời khấn (mỗi 10 phút)' },
  { command: 'xinque', description: 'Rút một quẻ Kinh Dịch (mỗi 24 giờ, trước 19h30)' },
];

// Nhận diện lệnh bot game (/thaphuong | /xinque) — hàm thuần để test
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

function createGameBot({ db, dbAccounts, paperLedger, token, apiBase, publicBaseUrl, botUsername, nowFn, rng, sleepFn }) {
  const api = (apiBase || 'https://api.telegram.org').replace(/\/+$/, '');
  const base = (publicBaseUrl || 'https://trading-hall.onrender.com').replace(/\/+$/, '');
  const now = typeof nowFn === 'function' ? nowFn : () => Date.now();
  const rand = typeof rng === 'function' ? rng : Math.random;
  const sleep = typeof sleepFn === 'function' ? sleepFn : (ms) => new Promise((r) => setTimeout(r, ms));
  let secret = null;
  let username = botUsername || null;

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

  // ---- Thắp hương: cooldown 10 phút mỗi user, roll ngay (tỉ lệ CỐ
  // ĐỊNH 10%), ghi log, trả nội dung ----
  async function handleThaphuong(from, chat, messageId) {
    const nowMs = now();
    const { account } = await ensureAccount(from);
    const logs = await db.listIncenseLogs();
    const remainingMs = BOT_COOLDOWN_MS - (nowMs - lastUsedTs(logs, account.id));
    if (remainingMs > 0) {
      await sendMessage(chat.id, cooldownThaphuongText(remainingMs), { replyTo: messageId });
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

  // ---- Xin quẻ: cooldown 24 GIỜ mỗi user, ĐỘC LẬP với thắp hương
  // (sổ fortune_logs riêng), chỉ trong khung 00:00–19:30 giờ VN;
  // sau 19:30 chỉ trả 1 dòng "để mai", không rút, không ghi log.
  // Trong khung giờ: roll ngay, ghi log, trả nội dung ----
  async function handleXinque(from, chat, messageId) {
    const nowMs = now();
    if (!isXinqueHours(nowMs)) {
      await sendMessage(chat.id, XINQUE_AFTER_HOURS_TEXT, { replyTo: messageId });
      return { handled: true, already: true, afterHours: true };
    }
    const { account } = await ensureAccount(from);
    const logs = await db.listFortuneLogs();
    const remainingMs = BOT_XINQUE_COOLDOWN_MS - (nowMs - lastUsedTs(logs, account.id));
    if (remainingMs > 0) {
      await sendMessage(chat.id, cooldownXinqueText(remainingMs), { replyTo: messageId });
      return { handled: true, already: true, tier: null, accountId: account.id };
    }
    const fortune = drawFortune(rand);
    // Ghi log TRƯỚC khi gửi (log là nguồn sự thật của luật cooldown 24 giờ).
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
    const isGameCmd = isThaphuongTrigger(text, chatType, username)
      || isXinqueTrigger(text, chatType, username);
    if (!isGameCmd) return { handled: false };
    if (!chat || typeof chat.id !== 'number') return { handled: false };
    // Phạm vi chat duy nhất: ngoài GAME_CHAT_ID thì KHÔNG thực thi,
    // KHÔNG tạo tài khoản, KHÔNG ghi log — chỉ trả 1 dòng hướng về nhóm.
    if (chat.id !== GAME_CHAT_ID) {
      await sendMessage(chat.id, REDIRECT_TEXT, { replyTo: msg.message_id });
      return { handled: true, redirected: true };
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
  createGameBot, gameBotEnabled, isThaphuongTrigger, isXinqueTrigger,
  isBotCommandTrigger, rollBotPrayer,
  BOT_RARE_RATE, BOT_COMMANDS, BOT_COOLDOWN_MS, BOT_XINQUE_COOLDOWN_MS,
  GAME_CHAT_ID, REDIRECT_TEXT, XINQUE_AFTER_HOURS_TEXT,
  cooldownThaphuongText, cooldownXinqueText, fmtCooldownMinutes,
  fmtCooldownXinque, isXinqueHours, minutesOfDayVN, cleanGameDisplayName,
};
