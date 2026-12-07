// Bố cục sảnh dùng chung cho NPC simulation phía server.
// Client (client/main.js) dựng sảnh 3D theo đúng các tọa độ này.
// Đơn vị: mét. Sảnh x: -22..22, z: -15..15. Sân khấu ở phía bắc (z âm).

const HALL = { minX: -21.4, maxX: 21.4, minZ: -14.4, maxZ: 14.4 };

// Kho dụng cụ: áp tường tây, sườn nam sân khấu (không che màn hình trái).
const CLOSET = { x: -19.8, z: -7.2, doorX: -17.9, doorZ: -7.2 };

// Ghế họp: 4 hàng x 10 ghế, quay mặt về sân khấu (hướng -z), lối đi giữa.
const CHAIRS = [];
for (const rz of [-4, -1, 2, 5]) {
  for (const cx of [-7.5, -6, -4.5, -3, -1.5, 1.5, 3, 4.5, 6, 7.5]) {
    CHAIRS.push({ id: `chair_${CHAIRS.length}`, x: cx, z: rz, rotY: Math.PI });
  }
}

// Ghế đôn khu cafe (phía tây) quanh 3 bàn tròn — NPC ngồi nghỉ tại đây, người chơi cũng ngồi được.
const CAFE_TABLES = [
  { x: -16, z: -2 },
  { x: -16, z: 3 },
  { x: -12.5, z: 0.5 },
];
const STOOLS = [];
for (const t of CAFE_TABLES) {
  for (const [dx, dz] of [[1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1]]) {
    STOOLS.push({ id: `stool_${STOOLS.length}`, x: t.x + dx, z: t.z + dz, rotY: Math.atan2(-dx, -dz) });
  }
}

// Lounge phía đông: sàn nâng +0.5, bàn dài + sofa.
const LOUNGE = { minX: 12, maxX: 21.4, minZ: -4, maxZ: 6, y: 0.5 };
const LOUNGE_TABLE = { x: 16.7, z: 1 };
const SOFAS = [
  { id: 'sofa_0', x: 16.7, z: -0.6, rotY: 0 },
  { id: 'sofa_1', x: 16.7, z: 2.6, rotY: Math.PI },
  { id: 'sofa_2', x: 14.9, z: 1, rotY: Math.PI / 2 },
  { id: 'sofa_3', x: 18.5, z: 1, rotY: -Math.PI / 2 },
];

// Cửa sổ: tường đông (4), tường tây (3), tường nam (2). NPC đứng phía trong lau.
const WINDOWS = [
  { x: 21.2, z: -12 }, { x: 21.2, z: -6 }, { x: 21.2, z: 0 }, { x: 21.2, z: 6 },
  { x: -21.2, z: -12 }, { x: -21.2, z: 0 }, { x: -21.2, z: 9 },
  { x: -10, z: 14.2 }, { x: 10, z: 14.2 },
];

// Chậu cây các góc + gần cột.
const PLANTS = [
  { x: -20, z: 12.5 }, { x: 20, z: 12.5 }, { x: -20, z: -13 },
  { x: 20, z: -13 }, { x: 10, z: -8.5 }, { x: -10.5, z: 12.5 },
];

// Mọi bàn trong sảnh (route lau bàn quét toàn bộ danh sách này).
const TABLES = [
  ...CAFE_TABLES.map((t) => ({ x: t.x, z: t.z })),
  { x: -20.2, z: 2 },              // mặt quầy cafe
  { x: LOUNGE_TABLE.x, z: LOUNGE_TABLE.z }, // bàn dài lounge
  { x: 13.2, z: 5.2 },             // bàn phụ lounge
  { x: 20.2, z: 5.2 },             // bàn phụ lounge
  { x: -9, z: -12 },               // bàn phụ cạnh sân khấu
];

// 10 vùng sàn cho route lau sàn, gồm cả sàn nâng lounge.
const FLOOR_ZONES = [
  { x: 0, z: -7 }, { x: -6, z: 8 }, { x: 6, z: 8 }, { x: 0, z: 11 },
  { x: -14, z: 8 }, { x: -14, z: -5 }, { x: 8, z: -6 }, { x: -3, z: -8 },
  { x: 16.7, z: 1, y: 0.5 }, { x: 5, z: -2 },
];

function floorYAt(x, z) {
  if (x >= LOUNGE.minX && x <= LOUNGE.maxX && z >= LOUNGE.minZ && z <= LOUNGE.maxZ) return LOUNGE.y;
  if (z <= -10.5) return 0.6; // sân khấu
  return 0;
}

// Điểm đứng làm việc: lùi về phía tâm phòng 0.8m so với vật mục tiêu.
function standPoint(t, dist = 0.85) {
  const len = Math.hypot(t.x, t.z) || 1;
  return { x: t.x - (t.x / len) * dist, z: t.z - (t.z / len) * dist };
}

module.exports = { HALL, CLOSET, CHAIRS, CAFE_TABLES, STOOLS, LOUNGE, LOUNGE_TABLE, SOFAS, WINDOWS, PLANTS, TABLES, FLOOR_ZONES, floorYAt, standPoint };
