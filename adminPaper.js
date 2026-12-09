// Sổ paper BỀN cho tài khoản ADMIN (Diego mở quyền trade cho admin
// 09/12/2026 — trước đó chỉ tài khoản DB/Telegram mới trade được).
//
// Vấn đề: admin là tài khoản CỨNG (accounts.js), không có dòng trong bảng
// accounts — mà paper_accounts/trades/paper_events đều khóa ngoại về
// accounts(id) nên không thể ghi sổ bằng một id bịa (kể cả id âm: Postgres
// sẽ từ chối vì vi phạm khóa ngoại).
//
// Cách ít xâm lấn nhất: tạo MỘT dòng "bóng" cho admin ngay trong bảng
// accounts (login_username 'admin' — tên này vốn đã nằm trong
// RESERVED_USERNAMES nên bot không bao giờ cấp cho người dùng thật):
//  - tg_id = -1 (hằng số sentinel; id người dùng Telegram thật luôn dương,
//    bot chỉ đăng ký từ chat riêng nên không bao giờ đụng sentinel này).
//  - password_hash = hash của một bí mật ngẫu nhiên KHÔNG lưu lại ở đâu ->
//    không mật khẩu nào khớp được dòng này. Đăng nhập admin LUÔN đi đường
//    tài khoản cứng (index.js tra accounts.login TRƯỚC dbAccounts), dòng
//    bóng chỉ tồn tại để sổ paper/lệnh/sự kiện có chỗ bám khóa ngoại và để
//    bảng PnL JOIN được tên hiển thị như mọi tài khoản DB.
//  - display_name thử đặt 'nomikk' (đúng tên admin trong sảnh); nếu đã có
//    tài khoản DB khác giữ tên đó (UNIQUE_NAME) thì rơi về 'Chủ sảnh',
//    vẫn trùng nữa thì để NULL (bảng PnL sẽ hiện login_username).
//
// ensureAdminAccount() idempotent: gọi bao nhiêu lần cũng trả về CÙNG một
// dòng. hallRoom gọi lúc phòng dựng (onCreate) và giữ id lại dùng làm
// paperId cho phiên admin — từ đó engine/ledger chạy y hệt tài khoản DB.
const crypto = require('crypto');
const { hashPassword } = require('./accounts');

const ADMIN_LOGIN_USERNAME = 'admin';
const ADMIN_TG_ID = -1;
const ADMIN_DISPLAY_CANDIDATES = ['nomikk', 'Chủ sảnh'];

async function ensureAdminAccount(db) {
  let acc = await db.getAccountByUsername(ADMIN_LOGIN_USERNAME);
  if (!acc) {
    const unusableHash = hashPassword(crypto.randomBytes(32).toString('hex'));
    try {
      acc = await db.createAccount({
        tgId: ADMIN_TG_ID, tgUsername: null,
        loginUsername: ADMIN_LOGIN_USERNAME, passwordHash: unusableHash,
      });
    } catch (e) {
      // Đua nhau tạo (hai phòng/instance cùng boot): người thua đọc lại.
      if (e && (e.code === 'UNIQUE_USERNAME' || e.code === 'UNIQUE_TG')) {
        acc = await db.getAccountByUsername(ADMIN_LOGIN_USERNAME);
      }
      if (!acc) throw e;
    }
  }
  if (acc && !acc.display_name) {
    for (const name of ADMIN_DISPLAY_CANDIDATES) {
      try {
        acc = await db.setDisplayName(acc.id, name, name.normalize('NFC').toLowerCase());
        break;
      } catch (e) {
        if (!e || e.code !== 'UNIQUE_NAME') break; // lỗi khác -> giữ NULL, không gãy sổ
      }
    }
  }
  return acc;
}

module.exports = { ensureAdminAccount, ADMIN_LOGIN_USERNAME, ADMIN_TG_ID };
