// Chat sảnh BỀN + tin hệ thống nhắc nhở (Diego chốt 08/12/2026):
// - Lịch sử chat giữ 200 tin gần nhất trong DB (adapter db.js — Postgres
//   Neon khi có DATABASE_URL, in-memory khi không), server restart không
//   mất. Cắt tỉa nằm ở tầng adapter (CHAT_KEEP).
// - Tin hệ thống nhắc nhẹ mỗi 15 phút khi phòng có người: hàm phát tách
//   riêng (createReminder) với đồng hồ tiêm từ ngoài -> test gọi trực tiếp
//   được, không phải chờ thật 15 phút. Phòng trống -> không phát, không lưu.
//
// Hình dạng tin gửi cho client (khớp client/main.js addChatMessage):
//   user:   { kind:'user',   name, role: 'admin'|'member', text, ts }
//   system: { kind:'system', name: null, role: 'system',   text, ts }
const { CHAT_KEEP } = require('./db');

const CHAT_CAP = CHAT_KEEP;
const REMINDER_TEXT = '🌿 Nhắc nhẹ: sảnh này chỉ là nơi chơi đùa vui vẻ, không mang ý nghĩa đầu tư hay tài chính. Nếu bạn không chấp nhận điều đó, xin vui lòng rời khỏi đây.';
const REMINDER_MS_RAW = parseInt(process.env.CHAT_REMINDER_MS || '900000', 10);
const REMINDER_MS = Number.isFinite(REMINDER_MS_RAW) && REMINDER_MS_RAW > 0 ? REMINDER_MS_RAW : 900000;

function toClientMsg(row) {
  if (!row) return null;
  if (row.kind === 'system') {
    return { kind: 'system', name: null, role: 'system', text: row.text, ts: row.ts };
  }
  return {
    kind: 'user',
    name: row.sender_name || 'Khách',
    role: row.is_admin ? 'admin' : 'member',
    text: row.text,
    ts: row.ts,
  };
}

function createChatStore(db) {
  // Ghi 1 tin user (đã qua kiểm duyệt ở hallRoom: cooldown, độ dài) -> trả
  // tin dạng client. Lỗi DB -> ném ra để hallRoom xử lý dự phòng.
  async function postUser({ senderKey, senderName, isAdmin, text }) {
    const row = await db.addChatMessage({
      senderKey, senderName, isAdmin: !!isAdmin, kind: 'user', text,
    });
    return toClientMsg(row);
  }

  async function postSystem(text = REMINDER_TEXT) {
    const row = await db.addChatMessage({
      senderKey: 'system', senderName: null, isAdmin: false, kind: 'system', text,
    });
    return toClientMsg(row);
  }

  // 200 tin gần nhất, thứ tự cũ -> mới, dạng client.
  async function recent(limit = CHAT_CAP) {
    const rows = await db.listChatMessages(limit);
    return rows.map(toClientMsg).filter(Boolean);
  }

  return { postUser, postSystem, recent, CAP: CHAT_CAP };
}

// Bộ đếm nhắc hệ thống: tick(now) được hallRoom gọi mỗi giây.
// - Phòng trống (hasAudience() false) -> không phát, và đồng hồ được đặt
//   lại (last = null) để khi có người quay lại thì tính đủ 15 phút mới
//   nhắc — tránh vừa join đã bị nhắc ngay.
// - Lần tick đầu tiên có người -> chỉ bắt đầu đếm (không phát ngay).
// - Đủ intervalMs -> gọi emit() một lần, đặt lại mốc.
function createReminder({ intervalMs = REMINDER_MS, hasAudience, emit }) {
  let last = null;
  async function tick(now) {
    if (!hasAudience()) { last = null; return false; }
    if (last === null) { last = now; return false; }
    if (now - last >= intervalMs) {
      last = now;
      await emit();
      return true;
    }
    return false;
  }
  return { tick, _last: () => last };
}

// Singleton cho server thật (dùng db singleton).
const { db } = require('./db');
const singleton = createChatStore(db);

module.exports = {
  createChatStore, createReminder, toClientMsg,
  CHAT_CAP, REMINDER_TEXT, REMINDER_MS,
  ...singleton,
};
