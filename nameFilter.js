// Bộ lọc tên NHẸ (Diego chốt 09/12/2026) — áp cho TÊN ĐĂNG NHẬP tự chọn
// qua bot và TÊN HIỂN THỊ đặt lần đầu trên web. Mục đích: chặn giả danh
// (admin/mod/chủ sảnh/NPC) và từ tục tĩu THƯỜNG QUY. Cố ý nhẹ: danh sách
// gọn, không quét ngược tài khoản đã tồn tại, không áp cho chat.
//
// Chuẩn hóa trước khi so: chữ thường + bỏ dấu tiếng Việt (đ -> d, NFD
// tách dấu) + bỏ ký tự ngăn cách (khoảng trắng, _, ., -) — nên "Ad.min",
// "àdmín" hay "ad min" đều bị bắt như "admin".
//
// Hai kiểu so khớp:
//  - Từ DÀI (giả danh chính + tục tĩu): so "chứa" trên chuỗi đã chuẩn hóa.
//  - Từ NGẮN dễ oan ('mod', 'may'): chỉ chặn khi là TOÀN BỘ tên hoặc một
//    TOKEN tách biệt (ngăn cách bởi khoảng trắng/_/./-) — 'may' chặn
//    nhưng 'maya'/'may123' đi qua; 'mod' chặn nhưng 'modz' đi qua.

// Bỏ dấu tiếng Việt: đ/Đ không tự tách bằng NFD nên thay tay trước.
function stripDiacritics(s) {
  return String(s || '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function normalizeName(raw) {
  return stripDiacritics(String(raw || '').toLowerCase())
    .replace(/[\s_.\-]+/g, '');
}

function tokensOf(raw) {
  return stripDiacritics(String(raw || '').toLowerCase())
    .split(/[\s_.\-]+/).filter(Boolean);
}

// Giả danh — so "chứa" (đã chuẩn hóa, bỏ dấu): tên chủ sảnh 'nomikk' và
// các vai hệ thống. 'may'/'mod' nằm ở nhóm token bên dưới vì quá ngắn.
const RESERVED_CONTAINS = [
  'admin', 'administrator', 'quantri', 'quanly',
  'moderator', 'support', 'hotro', 'system', 'hethong',
  'nomikk',
];
// Giả danh — chỉ khớp token tách biệt hoặc toàn bộ tên.
const RESERVED_TOKENS = ['mod', 'may'];
// Tục tĩu thường quy (dạng đã bỏ dấu) — so "chứa".
const PROFANITY_CONTAINS = [
  'ditme', 'dit', 'duma', 'lon', 'cac', 'buoi', 'deo', 'chich',
  'fuck', 'shit', 'bitch', 'dick', 'cock', 'cunt', 'porn', 'sex',
];

// checkName(raw) -> { ok: true } | { ok: false, reason: 'reserved' | 'profanity' }
function checkName(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return { ok: true };
  const norm = normalizeName(raw);
  for (const w of RESERVED_CONTAINS) {
    if (norm.includes(w)) return { ok: false, reason: 'reserved' };
  }
  const tokens = tokensOf(raw);
  for (const w of RESERVED_TOKENS) {
    if (tokens.includes(w)) return { ok: false, reason: 'reserved' };
  }
  for (const w of PROFANITY_CONTAINS) {
    if (norm.includes(w)) return { ok: false, reason: 'profanity' };
  }
  return { ok: true };
}

module.exports = {
  checkName, normalizeName, tokensOf, stripDiacritics,
  RESERVED_CONTAINS, RESERVED_TOKENS, PROFANITY_CONTAINS,
};
