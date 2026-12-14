// Trợ cấp xã hội — sổ số dư CÁ NHÂN theo tài khoản (giữ trong RAM như mọi
// state hiện tại của sảnh: server restart là sổ mới tinh, hành vi Diego đã
// chấp nhận ở giai đoạn này).
//
// Quy tắc (Diego chốt 08/12/2026):
// - Tài khoản đăng nhập LẦN ĐẦU (chưa có bản ghi) được cấp đúng 500 USD.
// - PnL của tài khoản = balance − contributions (tổng vốn đã cấp ròng).
//   Khởi điểm PnL = 0 vì contributions khởi tạo = 500.
// - HỒI VỐN: lần đầu tiên trong một NGÀY (giờ Việt Nam) mà số dư rơi xuống
//   DƯỚI 10 USD -> đặt số dư = ĐÚNG 500 (phần dư cũ bỏ, KHÔNG cộng thêm).
//   contributions tăng đúng phần đã cấp (500 − số dư trước cấp) để PnL không
//   nhảy. Tối đa 1 lần/ngày, không cộng dồn.
// - resetPaper: số dư về 500 và contributions về 500 (PnL về 0), ghi log
//   'reset' — cơ chế hồi vốn KHÔNG áp dụng cho reset.
//
// Hàm thuần createLedger() để test gọi được với dayKey truyền tay (không
// phải chờ qua ngày thật). hallRoom dùng instance mặc định export ở cuối.

const START_BALANCE = 500;
const RESCUE_BELOW = 10;   // điều kiện: balance < 10 (đúng 10 thì KHÔNG cấp)
const RESCUE_AMOUNT = 500; // cấp về đúng mức này
const LOG_CAP = 200;

const round2 = (v) => Math.round(v * 100) / 100;

// Khóa ngày theo giờ Việt Nam: 'YYYY-MM-DD'.
function dayKeyVN(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

// Thời gian còn lại tới 00:00 VN tiếp theo — dùng CHUNG ranh giới ngày
// với dayKeyVN (VN = UTC+7 cố định, không có giờ DST nên cộng 7 giờ rồi
// lấy phần dư trong ngày là đúng mốc nửa đêm VN). Trả { hours, minutes },
// tổng số phút làm tròn LÊN (còn 30 giây vẫn tính là 1 phút, không bao
// giờ trả 0 phút khi chưa qua mốc).
function timeUntilNextDayVN(nowMs = Date.now()) {
  const VN_OFFSET_MS = 7 * 3600 * 1000;
  const DAY_MS = 24 * 3600 * 1000;
  const intoDay = (((nowMs + VN_OFFSET_MS) % DAY_MS) + DAY_MS) % DAY_MS;
  const totalMinutes = Math.max(1, Math.ceil((DAY_MS - intoDay) / 60000));
  return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 };
}

// Dạng ngắn gọn để in ra: '5 giờ 20 phút' / '14 giờ' / '25 phút'
// (dưới 1 giờ chỉ hiện phút).
function fmtTimeUntilNextDayVN(nowMs = Date.now()) {
  const { hours, minutes } = timeUntilNextDayVN(nowMs);
  if (hours > 0) return minutes > 0 ? `${hours} giờ ${minutes} phút` : `${hours} giờ`;
  return `${minutes} phút`;
}

function fmtMoney(v) {
  return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtSigned(v) {
  return (v < 0 ? '-$' : '+$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function logText(e) {
  switch (e.type) {
    case 'init': return `Khởi tạo tài khoản ${fmtMoney(e.amount)}`;
    case 'rescue': return `Nhận trợ cấp -> số dư ${fmtMoney(RESCUE_AMOUNT)}`;
    case 'trade': return `Chốt lệnh ${fmtSigned(e.amount)}`;
    case 'reset': return `Reset tài khoản -> số dư ${fmtMoney(START_BALANCE)}`;
    default: return e.type;
  }
}

function createLedger() {
  const accts = new Map(); // username -> {username, displayName, balance, contributions, lastRescueDay}
  const log = [];          // {ts, username, name, type, amount} — mới nhất ở CUỐI

  function pushLog(entry) {
    log.push(entry);
    if (log.length > LOG_CAP) log.splice(0, log.length - LOG_CAP);
  }

  // Tạo bản ghi nếu chưa có (cấp 500 khởi điểm + log 'init'). Đã có -> trả
  // lại bản ghi cũ, chỉ cập nhật displayName nếu được truyền vào.
  function ensure(username, displayName) {
    let a = accts.get(username);
    if (!a) {
      a = {
        username,
        displayName: displayName || username,
        balance: START_BALANCE,
        contributions: START_BALANCE,
        lastRescueDay: null,
      };
      accts.set(username, a);
      pushLog({ ts: Date.now(), username, name: a.displayName, type: 'init', amount: START_BALANCE });
    } else if (displayName) {
      a.displayName = displayName;
    }
    return a;
  }

  function get(username) { return accts.get(username) || null; }

  function pnlOf(a) { return a ? round2(a.balance - a.contributions) : 0; }

  // Kiểm tra + thực hiện hồi vốn. Đủ điều kiện -> { granted, balance };
  // không -> null. dayKey cho phép test truyền ngày giả.
  function checkRescue(username, dayKey = dayKeyVN()) {
    const a = accts.get(username);
    if (!a) return null;
    if (a.balance >= RESCUE_BELOW) return null;
    if (a.lastRescueDay === dayKey) return null;
    const granted = round2(RESCUE_AMOUNT - a.balance);
    a.balance = RESCUE_AMOUNT;
    a.contributions = round2(a.contributions + granted);
    a.lastRescueDay = dayKey;
    pushLog({ ts: Date.now(), username, name: a.displayName, type: 'rescue', amount: granted });
    return { granted, balance: a.balance };
  }

  // Cộng/trừ số dư khi chốt lệnh paper (delta = PnL của lệnh vừa chốt).
  function applyTrade(username, delta) {
    const a = accts.get(username);
    if (!a) return null;
    a.balance = round2(a.balance + delta);
    pushLog({ ts: Date.now(), username, name: a.displayName, type: 'trade', amount: round2(delta) });
    return a;
  }

  // Reset tài khoản: số dư + contributions cùng về mức khởi điểm (PnL = 0).
  function reset(username) {
    const a = accts.get(username);
    if (!a) return null;
    a.balance = START_BALANCE;
    a.contributions = START_BALANCE;
    pushLog({ ts: Date.now(), username, name: a.displayName, type: 'reset', amount: 0 });
    return a;
  }

  // Bảng toàn sảnh cho panel trợ cấp: PnL giảm dần.
  function board() {
    return [...accts.values()]
      .map((a) => ({ name: a.displayName, balance: a.balance, pnl: pnlOf(a) }))
      .sort((x, y) => y.pnl - x.pnl);
  }

  // Nhật ký gần nhất (mới nhất TRƯỚC), kèm text đã định dạng sẵn cho client.
  function recentLog(n = 20) {
    return log.slice(-n).reverse().map((e) => ({
      ts: e.ts, name: e.name, type: e.type, amount: e.amount, text: logText(e),
    }));
  }

  return { ensure, get, pnlOf, checkRescue, applyTrade, reset, board, recentLog };
}

// Instance mặc định dùng chung cho cả server (hallRoom).
const ledger = createLedger();

module.exports = {
  createLedger, dayKeyVN, timeUntilNextDayVN, fmtTimeUntilNextDayVN, logText,
  START_BALANCE, RESCUE_BELOW, RESCUE_AMOUNT, LOG_CAP,
  ensure: ledger.ensure, get: ledger.get, pnlOf: ledger.pnlOf,
  checkRescue: ledger.checkRescue, applyTrade: ledger.applyTrade,
  reset: ledger.reset, board: ledger.board, recentLog: ledger.recentLog,
};
