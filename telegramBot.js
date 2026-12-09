// Bot Telegram cấp tài khoản sảnh (backlog Mục 5 + nâng cấp Diego 08/12/2026:
// người dùng TỰ CHỌN tên đăng nhập + mật khẩu qua hội thoại nhiều bước).
//
// Chỉ SỐNG khi có TELEGRAM_BOT_TOKEN + DATABASE_URL (hoặc HALL_TEST_TG=1 cho
// test với DB in-memory). Thiếu -> module nằm im, server chạy bình thường.
//
// Luồng hội thoại (máy trạng thái theo từng chat riêng, hết hạn sau 5 phút
// không phản hồi):
//  - /start khi CHƯA có tài khoản -> hỏi tên đăng nhập -> kiểm tra định
//    dạng [a-z0-9_]{5,32} + danh sách cấm + trùng -> hỏi mật khẩu (>= 6 ký
//    tự) -> hỏi nhập lại -> khớp thì tạo tài khoản (hash scrypt).
//  - /resetpass -> cùng luồng đặt mật khẩu mới tự chọn (mật khẩu cũ chết
//    ngay khi đổi xong).
//  - /huy hủy luồng đang dở ở bất kỳ bước nào.
//  - Tin chứa mật khẩu được bot xóa khỏi khung chat (deleteMessage,
//    best-effort — lỗi thì bỏ qua).
//  - Tên đăng nhập trong tin bot luôn nằm trong thẻ <code> (parse_mode
//    HTML) để người dùng chạm là copy. Mật khẩu KHÔNG bao giờ được in lại.
// Tài khoản tạo bằng cách tự sinh ở bản trước giữ nguyên; chủ tài khoản dùng
// /resetpass để tự đặt mật khẩu mới theo ý.
// Webhook xác thực bằng header x-telegram-bot-api-secret-token với secret
// server tự sinh, lưu ở bảng settings. Chỉ xử lý chat riêng (private).
const crypto = require('crypto');

const HALL_URL = 'https://trading-hall.onrender.com';
const FLOW_TTL_MS = 5 * 60 * 1000; // 5 phút không phản hồi -> tự hủy luồng
const PASSWORD_MIN = 6;

function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const USERNAME_REASON_TEXT = {
  length: 'Tên đăng nhập phải dài 5–32 ký tự.',
  case: 'Tên đăng nhập chỉ dùng chữ THƯỜNG (không viết hoa).',
  chars: 'Tên đăng nhập chỉ gồm chữ thường, số và dấu gạch dưới _ (không dấu, không khoảng trắng).',
  reserved: 'Tên này dành riêng cho hệ thống, không dùng được.',
  profanity: 'Tên này chứa từ không phù hợp, chọn tên khác nhé.',
  taken: 'Tên này đã có người khác dùng rồi.',
};

function createTelegramBot({ db, dbAccounts, token, apiBase, publicBaseUrl }) {
  const api = (apiBase || 'https://api.telegram.org').replace(/\/+$/, '');
  const base = (publicBaseUrl || HALL_URL).replace(/\/+$/, '');
  let secret = null;
  // Máy trạng thái: chatId -> { kind:'register'|'reset', step, username,
  // password, updatedAt }. password chỉ giữ trong RAM của luồng, không log.
  const flows = new Map();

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

  function sendMessage(chatId, text, html = false) {
    const payload = { chat_id: chatId, text };
    if (html) payload.parse_mode = 'HTML';
    return tgCall('sendMessage', payload);
  }

  // Xóa tin nhắn chứa mật khẩu khỏi khung chat — best-effort tuyệt đối.
  async function deleteMessageQuiet(chatId, messageId) {
    if (!messageId) return;
    try { await tgCall('deleteMessage', { chat_id: chatId, message_id: messageId }); }
    catch { /* bot không xóa được thì thôi, không sập luồng */ }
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

  function setFlow(chatId, flow) {
    flows.set(chatId, { ...flow, updatedAt: Date.now() });
  }
  function clearFlow(chatId) { flows.delete(chatId); }
  // Quét các luồng đã hết hạn khỏi Map: hết hạn vốn chỉ được phát hiện
  // lười khi CHÍNH chat đó nhắn lại — chat bỏ dở giữa chừng mà không bao
  // giờ quay lại sẽ để 1 mục nằm vĩnh viễn. Gọi ở đầu mỗi update.
  function pruneFlows(now = Date.now(), exceptChatId = null) {
    for (const [chatId, f] of flows) {
      if (chatId === exceptChatId) continue; // luồng của chat đang nhắn: nhánh hết hạn ở handleMessage tự xử lý + báo cho họ
      if (now - f.updatedAt > FLOW_TTL_MS) flows.delete(chatId);
    }
  }

  // ---- Các bước của luồng ----
  async function beginRegister(chatId) {
    setFlow(chatId, { kind: 'register', step: 'username' });
    await sendMessage(chatId,
      '👋 Chào bạn! Mình là bot cấp tài khoản Hội trường Trading.\n' +
      'Bạn muốn dùng TÊN ĐĂNG NHẬP nào? (chữ thường, số và dấu _, 5–32 ký tự)\n' +
      'Gõ /huy bất cứ lúc nào để hủy.');
  }

  async function beginReset(chatId) {
    setFlow(chatId, { kind: 'reset', step: 'password' });
    await sendMessage(chatId,
      `Đặt MẬT KHẨU MỚI (tối thiểu ${PASSWORD_MIN} ký tự). Gõ /huy để hủy.`);
  }

  async function flowUsername(chatId, flow, text) {
    const chk = await dbAccounts.checkChosenUsername(text);
    if (!chk.ok) {
      const reason = USERNAME_REASON_TEXT[chk.reason] || 'Tên đăng nhập chưa hợp lệ.';
      let msg = '❌ ' + reason + '\nGõ lại tên khác nhé.';
      if (chk.suggestion) msg += `\nGợi ý còn trống: <code>${escHtml(chk.suggestion)}</code>`;
      await sendMessage(chatId, msg, !!chk.suggestion);
      flow.updatedAt = Date.now();
      return;
    }
    flow.username = chk.username;
    flow.step = 'password';
    flow.updatedAt = Date.now();
    await sendMessage(chatId,
      `✅ Tên đăng nhập <code>${escHtml(chk.username)}</code> dùng được.\n` +
      `Giờ đặt MẬT KHẨU (tối thiểu ${PASSWORD_MIN} ký tự):`, true);
  }

  async function flowPassword(chatId, flow, msg) {
    const text = typeof msg.text === 'string' ? msg.text.trim() : '';
    await deleteMessageQuiet(chatId, msg.message_id);
    if (text.length < PASSWORD_MIN) {
      await sendMessage(chatId,
        `❌ Mật khẩu phải có tối thiểu ${PASSWORD_MIN} ký tự. Gõ lại mật khẩu khác:`);
      flow.updatedAt = Date.now();
      return;
    }
    flow.password = text;
    flow.step = 'password2';
    flow.updatedAt = Date.now();
    await sendMessage(chatId, 'Gõ lại mật khẩu một lần nữa để xác nhận:');
  }

  async function flowPassword2(chatId, flow, msg, from) {
    const text = typeof msg.text === 'string' ? msg.text.trim() : '';
    await deleteMessageQuiet(chatId, msg.message_id);
    if (text !== flow.password) {
      flow.password = null;
      flow.step = 'password';
      flow.updatedAt = Date.now();
      await sendMessage(chatId,
        '❌ Hai lần nhập mật khẩu không khớp. Đặt lại từ đầu — gõ mật khẩu mới:');
      return;
    }
    const password = flow.password;
    clearFlow(chatId);
    if (flow.kind === 'register') {
      const r = await dbAccounts.registerWithCredentials(
        from.id, from.username || null, flow.username, password);
      if (!r.created) {
        // Vừa có tài khoản từ đường khác trong lúc đang làm luồng.
        await sendMessage(chatId,
          `Bạn đã có tài khoản rồi.\nTên đăng nhập: <code>${escHtml(r.account.login_username)}</code>\n` +
          'Quên mật khẩu thì gõ /resetpass để đặt mật khẩu mới.', true);
        return;
      }
      await sendMessage(chatId,
        '🎉 Tạo tài khoản thành công!\n' +
        `Tên đăng nhập: <code>${escHtml(r.account.login_username)}</code>\n` +
        'Mật khẩu: chính là mật khẩu bạn vừa đặt (bot không in lại — hãy ghi nhớ).\n\n' +
        `Vào sảnh: ${HALL_URL}\n` +
        'Lần đầu đăng nhập web, bạn sẽ được chọn TÊN HIỂN THỊ — tên này không đổi được sau khi chốt, cân nhắc kỹ nhé.\n' +
        'Hãy lưu lại thông tin đăng nhập này.', true);
    } else {
      const acc = await dbAccounts.setPasswordByTelegram(from.id, password);
      if (!acc) {
        await sendMessage(chatId, 'Bạn chưa có tài khoản. Gõ /start để đăng ký trước nhé.');
        return;
      }
      await sendMessage(chatId,
        '🔑 Đổi mật khẩu thành công!\n' +
        `Tên đăng nhập: <code>${escHtml(acc.login_username)}</code>\n` +
        'Mật khẩu mới là mật khẩu bạn vừa đặt; mật khẩu cũ đã hết hiệu lực ngay.', true);
    }
  }

  async function handleMessage(msg) {
    const chat = msg && msg.chat;
    if (!chat || chat.type !== 'private') return; // chỉ chat riêng
    const from = msg.from || {};
    const tgId = from.id;
    if (!tgId) return;
    const chatId = chat.id;
    pruneFlows(Date.now(), chatId);
    const text = typeof msg.text === 'string' ? msg.text.trim() : '';
    const cmd = text.startsWith('/') ? text.split(/\s+/)[0].split('@')[0].toLowerCase() : '';

    // Hết hạn luồng: quá 5 phút không phản hồi -> tự hủy.
    let flow = flows.get(chatId) || null;
    if (flow && Date.now() - flow.updatedAt > FLOW_TTL_MS) {
      clearFlow(chatId);
      flow = null;
      if (!cmd) {
        await sendMessage(chatId,
          '⏰ Phiên làm việc đã hết hạn (5 phút không phản hồi) nên mình đã hủy. Gõ /start để bắt đầu lại.');
        return;
      }
    }

    if (cmd === '/huy' || cmd === '/cancel') {
      if (flow) {
        clearFlow(chatId);
        await sendMessage(chatId, 'Đã hủy. Gõ /start khi bạn muốn làm lại.');
      } else {
        await sendMessage(chatId, 'Hiện không có thao tác nào đang dở.');
      }
      return;
    }

    if (cmd === '/start') {
      clearFlow(chatId);
      const acc = await dbAccounts.getByTelegram(tgId);
      if (acc) {
        await sendMessage(chatId,
          `Bạn đã có tài khoản rồi.\nTên đăng nhập: <code>${escHtml(acc.login_username)}</code>\n` +
          'Quên mật khẩu thì gõ /resetpass để đặt mật khẩu mới.', true);
      } else {
        await beginRegister(chatId);
      }
      return;
    }
    if (cmd === '/resetpass' || cmd === '/quenmatkhau') {
      clearFlow(chatId);
      const acc = await dbAccounts.getByTelegram(tgId);
      if (!acc) {
        await sendMessage(chatId, 'Bạn chưa có tài khoản. Gõ /start để đăng ký trước nhé.');
      } else {
        await beginReset(chatId);
      }
      return;
    }
    if (cmd === '/myinfo') {
      clearFlow(chatId);
      const acc = await dbAccounts.getByTelegram(tgId);
      if (!acc) {
        await sendMessage(chatId, 'Bạn chưa có tài khoản. Gõ /start để đăng ký.');
      } else {
        await sendMessage(chatId,
          `Tên đăng nhập: <code>${escHtml(acc.login_username)}</code>\n` +
          `Tên hiển thị: ${escHtml(acc.display_name || 'chưa đặt (sẽ đặt ở lần đăng nhập web đầu tiên)')}`, true);
      }
      return;
    }
    if (cmd) {
      // Lệnh lạ: đang giữa luồng thì nhắc nhẹ và giữ luồng; ngoài luồng thì
      // trả danh sách lệnh như cũ.
      if (flow) {
        await sendMessage(chatId, 'Mình đang chờ bạn trả lời bước hiện tại — gõ /huy nếu muốn dừng.');
      } else {
        await sendMessage(chatId,
          'Bot cấp tài khoản Hội trường Trading.\n' +
          '/start — đăng ký tài khoản mới\n' +
          '/resetpass — đặt lại mật khẩu\n' +
          '/myinfo — xem thông tin tài khoản');
      }
      return;
    }

    // Không phải lệnh: nếu đang giữa luồng -> là câu trả lời cho bước hiện tại.
    if (flow) {
      if (flow.step === 'username') return flowUsername(chatId, flow, text);
      if (flow.step === 'password') return flowPassword(chatId, flow, msg);
      if (flow.step === 'password2') return flowPassword2(chatId, flow, msg, from);
      return;
    }

    await sendMessage(chatId,
      'Bot cấp tài khoản Hội trường Trading.\n' +
      '/start — đăng ký tài khoản mới\n' +
      '/resetpass — đặt lại mật khẩu\n' +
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

  return {
    start, webhookHandler, handleMessage, sendMessage, _getSecret: getOrCreateSecret,
    _flows: flows, _FLOW_TTL_MS: FLOW_TTL_MS, _pruneFlows: pruneFlows,
  };
}

// Kích hoạt hay không do index.js quyết qua env (xem điều kiện ở đó).
function botEnabled() {
  return !!process.env.TELEGRAM_BOT_TOKEN &&
    (!!process.env.DATABASE_URL || process.env.HALL_TEST_TG === '1');
}

module.exports = { createTelegramBot, botEnabled, escHtml };
