// Cầu nối (bridge) giữa endpoint HTTP trong server/index.js và instance
// npcMay đang sống bên trong HallRoom (Colyseus tạo room theo phiên client,
// còn endpoint là Express — hai bên không thấy nhau trực tiếp).
// HallRoom đăng ký may-api khi onCreate, gỡ khi onDispose. Sảnh chỉ có 1
// room "hall" nên một registry duy nhất là đủ.
let current = null;

module.exports = {
  register(api) { current = api; },
  unregister(api) { if (current === api) current = null; },
  get() { return current; },
};
