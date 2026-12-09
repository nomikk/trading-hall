// Bảng ĐIỂM DANH dâng hương trên bảng thông báo (Diego chốt 09/12/2026).
//
// Đơn vị tính là NGÀY giờ Việt Nam, KHÔNG đếm số lượng dâng: lần dâng đầu
// tiên trong một ngày VN = điểm danh của ngày đó; các lần sau cùng ngày
// không đổi bất kỳ con số nào. Mọi phép tính UNIQUE theo (account_id,
// ngày VN) trên log thô incense_logs (chỉ tài khoản DB mới có log).
//
// - Bảng "Hôm nay": ai đã điểm danh hôm nay + streak hiện tại của họ +
//   giờ điểm danh đầu tiên hôm nay. Xếp: streak giảm dần, hòa -> điểm
//   danh hôm nay sớm hơn đứng trước.
// - Bảng "Streak": streak = số ngày VN liên tiếp có điểm danh, đếm ngược
//   từ hôm nay; hôm nay chưa điểm danh thì đếm từ hôm qua (streak sống
//   tới hết hôm nay). Xếp: streak giảm dần, hòa -> đã điểm danh hôm nay
//   (sớm hơn trước) đứng trước người chưa điểm danh hôm nay.
//
// Hàm THUẦN: đầu vào là mảng log [{account_id, name, ts}] + mốc nowMs,
// test dựng mốc tùy ý được. hallRoom chỉ việc lấy log từ adapter DB rồi
// gọi buildBoards.
const { dayKeyVN } = require('./welfare');

const BOARD_LIMIT = 10;

function dayKeyOf(tsMs) {
  return dayKeyVN(new Date(tsMs));
}

// Cộng/trừ ngày trên khóa 'YYYY-MM-DD' (số học lịch thuần — dùng UTC để
// không dính múi giờ/DST; khóa ngày chỉ là nhãn lịch).
function shiftDayKey(key, delta) {
  const [y, m, d] = key.split('-').map(Number);
  const t = Date.UTC(y, m - 1, d) + delta * 86400000;
  const dt = new Date(t);
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${dt.getUTCFullYear()}-${mm}-${dd}`;
}

// Streak từ tập ngày đã điểm danh: neo ở hôm nay nếu hôm nay có điểm
// danh, không thì neo ở hôm qua; đếm lùi liên tiếp tới khi đứt.
function streakFor(daySet, todayKey) {
  let end = null;
  if (daySet.has(todayKey)) end = todayKey;
  else {
    const yKey = shiftDayKey(todayKey, -1);
    if (daySet.has(yKey)) end = yKey;
  }
  if (!end) return 0;
  let n = 0;
  let cur = end;
  while (daySet.has(cur)) { n++; cur = shiftDayKey(cur, -1); }
  return n;
}

function buildBoards(logs, nowMs) {
  const todayKey = dayKeyOf(nowMs);
  // account_id -> { accountId, name, days: Map<dayKey, firstTs> }
  const byAccount = new Map();
  for (const row of logs || []) {
    const id = Number(row.account_id);
    let a = byAccount.get(id);
    if (!a) { a = { accountId: id, name: row.name || '?', days: new Map() }; byAccount.set(id, a); }
    if (row.name) a.name = row.name;
    const key = dayKeyOf(row.ts);
    const prev = a.days.get(key);
    if (prev === undefined || row.ts < prev) a.days.set(key, row.ts);
  }
  // Thống kê từng tài khoản: streak + điểm danh hôm nay.
  const stats = new Map();
  for (const a of byAccount.values()) {
    const firstTs = a.days.has(todayKey) ? a.days.get(todayKey) : null;
    stats.set(a.accountId, {
      accountId: a.accountId,
      name: a.name,
      streak: streakFor(new Set(a.days.keys()), todayKey),
      checkedToday: firstTs !== null,
      firstTs,
    });
  }
  const today = [...stats.values()]
    .filter((s) => s.checkedToday)
    .sort((x, y) => (y.streak - x.streak) || (x.firstTs - y.firstTs))
    .slice(0, BOARD_LIMIT);
  const streaks = [...stats.values()]
    .filter((s) => s.streak > 0)
    .sort((x, y) => {
      if (y.streak !== x.streak) return y.streak - x.streak;
      if (x.checkedToday && y.checkedToday) return x.firstTs - y.firstTs;
      if (x.checkedToday) return -1;
      if (y.checkedToday) return 1;
      return 0;
    })
    .slice(0, BOARD_LIMIT);
  return { todayKey, today, streaks, stats };
}

module.exports = { buildBoards, streakFor, dayKeyOf, shiftDayKey, BOARD_LIMIT };
