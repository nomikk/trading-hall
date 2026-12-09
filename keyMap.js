// Ánh xạ phím CHƠI GAME theo event.code (vị trí phím VẬT LÝ) — hàm thuần
// dùng chung client + test. Lý do (Diego báo 09/12/2026): người dùng bật
// bộ gõ tiếng Việt (Telex/VNI) thì event.key của phím W có thể bị bộ gõ
// biến thành ký tự khác ('ư'...), game đọc theo key sẽ mất phím di
// chuyển. event.code luôn là 'KeyW' bất kể bộ gõ/bố cục bàn phím.
// Khi focus đang ở ô nhập (chat, form) -> keyFromEvent trả null để chữ
// gõ vào ô bằng bộ gõ bình thường, game KHÔNG nhận phím di chuyển.
//
// File này tồn tại ở CẢ server/keyMap.js và client/keyMap.js với nội
// dung GIỐNG HỆT (repo phẳng trên Render gộp về một file) — sửa cả hai.
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.KeyMap = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  // code (vị trí vật lý) -> phím logic mà vòng lặp game dùng.
  const CODE_TO_KEY = {
    KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyE: 'e',
    Space: ' ',
    ArrowUp: 'arrowup', ArrowDown: 'arrowdown',
    ArrowLeft: 'arrowleft', ArrowRight: 'arrowright',
    Enter: 'enter', NumpadEnter: 'enter',
  };

  function isTextTarget(target) {
    return !!target && (target.tagName === 'INPUT'
      || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
  }

  // Sự kiện phím -> phím logic ('w' | 'a' | 's' | 'd' | 'e' | ' ' |
  // 'arrowup'... | 'enter' | phím khác theo e.key thường) hoặc null khi
  // đang gõ trong ô nhập / sự kiện rỗng. Ưu tiên e.code; phím ngoài bảng
  // ánh xạ thì rơi về e.key hạ chữ thường như hành vi cũ.
  function keyFromEvent(e) {
    if (!e || isTextTarget(e.target)) return null;
    if (e.code && CODE_TO_KEY[e.code]) return CODE_TO_KEY[e.code];
    const k = typeof e.key === 'string' ? e.key.toLowerCase() : '';
    return k || null;
  }

  return { CODE_TO_KEY, isTextTarget, keyFromEvent };
});
