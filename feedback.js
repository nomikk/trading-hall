// Góp ý / báo lỗi từ người chơi trong sảnh.
// Lưu trong RAM + ghi nối vào data/feedback.json (cạnh thư mục gốc project)
// để không mất khi server restart. Tối đa 200 bản ghi gần nhất.
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const FILE = path.join(DATA_DIR, 'feedback.json');
const MAX = 200;

let items = [];
try {
  const arr = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (Array.isArray(arr)) items = arr.filter((x) => x && typeof x.text === 'string').slice(-MAX);
} catch { /* chưa có file -> bắt đầu rỗng */ }
let seq = items.reduce((m, it) => Math.max(m, +it.id || 0), 0);

function save() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(items, null, 2));
  } catch (e) {
    console.warn('[feedback] Không ghi được file:', e.message);
  }
}

// Thêm 1 góp ý. username/displayName do server lấy từ token — không tin client.
function add({ username, displayName, text }) {
  const rec = { id: ++seq, username, displayName, text, ts: new Date().toISOString() };
  items.push(rec);
  if (items.length > MAX) items.splice(0, items.length - MAX);
  save();
  return rec;
}

function list() {
  return items.slice();
}

module.exports = { add, list };
