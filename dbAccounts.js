// Tài khoản thật lưu trong DB (bind Telegram — backlog Mục 5).
//
// Mật khẩu: băm scrypt bằng đúng định dạng tự chứa của accounts.js
// (scrypt$N$r$p$saltB64$hashB64) — dùng chung hashPassword/verifyPassword.
// Mật khẩu bot cấp: 12 ký tự ngẫu nhiên từ bảng chữ bỏ các ký tự dễ nhầm
// (0/O/1/l/I) để người dùng gõ lại trên điện thoại không khổ.
//
// Thuật toán sinh TÊN ĐĂNG NHẬP từ Telegram:
//  1. s = sanitize(tg username): chữ thường, chỉ giữ [a-z0-9_]; hợp lệ khi
//     dài 5–32 ký tự.
//  2. Nếu s hợp lệ: dùng s nếu chưa ai dùng; nếu trùng -> thử s + '_' + 4 số
//     cuối của tg_id; vẫn trùng -> xuống bước 3.
//  3. Phương án "khach": 'khach' + tg_id (tối đa 10 chữ số đầu) — gần như
//     không thể trùng; nếu vẫn trùng thì thêm '_2', '_3'... tới khi trống.
//  Tên đăng nhập KHÔNG BAO GIỜ được trùng với tài khoản cứng (admin,
//  test1..test5) — tập RESERVED luôn bị coi là đã chiếm.
const crypto = require('crypto');
const { hashPassword, verifyPassword, createDbSession, RESERVED_USERNAMES } = require('./accounts');
const nameFilter = require('./nameFilter');

const PASSWORD_ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // bỏ 0 O 1 l I
const PASSWORD_LENGTH = 12;

function generatePassword() {
  let out = '';
  for (let i = 0; i < PASSWORD_LENGTH; i++) {
    out += PASSWORD_ALPHABET[crypto.randomInt(PASSWORD_ALPHABET.length)];
  }
  return out;
}

function sanitizeTgUsername(tgUsername) {
  if (typeof tgUsername !== 'string') return '';
  const s = tgUsername.toLowerCase().replace(/[^a-z0-9_]/g, '');
  return s.length >= 5 && s.length <= 32 ? s : '';
}

// Quy tắc tên hiển thị: sau khi cắt/collapse khoảng trắng phải dài 3–20 ký
// tự, chỉ gồm chữ (kể cả tiếng Việt có dấu), số và khoảng trắng.
function cleanDisplayName(raw) {
  if (typeof raw !== 'string') return null;
  const name = raw.trim().replace(/\s+/g, ' ');
  if (name.length < 3 || name.length > 20) return null;
  if (!/^[\p{L}\p{N} ]+$/u.test(name)) return null;
  return name;
}
function displayNameNorm(name) {
  return name.normalize('NFC').toLowerCase();
}

// Quy tắc TÊN ĐĂNG NHẬP TỰ CHỌN qua bot (Diego chốt 08/12/2026): chữ
// thường [a-z0-9_], 5–32 ký tự. Sai định dạng -> { ok:false, reason } để bot
// báo rõ + gợi ý biến thể.
function validateUsernameFormat(raw) {
  if (typeof raw !== 'string') return { ok: false, reason: 'format' };
  const u = raw.trim();
  if (u.length < 5 || u.length > 32) return { ok: false, reason: 'length' };
  if (u !== u.toLowerCase()) return { ok: false, reason: 'case' };
  if (!/^[a-z0-9_]+$/.test(u)) return { ok: false, reason: 'chars' };
  return { ok: true, username: u };
}

// Gợi ý biến thể khi tên bị trùng/sai: hạ chữ thường + bỏ ký tự lạ, thiếu
// độ dài thì đệm số, trùng thì thêm hậu tố số tăng dần.
function suggestUsername(raw, taken) {
  let base = String(raw || '').toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (base.length < 5) base = (base + '2026').slice(0, 32);
  if (base.length > 32) base = base.slice(0, 32);
  if (!taken || !taken.has(base)) return base;
  for (let i = 2; i < 1000; i++) {
    const cand = (base.slice(0, 32 - String(i).length)) + i;
    if (!taken.has(cand)) return cand;
  }
  return base;
}

// Gợi ý cho tên bị BỘ LỌC chặn: biến thể thêm số VẪN dính mẫu cấm (so khớp
// "chứa" — 'admin123' thêm số vẫn chứa 'admin') nên rơi về mẫu trung tính
// 'thanhvien' + hậu tố số tới khi vừa sạch bộ lọc vừa chưa bị đánh dấu taken.
function suggestionAvoidingFilter(raw, taken) {
  const s = suggestUsername(raw, taken);
  if (nameFilter.checkName(s).ok) return s;
  for (let i = 0; i < 1000; i++) {
    const cand = i === 0 ? 'thanhvien' : `thanhvien${i + 1}`;
    if (nameFilter.checkName(cand).ok && !(taken && taken.has(cand))) return cand;
  }
  return 'thanhvien';
}

function createDbAccounts(db) {
  async function isUsernameTaken(loginUsername) {
    if (RESERVED_USERNAMES.has(loginUsername)) return true;
    return !!(await db.getAccountByUsername(loginUsername));
  }

  // Kiểm tra tên đăng nhập TỰ CHỌN: định dạng -> danh sách cấm cứng ->
  // BỘ LỌC TÊN (giả danh/tục tĩu) -> đã dùng.
  // Trả { ok:true, username } hoặc { ok:false, reason, suggestion } với
  // reason: 'length' | 'case' | 'chars' | 'reserved' | 'profanity' | 'taken'.
  async function checkChosenUsername(raw) {
    const v = validateUsernameFormat(raw);
    if (!v.ok) {
      const taken = new Set();
      return { ok: false, reason: v.reason, suggestion: suggestUsername(raw, taken) };
    }
    if (RESERVED_USERNAMES.has(v.username)) {
      return { ok: false, reason: 'reserved', suggestion: suggestUsername(v.username + '_x', new Set([v.username])) };
    }
    const filt = nameFilter.checkName(v.username);
    if (!filt.ok) {
      return {
        ok: false, reason: filt.reason,
        suggestion: suggestionAvoidingFilter(v.username, new Set([v.username])),
      };
    }
    if (await db.getAccountByUsername(v.username)) {
      // Gợi ý biến thể còn TRỐNG thật: thử base+2, base+3... tra DB từng cái.
      let suggestion = null;
      for (let i = 2; i < 100; i++) {
        const cand = v.username.slice(0, 32 - String(i).length) + i;
        if (!RESERVED_USERNAMES.has(cand) && !(await db.getAccountByUsername(cand))) {
          suggestion = cand; break;
        }
      }
      return { ok: false, reason: 'taken', suggestion };
    }
    return { ok: true, username: v.username };
  }

  // Đăng ký bằng tên + mật khẩu NGƯỜI DÙNG TỰ CHỌN (luồng hội thoại bot).
  // tg_id đã có tài khoản -> { created:false } như registerByTelegram.
  async function registerWithCredentials(tgId, tgUsername, loginUsername, password) {
    const existing = await db.getAccountByTgId(tgId);
    if (existing) return { account: existing, created: false };
    const passwordHash = hashPassword(password);
    try {
      const account = await db.createAccount({
        tgId, tgUsername: tgUsername || null, loginUsername, passwordHash,
      });
      return { account, created: true };
    } catch (e) {
      if (e && e.code === 'UNIQUE_TG') {
        const acc = await db.getAccountByTgId(tgId);
        if (acc) return { account: acc, created: false };
      }
      throw e;
    }
  }

  // Đặt mật khẩu MỚI do người dùng tự chọn (luồng /resetpass của bot):
  // ghi hash mới -> mật khẩu cũ chết ngay.
  async function setPasswordByTelegram(tgId, newPassword) {
    const acc = await db.getAccountByTgId(tgId);
    if (!acc) return null;
    await db.updatePassword(acc.id, hashPassword(newPassword));
    return db.getAccountById(acc.id);
  }

  async function pickLoginUsername(tgId, tgUsername) {
    const s = sanitizeTgUsername(tgUsername);
    if (s) {
      // Tên Telegram dính bộ lọc (giả danh/tục) cũng coi như không dùng
      // được -> rơi xuống phương án 'khach...' như khi bị trùng.
      if (nameFilter.checkName(s).ok && !(await isUsernameTaken(s))) return s;
      const alt = `${s}_${String(tgId).slice(-4)}`;
      if (alt.length <= 32 && nameFilter.checkName(alt).ok && !(await isUsernameTaken(alt))) return alt;
    }
    let base = 'khach' + String(tgId).slice(0, 10);
    if (!(await isUsernameTaken(base))) return base;
    for (let i = 2; i < 1000; i++) {
      const cand = `${base}_${i}`;
      if (!(await isUsernameTaken(cand))) return cand;
    }
    // Cực kỳ khó tới đây; dùng hậu tố ngẫu nhiên làm lối thoát cuối.
    return `${base}_${crypto.randomBytes(3).toString('hex')}`;
  }

  // Đăng ký qua Telegram. tg_id đã có tài khoản -> trả tài khoản cũ kèm
  // created:false (TUYỆT ĐỐI không cấp mật khẩu mới — bot dựa vào cờ này).
  async function registerByTelegram(tgId, tgUsername) {
    const existing = await db.getAccountByTgId(tgId);
    if (existing) return { account: existing, created: false, password: null };
    const loginUsername = await pickLoginUsername(tgId, tgUsername);
    const password = generatePassword();
    const passwordHash = hashPassword(password);
    try {
      const account = await db.createAccount({
        tgId, tgUsername: tgUsername || null, loginUsername, passwordHash,
      });
      return { account, created: true, password };
    } catch (e) {
      // Hai /start gần như đồng thời: người thua cuộc đua nhận tài khoản cũ.
      if (e && e.code === 'UNIQUE_TG') {
        const acc = await db.getAccountByTgId(tgId);
        if (acc) return { account: acc, created: false, password: null };
      }
      throw e;
    }
  }

  // Cấp mật khẩu MỚI; mật khẩu cũ chết ngay khi update xong.
  async function resetPasswordByTelegram(tgId) {
    const acc = await db.getAccountByTgId(tgId);
    if (!acc) return null;
    const password = generatePassword();
    await db.updatePassword(acc.id, hashPassword(password));
    return { account: await db.getAccountById(acc.id), password };
  }

  async function getByTelegram(tgId) {
    return db.getAccountByTgId(tgId);
  }

  // Đăng nhập web bằng tài khoản DB. Đúng -> tạo phiên qua accounts.js
  // (createDbSession) để auth()/onAuth dùng chung một đường.
  async function verifyLogin(username, password) {
    if (typeof username !== 'string' || typeof password !== 'string') return null;
    const acc = await db.getAccountByUsername(username.toLowerCase());
    if (!acc) {
      // scrypt giả chống lộ user tồn tại qua thời gian phản hồi (như bản cứng).
      try { crypto.scryptSync(password, Buffer.alloc(16, 7), 64, { N: 16384, r: 8, p: 1 }); } catch { /* bỏ qua */ }
      return null;
    }
    if (!verifyPassword(password, acc.password_hash)) return null;
    return createDbSession({
      accountId: acc.id,
      username: acc.login_username,
      displayName: acc.display_name,
      needsName: !acc.display_name,
    });
  }

  // Đặt tên hiển thị — BẤT BIẾN: db.setDisplayName chỉ thành công khi tên
  // đang NULL; đã có tên thì ném ALREADY_SET, tầng nào cũng không sửa được.
  // Qua thêm BỘ LỌC TÊN ở server (kiểm tra chính ở đây, client không tự
  // quyết): giả danh -> BAD_NAME với câu báo riêng, tục tĩu -> BAD_NAME.
  async function setDisplayName(accountId, rawName) {
    const name = cleanDisplayName(rawName);
    if (!name) {
      const e = new Error('Tên không hợp lệ: 3–20 ký tự, chỉ chữ, số và khoảng trắng');
      e.code = 'INVALID_NAME';
      throw e;
    }
    const filt = nameFilter.checkName(name);
    if (!filt.ok) {
      const e = new Error(filt.reason === 'reserved'
        ? 'Tên này dễ gây nhầm lẫn với quản trị viên hoặc nhân vật của sảnh — chọn tên khác nhé'
        : 'Tên này chứa từ không phù hợp — chọn tên khác nhé');
      e.code = 'BAD_NAME';
      throw e;
    }
    return db.setDisplayName(accountId, name, displayNameNorm(name));
  }

  return {
    registerByTelegram, resetPasswordByTelegram, getByTelegram,
    verifyLogin, setDisplayName, pickLoginUsername,
    checkChosenUsername, registerWithCredentials, setPasswordByTelegram,
    _generatePassword: generatePassword, _cleanDisplayName: cleanDisplayName,
    _validateUsernameFormat: validateUsernameFormat, _suggestUsername: suggestUsername,
    _suggestionAvoidingFilter: suggestionAvoidingFilter,
  };
}

// Singleton cho server thật (dùng db singleton).
const { db } = require('./db');
const singleton = createDbAccounts(db);

module.exports = { createDbAccounts, ...singleton };
