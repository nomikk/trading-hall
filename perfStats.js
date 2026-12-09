// Đo hiệu năng server cho endpoint admin GET /admin/perf:
// - Độ trễ event loop: timer nền 1s, lag = thực tế - kỳ vọng (mẫu đơn
//   giản, giữ mẫu gần nhất + đỉnh từ khi tiến trình chạy). Không log file.
// - Registry các phòng đang sống (HallRoom tự đăng ký ở onCreate và gỡ ở
//   onDispose) để cộng số client/người chơi + kích thước các store trong
//   phòng qua room.perfStores().
let lagLastMs = 0;
let lagMaxMs = 0;
let monitor = null;

function startMonitor() {
  if (monitor) return;
  let expected = Date.now() + 1000;
  monitor = setInterval(() => {
    const now = Date.now();
    const lag = Math.max(0, now - expected);
    lagLastMs = lag;
    if (lag > lagMaxMs) lagMaxMs = lag;
    expected = now + 1000;
  }, 1000);
  if (monitor.unref) monitor.unref();
}

function eventLoopLag() {
  return { lastMs: lagLastMs, maxMs: lagMaxMs };
}

const rooms = new Set();
function registerRoom(room) { rooms.add(room); }
function unregisterRoom(room) { rooms.delete(room); }

// Cộng dồn trên mọi phòng đang sống: số phòng/client/người chơi + tổng
// kích thước từng store (room.perfStores() trả object số -> cộng theo khóa).
function roomsSnapshot() {
  const stores = {};
  let clients = 0;
  let players = 0;
  for (const room of rooms) {
    try {
      clients += room.clients ? room.clients.length : 0;
      players += room.state && room.state.players ? room.state.players.size : 0;
      if (typeof room.perfStores === 'function') {
        const s = room.perfStores();
        for (const k of Object.keys(s)) stores[k] = (stores[k] || 0) + (s[k] || 0);
      }
    } catch { /* phòng đang hủy giữa chừng -> bỏ qua */ }
  }
  return { rooms: rooms.size, clients, players, stores };
}

module.exports = {
  startMonitor, eventLoopLag,
  registerRoom, unregisterRoom, roomsSnapshot,
  _rooms: rooms,
};
