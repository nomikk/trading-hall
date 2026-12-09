// Bố cục sảnh dùng chung cho NPC simulation phía server.
// Đã port nguyên xi theo bản Single Test (Hall3D.tsx + style.ts): phòng
// x -20.5..20.5, z -18..18, trần 13; sân khấu phía bắc (z âm) cao 0.9;
// sàn cao (deck) phía đông cao 0.5. Client (client/main.js) dựng sảnh 3D
// theo đúng các tọa độ này.
// Quy ước yaw (khớp avatar bản Single, mặt trước của model là -z):
// hướng nhìn của yaw θ là (-sin θ, -cos θ); faceYaw(dx,dz) = atan2(-dx,-dz).

const HALL = { minX: -18.4, maxX: 18.4, minZ: -16.8, maxZ: 16.9 };

const STAGE = { x: 14.5, zMin: -17.8, zMax: -11.6, h: 0.9 };
const DECK = { xMin: 11, xMax: 18.8, zMin: -9.5, zMax: -1, h: 0.5 };

// Cao độ mặt đất — port nguyên xi groundHeight() của bản Single: sân khấu,
// 3 bậc thang đặc phía trước sân khấu (|x| <= 2.5), sàn cao + dải bậc dốc.
function groundHeight(x, z) {
  if (Math.abs(x) <= STAGE.x && z >= STAGE.zMin && z <= STAGE.zMax) return STAGE.h;
  if (Math.abs(x) <= 2.5 && z > STAGE.zMax && z <= STAGE.zMax + 2.34) {
    const d = z - STAGE.zMax;
    if (d <= 0.78) return STAGE.h;
    if (d <= 1.56) return 0.6;
    return 0.3;
  }
  if (z >= DECK.zMin && z <= DECK.zMax) {
    if (x >= DECK.xMin && x <= DECK.xMax) return DECK.h;
    if (x >= 9.9 && x < DECK.xMin) return (DECK.h * (x - 9.9)) / 1.1; // dải bậc dốc
  }
  return 0;
}

const faceYaw = (dx, dz) => Math.atan2(-dx, -dz);

// Kho dụng cụ: áp tường TÂY, sườn nam sân khấu (điểm đứng lấy/cất đồ của
// bản Single). NPC quay mặt vào kho (yaw π/2) khi lấy/cất.
const CLOSET = { x: -17.55, z: -13.8, doorX: -17.55, doorZ: -13.8 };

// NPC Mây (pha chế): đứng TĨNH ngay trước quầy cafe (quầy ở x≈-18.85, mặt
// trước hướng +x), đối diện khách tới quầy. Client dựng avatar tại đúng điểm
// này; server dùng để kiểm tra khoảng cách khi mở phiên trò chuyện.
const MAY = { x: -17.55, z: 10.4 };

// Khu DÂNG HƯƠNG: lư hương lớn đặt giữa tường trước (z≈16.6), ngay dưới bức
// tranh lớn, trên trục thảm đỏ — góc yên tĩnh gần lối vào sảnh. Server dùng
// điểm này để kiểm tra khoảng cách + cooldown khi nhận 'incense:offer'.
const INCENSE = { x: 0, z: 16.6 };

// Nhân viên TRỢ CẤP XÃ HỘI: NGỒI trên sofa lounge CÓ SẴN phía ĐÔNG của khu
// lounge nam-đông — chiếc sofa TỰA VÀO TƯỜNG đông (addSofa(18.35, 9, π/2)
// phía client: lưng áp tường x≈19.4, mặt hướng −x về phía bàn dài); NPC
// chiếm chỗ ngồi đầu nam sofa_1 cũ tại 18.3, 9.8, chỗ sofa_0 ở đầu bắc
// vẫn để người chơi ngồi; sofa_3 của sofa tây đã trả lại cho người chơi.
// Tĩnh như Mây, không chat — chỉ mở panel trợ cấp. Server kiểm tra khoảng
// cách khi nhận 'welfare:get'.
// (Lịch sử dời chỗ: bàn quầy x=5.2 -> sofa dựng tạm trước kệ sách 14.6,15.55
// -> sofa lounge tây -> sofa lounge ĐÔNG tựa tường, theo yêu cầu của
// Diego 08/12.)
const WELFARE = { x: 18.3, z: 9.8 };

// BẢNG THÔNG BÁO: bảng gỗ treo trên tường trước phía TÂY (vật thể ở client
// tại (-14.6, 3.55, 17.85)); điểm đứng đọc ở trước bảng, đối xứng với điểm
// kệ sách phía đông (14.6, 16.9). Người chơi bấm E tại đây mở panel đọc
// bảng (box nội quy + bảng điểm danh dâng hương). Server kiểm tra khoảng
// cách khi nhận 'notice:get'.
const NOTICE = { x: -14.6, z: 16.9 };

// 3 bàn ăn tròn khu cà phê (phía tây) — bản Single.
const DINING_TABLES = [
  { x: -14, z: 5.2 },
  { x: -12.2, z: 10.6 },
  { x: -15.4, z: 13.4 },
];

// Ghế đôn quanh bàn ăn = ghế nghỉ của NPC (và người chơi ngồi được).
// Thứ tự sinh + công thức PHẢI khớp client/main.js để id trùng nhau.
const STOOLS = [];
for (const t of DINING_TABLES) {
  for (let s = 0; s < 4; s++) {
    const a = (s / 4) * Math.PI * 2 + 0.4;
    STOOLS.push({
      id: `stool_${STOOLS.length}`,
      x: t.x + Math.cos(a) * 1.85,
      z: t.z + Math.sin(a) * 1.85,
      rotY: Math.atan2(Math.cos(a), Math.sin(a)), // quay mặt vào bàn
    });
  }
}

// Điểm đứng lau kính: đủ 8 cửa sổ của bản Single (đã gồm yaw quay vào kính).
const WINDOW_SPOTS = [
  { x: -18.25, z: -6, yaw: Math.PI / 2 },   // tường tây
  { x: -18.25, z: 3, yaw: Math.PI / 2 },
  { x: -18.25, z: 13.9, yaw: Math.PI / 2 }, // cửa tây nam, né đầu quầy
  { x: 18.25, z: -6, yaw: -Math.PI / 2 },   // tường đông (đứng trên sàn cao)
  { x: 18.25, z: 3, yaw: -Math.PI / 2 },
  { x: 18.25, z: 12, yaw: -Math.PI / 2 },
  { x: -8.5, z: 16.85, yaw: Math.PI },      // tường trước
  { x: 8.5, z: 16.85, yaw: Math.PI },
];

// Điểm đứng tưới cây: 6 chậu cây của bản Single (x,z = điểm đứng; tx,tz = chậu).
const PLANT_SPOTS = [
  { x: -17.35, z: 15.75, tx: -18.6, tz: 16.6 },
  { x: 17.35, z: 15.75, tx: 18.6, tz: 16.6 },
  { x: -17.6, z: -9.6, tx: -18.6, tz: -10.8 },
  { x: -10.6, z: 15.35, tx: -10.6, tz: 16.6 },
  { x: 10.35, z: -0.2, tx: 11.5, tz: -0.2 },
  { x: 17.0, z: -8.9, tx: 18.15, tz: -8.9 }, // chậu trên sàn cao
].map((s) => ({ x: s.x, z: s.z, yaw: faceYaw(s.tx - s.x, s.tz - s.z) }));

// Điểm đứng lau bàn cố định của bản Single: mặt quầy cà phê (3 đoạn), bàn
// dài lounge 2 phía, bàn phụ sàn cao, 2 bàn đèn phía tây.
const TABLE_SPOTS = [
  { x: -17.75, z: 6.2, yaw: Math.PI / 2 },
  { x: -17.75, z: 9.0, yaw: Math.PI / 2 },
  { x: -17.75, z: 11.8, yaw: Math.PI / 2 },
  { x: 15.45, z: 9, yaw: -Math.PI / 2 },  // bàn dài lounge, phía tây
  { x: 17.25, z: 9, yaw: Math.PI / 2 },   // bàn dài lounge, phía đông
  { x: 15, z: -7.7, yaw: Math.PI },      // bàn phụ trên sàn cao
  { x: -9.15, z: 1.5, yaw: Math.PI / 2 }, // 2 bàn đèn phía tây
  { x: -9.15, z: 6.5, yaw: Math.PI / 2 },
];

// Điểm đứng lau quanh 3 bàn ăn tròn: đứng ở rìa 1.62m, quay mặt vào bàn;
// vài góc quanh hướng về tâm phòng để NPC không phải đứng xuyên đồ đạc.
const DINING_SPOTS = [];
for (const t of DINING_TABLES) {
  const a0 = Math.atan2(-t.z, -t.x);
  for (const da of [0, 1.0, -1.0]) {
    const a = a0 + da;
    DINING_SPOTS.push({
      x: t.x + Math.cos(a) * 1.62,
      z: t.z + Math.sin(a) * 1.62,
      yaw: faceYaw(-Math.cos(a), -Math.sin(a)),
    });
  }
}

// Điểm đứng chùi ghế của bản Single: 18 ghế họp (đứng sau ghế, quay về
// sân khấu) + 2 ghế bành sàn cao + 4 chỗ sofa dài lounge.
const CHAIR_SPOTS = [];
for (let row = 0; row < 3; row++) {
  for (const cx of [-8.4, -5.6, -2.8, 2.8, 5.6, 8.4]) {
    CHAIR_SPOTS.push({ x: cx, z: -7.6 + row * 2.7 + 1.05, yaw: 0 });
  }
}
CHAIR_SPOTS.push({ x: 13.1, z: -7.55, yaw: Math.PI }); // 2 ghế bành sàn cao
CHAIR_SPOTS.push({ x: 16.9, z: -7.55, yaw: Math.PI });
CHAIR_SPOTS.push({ x: 15.45, z: 8.2, yaw: -Math.PI / 2 }); // sofa dài: 2 chỗ/phía
CHAIR_SPOTS.push({ x: 15.45, z: 9.8, yaw: -Math.PI / 2 });
CHAIR_SPOTS.push({ x: 17.25, z: 8.2, yaw: Math.PI / 2 });
CHAIR_SPOTS.push({ x: 17.25, z: 9.8, yaw: Math.PI / 2 });

// Điểm đứng chùi 12 ghế đôn: đứng ngoài ghế (rìa 2.47m từ tâm bàn), quay
// mặt vào ghế — cùng công thức bản Single.
const STOOL_SPOTS = [];
for (const t of DINING_TABLES) {
  for (let s = 0; s < 4; s++) {
    const a = (s / 4) * Math.PI * 2 + 0.4;
    STOOL_SPOTS.push({
      x: t.x + Math.cos(a) * 2.47,
      z: t.z + Math.sin(a) * 2.47,
      yaw: faceYaw(-Math.cos(a), -Math.sin(a)),
    });
  }
}

// 10 khu sàn cho route lau sàn (tâm khu) — nguyên xi MOP_AREAS bản Single.
const FLOOR_ZONES = [
  { x: 0, z: 5.5 }, { x: -4, z: 13.2 }, { x: 5, z: 13 }, { x: -16.2, z: -3 },
  { x: 0, z: -10.1 }, { x: 12.6, z: 13.8 }, { x: -13.5, z: 8.3 }, { x: 15, z: -5.4 },
  { x: 16.9, z: 1.0 }, { x: 0, z: 16.0 },
];

// Bảng điểm đến Quick Navigator (backlog Mục 4): bản gốc ở prayerMath.js
// (module dùng chung server + client), layout chỉ re-export để mọi phía
// (server, client qua bản sao client/prayerMath.js, test) khớp một nguồn.
const { NAV_ZONES } = require('./prayerMath');

module.exports = {
  HALL, CLOSET, MAY, INCENSE, WELFARE, NOTICE, STOOLS, WINDOW_SPOTS, PLANT_SPOTS, TABLE_SPOTS, DINING_SPOTS,
  CHAIR_SPOTS, STOOL_SPOTS, FLOOR_ZONES, NAV_ZONES, floorYAt: groundHeight,
};
