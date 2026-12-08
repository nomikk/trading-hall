// Bot Telegram cấp tài khoản sảnh (backlog Mục 5 — bot đi trước).
//
// Chỉ SỐNG khi có TELEGRAM_BOT_TOKEN + DATABASE_URL (hoặc HALL_TEST_TG=1 cho
// test với DB in-memory). Thiếu -> module nằm im, server chạy bình thường.
//
// Luồng: người dùng nhắn riêng cho bot -> /start cấp tên đăng nhập + mật khẩu
// (tài khoản lưu ở DB, mật khẩu chỉ nằm trong tin nhắn Telegram của chính họ);
// /resetpass cấp mật khẩu mới; /myinfo xem thông tin. Webhook xác thực bằng
// header x-telegram-bot-api-secret-token với secret server tự sinh, lưu ở
// bảng settings. Chỉ xử lý chat riêng (private), bỏ qua group/kênh.
const crypto = require('crypto');

const HALL_URL = 'https://trading-hall.onrender.com';

function createTelegramBot({ db, dbAccounts, token, apiBase, publicBaseUrl }) {
  const api = (apiBase || 'https://api.telegram.org').replace(/\/+$/, '');
  const base = (publicBaseUrl || HALL_URL).replace(/\/+$/, '');
  let secret = null;

  async function tgCall(method, payload) {
    const res = await fetch(`${api}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      throw new Error(`Telegram ${method} lỗi: ${data.description || res.status}`);
    }
    return data.result;
  }

  function sendMessage(chatId, text) {
    return tgCall('sendMessage', { chat_id: chatId, text });
  }

  async function getOrCreateSecret() {
    if (secret) return secret;
    secret = await db.getSetting('telegram_webhook_secret');
    if (!secret) {
      secret = crypto.randomBytes(24).toString('hex');
      await db.setSetting('telegram_webhook_secret', secret);
    }
    return secret;
  }

  // Boot: đăng ký webhook về chính service này kèm secret_token.
  async function start() {
    const s = await getOrCreateSecret();
    await tgCall('setWebhook', {
      url: `${base}/telegram/webhook`,
      secret_token: s,
      allowed_updates: ['message'],
    });
    console.log('[telegram] bot đã đăng ký webhook về', `${base}/telegram/webhook`);
  }

  async function handleMessage(msg) {
    const chat = msg && msg.chat;
    if (!chat || chat.type !== 'private') return; // chỉ chat riêng
    const from = msg.from || {};
    const tgId = from.id;
    if (!tgId) return;
    const text = typeof msg.text === 'string' ? msg.text.trim() : '';
    const cmd = text.split(/\s+/)[0].split('@')[0].toLowerCase();

    if (cmd === '/start') {
      const r = await dbAccounts.registerByTelegram(tgId, from.username || null);
      if (r.created) {
        await sendMessage(chat.id,
          '🎉 Tài khoản sảnh của bạn đã sẵn sàng!\n' +
          `Tên đăng nhập: ${r.account.login_username}\n` +
          `Mật khẩu: ${r.password}\n\n` +
          `Vào sảnh: ${HALL_URL}\n` +
          'Lần đầu đăng nhập web, bạn sẽ được chọn TÊN HIỂN THỊ — tên này không đổi được sau khi chốt, cân nhắc kỹ nhé.\n' +
          'Nên xóa tin nhắn này sau khi đã lưu mật khẩu.');
      } else {
        await sendMessage(chat.id,
          `Bạn đã có tài khoản rồi.\nTên đăng nhập: ${r.account.login_username}\n` +
          'Quên mật khẩu thì gõ /resetpass để nhận mật khẩu mới.');
      }
      return;
    }
    if (cmd === '/resetpass' || cmd === '/quenmatkhau') {
      const r = await dbAccounts.resetPasswordByTelegram(tgId);
      if (!r) {
        await sendMessage(chat.id, 'Bạn chưa có tài khoản. Gõ /start để đăng ký trước nhé.');
      } else {
        await sendMessage(chat.id,
          `🔑 Mật khẩu mới của bạn: ${r.password}\n` +
          'Mật khẩu cũ đã hết hiệu lực. Nên xóa tin nhắn này sau khi đã lưu.');
      }
      return;
    }
    if (cmd === '/myinfo') {
      const acc = await dbAccounts.getByTelegram(tgId);
      if (!acc) {
        await sendMessage(chat.id, 'Bạn chưa có tài khoản. Gõ /start để đăng ký.');
      } else {
        await sendMessage(chat.id,
          `Tên đăng nhập: ${acc.login_username}\n` +
          `Tên hiển thị: ${acc.display_name || 'chưa đặt (sẽ đặt ở lần đăng nhập web đầu tiên)'}`);
      }
      return;
    }
    await sendMessage(chat.id,
      'Bot cấp tài khoản Hội trường Trading.\n' +
      '/start — đăng ký tài khoản mới\n' +
      '/resetpass — cấp lại mật khẩu\n' +
      '/myinfo — xem thông tin tài khoản');
  }

  // Handler cho POST /telegram/webhook (express). Sai secret -> 403.
  async function webhookHandler(req, res) {
    try {
      const expected = await getOrCreateSecret();
      const got = req.headers['x-telegram-bot-api-secret-token'];
      if (got !== expected) return res.status(403).json({ ok: false });
      const update = req.body || {};
      if (update.message) await handleMessage(update.message);
      return res.json({ ok: true });
    } catch (e) {
      console.error('[telegram] webhook lỗi:', e.message);
      return res.status(500).json({ ok: false });
    }
  }

  return { start, webhookHandler, handleMessage, sendMessage, _getSecret: getOrCreateSecret };
}

// Kích hoạt hay không do index.js quyết qua env (xem điều kiện ở đó).
function botEnabled() {
  return !!process.env.TELEGRAM_BOT_TOKEN &&
    (!!process.env.DATABASE_URL || process.env.HALL_TEST_TG === '1');
}

module.exports = { createTelegramBot, botEnabled };
