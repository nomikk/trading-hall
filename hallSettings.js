// Cài đặt toàn cục của sảnh cho ADMIN PANEL LỚP 1 (Diego chốt
// 09/12/2026): độ sáng tổng thể + màu sàn + màu thảm + màu tường + chữ
// banner sân khấu. Lớp 1 CHỈ là cài đặt toàn cục — dời đồ/NPC là lớp 2.
//
// Lưu trữ: MỘT bản ghi duy nhất trong bảng settings (key 'hall_settings',
// JSON) qua adapter db.js — có DATABASE_URL thì bền trong Neon, không có
// thì adapter in-memory như mọi store khác. Server là chốt validate cuối:
// màu phải đúng hex #rrggbb, độ sáng kẹp trong [0.5, 2.0], chữ banner bỏ
// ký tự điều khiển + cắt ở 42 ký tự (đúng trần drawBanner phía client vẽ).
//
// Giá trị MẶC ĐỊNH = diện mạo sảnh TRƯỚC khi có panel, để bản lưu đầu
// tiên cho ra hình ảnh y hệt:
//  - brightness 1.38: đúng renderer.toneMappingExposure đang dùng.
//  - floor '#ffffff': vật liệu sàn (texture gỗ) đang để màu mặc định
//    trắng = không nhuộm thêm; đổi màu = nhuộm (tint) lên texture gỗ.
//  - carpet '#8a3049': đúng màu thảm đỏ hiện tại (flatMat 0x8a3049).
//  - wall '#ffffff': vật liệu tường (gradient kem) đang không nhuộm.
//  - banner '': client tự vẽ chữ mặc định 'HỘI TRƯỜNG TRADING'.
const SETTINGS_KEY = 'hall_settings';
const BRIGHTNESS_MIN = 0.5;
const BRIGHTNESS_MAX = 2.0;
const BANNER_MAX = 42;

const DEFAULTS = Object.freeze({
  brightness: 1.38,
  floor: '#ffffff',
  carpet: '#8a3049',
  wall: '#ffffff',
  banner: '',
});

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

// validate(input) -> bộ cài đặt sạch (thiếu trường nào lấy mặc định)
// hoặc null khi có trường SAI ĐỊNH DẠNG (màu không phải hex, độ sáng
// không phải số, banner không phải chuỗi) — tầng gọi phải từ chối.
function validate(input) {
  if (!input || typeof input !== 'object') return null;
  const out = { ...DEFAULTS };
  if (input.brightness !== undefined) {
    const b = Number(input.brightness);
    if (!Number.isFinite(b)) return null;
    out.brightness = Math.round(
      Math.min(BRIGHTNESS_MAX, Math.max(BRIGHTNESS_MIN, b)) * 100) / 100;
  }
  for (const key of ['floor', 'carpet', 'wall']) {
    if (input[key] !== undefined) {
      if (typeof input[key] !== 'string' || !HEX_RE.test(input[key])) return null;
      out[key] = input[key].toLowerCase();
    }
  }
  if (input.banner !== undefined) {
    if (typeof input.banner !== 'string') return null;
    out.banner = input.banner
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .trim().slice(0, BANNER_MAX);
  }
  return out;
}

function createHallSettings(db) {
  let cache = { ...DEFAULTS };
  // Đọc bản đã lưu (boot phòng / lần đầu) — DB lỗi hoặc JSON hỏng thì
  // giữ mặc định, sảnh không bao giờ sập vì cài đặt.
  async function load() {
    try {
      const raw = await db.getSetting(SETTINGS_KEY);
      if (raw) {
        const parsed = validate(JSON.parse(raw));
        if (parsed) cache = parsed;
      }
    } catch { /* giữ mặc định */ }
    return { ...cache };
  }
  function get() { return { ...cache }; }
  async function save(input) {
    const v = validate(input);
    if (!v) return null;
    cache = v;
    await db.setSetting(SETTINGS_KEY, JSON.stringify(v));
    return { ...cache };
  }
  async function reset() { return save({ ...DEFAULTS }); }
  return { load, get, save, reset, DEFAULTS };
}

// Singleton cho server thật (dùng db singleton).
const { db } = require('./db');
const singleton = createHallSettings(db);

module.exports = {
  createHallSettings, validate, DEFAULTS,
  SETTINGS_KEY, BRIGHTNESS_MIN, BRIGHTNESS_MAX, BANNER_MAX,
  ...singleton,
};
