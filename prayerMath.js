// Lời khấn dâng hương + toán camera cutscene + bảng Quick Navigator —
// HÀM THUẦN/DỮ LIỆU dùng chung server + client + test.
// File này tồn tại ở CẢ server/prayerMath.js và client/prayerMath.js với
// nội dung GIỐNG HỆT (repo phẳng trên Render gộp về một file) — sửa thì
// sửa cả hai, có test khóa việc này.
// Danh sách lời khấn: DIEGO ĐÃ DUYỆT NGUYÊN VĂN ngày 2026-12-08 (backlog
// Mục 3) — không sửa một chữ nào.
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.PrayerMath = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const PRAYER_COMMON = [
    'Khấn ông địa phù hộ, nến xanh phủ kín màn hình.',
    'Cầu cho tay không run, lệnh không vội, tâm không loạn.',
    'Xin cho con cắt lỗ đúng lúc, chốt lời không tham.',
    'Hôm nay con chỉ xin hòa vốn, lãi là lộc thêm.',
    'Cầu cho con ngủ ngon, không giật mình mở app lúc 2 giờ sáng.',
    'All money back my home!!!',
  ];
  const PRAYER_RARE = [
    'Con cháy gần hết rồi, xin một nến thần cứu con về bờ.',
    'Lạy ông, con xin đảo chiều ngay tại đây — con hứa về bờ là nghỉ.',
    'Tài khoản con còn dưới 10 đô, xin lộc rơi lộc vãi cho con hồi sinh.',
    'Con xin lấy vía Loki bẻ cong dòng thời gian, cho cây nến này quay đầu.',
    'Đốt hết vận xui hôm nay vào lư này, mai con làm lại từ đầu.',
  ];

  // Xác suất ô HIẾM xuất hiện trong bảng chọn khấn — CÙNG đường cong với
  // tỉ lệ LẠY (pLay phía client): PnL >= 0 -> 20%; lỗ càng sâu càng tăng,
  // tiệm cận tối đa 30% (Diego hạ trần từ 70% xuống 30% ngày 09/12):
  // p = 0.20 + 0.10 * loss/(loss + 250).
  // Mốc: 0 -> 0.20 · -250 -> 0.25 · -1500 -> ~0.2857.
  function pRare(pnl) {
    const loss = Math.max(0, -(pnl || 0));
    return 0.20 + 0.10 * (loss / (loss + 250));
  }

  // Tung ô hiếm MỘT LẦN cho một lần mở bảng: rng tiêm được để test gieo
  // hạt (mặc định Math.random). Trả câu hiếm cụ thể, hoặc null nếu ô
  // hiếm không xuất hiện. Hai lượt rút: cổng xác suất pRare trước, trúng
  // mới rút chọn câu trong kho hiếm.
  function rollRare(pnl, rng) {
    const rand = typeof rng === 'function' ? rng : Math.random;
    if (rand() >= pRare(pnl)) return null;
    return PRAYER_RARE[Math.floor(rand() * PRAYER_RARE.length)];
  }

  // ---- Camera cutscene dâng hương (backlog Mục 2) ----
  // Tâm khung = TRUNG ĐIỂM đoạn người khấn <-> lư hương. Khoảng cách theo
  // fit-to-frame: dist = (sep/2)/tan(fov/2) + biên an toàn 1.6, kẹp
  // [4.5, 11]. Hướng camera: thành phần chính VUÔNG GÓC trục người–lư
  // (thấy cả hai sóng đôi) + thành phần phụ hướng vào trong sảnh (tâm
  // phòng) để camera không bao giờ ra sau lư/tường trước. Hai phía
  // trái/phải đều được dựng thử; phía thắng là phía camera ở trong sảnh
  // và xa các vật cản lớn tĩnh nhất (điểm trừ nếu ra khỏi biên sảnh).
  const CAM_MARGIN = 1.6;
  const CAM_MIN = 4.5;
  const CAM_MAX = 11;
  const CAM_OBSTACLES = [
    { x: 14.6, z: 16.9 },   // kệ sách (tường trước, phía đông)
    { x: -18.6, z: 16.6 },  // chậu cây góc tây-trước
    { x: 18.6, z: 16.6 },   // chậu cây góc đông-trước
    { x: 18.3, z: 9.8 },    // sofa/NPC trợ cấp
    { x: -17.55, z: 10.4 }, // quầy cafe/Mây
  ];
  function incenseCamFrame(px, pz, bx, bz, fovDeg) {
    const sep = Math.hypot(px - bx, pz - bz);
    const midX = (px + bx) / 2;
    const midZ = (pz + bz) / 2;
    const fov = ((fovDeg || 72) * Math.PI) / 180;
    let dist = (sep / 2) / Math.tan(fov / 2) + CAM_MARGIN;
    dist = Math.max(CAM_MIN, Math.min(CAM_MAX, dist));
    // Trục người–lư (từ lư về người); người đứng trùng lư -> trục mặc
    // định hướng thẳng vào sảnh.
    let ax = px - bx;
    let az = pz - bz;
    const alen = Math.hypot(ax, az);
    if (alen < 1e-6) { ax = 0; az = -1; } else { ax /= alen; az /= alen; }
    // Hướng "vào trong sảnh" từ trung điểm: về phía tâm phòng (0,0).
    let rx = -midX;
    let rz = -midZ;
    const rlen = Math.hypot(rx, rz) || 1;
    rx /= rlen; rz /= rlen;
    const candidates = [];
    for (const sgn of [1, -1]) {
      // Vuông góc với trục, hai phía trái/phải.
      const qx = -az * sgn;
      const qz = ax * sgn;
      let dx = qx + rx * 0.5;
      let dz = qz + rz * 0.5;
      const dl = Math.hypot(dx, dz) || 1;
      dx /= dl; dz /= dl;
      const camX = midX + dx * dist;
      const camZ = midZ + dz * dist;
      // Điểm: khoảng trống tới vật cản gần nhất; trừ nặng nếu camera lọt
      // ra ngoài biên sảnh (tường sẽ che khung hình).
      let clearance = Infinity;
      for (const o of CAM_OBSTACLES) {
        clearance = Math.min(clearance, Math.hypot(camX - o.x, camZ - o.z));
      }
      let score = clearance;
      if (Math.abs(camX) > 17.8) score -= (Math.abs(camX) - 17.8) * 10;
      if (camZ > 16.4) score -= (camZ - 16.4) * 10;
      if (camZ < -16.5) score -= (-16.5 - camZ) * 10;
      candidates.push({ camX, camZ, score });
    }
    const win = candidates[0].score >= candidates[1].score ? candidates[0] : candidates[1];
    return {
      midX, midZ, sep, dist,
      camX: win.camX, camY: 1.7 + dist * 0.14, camZ: win.camZ,
      lookX: midX, lookY: 1.05, lookZ: midZ,
    };
  }

  // ---- Quick Navigator (backlog Mục 4) ----
  // 8 điểm đến cho thiết bị cảm ứng: điểm đứng định sẵn (x, z), điểm nhìn
  // (lookX, lookZ — client tính yaw/camYaw từ hai điểm này), hành động mở
  // thẳng sau khi tới nơi. Hai zone 'seat' mang seatId của ghế có sẵn
  // trong SEATS phía client (ngồi xuống trong cùng thao tác).
  // BẢN GỐC nằm ở đây; server/layout.js re-export lại đúng bảng này và
  // test khóa hai phía khớp nhau.
  const NAV_ZONES = [
    { id: 'may', icon: '☕', label: 'Mây', x: -16.0, z: 10.4, lookX: -17.55, lookZ: 10.4, action: 'may' },
    { id: 'welfare', icon: '💵', label: 'Trợ cấp', x: 16.6, z: 9.8, lookX: 18.3, lookZ: 9.8, action: 'welfare' },
    { id: 'incense', icon: '🪔', label: 'Dâng hương', x: 0, z: 14.4, lookX: 0, lookZ: 16.6, action: 'incense' },
    { id: 'shelf', icon: '📚', label: 'Kệ sách', x: 14.6, z: 15.0, lookX: 14.6, lookZ: 16.9, action: 'shelf' },
    { id: 'closet', icon: '🔧', label: 'Tủ đồ', x: -15.9, z: -13.8, lookX: -17.55, lookZ: -13.8, action: 'closet' },
    { id: 'screen', icon: '📊', label: 'Màn hình lớn', x: 0, z: -9.5, lookX: 0, lookZ: -15, action: 'screen' },
    { id: 'sofa', icon: '🛋️', label: 'Sofa', x: 14.4, z: 8.2, lookX: 16.3, lookZ: 9.0, action: 'seat', seatId: 'sofa_2' },
    { id: 'meeting', icon: '💺', label: 'Khu họp', x: -2.8, z: -4.9, lookX: 0, lookZ: -15, action: 'seat', seatId: 'chair_8' },
  ];

  // Nhận diện thiết bị cảm ứng (hàm thuần, tiêm window/navigator giả để
  // test): có 'ontouchstart' hoặc maxTouchPoints > 0.
  function isTouchDevice(winLike, navLike) {
    if (winLike && 'ontouchstart' in winLike) return true;
    if (navLike && typeof navLike.maxTouchPoints === 'number' && navLike.maxTouchPoints > 0) return true;
    return false;
  }

  return {
    PRAYER_COMMON, PRAYER_RARE, pRare, rollRare,
    incenseCamFrame, CAM_MIN, CAM_MAX,
    NAV_ZONES, isTouchDevice,
  };
});
