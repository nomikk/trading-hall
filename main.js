// Client hội trường Trading 3D (multiplayer).
// Three.js bản global (three.min.js r147) + Colyseus global, cùng origin với
// server — không dùng module/importmap để tương thích mọi trình duyệt điện
// thoại. Lớp mạng Colyseus + panel paper giữ nguyên của bản multiplayer;
// phần sảnh 3D (cảnh, ánh sáng, avatar, điều khiển) port nguyên xi từ bản
// Single Test (Hall3D.tsx + style.ts) — xem ghi chú "PORT" ở từng khối.
// Neo phong cách (style.ts bản Single): 60% gỗ ấm/kem — 30% xám chất liệu
// (da cognac, vải bố xám, thép mờ, đồng thau) — 10% nhấn xanh/đỏ Binance +
// đèn ấm. Cấm gradient xanh dương–tím huỳnh quang / xanh neon.
// Lưu ý r147: dùng renderer.outputEncoding / texture.encoding (sRGBEncoding)
// thay cho colorSpace của bản mới; renderer.physicallyCorrectLights đã bật
// nên cường độ đèn lấy theo đúng số của bản Single.

/* ============ Hằng số bố cục (port từ Hall3D.tsx, khớp server/layout.js) ============ */
const STAGE = { x: 14.5, zMin: -17.8, zMax: -11.6, h: 0.9 };
const DECK = { xMin: 11, xMax: 18.8, zMin: -9.5, zMax: -1, h: 0.5 };

const CHAIR_POS = [];
for (let row = 0; row < 3; row++) {
  for (const cx of [-8.4, -5.6, -2.8, 2.8, 5.6, 8.4]) {
    CHAIR_POS.push({ x: cx, z: -7.6 + row * 2.7 });
  }
}

// Mọi ghế trong sảnh đều ngồi được. yaw = hướng mặt (0 = về sân khấu, quy
// ước mặt trước model là -z); sitY = độ cao cộng thêm khi ngồi; standBack =
// bước ra khi đứng dậy (âm = bước ra phía trước, dùng cho sofa).
const SEATS = [];
for (const p of CHAIR_POS) {
  SEATS.push({ id: `chair_${SEATS.length}`, x: p.x, z: p.z, yaw: 0, sitY: 0.28, standBack: 1.4, meeting: true });
}
SEATS.push({ id: 'deck_0', x: 13.1, z: -6.4, yaw: 0, sitY: 0.42, standBack: 1.4 });
SEATS.push({ id: 'deck_1', x: 16.9, z: -6.4, yaw: 0, sitY: 0.42, standBack: 1.4 });
const DINING_TABLE_POS = [[-14, 5.2], [-12.2, 10.6], [-15.4, 13.4]];
for (const [tx, tz] of DINING_TABLE_POS) {
  for (let s = 0; s < 4; s++) {
    const a = (s / 4) * Math.PI * 2 + 0.4;
    SEATS.push({
      id: `stool_${SEATS.filter((x) => x.id.startsWith('stool_')).length}`,
      x: tx + Math.cos(a) * 1.85, z: tz + Math.sin(a) * 1.85,
      yaw: Math.atan2(Math.cos(a), Math.sin(a)), sitY: 0.18, standBack: 1.2,
    });
  }
}
SEATS.push({ id: 'sofa_0', x: 18.3, z: 8.2, yaw: Math.PI / 2, sitY: 0.48, standBack: -2.85 });
// Chỗ sofa_1 (18.3, 9.8 — đầu nam sofa lounge phía ĐÔNG, chiếc tựa vào
// tường đông) do NPC trợ cấp xã hội ngồi cố định nên KHÔNG đưa vào SEATS:
// người chơi không ngồi đè lên NPC được. Đầu bắc sofa_0 phía trên vẫn ngồi
// bình thường. (Sofa tây đã trả lại đủ 2 chỗ sofa_2 + sofa_3.)
SEATS.push({ id: 'sofa_2', x: 14.4, z: 8.2, yaw: -Math.PI / 2, sitY: 0.48, standBack: -3.0 });
SEATS.push({ id: 'sofa_3', x: 14.4, z: 9.8, yaw: -Math.PI / 2, sitY: 0.48, standBack: -3.0 });
SEATS.push({ id: 'sofa_4', x: 16.35, z: 6.6, yaw: Math.PI, sitY: 0.45, standBack: 1.5 });
SEATS.push({ id: 'sofa_5', x: 16.35, z: 11.4, yaw: 0, sitY: 0.45, standBack: 1.5 });
const SEAT_BY_ID = {};
for (const s of SEATS) SEAT_BY_ID[s.id] = s;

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

// Chuẩn nhân vật khóa cứng (AVATAR_STANDARD, style.ts bản Single).
const AV = {
  armAngle: 0.18, legHeight: 0.62, bodyRadius: 0.34, bodyLength: 0.5,
  bodyY: 1.05, headRadius: 0.3, headY: 1.78,
  colors: { skin: 0xf2c79b, shirt: 0xdecfa8, pants: 0x45443f, cap: 0x7a5233, shoes: 0x4a3421 },
};
// Bảng màu neo (STYLE bản Single, dạng hex số cho three).
const COL = {
  cream: 0xefe4cb, creamTop: '#f7f0de', creamBottom: '#d9c9a8',
  wood: 0x86643e, woodDark: 0x5d4630, walnutTop: '#6e5133', walnutBottom: '#46331f', woodLight: 0xb08d5f,
  leather: 0x7a5233, leatherTop: '#8a5f3a', leatherBottom: '#64432a', leatherDark: 0x573c22,
  fabric: 0x8d8578, fabricTop: '#9a927f', fabricBottom: '#7e7769',
  steel: 0x5c6066, brass: 0xa87c2a, charcoal: 0x4c463c,
  up: 0x0ecb81, down: 0xf6465d, warm: 0xf2b33d,
};
const PLAYER_COLORS = [0xc96f4a, 0x4a7fc9, 0x7fc94a, 0xc94a7f, 0x4ac9b8, 0xb8c94a, 0x9a4ac9, 0xc9a25e]; // chỉ dùng cho bìa sách trang trí

/* ============ Dữ liệu feed (khai báo TRƯỚC khi dựng màn hình — tránh lỗi TDZ) ============ */
const SYMBOLS = ['XAUUSD', 'EURUSD', 'BTCUSD'];
const candleData = { XAUUSD: [], EURUSD: [], BTCUSD: [] };
let feedStatus = {};
const screens = {}; // sym -> {canvas, ctx, tex}

/* ============ Renderer / Scene (port rig của bản Single) ============ */
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.physicallyCorrectLights = true; // khớp hành vi ánh sáng của three bản mới (r147 mặc định legacy)
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
// Anisotropy tối đa (kẹp 8 cho hiệu năng mobile): áp cho các texture lớn bị
// nhìn xiên (sàn, màn hình, menu, banner, tranh núi) để hết mờ ở góc xa.
const MAX_ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
renderer.outputEncoding = THREE.sRGBEncoding; // r147: tương đương outputColorSpace SRGB của bản Single
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.38;
renderer.shadowMap.enabled = false;
canvas.style.touchAction = 'none';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fb0dd);
scene.fog = new THREE.Fog(0xa8c0e0, 70, 170);

// FOV 72 như bản Single: nhân vật nhỏ lại, cả sảnh lọt khung hình.
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 300);

// Rig sáng lạnh/ấm của bản Single (LIGHT_RIG): nền sáng ngày lạnh từ cửa sổ
// núi; ấm bão hòa chỉ ở sân khấu + màn hình, đèn chùm và quầy cà phê.
const hemi = new THREE.HemisphereLight(new THREE.Color(0xdcebf7), 0x8a7a5f, 0.95);
scene.add(hemi);
const keyLight = new THREE.DirectionalLight(new THREE.Color(0xe9f1fb), 1.3);
keyLight.position.set(-14, 17, 6);
scene.add(keyLight);
const stageGlow = new THREE.PointLight(new THREE.Color(0xffb84d), 130, 36, 1.6);
stageGlow.position.set(0, 6.5, -13.5);
scene.add(stageGlow);
const fillLight = new THREE.PointLight(new THREE.Color(0xbdd5f2), 16, 46, 1.8);
fillLight.position.set(0, 7.5, 8);
scene.add(fillLight);
const chandelierLight = new THREE.PointLight(new THREE.Color(0xffd9a0), 70, 38, 1.7);
chandelierLight.position.set(0, 9.4, -1);
scene.add(chandelierLight);
const diningLight = new THREE.PointLight(new THREE.Color(0xffc98a), 34, 17, 1.8);
diningLight.position.set(-14, 4.4, 9);
scene.add(diningLight);

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ============ Helper vật liệu / hình học (port từ Hall3D.tsx) ============ */
function mat(color, rough = 0.85, metal = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}
function flatMat(color) {
  return new THREE.MeshStandardMaterial({
    color, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}
// Geometry DÙNG CHUNG cho các bộ phận tĩnh của avatar: mọi avatar có
// cùng kích thước chuẩn (AV) nên leg/body/arm/head/cap/brim/blob dùng
// chung 1 instance geometry cho mọi người chơi — trước đây mỗi avatar tự
// tạo bộ riêng (và không bao giờ hủy) -> bộ nhớ GPU lớn dần theo số lượt
// người ra vào. Instance dùng chung được đánh dấu userData.shared để
// disposeObject3D bỏ qua khi dọn avatar rời phòng.
const _geoCache = new Map();
function sharedGeo(key, make) {
  let g = _geoCache.get(key);
  if (!g) {
    g = make();
    g.userData.shared = true;
    _geoCache.set(key, g);
  }
  return g;
}

// Hủy GPU resources của 1 cây object (avatar rời phòng): geometry riêng
// + material + texture riêng đều dispose; geometry dùng chung và blobTex
// (texture bóng chân dùng chung) được giữ lại.
function disposeObject3D(root) {
  root.traverse((o) => {
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    const m = o.material;
    if (!m) return;
    if (m.map && m.map !== blobTex) m.map.dispose();
    m.dispose();
  });
}

function box(w, h, d, material, x, y, z, parent = scene) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function cyl(rt, rb, h, material, x, y, z, parent = scene, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
// Chuyển sắc bề mặt: canvas gradient dọc dùng chung, cache theo cặp màu.
const gradCache = new Map();
function gradMat(top, bottom, rough = 0.9) {
  const cacheKey = `${top}/${bottom}`;
  let tex = gradCache.get(cacheKey);
  if (!tex) {
    const c = document.createElement('canvas');
    c.width = 4; c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, top);
    gr.addColorStop(1, bottom);
    g.fillStyle = gr;
    g.fillRect(0, 0, 4, 128);
    tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    gradCache.set(cacheKey, tex);
  }
  return new THREE.MeshStandardMaterial({ map: tex, roughness: rough });
}
// Bóng tiếp xúc mềm dưới mọi đồ đạc (một texture radial dùng chung).
const csCanvas = document.createElement('canvas');
csCanvas.width = 128; csCanvas.height = 128;
{
  const g = csCanvas.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 8, 64, 64, 62);
  gr.addColorStop(0, 'rgba(20,12,4,0.5)');
  gr.addColorStop(0.7, 'rgba(20,12,4,0.26)');
  gr.addColorStop(1, 'rgba(20,12,4,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
}
const csMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(csCanvas), transparent: true, depthWrite: false });
function contact(x, z, w, d, gy = 0, parent = scene) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), csMat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, gy + 0.03, z);
  m.renderOrder = 1;
  parent.add(m);
}

/* ============ Canvas texture trang trí (port từ Hall3D.tsx) ============ */
function makeMountainCanvas() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#a9c8ee'); sky.addColorStop(0.45, '#d7e7f7');
  sky.addColorStop(0.72, '#f6ecd2'); sky.addColorStop(1, '#f3e3bd');
  g.fillStyle = sky; g.fillRect(0, 0, 1024, 512);
  const sun = g.createRadialGradient(760, 120, 10, 760, 120, 220);
  sun.addColorStop(0, 'rgba(255,244,200,0.95)'); sun.addColorStop(1, 'rgba(255,244,200,0)');
  g.fillStyle = sun; g.fillRect(0, 0, 1024, 512);
  const ridge = (base, amp, seed, color, alpha) => {
    g.globalAlpha = alpha; g.fillStyle = color; g.beginPath(); g.moveTo(0, 512);
    for (let x = 0; x <= 1024; x += 32) {
      const y = base - (Math.sin(x * 0.011 + seed) * amp + Math.sin(x * 0.004 + seed * 2.7) * amp * 0.7 + Math.sin(x * 0.021 + seed * 5.1) * amp * 0.3);
      g.lineTo(x, y);
    }
    g.lineTo(1024, 512); g.closePath(); g.fill(); g.globalAlpha = 1;
  };
  ridge(330, 46, 1.3, '#aebfe0', 0.75);
  ridge(385, 58, 4.1, '#8ba3cc', 0.85);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [px, py, pw] of [[150, 268, 90], [430, 240, 110], [700, 262, 95], [905, 250, 80]]) {
    g.beginPath();
    g.moveTo(px - pw / 2, py + 26); g.lineTo(px, py); g.lineTo(px + pw / 2, py + 26);
    g.lineTo(px + pw / 4, py + 14); g.lineTo(px, py + 24); g.lineTo(px - pw / 4, py + 14);
    g.closePath(); g.fill();
  }
  ridge(450, 42, 8.6, '#6d84ad', 0.9);
  const cloud = (cx, cy, rx, ry, a) => {
    const grad = g.createRadialGradient(cx, cy, 4, cx, cy, rx);
    grad.addColorStop(0, `rgba(255,255,255,${a})`); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.save(); g.translate(cx, cy); g.scale(1, ry / rx); g.translate(-cx, -cy);
    g.fillStyle = grad; g.fillRect(cx - rx, cy - rx, rx * 2, rx * 2); g.restore();
  };
  cloud(180, 330, 300, 60, 0.75); cloud(560, 380, 380, 74, 0.8); cloud(880, 320, 300, 58, 0.7);
  cloud(360, 440, 460, 80, 0.85); cloud(820, 460, 420, 76, 0.85);
  cloud(120, 130, 200, 34, 0.5); cloud(640, 90, 240, 38, 0.45);
  const haze = g.createLinearGradient(0, 400, 0, 512);
  haze.addColorStop(0, 'rgba(255,252,244,0)'); haze.addColorStop(1, 'rgba(255,252,244,0.9)');
  g.fillStyle = haze; g.fillRect(0, 400, 1024, 112);
  return c;
}
function makeArtCanvas(variant) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 352;
  const g = c.getContext('2d');
  if (variant === 0) {
    g.fillStyle = '#e8ddc4'; g.fillRect(0, 0, 512, 352);
    g.fillStyle = '#d96f32'; g.beginPath(); g.arc(360, 110, 52, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#33526e'; g.beginPath(); g.moveTo(0, 352); g.lineTo(150, 170); g.lineTo(300, 352); g.closePath(); g.fill();
    g.fillStyle = '#4d7298'; g.beginPath(); g.moveTo(170, 352); g.lineTo(330, 200); g.lineTo(512, 352); g.closePath(); g.fill();
  } else if (variant === 3) {
    // LOKI NẮM DÒNG THỜI GIAN (Diego chốt 08/12, treo ngay trên lư hương):
    // phác thảo tay nháp — nét đôi lệch nhẹ + vài đường sketch thừa, tông
    // XANH LÁ nhiều sắc độ trên nền tối sẫm, mũ sừng điểm vàng nhạt. Cố
    // tình ÍT NÉT, rõ hình: silhouette đội mũ sừng cong, hai tay nắm chùm
    // sợi timeline tỏa nhánh như rễ cây về hai phía. Random có seed cố
    // định để nét nháp ổn định giữa các lần tải trang.
    let seed = 1234567;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const jit = (v, amt) => v + (rnd() - 0.5) * amt;
    g.fillStyle = '#0b1d13'; g.fillRect(0, 0, 512, 352);
    const glow = g.createRadialGradient(256, 165, 20, 256, 165, 300);
    glow.addColorStop(0, 'rgba(46,120,70,0.38)'); glow.addColorStop(1, 'rgba(46,120,70,0)');
    g.fillStyle = glow; g.fillRect(0, 0, 512, 352);
    // 1 nét sketch (đường thẳng hoặc cong bậc 2) vẽ 2 lượt lệch nhẹ:
    // lượt dưới to + mờ, lượt trên mảnh + rõ — ra chất bút run tay.
    const stroke2 = (draw, w, col, a) => {
      for (const [lw, la, jo] of [[w * 1.8, a * 0.4, 3.2], [w, a, 1.8]]) {
        g.strokeStyle = col; g.globalAlpha = la; g.lineWidth = lw; g.lineCap = 'round';
        g.beginPath(); draw(jo); g.stroke();
      }
      g.globalAlpha = 1;
    };
    const sLine = (x1, y1, x2, y2, w, col, a) => stroke2((jo) => {
      g.moveTo(jit(x1, jo), jit(y1, jo)); g.lineTo(jit(x2, jo), jit(y2, jo));
    }, w, col, a);
    const sCurve = (x1, y1, cx, cy, x2, y2, w, col, a) => stroke2((jo) => {
      g.moveTo(jit(x1, jo), jit(y1, jo));
      g.quadraticCurveTo(jit(cx, jo * 1.4), jit(cy, jo * 1.4), jit(x2, jo), jit(y2, jo));
    }, w, col, a);
    const GREENS = ['#2f9e57', '#57cc7a', '#8ff0ae', '#1e6b3a', '#c8ffd9'];
    // Chùm sợi timeline: từ mỗi bàn tay tỏa quạt về mép tranh, kèm nhánh
    // con tách ra giữa chừng như rễ/cành. Vẽ TRƯỚC nhân vật để sợi nằm
    // sau lưng, chỉ "nắm" tại điểm bàn tay.
    const strandFan = (hx, hy, dir) => {
      const ends = [[8, 42], [2, 104], [6, 168], [2, 232], [10, 296], [26, 338]];
      ends.forEach(([ex, ey], i) => {
        const X = dir < 0 ? 512 - ex : ex;
        const col = GREENS[i % GREENS.length];
        sCurve(hx, hy, hx + dir * 90, hy + (ey - hy) * 0.25 + jit(0, 26), X, ey, 2.4, col, 0.85);
        // 1-2 nhánh con tách khỏi sợi chính
        const bx = hx + dir * (70 + rnd() * 90), by = hy + (ey - hy) * (0.35 + rnd() * 0.3);
        sCurve(bx, by, bx + dir * 46, by + jit(0, 30) - 12, bx + dir * (86 + rnd() * 40), by + jit(0, 44) - 22, 1.5, col, 0.6);
      });
    };
    strandFan(74, 224, -1);
    strandFan(438, 224, 1);
    // Hai sợi vòng cung lớn bay qua đỉnh đầu nối hai phía (nhánh timeline
    // vắt ngang trời) — nét mảnh, mờ hơn sợi chính.
    sCurve(74, 224, 150, 6, 438, 224, 1.6, '#57cc7a', 0.45);
    sCurve(74, 224, 256, 44, 438, 224, 1.4, '#2f9e57', 0.4);
    // Vòng hào quang phác sau đầu (vài nét arc đứt quãng kiểu nháp)
    for (let i = 0; i < 3; i++) {
      g.strokeStyle = '#57cc7a'; g.globalAlpha = 0.16; g.lineWidth = 2;
      g.beginPath();
      g.arc(jit(256, 3), jit(112, 3), 52 + i * 5, rnd() * 2, 3.6 + rnd() * 2);
      g.stroke();
    }
    g.globalAlpha = 1;
    // Thân nhân vật: khối tối phủ lên sợi phía sau, rồi mới viền nét sáng.
    g.fillStyle = 'rgba(5,13,9,0.92)';
    g.beginPath();
    g.ellipse(256, 116, 27, 31, 0, 0, Math.PI * 2); g.fill();
    g.beginPath();
    g.moveTo(230, 140); g.lineTo(282, 140); g.lineTo(326, 184); g.lineTo(344, 352);
    g.lineTo(168, 352); g.lineTo(186, 184); g.closePath(); g.fill();
    // Tay áo xòe ra tới bàn tay
    g.beginPath();
    g.moveTo(196, 182); g.lineTo(238, 168); g.lineTo(96, 214); g.lineTo(72, 238); g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(316, 182); g.lineTo(274, 168); g.lineTo(416, 214); g.lineTo(440, 238); g.closePath(); g.fill();
    const PALE = '#b9ffce', GOLD = '#d9b45c';
    // Viền áo choàng + cổ áo chữ V + vài nếp gấp dọc
    sLine(186, 184, 168, 352, 2.2, PALE, 0.8);
    sLine(326, 184, 344, 352, 2.2, PALE, 0.8);
    sLine(232, 142, 256, 196, 2, PALE, 0.75);
    sLine(280, 142, 256, 196, 2, PALE, 0.75);
    sLine(238, 220, 234, 340, 1.4, '#57cc7a', 0.5);
    sLine(274, 220, 280, 340, 1.4, '#57cc7a', 0.5);
    // Tay: 2 nét mép tay áo từ vai ra bàn tay
    sCurve(200, 184, 140, 196, 78, 220, 2, PALE, 0.8);
    sCurve(312, 184, 372, 196, 434, 220, 2, PALE, 0.8);
    // Bàn tay: vòng scribble nhỏ tại điểm nắm sợi
    for (const hx of [74, 438]) {
      for (let i = 0; i < 3; i++) {
        g.strokeStyle = PALE; g.globalAlpha = 0.75; g.lineWidth = 1.8;
        g.beginPath(); g.arc(jit(hx, 2.5), jit(224, 2.5), 6 + i * 2.2, rnd() * 3, 4 + rnd() * 2.2); g.stroke();
      }
    }
    g.globalAlpha = 1;
    // Đầu: vòng đầu phác bằng đa tuyến cho chất nháp (không dùng arc trơn)
    const headPts = [];
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += Math.PI / 9) {
      headPts.push([256 + Math.cos(a) * 26, 116 + Math.sin(a) * 30]);
    }
    for (let i = 0; i < headPts.length - 1; i++) {
      sLine(headPts[i][0], headPts[i][1], headPts[i + 1][0], headPts[i + 1][1], 2, PALE, 0.85);
    }
    // Mũ: vành ngang + 2 SỪNG CONG dài — nét vàng nhạt, điểm nhấn của tranh
    sCurve(228, 104, 256, 92, 284, 104, 2.6, GOLD, 0.95);
    sCurve(238, 98, 198, 34, 164, 16, 3.4, GOLD, 0.95);   // sừng trái vươn lên-ngoài
    sCurve(274, 98, 314, 34, 348, 16, 3.4, GOLD, 0.95);   // sừng phải
    sCurve(240, 104, 210, 52, 182, 34, 1.6, GOLD, 0.55);  // nét nháp thừa song song
    sCurve(272, 104, 302, 52, 330, 34, 1.6, GOLD, 0.55);
    // Viên đá nhỏ giữa mũ + mặt tối giản: 2 mắt xếch + miệng cười mỉm
    g.fillStyle = GOLD; g.globalAlpha = 0.9;
    g.beginPath(); g.moveTo(256, 88); g.lineTo(262, 97); g.lineTo(256, 106); g.lineTo(250, 97); g.closePath(); g.fill();
    g.globalAlpha = 1;
    sLine(240, 120, 251, 122.5, 2.2, PALE, 0.9);
    sLine(261, 122.5, 272, 120, 2.2, PALE, 0.9);
    sCurve(246, 136, 256, 141, 267, 135, 1.8, PALE, 0.85);
    // Vài chấm sao bụi + gạch nháp ở góc cho đủ chất bản phác
    g.fillStyle = '#8ff0ae';
    for (let i = 0; i < 26; i++) { g.globalAlpha = 0.25 + rnd() * 0.5; g.fillRect(rnd() * 512, rnd() * 352, 2, 2); }
    g.globalAlpha = 1;
    sLine(18, 330, 58, 330, 1.3, '#57cc7a', 0.4);
    sLine(18, 338, 44, 338, 1.3, '#57cc7a', 0.35);
  } else if (variant === 1) {
    g.fillStyle = '#22314f'; g.fillRect(0, 0, 512, 352);
    const cols = ['#f2b33d', '#d96f32', '#e8e4da', '#8a6844', '#b08d5f'];
    cols.forEach((col, i) => {
      g.fillStyle = col; g.beginPath();
      g.arc(80 + i * 88, 120 + (i % 2) * 90, 34 - (i % 3) * 7, 0, Math.PI * 2); g.fill();
    });
    g.strokeStyle = 'rgba(232,228,218,0.6)'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(30, 300); g.bezierCurveTo(160, 240, 330, 330, 482, 262); g.stroke();
  } else {
    g.fillStyle = '#efe9dc'; g.fillRect(0, 0, 512, 352);
    g.fillStyle = '#2e6f5e'; g.fillRect(40, 200, 432, 18);
    g.fillStyle = '#c2452d'; g.beginPath(); g.moveTo(120, 200); g.lineTo(256, 60); g.lineTo(392, 200); g.closePath(); g.fill();
    g.fillStyle = '#f2b33d'; g.fillRect(226, 130, 60, 70);
    g.fillStyle = '#33526e'; g.fillRect(70, 250, 90, 14); g.fillRect(350, 250, 90, 14);
  }
  return c;
}
function makeNoticeCanvas() {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 440;
  const g = c.getContext('2d');
  g.fillStyle = '#8a6b42'; g.fillRect(0, 0, 768, 440);
  g.fillStyle = '#6e5433'; g.fillRect(0, 0, 768, 64);
  g.fillStyle = '#f4f1ea'; g.font = "700 34px 'Avenir Next','Trebuchet MS',system-ui,sans-serif";
  g.textAlign = 'center'; g.fillText('BẢNG THÔNG BÁO', 384, 44);
  const notes = [
    [36, 92, 210, 150, '#fdf6d8', ['Họp chiến lược', 'Thứ 6 · 20:00', 'Phòng chính']],
    [276, 92, 210, 150, '#d8f3e3', ['Giải PnL tuần', 'Chốt sổ thứ 7', 'Ai cũng tham gia']],
    [516, 92, 216, 150, '#fde3ec', ['Nhắc nhẹ:', 'Luôn đặt SL/TP', 'trước khi vào lệnh']],
    [36, 268, 330, 140, '#e3ecfd', ['Chào pro mới!', 'Khu vực màn hình 2', 'cần người trực tối nay']],
    [396, 268, 336, 140, '#fff3d6', ['Quầy cà phê tự phục vụ', 'Bánh mới mỗi sáng', 'Đừng để cốc lên bàn họp']],
  ];
  for (const [x, y, w, h, col, lines] of notes) {
    g.fillStyle = col; g.fillRect(x, y, w, h);
    g.fillStyle = '#c2452d'; g.beginPath(); g.arc(x + w / 2, y + 12, 7, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2c2c34'; g.font = "600 21px 'Avenir Next','Trebuchet MS',system-ui,sans-serif"; g.textAlign = 'left';
    lines.forEach((ln, i) => g.fillText(ln, x + 14, y + 52 + i * 30));
  }
  return c;
}
function makeMenuCanvas() {
  const c = document.createElement('canvas');
  c.width = 1280; c.height = 800;
  const g = c.getContext('2d');
  g.fillStyle = '#20242e'; g.fillRect(0, 0, 1280, 800);
  g.strokeStyle = '#c9a25e'; g.lineWidth = 10; g.strokeRect(20, 20, 1240, 760);
  g.fillStyle = '#f2b33d'; g.font = "700 72px 'Avenir Next','Trebuchet MS',system-ui,sans-serif";
  g.textAlign = 'center'; g.fillText('QUẦY BÁNH & CÀ PHÊ', 640, 128);
  g.fillStyle = '#f4f1ea'; g.font = "500 54px 'Avenir Next','Trebuchet MS',system-ui,sans-serif"; g.textAlign = 'left';
  const items = [['Croissant bơ', '25'], ['Bánh mì que', '20'], ['Espresso', '25'], ['Cà phê sữa đá', '30'], ['Trà đào cam sả', '35']];
  items.forEach(([name, price], i) => {
    const y = 248 + i * 108;
    g.fillText(name, 96, y);
    g.textAlign = 'right'; g.fillText(price, 1184, y); g.textAlign = 'left';
    g.strokeStyle = 'rgba(244,241,234,0.25)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(96, y + 26); g.lineTo(1184, y + 26); g.stroke();
  });
  return c;
}
function drawBanner(g, text) {
  g.fillStyle = '#3a2a18'; g.fillRect(0, 0, 1024, 128);
  g.strokeStyle = '#f2b33d'; g.lineWidth = 6; g.strokeRect(8, 8, 1024 - 16, 128 - 16);
  g.fillStyle = '#f4f1ea'; g.font = "700 54px 'Avenir Next','Trebuchet MS',system-ui,sans-serif";
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const label = !text || text.trim() === '' ? 'HỘI TRƯỜNG TRADING' : text;
  g.fillText(label.slice(0, 42), 512, 66);
}
function makeTextSprite(text, color = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(11,15,22,0.72)';
  g.beginPath(); g.roundRect((512 - 380) / 2, 24, 380, 72, 36); g.fill();
  g.fillStyle = color; g.font = "700 44px 'Avenir Next','Trebuchet MS',system-ui,sans-serif";
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 62);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  sp.scale.set(2.6, 0.65, 1);
  return sp;
}
// Texture bóng blob dưới chân avatar (dùng chung cho mọi avatar).
const blobCanvas = document.createElement('canvas');
blobCanvas.width = 128; blobCanvas.height = 128;
{
  const g = blobCanvas.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.42)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
}
const blobTex = new THREE.CanvasTexture(blobCanvas);

/* ============ Dựng sảnh (port nguyên xi từ Hall3D.tsx) ============ */
// Tham chiếu vật liệu để Admin Panel lớp 1 nhuộm màu trực tiếp: sàn,
// thảm đỏ, banner sân khấu (khai báo ngoài khối dựng để panel với tới).
let floorMat = null;
let carpetMat = null;
let bannerCanvasEl = null;
let bannerTexRef = null;
// ---- Sàn gỗ sồi hun khói (texture ván gỗ vẽ 1 lần, canvas 512 cho nét) ----
{
  const FS = 512;
  const fc = document.createElement('canvas');
  fc.width = FS; fc.height = FS;
  const fg = fc.getContext('2d');
  fg.fillStyle = '#7d5c39'; fg.fillRect(0, 0, FS, FS);
  const rows = 4;
  for (let r = 0; r < rows; r++) {
    const y = (r * FS) / rows;
    fg.fillStyle = r % 2 === 0 ? '#86643e' : '#77572f';
    fg.fillRect(0, y, FS, FS / rows - 2);
    fg.strokeStyle = 'rgba(46,30,14,0.55)'; fg.lineWidth = 2;
    fg.strokeRect(0, y, FS, FS / rows);
    fg.strokeStyle = 'rgba(60,40,18,0.25)'; fg.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const gy = y + 8 + ((r * 37 + i * 13) % 96);
      fg.beginPath(); fg.moveTo(6, gy); fg.bezierCurveTo(160, gy + 3, 340, gy - 3, FS - 6, gy + 2); fg.stroke();
    }
    const seamX = ((r * 197) % 400) + 28;
    fg.strokeStyle = 'rgba(46,30,14,0.5)'; fg.lineWidth = 2;
    fg.beginPath(); fg.moveTo(seamX, y); fg.lineTo(seamX, y + FS / rows); fg.stroke();
  }
  const floorTex = new THREE.CanvasTexture(fc);
  floorTex.wrapS = THREE.RepeatWrapping; floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(13, 12);
  floorTex.encoding = THREE.sRGBEncoding;
  floorTex.anisotropy = MAX_ANISO;
  floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.95 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(41, 37), floorMat);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const diningTint = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 12.6), flatMat(0x74513a));
  diningTint.rotation.x = -Math.PI / 2; diningTint.position.set(-14.9, 0.02, 9); scene.add(diningTint);
  carpetMat = flatMat(0x8a3049);
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 24), carpetMat);
  carpet.rotation.x = -Math.PI / 2; carpet.position.set(0, 0.025, 2); scene.add(carpet);
  const loungeRug = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 4.6), flatMat(0x6f695e));
  loungeRug.rotation.x = -Math.PI / 2; loungeRug.position.set(16.1, 0.022, 9); scene.add(loungeRug);
}

// ---- Tường vôi kem ấm + cửa sổ núi mây (3 mặt có cửa sổ) ----
const wallMat = gradMat(COL.creamTop, COL.creamBottom, 0.95);
const mountainTex = new THREE.CanvasTexture(makeMountainCanvas());
mountainTex.encoding = THREE.sRGBEncoding;
mountainTex.anisotropy = MAX_ANISO;
const viewMat = new THREE.MeshBasicMaterial({ map: mountainTex });
const frameMat2 = mat(0xd9d0bd, 0.5, 0.3);
const curtainMat = mat(0x8a3049, 0.95);
const glassMat = new THREE.MeshStandardMaterial({ color: 0xbfd9f2, transparent: true, opacity: 0.13, roughness: 0.15, metalness: 0.1 });
function addWindow(cx, cz, ry, w = 4.6, h = 3.4, cy = 4.9) {
  const grp = new THREE.Group();
  grp.position.set(cx, 0, cz);
  grp.rotation.y = ry;
  const view = new THREE.Mesh(new THREE.PlaneGeometry(w + 1.6, h + 1.2), viewMat);
  view.position.set(0, cy, -0.85);
  grp.add(view);
  const ft = 0.16;
  box(w + ft * 2, ft, 0.3, frameMat2, 0, cy + h / 2 + ft / 2, 0, grp);
  box(w + ft * 2, ft, 0.3, frameMat2, 0, cy - h / 2 - ft / 2, 0, grp);
  box(ft, h, 0.3, frameMat2, -w / 2 - ft / 2, cy, 0, grp);
  box(ft, h, 0.3, frameMat2, w / 2 + ft / 2, cy, 0, grp);
  box(0.07, h, 0.1, frameMat2, 0, cy, 0.05, grp);
  box(w, 0.07, 0.1, frameMat2, 0, cy, 0.05, grp);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
  glass.position.set(0, cy, 0.02);
  grp.add(glass);
  for (const s of [-1, 1]) {
    const cur = box(0.6, h + 0.9, 0.22, curtainMat, s * (w / 2 + 0.1), cy + 0.1, 0.28, grp);
    cur.rotation.y = s * 0.08;
  }
  box(w + 1.0, 0.09, 0.09, mat(0x8a6420, 0.5, 0.4), 0, cy + h / 2 + 0.55, 0.28, grp);
  scene.add(grp);
}
for (const sx of [-1, 1]) {
  const wx = sx * 19.8;
  box(0.6, 3.2, 36.6, wallMat, wx, 1.6, 0);
  box(0.6, 6.4, 36.6, wallMat, wx, 9.8, 0);
  for (const [zc, len] of [[-13.15, 9.7], [-1.15, 4.4], [7.85, 4.4], [16.15, 3.7]]) {
    box(0.6, 3.4, len, wallMat, wx, 4.9, zc);
  }
  box(0.14, 1.05, 36.4, mat(COL.woodDark, 0.85), sx * 19.42, 0.53, 0);
  for (const wz of [-6, 3, 12]) {
    addWindow(sx * 19.8, wz, sx < 0 ? Math.PI / 2 : -Math.PI / 2);
  }
}
box(41, 3.1, 0.6, wallMat, 0, 1.55, 18.3);
box(41, 6.6, 0.6, wallMat, 0, 9.7, 18.3);
for (const [xc, len] of [[-15.75, 9.5], [0, 12], [15.75, 9.5]]) {
  box(len, 3.3, 0.6, wallMat, xc, 4.75, 18.3);
}
addWindow(-8.5, 18.3, Math.PI, 4.6, 3.3, 4.75);
addWindow(8.5, 18.3, Math.PI, 4.6, 3.3, 4.75);
box(41, 13, 0.6, wallMat, 0, 6.5, -18.3); // tường hậu sân khấu

// ---- Trần, tấm đèn, quạt trần, đèn chùm ----
const fanGroups = [];
box(41, 0.4, 37, mat(0xc9bb9e, 0.95), 0, 13.2, 0);
{
  const panelMat = new THREE.MeshStandardMaterial({ color: 0xf7efdd, emissive: 0xfff0d2, emissiveIntensity: 0.5, roughness: 0.6 });
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      if (Math.abs(i) <= 1 && Math.abs(j) <= 1) continue;
      box(3.4, 0.14, 1.7, panelMat, i * 7.6, 12.95, j * 6.8);
    }
  }
  const fanBladeMat = mat(0x6b4a2f, 0.6);
  const addFan = (x, z) => {
    const grp = new THREE.Group();
    grp.position.set(x, 13, z);
    cyl(0.035, 0.035, 0.7, mat(0x3a3f4c, 0.5, 0.5), 0, -0.35, 0, grp, 8);
    const spin = new THREE.Group();
    spin.position.y = -0.78;
    cyl(0.2, 0.24, 0.24, mat(0x8a6420, 0.45, 0.5), 0, 0, 0, spin, 12);
    for (let b = 0; b < 4; b++) {
      const holder = new THREE.Group();
      holder.rotation.y = (b * Math.PI) / 2;
      const blade = box(1.55, 0.045, 0.3, fanBladeMat, 0.92, 0, 0, holder);
      void blade;
      spin.add(holder);
    }
    grp.add(spin);
    fanGroups.push(spin);
    scene.add(grp);
  };
  addFan(-14, 9); addFan(14.5, 9); addFan(0, 8);
}
const candleMat = new THREE.MeshStandardMaterial({ color: 0xffe2ae, emissive: 0xffc873, emissiveIntensity: 2.2, roughness: 0.4 });
const brassMat = mat(COL.brass, 0.35, 0.7);
function addChandelier(x, z, r, y) {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);
  cyl(0.04, 0.04, 13 - y - 0.4, brassMat, 0, (13 + y + 0.4) / 2, 0, grp, 8);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 10, 36), brassMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = y;
  grp.add(ring);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const px = Math.cos(a) * r, pz = Math.sin(a) * r;
    cyl(0.03, 0.03, 0.34, brassMat, px, y + 0.17, pz, grp, 8);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), candleMat);
    bulb.position.set(px, y + 0.42, pz);
    grp.add(bulb);
  }
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), candleMat);
  orb.position.y = y - 0.45;
  grp.add(orb);
  scene.add(grp);
}
addChandelier(0, -1, 1.7, 10.1);
addChandelier(-14, 9, 1.05, 10.4);

// Cột hai bên sân khấu + viền hổ phách
{
  const pillarMat = mat(COL.charcoal, 0.85, 0.2);
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x8a6420, emissive: 0xf2b33d, emissiveIntensity: 0.4, roughness: 0.5 });
  for (const sx of [-16.8, 16.8]) {
    cyl(0.55, 0.68, 13, pillarMat, sx, 6.5, -10.6, scene, 12);
    cyl(0.62, 0.62, 0.24, trimMat, sx, 9.4, -10.6, scene, 12);
    cyl(0.7, 0.7, 0.3, trimMat, sx, 0.15, -10.6, scene, 12);
  }
}

// ---- Sân khấu, bậc thang đặc, rèm, giàn đèn, banner, 3 MÀN HÌNH LỚN ----
// Kích thước/vị trí màn hình theo bản Single (khung 11.6×6.6 tại z=-17.55);
// cơ chế vẽ chart vẫn là drawChart + feed của bản multiplayer (bên dưới).
box(STAGE.x * 2, STAGE.h, STAGE.zMax - STAGE.zMin, gradMat(COL.walnutTop, COL.walnutBottom, 0.8), 0, STAGE.h / 2, (STAGE.zMin + STAGE.zMax) / 2);
{
  const stageTrimMat = new THREE.MeshStandardMaterial({ color: 0x8a6420, emissive: 0xf2b33d, emissiveIntensity: 0.55 });
  for (const seg of [-1, 1]) {
    box(11.9, 0.14, 0.3, stageTrimMat, seg * 8.55, STAGE.h - 0.05, STAGE.zMax + 0.1);
  }
  // 3 bậc ĐẶC từ sàn, nằm hoàn toàn phía trước mặt sân khấu — không bậc nào
  // lọt vào trong khối sân khấu nên không còn 2 mặt đồng phẳng gây nháy.
  for (let i = 0; i < 3; i++) {
    const top = 0.3 * (i + 1);
    box(5, top, 0.78, gradMat(COL.fabricTop, COL.fabricBottom, 0.9), 0, top / 2, STAGE.zMax + 0.39 + (2 - i) * 0.78);
  }
  const curtainMatStage = mat(0x7c2438, 0.95);
  for (const sx of [-18.9, 18.9]) {
    box(1.2, 9.6, 0.5, curtainMatStage, sx, STAGE.h + 4.8, -17.65);
  }
  const spotMat = new THREE.MeshStandardMaterial({ color: 0xffdf9e, emissive: 0xffbe55, emissiveIntensity: 1.7, roughness: 0.4 });
  box(29, 0.22, 0.22, mat(0x2c3242, 0.5, 0.6), 0, 8.85, -17.2);
  for (const sx of [-11, -3.7, 3.7, 11]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.6, 12), spotMat);
    cone.position.set(sx, 8.45, -17.2);
    cone.rotation.x = Math.PI;
    scene.add(cone);
  }
  const bannerCanvas = document.createElement('canvas');
  bannerCanvas.width = 1024; bannerCanvas.height = 128;
  drawBanner(bannerCanvas.getContext('2d'), '');
  const bannerTex = new THREE.CanvasTexture(bannerCanvas);
  bannerTex.encoding = THREE.sRGBEncoding;
  bannerTex.anisotropy = MAX_ANISO;
  bannerCanvasEl = bannerCanvas; // Admin Panel lớp 1 vẽ lại chữ khi đổi cài đặt
  bannerTexRef = bannerTex;
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(16, 2.0), new THREE.MeshBasicMaterial({ map: bannerTex }));
  banner.position.set(0, 10.15, -17.95);
  scene.add(banner);

  const screenFrameMat = mat(0x0b0f16, 0.4, 0.4);
  SYMBOLS.forEach((sym, i) => {
    const group = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(11.6, 6.6, 0.3), screenFrameMat);
    group.add(frame);
    const c = document.createElement('canvas');
    c.width = 2048; c.height = 1152; // canvas 2x cho màn 11.6m: chữ/nến nét hẳn
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = MAX_ANISO;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 6.2), new THREE.MeshBasicMaterial({ map: tex }));
    screen.position.z = 0.17;
    group.add(screen);
    group.position.set((i - 1) * 12.3, STAGE.h + 3.9, -17.55);
    scene.add(group);
    screens[sym] = { canvas: c, ctx: c.getContext('2d'), tex };
    drawChart(sym, [], 0, []);
  });
}

// ---- Ghế họp: lưng ghế ở phía +z, mặt ghế quay về sân khấu (-z) ----
{
  const seatMat = gradMat(COL.fabricTop, COL.fabricBottom, 0.95);
  const chairFrameMat = mat(COL.steel, 0.45, 0.7);
  for (const pos of CHAIR_POS) {
    const chair = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, 1.05), seatMat);
    seat.position.y = 0.55;
    chair.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 0.14), seatMat);
    back.position.set(0, 1.1, 0.52);
    chair.add(back);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.8), chairFrameMat);
    leg.position.y = 0.25;
    chair.add(leg);
    chair.position.set(pos.x, 0, pos.z);
    scene.add(chair);
    contact(pos.x, pos.z, 1.8, 1.7);
  }
}

// ---- Sàn cao phía đông (deck) + bậc dốc + ghế bành ----
{
  box(DECK.xMax - DECK.xMin, DECK.h, DECK.zMax - DECK.zMin, mat(0x5d4a33, 0.8),
    (DECK.xMin + DECK.xMax) / 2, DECK.h / 2, (DECK.zMin + DECK.zMax) / 2);
  box(0.5, 0.17, DECK.zMax - DECK.zMin, mat(0x6d573d, 0.85), 10.15, 0.085, (DECK.zMin + DECK.zMax) / 2);
  box(0.5, 0.34, DECK.zMax - DECK.zMin, mat(0x6d573d, 0.85), 10.7, 0.17, (DECK.zMin + DECK.zMax) / 2);
  box(0.08, 0.06, DECK.zMax - DECK.zMin,
    new THREE.MeshStandardMaterial({ color: 0x8a6420, emissive: 0xf2b33d, emissiveIntensity: 0.45 }),
    DECK.xMin - 0.02, DECK.h - 0.02, (DECK.zMin + DECK.zMax) / 2);
  const deckRug = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.2), flatMat(0x74553a));
  deckRug.rotation.x = -Math.PI / 2;
  deckRug.position.set(15, DECK.h + 0.02, -5.6);
  scene.add(deckRug);
  const armMat = gradMat(COL.leatherTop, COL.leatherBottom, 0.7);
  const addArmchair = (x, z, gy) => {
    const g = new THREE.Group();
    g.position.set(x, gy, z);
    box(1.25, 0.42, 1.1, armMat, 0, 0.42, 0, g);
    box(1.25, 1.0, 0.24, armMat, 0, 0.85, 0.46, g);
    box(0.24, 0.62, 1.1, armMat, -0.62, 0.62, 0, g);
    box(0.24, 0.62, 1.1, armMat, 0.62, 0.62, 0, g);
    box(1.05, 0.22, 0.9, mat(COL.cream, 0.95), 0, 0.68, -0.05, g);
    scene.add(g);
  };
  addArmchair(13.1, -6.4, DECK.h);
  addArmchair(16.9, -6.4, DECK.h);
  contact(13.1, -6.4, 1.9, 1.8, DECK.h);
  contact(16.9, -6.4, 1.9, 1.8, DECK.h);
  const chairFrameMat = mat(COL.steel, 0.45, 0.7);
  cyl(0.5, 0.5, 0.07, mat(0x5b4632, 0.7), 15, DECK.h + 0.55, -6.6, scene, 16);
  cyl(0.06, 0.1, 0.55, chairFrameMat, 15, DECK.h + 0.27, -6.6, scene, 8);
  contact(15, -6.6, 1.4, 1.4, DECK.h);
}

// ---- Khu ăn phía tây: quầy bánh & cà phê, bàn tròn + ghế đôn ----
{
  const woodMat = mat(0x7a5c3d, 0.7);
  const woodLight = mat(0xa8825a, 0.65);
  const chairFrameMat = mat(COL.steel, 0.45, 0.7);
  box(1.0, 1.02, 8.2, gradMat(COL.walnutTop, COL.walnutBottom, 0.8), -18.85, 0.51, 9);
  box(1.3, 0.09, 8.6, woodLight, -18.8, 1.07, 9);
  contact(-18.8, 9, 2.1, 9.6);
  const glassCase = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 0.52, 2.8),
    new THREE.MeshStandardMaterial({ color: 0xd8ecfa, transparent: true, opacity: 0.28, roughness: 0.1 }),
  );
  glassCase.position.set(-18.8, 1.38, 6.9);
  scene.add(glassCase);
  box(0.7, 0.05, 2.7, woodLight, -18.8, 1.16, 6.9);
  const pastryCols = [0xe8a34c, 0xc96f2e, 0xf2d38a, 0xd96a8a, 0x9c5a2e, 0xf0e0b6];
  pastryCols.forEach((col, i) => {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), mat(col, 0.6));
    p.scale.y = 0.62;
    p.position.set(-18.8 + (i % 2 === 0 ? -0.16 : 0.16), 1.26, 5.85 + i * 0.38);
    scene.add(p);
  });
  box(0.72, 0.78, 0.62, mat(0x2e3238, 0.4, 0.6), -18.85, 1.5, 11.6); // máy pha cà phê
  box(0.6, 0.3, 0.05, mat(0xb9c2cc, 0.3, 0.8), -18.42, 1.62, 11.6);
  cyl(0.09, 0.07, 0.12, mat(0xf4f1ea, 0.5), -18.38, 1.2, 11.6, scene, 10);
  const cmDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.035, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0x0ecb81, emissive: 0x0ecb81, emissiveIntensity: 1.6 }),
  );
  cmDot.position.set(-18.42, 1.82, 11.42);
  scene.add(cmDot);
  // Bảng menu nằm giữa dải tường trống giữa 2 cửa sổ z=3 và z=12 (không bị rèm che)
  const menuTex = new THREE.CanvasTexture(makeMenuCanvas());
  menuTex.encoding = THREE.sRGBEncoding;
  menuTex.anisotropy = MAX_ANISO;
  const menu = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.125), new THREE.MeshBasicMaterial({ map: menuTex }));
  menu.position.set(-19.44, 3.6, 7.5);
  menu.rotation.y = Math.PI / 2;
  scene.add(menu);
  for (const pz of [6.2, 9, 11.8]) { // đèn thả trên quầy
    cyl(0.025, 0.025, 9.2, mat(0x3a3f4c, 0.5, 0.5), -18.2, 8.4, pz, scene, 6);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.4, 16, 1, true), brassMat);
    shade.position.set(-18.2, 3.75, pz);
    scene.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), candleMat);
    bulb.position.set(-18.2, 3.6, pz);
    scene.add(bulb);
  }
  const stoolMat = gradMat(COL.fabricTop, COL.fabricBottom, 0.95);
  const addDiningTable = (x, z) => {
    contact(x, z, 3.6, 3.6);
    cyl(1.35, 1.35, 0.09, woodMat, x, 0.78, z, scene, 22);
    cyl(0.09, 0.16, 0.78, chairFrameMat, x, 0.39, z, scene, 10);
    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI * 2 + 0.4;
      const sx = x + Math.cos(a) * 1.85;
      const sz = z + Math.sin(a) * 1.85;
      cyl(0.34, 0.34, 0.1, stoolMat, sx, 0.5, sz, scene, 12);
      cyl(0.05, 0.07, 0.5, chairFrameMat, sx, 0.25, sz, scene, 8);
      contact(sx, sz, 0.95, 0.95);
    }
    cyl(0.07, 0.1, 0.24, mat(COL.brass, 0.35, 0.6), x + 0.4, 0.95, z - 0.3, scene, 10);
    for (let b = 0; b < 3; b++) {
      const bl = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), mat(b === 1 ? 0xf2f0e6 : 0xe87ea1, 0.55));
      bl.position.set(x + 0.4 + (b - 1) * 0.09, 1.16 + (b === 1 ? 0.05 : 0), z - 0.3 + (b % 2) * 0.07);
      scene.add(bl);
    }
  };
  addDiningTable(-14, 5.2);
  addDiningTable(-12.2, 10.6);
  addDiningTable(-15.4, 13.4);
}

// ---- Lounge phía nam-đông: 1 bàn dài + 2 sofa dài + 2 ghế sofa đầu bàn + kệ sách ----
{
  const woodMat = mat(0x7a5c3d, 0.7);
  const woodLight = mat(0xa8825a, 0.65);
  const sofaMat = gradMat(COL.leatherTop, COL.leatherBottom, 0.7);
  const cushionMat = gradMat('#7a5233', '#573c22', 0.75);
  const addSofa = (x, z, ry) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    box(3.6, 0.55, 1.25, sofaMat, 0, 0.42, 0, g);
    box(3.6, 1.05, 0.3, sofaMat, 0, 0.95, 0.52, g);
    box(0.32, 0.75, 1.25, sofaMat, -1.78, 0.68, 0, g);
    box(0.32, 0.75, 1.25, sofaMat, 1.78, 0.68, 0, g);
    box(1.6, 0.18, 1.0, cushionMat, -0.85, 0.76, -0.05, g);
    box(1.6, 0.18, 1.0, cushionMat, 0.85, 0.76, -0.05, g);
    scene.add(g);
  };
  addSofa(18.35, 9, Math.PI / 2);  // sofa đông, lưng vào tường, mặt hướng -x
  addSofa(14.35, 9, -Math.PI / 2); // sofa tây, mặt hướng +x về phía bàn
  box(0.85, 0.12, 2.6, woodMat, 16.35, 0.42, 9); // bàn dài, trục dọc z khớp 2 sofa
  box(0.65, 0.36, 2.3, woodMat, 16.35, 0.18, 9);
  contact(18.35, 9, 2.3, 4.6);
  contact(14.35, 9, 2.3, 4.6);
  contact(16.35, 9, 1.6, 3.3);
  const addSofaChair = (x, z, ry) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    box(1.15, 0.5, 1.05, sofaMat, 0, 0.4, 0, g);
    box(1.15, 0.95, 0.26, sofaMat, 0, 0.85, 0.42, g);
    box(0.24, 0.6, 1.05, sofaMat, -0.56, 0.62, 0, g);
    box(0.24, 0.6, 1.05, sofaMat, 0.56, 0.62, 0, g);
    box(0.95, 0.16, 0.85, cushionMat, 0, 0.68, -0.04, g);
    scene.add(g);
  };
  addSofaChair(16.35, 6.6, Math.PI); // đầu bắc, quay mặt +z về bàn
  addSofaChair(16.35, 11.4, 0);      // đầu nam, quay mặt -z về bàn
  contact(16.35, 6.6, 1.9, 1.8);
  contact(16.35, 11.4, 1.9, 1.8);
  // Kệ sách trên tường trước, đoạn đông — căn giữa ô cửa sổ bên cạnh
  const shelf = new THREE.Group();
  shelf.position.set(14.6, 0, 17.85);
  shelf.rotation.y = Math.PI;
  box(3.8, 3.4, 0.42, woodMat, 0, 1.7, 0, shelf);
  const bookCols = [0xc2452d, 0x2e6f8e, 0xf2b33d, 0x3f7d6b, 0xe8e4da, 0x7c4a8a, 0xd97b3f];
  for (let lvl = 0; lvl < 3; lvl++) {
    box(3.5, 0.07, 0.36, woodLight, 0, 0.55 + lvl * 1.05, 0.05, shelf);
    for (let b = 0; b < 9; b++) {
      const bh = 0.55 + ((b * 7 + lvl * 3) % 4) * 0.09;
      box(0.24, bh, 0.26, mat(bookCols[(b + lvl * 3) % bookCols.length], 0.8),
        -1.5 + b * 0.37, 0.59 + lvl * 1.05 + bh / 2, 0.05, shelf);
    }
  }
  scene.add(shelf);
  contact(14.6, 17.5, 4.5, 1.3);
  // Đèn sàn cạnh sofa
  cyl(0.26, 0.3, 0.06, mat(0x2c3242, 0.5, 0.5), 18.3, 0.03, 5.6, scene, 12);
  cyl(0.03, 0.03, 1.7, mat(0x2c3242, 0.5, 0.5), 18.3, 0.88, 5.6, scene, 8);
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.5, 16, 1, true), candleMat);
  lampShade.position.set(18.3, 1.85, 5.6);
  scene.add(lampShade);
  contact(18.3, 5.6, 1.0, 1.0);
}

// ---- Bảng thông báo + tranh + đèn hành lang ----
{
  const woodMat = mat(0x7a5c3d, 0.7);
  const noticeTex = new THREE.CanvasTexture(makeNoticeCanvas());
  noticeTex.encoding = THREE.sRGBEncoding;
  noticeTex.anisotropy = MAX_ANISO;
  box(4.9, 2.9, 0.12, woodMat, -14.6, 3.55, 17.92);
  const notice = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.65), new THREE.MeshBasicMaterial({ map: noticeTex }));
  notice.position.set(-14.6, 3.55, 17.85);
  notice.rotation.y = Math.PI;
  scene.add(notice);
  const addPainting = (x, y, z, ry, variant, w = 3.1) => {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    grp.rotation.y = ry;
    box(w + 0.24, w * 0.69 + 0.24, 0.1, mat(0x5b4632, 0.6), 0, 0, 0, grp);
    const tex = new THREE.CanvasTexture(makeArtCanvas(variant));
    tex.encoding = THREE.sRGBEncoding;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.69), new THREE.MeshBasicMaterial({ map: tex }));
    p.position.z = 0.07;
    grp.add(p);
    scene.add(grp);
  };
  addPainting(0, 5.1, 17.9, Math.PI, 3); // bức ngay trên lư hương: Loki nắm dòng thời gian
  addPainting(-19.42, 5.0, -1.2, Math.PI / 2, 1, 2.7);
  addPainting(-19.42, 5.0, 16.3, Math.PI / 2, 2, 2.7);
  addPainting(19.42, 5.0, -1.2, -Math.PI / 2, 2, 2.7);
  addPainting(19.42, 5.0, 7.8, -Math.PI / 2, 0, 2.7);
  const sconceMat = new THREE.MeshStandardMaterial({ color: 0xffe2ae, emissive: 0xffc873, emissiveIntensity: 1.5, roughness: 0.4 });
  for (const sx of [-1, 1]) {
    for (const wz of [-1.15, 7.85]) {
      box(0.14, 0.5, 0.3, sconceMat, sx * 19.42, 6.4, wz);
    }
  }
}

// ---- Chậu cây ----
function addPlant(x, z, gy, s = 1) {
  contact(x, z, 1.25 * s, 1.25 * s, gy);
  const g = new THREE.Group();
  g.position.set(x, gy, z);
  cyl(0.3 * s, 0.22 * s, 0.5 * s, mat(0xa0522d, 0.8), 0, 0.25 * s, 0, g, 12);
  cyl(0.045 * s, 0.06 * s, 0.7 * s, mat(0x5b4632, 0.9), 0, 0.8 * s, 0, g, 8);
  const leafMat = mat(0x3e7d44, 0.85);
  const offs = [[0, 1.45, 0, 0.5], [-0.32, 1.2, 0.1, 0.36], [0.3, 1.25, -0.12, 0.4], [0.05, 1.15, 0.3, 0.33]];
  for (const [ox, oy, oz, r] of offs) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(r * s, 10, 8), leafMat);
    leaf.position.set(ox * s, oy * s, oz * s);
    g.add(leaf);
  }
  scene.add(g);
}
addPlant(-18.6, 16.6, 0, 1.25);
addPlant(18.6, 16.6, 0, 1.25);
addPlant(-18.6, -10.8, 0, 1.1);
addPlant(18.15, -8.9, DECK.h, 0.95);
addPlant(-10.6, 16.6, 0, 1.05);
addPlant(11.5, -0.2, 0, 0.9);

// ---- Bàn phụ + đèn bàn phía tây (cặp phía đông đã bỏ theo phiếu sửa của bản Single) ----
{
  const woodMat = mat(0x7a5c3d, 0.7);
  const chairFrameMat = mat(COL.steel, 0.45, 0.7);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xf2b33d, emissive: 0xf2b33d, emissiveIntensity: 1.4, roughness: 0.4 });
  for (const pz of [1.5, 6.5]) {
    cyl(1.0, 1.0, 0.1, woodMat, -10.6, 0.95, pz, scene, 18);
    cyl(0.09, 0.14, 0.95, chairFrameMat, -10.6, 0.48, pz, scene, 8);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), lampMat);
    lamp.position.set(-10.6, 1.25, pz);
    scene.add(lamp);
    contact(-10.6, pz, 2.5, 2.5);
  }
}

// ---- Kho dụng cụ: ÁP SÁT tường tây, sườn nam sân khấu, mỏng như kệ (phiếu #3) ----
{
  const closetWood = mat(0x4c3a26, 0.85);
  const woodLight = mat(0xa8825a, 0.65);
  box(0.22, 3.3, 2.5, closetWood, -19.35, 1.65, -13.8);
  box(0.95, 3.3, 0.18, closetWood, -18.85, 1.65, -14.95);
  box(0.95, 3.3, 0.18, closetWood, -18.85, 1.65, -12.65);
  box(0.95, 0.18, 2.5, closetWood, -18.85, 3.36, -13.8);
  const door = box(0.07, 2.9, 1.05, mat(0x6d5136, 0.8), -18.28, 1.45, -14.62);
  door.rotation.y = 0.85; // cửa hé mở vào sảnh
  box(0.6, 0.07, 2.1, woodLight, -19.05, 2.2, -13.8);
  box(0.6, 0.07, 2.1, woodLight, -19.05, 1.15, -13.8);
  cyl(0.21, 0.17, 0.42, mat(0xb03a2e, 0.6), -19.0, 0.21, -14.45, scene, 12);
  cyl(0.21, 0.17, 0.42, mat(0x2e6f8e, 0.6), -19.02, 0.21, -13.95, scene, 12);
  for (let mIdx = 0; mIdx < 3; mIdx++) {
    const stick = cyl(0.022, 0.022, 1.5, mat(0x8a6420, 0.6), -19.15, 1.5, -14.35 + mIdx * 0.28, scene, 6);
    stick.rotation.x = 0.16;
  }
  box(0.45, 0.4, 0.55, mat(0xc9a25e, 0.8), -19.05, 1.38, -14.4);
  box(0.4, 0.32, 0.45, mat(0x7d8a96, 0.7), -19.0, 1.34, -13.75);
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512; signCanvas.height = 112;
  const sctx = signCanvas.getContext('2d');
  sctx.fillStyle = '#3a2a18'; sctx.fillRect(0, 0, 512, 112);
  sctx.strokeStyle = '#f2b33d'; sctx.lineWidth = 5; sctx.strokeRect(6, 6, 500, 100);
  sctx.fillStyle = '#f4f1ea'; sctx.font = "700 46px 'Avenir Next','Trebuchet MS',system-ui,sans-serif";
  sctx.textAlign = 'center'; sctx.textBaseline = 'middle';
  sctx.fillText('KHO DỤNG CỤ', 256, 58);
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.encoding = THREE.sRGBEncoding;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.5), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(-19.26, 3.72, -13.8);
  sign.rotation.y = Math.PI / 2;
  scene.add(sign);
  contact(-18.85, -13.8, 1.7, 3.1);
}

/* ============ Vẽ chart lên màn hình (cơ chế của bản multiplayer, giữ nguyên) ============ */
function fmtPrice(sym, v) {
  if (!v) return '—';
  return sym === 'EURUSD' ? v.toFixed(5) : v.toFixed(2);
}
function drawChart(sym, candles, price, positions) {
  const scr = screens[sym];
  if (!scr) return;
  const { ctx, tex } = scr;
  // Canvas vật lý 2048x1152, vẽ theo hệ tọa độ logic 1024x576 nhờ setTransform
  // (mọi kích thước chữ/tọa độ cũ giữ nguyên, chỉ nét hơn).
  ctx.setTransform(scr.canvas.width / 1024, 0, 0, scr.canvas.width / 1024, 0, 0);
  const W = 1024, H = 576;
  ctx.fillStyle = '#10151c'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#e8e2d4'; ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`${sym} · M15`, 24, 48);
  ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 40px sans-serif'; ctx.textAlign = 'right';
  ctx.fillText(fmtPrice(sym, price), W - 24, 52); ctx.textAlign = 'left';
  if (feedStatus[sym]) { ctx.fillStyle = '#8d94a0'; ctx.font = '20px sans-serif'; ctx.fillText(feedStatus[sym], 24, 80); }
  const view = candles.slice(-96);
  if (view.length < 2) {
    ctx.fillStyle = '#8d94a0'; ctx.font = '28px sans-serif'; ctx.fillText('Đang tải dữ liệu…', 24, 300);
    tex.needsUpdate = true; return;
  }
  let lo = Infinity, hi = -Infinity;
  for (const c of view) { lo = Math.min(lo, c[3]); hi = Math.max(hi, c[2]); }
  for (const p of positions) { lo = Math.min(lo, p.entry); hi = Math.max(hi, p.entry); }
  const pad = (hi - lo) * 0.12 || 1; lo -= pad; hi += pad;
  const top = 100, bottom = H - 40, plotW = W * 0.66; // nến neo trái 2/3, chừa 1/3 phải
  const y = (v) => top + (hi - v) / (hi - lo) * (bottom - top);
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  for (let i = 0; i <= 4; i++) { const gy = top + (bottom - top) * i / 4; ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
  const cw = plotW / 96;
  view.forEach((c, i) => {
    const x = 10 + i * cw + cw / 2;
    const up = c[4] >= c[1];
    ctx.strokeStyle = up ? '#0ecb81' : '#f6465d'; ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath(); ctx.moveTo(x, y(c[2])); ctx.lineTo(x, y(c[3])); ctx.stroke();
    const yO = y(c[1]), yC = y(c[4]);
    ctx.fillRect(x - cw * 0.32, Math.min(yO, yC), cw * 0.64, Math.max(2, Math.abs(yC - yO)));
  });
  if (price) {
    ctx.strokeStyle = '#ffd98a'; ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.moveTo(0, y(price)); ctx.lineTo(W, y(price)); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const p of positions) {
    const col = p.pnl >= 0 ? '#0ecb81' : '#f6465d';
    ctx.strokeStyle = col; ctx.setLineDash([12, 7]); ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(0, y(p.entry)); ctx.lineTo(W, y(p.entry)); ctx.stroke();
    ctx.setLineDash([]); ctx.lineWidth = 1;
    ctx.fillStyle = col; ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`${p.side} ${p.lots} @ ${fmtPrice(sym, p.entry)} (${p.owner})`, W * 0.68, y(p.entry) - 10);
  }
  tex.needsUpdate = true;
}

/* ============ Avatar (port AVATAR_STANDARD + đồng phục NPC của bản Single) ============ */
// Nhãn tên NGƯỜI CHƠI kèm PnL cá nhân (sổ trợ cấp xã hội phía server): tên vẽ
// bằng màu hiện tại (admin đỏ, thường trắng), ngay sau là "(+$x)" XANH LÁ khi
// lãi / "(-$x)" ĐỎ khi lỗ / "($0)" xám. Canvas CHỈ vẽ lại khi giá trị PnL làm
// tròn thay đổi (setPnl tự kiểm tra) — không tốn GPU mỗi khung hình.
function makePlayerTag(name, nameColor) {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 128;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(3.2, 0.64, 1);
  const ctl = {
    sprite: sp, pnlShown: null,
    setPnl(pnl) {
      const v = Math.round(pnl || 0);
      if (v === this.pnlShown) return;
      this.pnlShown = v;
      g.clearRect(0, 0, 640, 128);
      const pnlText = v > 0 ? `(+$${v})` : v < 0 ? `(-$${-v})` : '($0)';
      const pnlColor = v > 0 ? '#0ecb81' : v < 0 ? '#f6465d' : '#9a927f';
      g.font = "700 42px 'Avenir Next','Trebuchet MS',system-ui,sans-serif";
      const nameW = g.measureText(name).width;
      const pnlW = g.measureText(' ' + pnlText).width;
      const total = nameW + pnlW;
      const pillW = Math.min(624, total + 58);
      g.fillStyle = 'rgba(11,15,22,0.72)';
      g.beginPath(); g.roundRect((640 - pillW) / 2, 28, pillW, 68, 34); g.fill();
      g.textAlign = 'left'; g.textBaseline = 'middle';
      let x = 320 - total / 2;
      g.fillStyle = nameColor; g.fillText(name, x, 63);
      g.fillStyle = pnlColor; g.fillText(' ' + pnlText, x + nameW, 63);
      tex.needsUpdate = true;
    },
  };
  ctl.setPnl(0);
  return ctl;
}

// Model quay mặt về -z khi rotation.y = 0 (mũ có vành phía -z).
function makeAvatar({ name, uniform = false, npc = false, scale = 1, nameColor = null, barista = false, suit = false, playerTag = false }) {
  const g = new THREE.Group();
  const skin = mat(AV.colors.skin, 0.6);
  // Pha chế (Mây): áo kem + tạp dề nâu của quầy cafe; nhân viên: áo navy trầm;
  // trợ cấp xã hội: VEST ĐEN + quần đen + mũ đen.
  const shirt = suit ? mat(0x17181c, 0.8) : (barista ? mat(0xf0e6d2, 0.9) : (uniform ? mat(0x2f4256, 0.85) : mat(AV.colors.shirt, 0.9)));
  const pants = suit ? mat(0x1d1d21, 0.9) : (barista ? mat(0x4c463c, 0.9) : (uniform ? mat(0x33322e, 0.9) : mat(AV.colors.pants, 0.9)));
  const capM = suit ? mat(0x14151a, 0.6) : (barista ? mat(0x74513a, 0.65) : (uniform ? mat(0xb07f2a, 0.6) : mat(AV.colors.cap, 0.65)));
  const shoeM = suit ? mat(0x101114, 0.5) : (uniform ? mat(0x2c2119, 0.6) : mat(AV.colors.shoes, 0.6));
  const legL = new THREE.Mesh(sharedGeo('leg', () => new THREE.BoxGeometry(0.24, AV.legHeight, 0.26)), pants);
  legL.position.set(-0.16, AV.legHeight / 2, 0);
  const legR = legL.clone();
  legR.position.x = 0.16;
  const shoeL = new THREE.Mesh(sharedGeo('shoe', () => new THREE.BoxGeometry(0.26, 0.09, 0.42)), shoeM);
  shoeL.position.set(0, -AV.legHeight / 2 + 0.045, -0.05);
  legL.add(shoeL);
  const shoeR = shoeL.clone();
  legR.add(shoeR);
  const body = new THREE.Mesh(sharedGeo('body', () => new THREE.CapsuleGeometry(AV.bodyRadius, AV.bodyLength, 6, 12)), shirt);
  body.position.y = AV.bodyY;
  let apron = null, badge = null;
  if (uniform) {
    apron = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.05), mat(0x74513a, 0.9));
    apron.position.set(0, AV.bodyY - 0.08, -AV.bodyRadius - 0.01);
    badge = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.02), mat(0xf4f1ea, 0.5));
    badge.position.set(0.15, AV.bodyY + 0.22, -AV.bodyRadius - 0.005);
  }
  if (barista) {
    // Đồng phục TÔ LÊN khối thân (chốt với Diego): tạp dề là một mảng cong ôm
    // sát mặt trước của thân (bán kính chỉ hơn thân 0.015) — nhìn như vẽ thẳng
    // lên người, không phải lớp áo rời. Mặt trước model là -z -> theta quanh π.
    apron = new THREE.Mesh(
      new THREE.CylinderGeometry(AV.bodyRadius + 0.015, AV.bodyRadius + 0.015, 0.66, 12, 1, true, Math.PI - 0.78, 1.56),
      mat(0x74513a, 0.9),
    );
    apron.position.set(0, AV.bodyY - 0.07, 0);
  }
  let suitParts = null;
  if (suit) {
    // Sơ mi trắng + cà vạt đỏ sẫm TÔ lên mặt trước thân vest đen (cùng kỹ
    // thuật mảng phẳng sát thân như bảng tên của nhân viên).
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.44, 0.03), mat(0xf4f1ea, 0.7));
    chest.position.set(0, AV.bodyY + 0.1, -AV.bodyRadius - 0.005);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.34, 0.04), mat(0x7c2438, 0.6));
    tie.position.set(0, AV.bodyY + 0.06, -AV.bodyRadius - 0.015);
    suitParts = [chest, tie];
  }
  const armL = new THREE.Mesh(sharedGeo('arm', () => new THREE.CapsuleGeometry(0.11, 0.42, 4, 8)), shirt);
  armL.position.set(-0.5, AV.bodyY + 0.03, 0);
  armL.rotation.z = AV.armAngle; // A-Pose
  const armR = armL.clone();
  armR.position.x = 0.5;
  armR.rotation.z = -AV.armAngle;
  const head = new THREE.Mesh(sharedGeo('head', () => new THREE.SphereGeometry(AV.headRadius, 18, 14)), skin);
  head.position.y = AV.headY;
  if (barista) {
    // Tóc buộc gọn: búi nhỏ sau đầu (mũ pha chế vẫn là chi tiết riêng trên đầu).
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), mat(0x3a2a1c, 0.8));
    bun.position.set(0, AV.headY + 0.22, 0.24);
    g.add(bun);
  }
  const cap = new THREE.Mesh(sharedGeo('cap', () => new THREE.SphereGeometry(AV.headRadius + 0.015, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.45)), capM);
  cap.position.y = AV.headY + 0.05;
  const brim = new THREE.Mesh(sharedGeo('brim', () => new THREE.CylinderGeometry(0.3, 0.34, 0.05, 14)), capM);
  brim.position.set(0, AV.headY + 0.12, -0.22);
  // Màu nhãn tên: NPC vàng đồng (như cũ), admin ĐỎ tươi, member trắng.
  // Người chơi dùng nhãn kèm PnL (makePlayerTag); NPC dùng nhãn thường.
  let pnlTag = null;
  let tag;
  if (playerTag) {
    pnlTag = makePlayerTag(String(name || '').slice(0, 16), nameColor || '#ffffff');
    tag = pnlTag.sprite;
  } else {
    tag = makeTextSprite(String(name || '').slice(0, 16), npc ? '#f2b33d' : (nameColor || '#ffffff'));
    if (npc) tag.scale.set(1.9, 0.48, 1);
  }
  tag.position.y = 2.45;
  const blob = new THREE.Mesh(
    sharedGeo('blob', () => new THREE.PlaneGeometry(1.5, 1.5)),
    new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.02;
  g.add(legL, legR, body, armL, armR, head, cap, brim, tag, blob);
  if (apron) g.add(apron);
  if (badge) g.add(badge);
  if (suitParts) for (const part of suitParts) g.add(part);

  // Dụng cụ NPC (ẩn/hiện theo tool server gửi): cây lau cầm trước người;
  // khăn + gạt kính + bình tưới gắn tay phải. Tên tool phía server:
  // 'mop' | 'cloth' | 'squeegee' | 'watering' — 'watering' ứng với 'can'.
  const toolObjs = {};
  if (npc) {
    const mop = new THREE.Group();
    const stick = cyl(0.026, 0.026, 1.4, mat(0x8a6420, 0.55), 0, 0.68, -0.38, mop, 8);
    stick.rotation.x = 0.55;
    box(0.48, 0.07, 0.17, mat(0xd8d2c2, 0.95), 0, 0.07, -0.74, mop);
    for (let sIdx = 0; sIdx < 3; sIdx++) {
      box(0.09, 0.16, 0.13, mat(0xcac2ae, 0.95), -0.16 + sIdx * 0.16, 0.0, -0.74, mop);
    }
    mop.visible = false;
    g.add(mop);
    toolObjs.mop = mop;
    const cloth = new THREE.Group();
    box(0.18, 0.05, 0.18, mat(0xf0ead8, 0.95), 0, 0, 0, cloth);
    cloth.position.set(0, -0.36, -0.04);
    cloth.visible = false;
    armR.add(cloth);
    toolObjs.cloth = cloth;
    const squeegee = new THREE.Group();
    box(0.045, 0.3, 0.045, mat(0x5c6066, 0.4, 0.7), 0, -0.12, 0, squeegee);
    box(0.27, 0.055, 0.035, mat(0xf0ead8, 0.8), 0, -0.3, 0, squeegee);
    squeegee.position.set(0, -0.3, -0.03);
    squeegee.visible = false;
    armR.add(squeegee);
    toolObjs.squeegee = squeegee;
    const can = new THREE.Group();
    cyl(0.1, 0.11, 0.24, mat(0x3f7d6b, 0.5, 0.3), 0, 0, 0, can, 12);
    const spout = cyl(0.018, 0.03, 0.26, mat(0x3f7d6b, 0.5, 0.3), -0.02, 0.02, -0.17, can, 8);
    spout.rotation.x = 1.05;
    can.position.set(0, -0.38, -0.05);
    can.visible = false;
    armR.add(can);
    toolObjs.can = can;
  }
  const drops = [];
  if (npc) {
    const dropMat = new THREE.MeshBasicMaterial({ color: 0x86c9f5 });
    for (let dIdx = 0; dIdx < 9; dIdx++) {
      const dm = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), dropMat);
      dm.visible = false;
      g.add(dm);
      drops.push({ m: dm, t: Math.random() });
    }
  }
  g.scale.setScalar(scale);
  scene.add(g);
  const av = {
    group: g, legL, legR, armL, armR, body, head, cap, brim, blob, toolObjs, drops, tool: 'none', pnlTag,
    setTool(tool) {
      const key = tool === 'watering' ? 'can' : tool;
      this.tool = key || 'none';
      for (const k of Object.keys(this.toolObjs)) this.toolObjs[k].visible = k === key;
    },
  };
  return av;
}

// Pose người chơi (port từ vòng lặp chính của bản Single): vung tay/chân
// theo nhịp chạy 19 rad/s, nhún 0.08; ngồi thì gập chân -1.35, tay -0.7.
function posePlayer(av, anim, t, moving) {
  const swing = moving && !reducedMotion ? Math.sin(t * 19) * 0.55 : 0;
  const bob = moving && !reducedMotion ? Math.abs(Math.sin(t * 19)) * 0.08 : 0;
  if (anim === 'sit') {
    av.legL.rotation.x = -1.35; av.legR.rotation.x = -1.35;
    av.armL.rotation.x = -0.7; av.armR.rotation.x = -0.7;
  } else {
    av.legL.rotation.x = swing; av.legR.rotation.x = -swing;
    av.armL.rotation.x = -swing * 0.7; av.armR.rotation.x = swing * 0.7;
  }
  av.body.position.y = AV.bodyY + bob;
  av.head.position.y = AV.headY + bob;
  av.cap.position.y = AV.headY + 0.05 + bob;
  av.brim.position.y = AV.headY + 0.12 + bob;
}

// Pose NPC (port từ updateNpc của bản Single): đi bộ nhịp 5.4 rad/s; ngồi
// nghỉ gập chân -1.35; đang làm việc thì animation theo dụng cụ của route.
function poseNpc(av, state, t, moving) {
  const working = state === 'work' || state === 'fetch' || state === 'store';
  const sitting = state === 'rest';
  const tool = av.tool;
  const swing = moving ? Math.sin(t * 5.4) * 0.5 : 0;
  const bob = moving && !reducedMotion ? Math.abs(Math.sin(t * 5.4)) * 0.045 : 0;
  av.legL.rotation.x = sitting ? -1.35 : swing;
  av.legR.rotation.x = sitting ? -1.35 : -swing;
  av.group.rotation.x = 0;
  av.armL.rotation.z = AV.armAngle;
  av.armR.rotation.z = -AV.armAngle;
  const isWorkAnim = state === 'work';
  if (isWorkAnim && tool === 'mop') {
    const push = Math.sin(t * 2.1);
    av.armL.rotation.x = -0.82 + push * 0.14;
    av.armR.rotation.x = -0.82 + push * 0.14;
    if (av.toolObjs.mop) {
      av.toolObjs.mop.position.z = push * 0.17;
      av.toolObjs.mop.rotation.z = Math.sin(t * 1.05) * 0.05;
    }
    av.group.rotation.x = 0.07;
  } else if (isWorkAnim && tool === 'cloth') {
    const w = t * 5.2;
    av.armR.rotation.x = -0.85 + Math.sin(w) * 0.15;
    av.armR.rotation.z = -0.12 + Math.cos(w) * 0.22;
    av.armL.rotation.x = -0.18;
    av.group.rotation.x = 0.06;
  } else if (isWorkAnim && tool === 'squeegee') {
    av.armR.rotation.x = -2.25 + Math.sin(t * 2.8) * 0.32;
    av.armR.rotation.z = -0.1 + Math.sin(t * 1.35) * 0.16;
    av.armL.rotation.x = -0.15;
  } else if (isWorkAnim && tool === 'can') {
    av.armR.rotation.x = -0.58;
    av.armL.rotation.x = -0.1;
    if (av.toolObjs.can) av.toolObjs.can.rotation.x = -0.5 + Math.sin(t * 2.2) * 0.07;
  } else if (sitting) {
    av.armL.rotation.x = -0.28;
    av.armR.rotation.x = -0.28;
  } else if (tool === 'mop') {
    av.armL.rotation.x = -0.72;
    av.armR.rotation.x = -0.72;
    if (av.toolObjs.mop) av.toolObjs.mop.position.z = 0;
  } else if (tool !== 'none') {
    av.armR.rotation.x = -0.5;
    av.armL.rotation.x = -swing * 0.7;
  } else {
    av.armL.rotation.x = -swing * 0.7;
    av.armR.rotation.x = swing * 0.7;
  }
  if (!(isWorkAnim && tool === 'can') && av.toolObjs.can) av.toolObjs.can.rotation.x = 0;
  // Giọt nước chỉ chảy khi đang tưới
  const watering = isWorkAnim && tool === 'can';
  for (const drop of av.drops) {
    drop.m.visible = watering && !reducedMotion;
    if (watering) {
      drop.t += 0.016 * 1.5;
      const f = drop.t % 1;
      drop.m.position.set(
        0.44 + Math.sin(drop.t * 9.1) * 0.05,
        0.98 - f * 0.82,
        -0.86 + Math.cos(drop.t * 7.3) * 0.05,
      );
    }
  }
  av.body.position.y = AV.bodyY + bob;
  av.head.position.y = AV.headY + bob;
  av.cap.position.y = AV.headY + 0.05 + bob;
  av.brim.position.y = AV.headY + 0.12 + bob;
  void working;
}

/* ============ NPC Mây — pha chế quầy cafe (tĩnh, dựng phía client) ============ */
// Đứng yên ngay trước quầy cafe, đối diện khách (mặt +x -> rotY -π/2 vì mặt
// model là -z). Vị trí PHẢI khớp MAY trong server/layout.js + server/npcMay.js
// (server kiểm tra khoảng cách khi mở phiên). Trò chuyện qua message npc:* —
// trạng thái phiên do server giữ; ở đây chỉ dựng hình + bảng chat.
const MAY_POS = { x: -17.55, z: 10.4 };
const mayAv = makeAvatar({ name: 'Mây', npc: true, barista: true });
mayAv.group.position.set(MAY_POS.x, 0, MAY_POS.z);
mayAv.group.rotation.y = -Math.PI / 2;
// Thẻ trạng thái trên đầu Mây: hiện số khách đang tiếp (x/3) do server báo
// qua 'npc:status' — canvas riêng để VẼ LẠI chữ mỗi khi số phiên đổi (chỉ
// đổi khi có phiên mở/đóng nên rất rẻ). mayActive/mayMax khai báo ở khối
// chat NPC bên dưới; hàm này chỉ được gọi sau khi có status về.
const mayTagCanvas = document.createElement('canvas');
mayTagCanvas.width = 512; mayTagCanvas.height = 128;
const mayTagTex = new THREE.CanvasTexture(mayTagCanvas);
const mayBusyTag = new THREE.Sprite(new THREE.SpriteMaterial({ map: mayTagTex, transparent: true, depthWrite: false }));
mayBusyTag.scale.set(2.4, 0.6, 1);
mayBusyTag.position.y = 2.95;
mayBusyTag.visible = false;
mayAv.group.add(mayBusyTag);
function drawMayBusyTag() {
  const g = mayTagCanvas.getContext('2d');
  g.clearRect(0, 0, 512, 128);
  g.fillStyle = 'rgba(11,15,22,0.72)';
  g.beginPath(); g.roundRect(46, 24, 420, 72, 36); g.fill();
  g.fillStyle = '#ffd98a';
  g.font = "700 38px 'Avenir Next','Trebuchet MS',system-ui,sans-serif";
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(mayActive >= mayMax ? `💬 Đang bận ${mayActive}/${mayMax} khách` : `💬 Đang tiếp ${mayActive}/${mayMax} khách`, 256, 62);
  mayTagTex.needsUpdate = true;
}
contact(MAY_POS.x, MAY_POS.z, 1.6, 1.6);

/* ============ Khu DÂNG HƯƠNG (tường trước, dưới bức tranh lớn) ============ */
// Lư hương lớn bằng đồng tối trên bệ đá + mặt gỗ, cắm sẵn mấy que hương đang
// cháy. Vị trí PHẢI khớp INCENSE trong server/layout.js (server kiểm khoảng
// cách + cooldown 15s). Khói: pool 14 mesh poly thấp bay lên từ miệng lư
// (khối "Khói hương" bên dưới); dâng hương thì khói bùng mạnh vài giây
// (burst). Bản Points + ShaderMaterial cũ đã bỏ — bị báo lag trên iPhone.
const INCENSE_POS = { x: 0, z: 16.6 };
// Bảng thông báo trên tường trước phía tây (vật thể tại (-14.6, 3.55,
// 17.85)); điểm đứng đọc ở trước bảng — PHẢI khớp NOTICE trong
// server/layout.js (server kiểm khoảng cách khi nhận 'notice:get').
const NOTICE_POS = { x: -14.6, z: 16.9 };
let incenseNewStick = null;
{
  const grp = new THREE.Group();
  grp.position.set(INCENSE_POS.x, 0, INCENSE_POS.z);
  box(1.7, 0.42, 1.7, mat(0x6f6a60, 0.9), 0, 0.21, 0, grp);            // bệ đá xám
  box(1.95, 0.12, 1.95, mat(0x5d4630, 0.8), 0, 0.48, 0, grp);          // mặt gỗ sẫm
  const bronze = new THREE.MeshStandardMaterial({ color: 0x4a3a24, roughness: 0.42, metalness: 0.78 });
  const profile = [
    [0.02, 0.0], [0.3, 0.0], [0.35, 0.05], [0.5, 0.17], [0.58, 0.37],
    [0.56, 0.56], [0.47, 0.69], [0.44, 0.75], [0.49, 0.81],
  ].map(([px, py]) => new THREE.Vector2(px, py));
  const urn = new THREE.Mesh(new THREE.LatheGeometry(profile, 22), bronze);
  urn.position.y = 0.56;
  grp.add(urn);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.035, 8, 22), bronze);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.37;
  grp.add(rim);
  for (const sx of [-1, 1]) { // 2 quai hai bên thân
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 8, 16, Math.PI), bronze);
    handle.position.set(sx * 0.56, 1.06, 0);
    grp.add(handle);
  }
  for (let f = 0; f < 3; f++) { // 3 chân ngắn dưới đáy lư
    const a = (f / 3) * Math.PI * 2 + 0.5;
    cyl(0.05, 0.065, 0.14, bronze, Math.cos(a) * 0.3, 0.6, Math.sin(a) * 0.3, grp, 8);
  }
  const ash = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), mat(0x9a927f, 1));
  ash.rotation.x = -Math.PI / 2;
  ash.position.y = 1.33;
  grp.add(ash);
  const stickMat = mat(0x8a4a2a, 0.8);
  const emberMat = new THREE.MeshStandardMaterial({ color: 0xff6a33, emissive: 0xff4a1a, emissiveIntensity: 2.4, roughness: 0.5 });
  const addStick = (sx, sz, tiltX, tiltZ, h = 0.55) => {
    const st = new THREE.Group();
    st.position.set(sx, 1.32, sz);
    st.rotation.set(tiltX, 0, tiltZ);
    const rod = cyl(0.011, 0.011, h, stickMat, 0, h / 2, 0, st, 6);
    void rod;
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 6), emberMat);
    ember.position.y = h;
    st.add(ember);
    grp.add(st);
    return st;
  };
  addStick(-0.14, 0.05, 0.1, 0.06);
  addStick(0.1, -0.12, -0.07, 0.11);
  addStick(0.02, 0.16, 0.13, -0.05);
  addStick(-0.05, -0.04, 0.03, -0.12, 0.48);
  addStick(0.17, 0.1, -0.11, -0.08, 0.5);
  // Que hương MỚI: ẩn sẵn, chỉ hiện khi có người dâng hương (server broadcast).
  incenseNewStick = addStick(0.04, 0.02, 0.05, 0.03, 0.6);
  incenseNewStick.visible = false;
  scene.add(grp);
  contact(INCENSE_POS.x, INCENSE_POS.z, 2.7, 2.7);
}
// --- Khói hương: pool 14 mesh poly thấp (icosahedron detail 0) ---
// Mỗi "hạt khói" là 1 mesh dùng CHUNG 1 geometry; material Lambert được
// clone 1 lần cho từng hạt lúc khởi tạo (để chỉnh opacity riêng) — tuyệt
// đối không cấp phát thêm trong vòng lặp. Vòng đời: sinh ở miệng lư nhỏ
// (~0.18m), bay lên chậm ~0.35 m/s, phình to dần (~x2.5), xoay nhẹ, mờ
// dần rồi tái sinh ở đáy. Burst khi dâng hương: hạt đang sống tạm phình
// nhanh + bốc cao hơn trong ~4.5s (chỉ đổi tham số, không thêm mesh).
const SMOKE_N = 14;
const smokeState = { burst: 0, parts: [] };
{
  const smokeGroup = new THREE.Group();
  smokeGroup.position.set(INCENSE_POS.x, 1.42, INCENSE_POS.z);
  const puffGeo = new THREE.IcosahedronGeometry(1, 0);
  const puffBaseMat = new THREE.MeshLambertMaterial({ color: 0xcfc8ba, transparent: true, depthWrite: false });
  for (let i = 0; i < SMOKE_N; i++) {
    const m = new THREE.Mesh(puffGeo, puffBaseMat.clone());
    m.frustumCulled = false;
    m.renderOrder = 5;
    smokeGroup.add(m);
    smokeState.parts.push({
      mesh: m,
      age: Math.random(), life: 5.5 + Math.random() * 2.5,
      r: Math.random() * 0.13, phase: Math.random() * Math.PI * 2,
      sway: 0.7 + Math.random() * 0.7,
      spin: (Math.random() - 0.5) * 0.9, spinY: (Math.random() - 0.5) * 0.7,
    });
  }
  scene.add(smokeGroup);
}
function updateSmoke(dt) {
  smokeState.burst = Math.max(0, smokeState.burst - dt / 4.5);
  const b = smokeState.burst;
  for (let i = 0; i < SMOKE_N; i++) {
    const p = smokeState.parts[i];
    p.age += (dt / p.life) * (1 + b * 0.9);
    if (p.age > 1) { p.age = 0; p.phase = Math.random() * Math.PI * 2; }
    const a = p.age;
    const m = p.mesh;
    const spread = 0.25 + a * 0.8;
    m.position.set(
      Math.cos(p.phase) * p.r + Math.sin(a * 4.2 * p.sway + p.phase) * 0.13 * spread + a * 0.3, // ngả nhẹ về phía sảnh
      a * (2.0 + b * 0.8),
      Math.sin(p.phase) * p.r + Math.cos(a * 3.6 * p.sway + p.phase) * 0.13 * spread,
    );
    const s = (0.17 + a * 0.27) * (1 + b * 0.5); // phình ~x2.5 trong vòng đời
    m.scale.set(s, s * 1.25, s);
    m.rotation.x += dt * p.spin;
    m.rotation.y += dt * p.spinY;
    m.material.opacity = Math.sin(Math.PI * a) * (0.17 + b * 0.13);
  }
}
// Cúi chào khi dâng hương: nghiêng các bộ phận thân trên quanh trục hông
// (piv = cao độ trục, mặc định 0.8 khi đứng; lạy quỳ dùng trục thấp hơn).
// Base transform được chụp lại mỗi khi bắt đầu cúi (avatar đang đứng yên
// nên base ổn định); pose* chạy TRƯỚC trong cùng khung hình nên không có
// tích lũy sai lệch. a = 0 -> khôi phục đúng base.
// DẤU GÓC: mặt model là -z nên góc ÂM mới là cúi TỚI TRƯỚC (về phía mặt),
// góc dương là ngả ra sau — bản cũ dùng góc dương nên vái bị ngược hướng,
// Diego bắt lỗi 08/12. Mọi cúi/lạy đều dùng góc âm.
function captureBowBase(av) {
  av._bowParts = [av.body, av.head, av.cap, av.brim, av.armL, av.armR]
    .map((m) => ({ m, y: m.position.y, z: m.position.z, rx: m.rotation.x }));
}
function setBow(av, a, piv = 0.8) {
  if (!av._bowParts) captureBowBase(av);
  const c = Math.cos(a), s = Math.sin(a);
  for (const p of av._bowParts) {
    const y = p.y - piv;
    p.m.position.y = piv + y * c - p.z * s;
    p.m.position.z = y * s + p.z * c;
    p.m.rotation.x = p.rx + a;
  }
}
const bows = new Map(); // 'me' | sessionId -> mốc bắt đầu (ms) — 3 nhịp cúi
// Nhịp vái đã CHẬM LẠI 20% theo yêu cầu của Diego (mọi thời lượng ×1.25):
// 1 nhịp 1.05s -> 1.3125s, 3 nhịp ≈ 3.94s, cửa sổ tổng 3.3s -> 4.2s.
const BOW_CYCLE = 1.3125, BOW_TOTAL = 4.2;
function applyBow(av, key, nowMs) {
  const start = bows.get(key);
  if (start === undefined) {
    if (av._bowOn && !av._layOn) { setBow(av, 0); av._bowOn = false; }
    return;
  }
  const el = (nowMs - start) / 1000;
  if (el > BOW_TOTAL) { bows.delete(key); setBow(av, 0); av._bowOn = false; return; }
  if (!av._bowOn) { captureBowBase(av); av._bowOn = true; }
  const cyc = el / BOW_CYCLE, idx = Math.floor(cyc), frac = cyc - idx;
  setBow(av, idx < 3 ? -0.3 * Math.sin(Math.PI * Math.min(1, frac * 1.2)) : 0);
}

// LẠY khi dâng hương (animation thứ hai, tỉ lệ ngẫu nhiên theo PnL — xem
// pLay): quỳ xuống + cúi sâu 1 lần, tổng ~5.75s theo đúng nhịp chậm mới:
//   0–1.3s   quỳ xuống: group hạ 0.30 (đầu gối chạm sàn), chân gập ra sau
//   1.3–2.9s cúi sâu dần tới -1.15 rad (~66°) quanh trục hông khi quỳ (0.5)
//   2.9–3.8s giữ nguyên tư thế cúi sâu (~0.9s)
//   3.8–4.9s ngẩng lên thẳng lưng
//   4.9–5.75s đứng dậy về tư thế thường
// Độ hạ group đi qua av._kneelY — vòng lặp chính cộng vào position.y của
// avatar (cả 'me' lẫn remote) sau khi đặt vị trí theo state.
const lays = new Map(); // 'me' | sessionId -> mốc bắt đầu (ms)
const LAY_TOTAL = 5.75;
const easeIO = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
function resetLayPose(av) {
  av._kneelY = 0;
  av.legL.rotation.x = 0;
  av.legR.rotation.x = 0;
}
function applyLay(av, key, nowMs) {
  const start = lays.get(key);
  if (start === undefined) {
    if (av._layOn) { resetLayPose(av); if (!bows.has(key)) { setBow(av, 0); av._bowOn = false; } av._layOn = false; }
    return;
  }
  const el = (nowMs - start) / 1000;
  if (el > LAY_TOTAL) {
    lays.delete(key);
    resetLayPose(av);
    setBow(av, 0);
    av._layOn = false; av._bowOn = false;
    return;
  }
  av._layOn = true;
  let kneel, bowA;
  if (el < 1.3) { kneel = easeIO(el / 1.3); bowA = 0; }
  else if (el < 2.9) { kneel = 1; bowA = easeIO((el - 1.3) / 1.6); }
  else if (el < 3.8) { kneel = 1; bowA = 1; }
  else if (el < 4.9) { kneel = 1; bowA = 1 - easeIO((el - 3.8) / 1.1); }
  else { kneel = 1 - easeIO(Math.min(1, (el - 4.9) / 0.85)); bowA = 0; }
  av._kneelY = -0.30 * kneel;
  av.legL.rotation.x = -1.45 * kneel;
  av.legR.rotation.x = -1.45 * kneel;
  if (!av._bowOn) { captureBowBase(av); av._bowOn = true; }
  setBow(av, -1.15 * bowA, 0.5);
}

/* ============ Nhân viên TRỢ CẤP XÃ HỘI (tĩnh, vest đen, ngồi sofa lounge) ============ */
// NGỒI chễm chệ trên sofa lounge CÓ SẴN phía ĐÔNG của khu lounge nam-đông
// — chiếc TỰA VÀO TƯỜNG đông (addSofa(18.35, 9, π/2): lưng áp tường, mặt
// hướng −x về phía bàn dài): NPC chiếm chỗ đầu nam (18.3, 9.8 — chỗ
// sofa_1 cũ), quay mặt −x về phía bàn dài như người ngồi sofa_0 ở đầu bắc.
// Vị trí PHẢI khớp WELFARE trong server/layout.js (server kiểm khoảng
// cách khi panel xin dữ liệu). NPC này KHÔNG chat — bấm E chỉ mở panel
// trợ cấp. KHÔNG có bảng hiệu (Diego chốt bỏ hẳn 08/12; nhận diện bằng
// nhãn tên nổi + vest đen). Lịch sử: bàn quầy x=5.2 -> sofa dựng tạm
// trước kệ sách -> sofa lounge tây -> sofa lounge ĐÔNG tựa tường.
const WELFARE_POS = { x: 18.3, z: 9.8 };
const WELFARE_SIT_Y = 0.48; // = sitY của ghế sofa lounge trong SEATS
const welfareAv = makeAvatar({ name: 'Trợ cấp xã hội', npc: true, suit: true });
welfareAv.group.position.set(WELFARE_POS.x, WELFARE_SIT_Y, WELFARE_POS.z);
// Thứ tự xoay YXZ: yaw áp trước, độ ngả lưng (rotation.x đặt mỗi khung
// hình trong vòng lặp chính) mới nghiêng theo TRỤC LOCAL của avatar —
// ngả đúng ra sau lưng (về phía tường đông) dù đang quay mặt −x.
welfareAv.group.rotation.order = 'YXZ';
welfareAv.group.rotation.y = Math.PI / 2; // như ghế sofa_0/sofa_1: mặt −x về phía bàn
welfareAv.blob.position.y = 0.02 - WELFARE_SIT_Y; // bóng tiếp đất giữ ở mặt sàn

/* ============ Toast thông báo ngắn ============ */
let toastTimer = null;
function showToast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.style.display = 'block';
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.display = 'none'; }, 3400);
}

/* ============ Đăng nhập + kết nối Colyseus ============ */
// Phải đăng nhập mới vào được sảnh: POST /login lấy token, join phòng kèm
// token — server kiểm tra ở onAuth và lấy tên/role TỪ TÀI KHOẢN.
// GHI NHỚ ĐĂNG NHẬP (Diego đổi ý 09/12/2026 — thay luật cũ "không lưu
// token bền"): đăng nhập thành công + ô "Ghi nhớ đăng nhập" đang chọn
// (mặc định BẬT) -> lưu TOKEN PHIÊN vào localStorage (TUYỆT ĐỐI không
// lưu mật khẩu). Token phía server có TTL 30 ngày + tự dọn (accounts.js).
// Mở trang: có token đã lưu -> GET /me kiểm tra hiệu lực -> còn hạn thì
// vào thẳng; bị 401 (hết hạn/sai) -> xóa bản lưu, hiện form bình thường;
// lỗi mạng -> GIỮ bản lưu, hiện form để đăng nhập tay. Đăng xuất -> xóa.
const REMEMBER_KEY = 'hall_token';
function storedToken() {
  try { return localStorage.getItem(REMEMBER_KEY) || ''; } catch { return ''; }
}
function forgetToken() {
  try { localStorage.removeItem(REMEMBER_KEY); } catch { /* bỏ qua */ }
}
function rememberToken(token) {
  try {
    const cb = document.getElementById('login-remember');
    if (token && cb && cb.checked) localStorage.setItem(REMEMBER_KEY, token);
    else forgetToken();
  } catch { /* trình duyệt chặn localStorage: phiên chỉ ở RAM trang */ }
}
const statusEl = document.getElementById('conn-status');
const countEl = document.getElementById('player-count');
const loginOverlay = document.getElementById('login-overlay');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const loginBtn = document.getElementById('login-btn');
const logoutBtn = document.getElementById('logout-btn');
let myName = 'Khách';
let myRole = 'member';
let authToken = '';
let room = null;
const endpoint = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host;

function showLogin(msg) {
  loginError.textContent = msg || '';
  loginOverlay.style.display = 'flex';
  logoutBtn.style.display = 'none';
  adminOpenBtn.style.display = 'none';
  adminOverlay.style.display = 'none';
  adminOpen = false;
  feedbackBtn.style.display = 'none';
  chatOpenBtn.style.display = 'none';
  chatPanel.style.display = 'none';
  npcPanel.style.display = 'none';
  npcPanelOpen = false;
  welfareOverlay.style.display = 'none';
  welfareOpen = false;
  proOpenBtn.style.display = 'none';
  activeLayer = null;
  refreshLayerChrome();
  myMaySession = false;
  mayAwaySent = false;
  statusEl.textContent = '🔒 Chưa đăng nhập';
  pollAccountsStatus();
}
function hideLogin() {
  loginOverlay.style.display = 'none';
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  // Tên đăng nhập của sảnh toàn chữ thường: trim + hạ chữ thường ngay ở
  // client (lớp bảo hiểm thứ hai sau thuộc tính autocapitalize="none" —
  // bàn phím nào còn cố viết hoa chữ đầu cũng không làm sai tên được).
  const username = document.getElementById('login-user').value.trim().toLowerCase();
  const password = document.getElementById('login-pass').value;
  if (!username || !password) { loginError.textContent = 'Nhập đủ tên đăng nhập và mật khẩu'; return; }
  loginBtn.disabled = true;
  loginError.textContent = '';
  try {
    const res = await fetch('/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.token) throw new Error(data.error || 'Đăng nhập thất bại');
    authToken = data.token;
    rememberToken(data.token); // ghi nhớ nếu ô chọn đang bật (mặc định bật)
    myName = data.displayName || username;
    myRole = data.role || 'member';
    myCanTrade = data.canTrade === true;
    applyTradePerm();
    if (document.activeElement) document.activeElement.blur();
    // Tài khoản Telegram chưa có tên hiển thị: qua màn hình chọn tên bắt
    // buộc trước, server cũng chặn join tới khi đặt xong.
    if (data.needsName) { hideLogin(); showNameOverlay(); return; }
    await connect();
  } catch (err) {
    loginError.textContent = err.message || 'Đăng nhập thất bại';
  } finally {
    loginBtn.disabled = false;
  }
});

logoutBtn.addEventListener('click', () => {
  authToken = '';
  forgetToken(); // đăng xuất = xóa luôn bản ghi nhớ trên máy này
  if (room) { try { room.leave(); } catch { /* bỏ qua */ } room = null; }
  location.reload();
});

/* ---- Vào nhanh bằng tài khoản test (test1..test5) ---- */
// Nút acc đang online thì tô đỏ + khóa; acc trống bấm 1 chạm là vào luôn.
// Trạng thái lấy từ GET /accounts-status, poll mỗi 3 giây khi form đang hiện.
const quickGrid = document.getElementById('quick-grid');
const quickBtns = {};
['test1', 'test2', 'test3', 'test4', 'test5'].forEach((u, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'quick-btn';
  const nm = document.createElement('span');
  nm.className = 'quick-name'; nm.textContent = 'Khách vãng lai ' + (i + 1);
  const st = document.createElement('span');
  st.className = 'quick-state'; st.textContent = 'vào ngay';
  b.append(nm, st);
  b.addEventListener('click', () => quickLogin(u));
  quickGrid.appendChild(b);
  quickBtns[u] = { btn: b, stateEl: st };
});
function renderQuickStatus(list) {
  for (const item of list || []) {
    const q = quickBtns[item.username];
    if (!q) continue;
    q.btn.disabled = !!item.online;
    q.btn.classList.toggle('online', !!item.online);
    q.stateEl.textContent = item.online ? 'đang online' : 'vào ngay';
  }
}
async function pollAccountsStatus() {
  if (loginOverlay.style.display === 'none') return;
  try {
    const r = await fetch('/accounts-status');
    if (r.ok) renderQuickStatus(await r.json());
  } catch { /* mạng chập chờn: giữ nguyên trạng thái cũ */ }
}
setInterval(pollAccountsStatus, 3000);

async function quickLogin(username) {
  loginError.textContent = '';
  try {
    const res = await fetch('/quick-login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.token) throw new Error(data.error || 'Đăng nhập nhanh thất bại');
    authToken = data.token;
    rememberToken(data.token); // vào nhanh cũng tôn trọng ô "Ghi nhớ đăng nhập"
    myName = data.displayName || username;
    myRole = data.role || 'member';
    myCanTrade = data.canTrade === true;
    applyTradePerm();
    if (document.activeElement) document.activeElement.blur();
    await connect();
  } catch (err) {
    loginError.textContent = err.message || 'Đăng nhập nhanh thất bại';
    pollAccountsStatus();
  }
}

/* ---- Chọn tên hiển thị lần đầu (tài khoản Telegram) ----
   Overlay bắt buộc, không nút đóng. 3 bước: nhập tên -> cảnh báo lớp 1 ->
   xác nhận lớp 2 -> POST /set-display-name. Lỗi server hiện rõ tại chỗ. */
const nameOverlay = document.getElementById('name-overlay');
const nameInput = document.getElementById('name-input');
const nameError = document.getElementById('name-error');
const nameError3 = document.getElementById('name-error3');
const nameSteps = [1, 2, 3].map((n) => document.getElementById('name-step' + n));
function nameShowStep(n) {
  nameSteps.forEach((el, i) => { el.style.display = i === n - 1 ? 'block' : 'none'; });
}
function showNameOverlay() {
  nameError.textContent = '';
  nameError3.textContent = '';
  nameInput.value = '';
  nameShowStep(1);
  nameOverlay.style.display = 'flex';
  setTimeout(() => { try { nameInput.focus(); } catch { /* bỏ qua */ } }, 60);
}
document.getElementById('name-next').addEventListener('click', () => {
  const v = nameInput.value.trim().replace(/\s+/g, ' ');
  if (v.length < 3 || v.length > 20) { nameError.textContent = 'Tên phải dài 3–20 ký tự'; return; }
  nameError.textContent = '';
  document.getElementById('name-chosen').textContent = v;
  document.getElementById('name-chosen2').textContent = v;
  nameShowStep(2);
});
document.getElementById('name-back1').addEventListener('click', () => nameShowStep(1));
document.getElementById('name-back2').addEventListener('click', () => nameShowStep(2));
document.getElementById('name-confirm1').addEventListener('click', () => { nameError3.textContent = ''; nameShowStep(3); });
document.getElementById('name-confirm2').addEventListener('click', async () => {
  const btn = document.getElementById('name-confirm2');
  const v = nameInput.value.trim().replace(/\s+/g, ' ');
  btn.disabled = true;
  try {
    const res = await fetch('/set-display-name', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Auth-Token': authToken },
      body: JSON.stringify({ name: v }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Đặt tên thất bại');
    myName = data.displayName || v;
    nameOverlay.style.display = 'none';
    await connect();
  } catch (err) {
    // Lỗi (trùng tên / sai quy tắc / đã có tên): quay về bước nhập để sửa.
    nameShowStep(1);
    nameError.textContent = err.message || 'Đặt tên thất bại';
  } finally {
    btn.disabled = false;
  }
});

async function connect() {
  try {
    const client = new Colyseus.Client(endpoint);
    room = await client.joinOrCreate('hall', { token: authToken });
    // Tên + role thật lấy từ player của chính mình trong state server.
    const selfP = room.state && room.state.players ? room.state.players.get(room.sessionId) : null;
    if (selfP) { myName = selfP.name || myName; myRole = selfP.role || myRole; }
    statusEl.textContent = '🟢 Đã kết nối — ' + myName + (myRole === 'admin' ? ' (admin)' : '');
    hideLogin();
    document.getElementById('logout-label').textContent = 'Đăng xuất · ' + myName;
    logoutBtn.style.display = 'inline-flex';
    adminOpenBtn.style.display = myRole === 'admin' ? 'inline-flex' : 'none';
    feedbackBtn.style.display = 'block';
    chatOpenBtn.style.display = 'flex';
    // Panel Pro theo mặc định của thiết bị (desktop mở, điện thoại đóng +
    // hiện nút nổi) — lúc vào sảnh chưa tính là "lớp đang mở".
    setProOpen(proOpen, false);
    if (!me) {
      me = { av: makeAvatar({ name: myName, nameColor: myRole === 'admin' ? '#ff3b30' : undefined, playerTag: true }) };
      me.av.group.position.set(state.pos.x, state.pos.y, state.pos.z);
    }
    room.onMessage('candles', (msg) => {
      for (const s of SYMBOLS) if (msg.candles[s]) candleData[s] = msg.candles[s];
      feedStatus = msg.status || {};
    });
    room.onMessage('tradeError', (msg) => { tpMsg.textContent = msg.msg || 'Lỗi lệnh'; });
    // Sổ paper + vị thế riêng của tài khoản DB (server gửi khi join và mỗi
    // khi có biến động: mở/đóng lệnh, trợ cấp).
    room.onMessage('trade:account', (msg) => {
      if (!msg) return;
      myPaper = {
        balance: +msg.balance || 0, pnl: +msg.pnl || 0, floating: +msg.floating || 0,
      };
      renderPaperSummary();
    });
    room.onMessage('trade:positions', (msg) => {
      myPositions = (msg && msg.positions) || [];
      renderMyPositions();
    });
    room.onMessage('trade:pending', (msg) => {
      myPending = (msg && msg.pending) || [];
      renderPendingOrders();
    });
    room.onMessage('chat', (msg) => addChatMessage(msg));
    // Cooldown mềm 2s phía server: tin bị chặn -> nhắc nhỏ thoáng qua và
    // trả lại nội dung vừa gõ vào ô nhập (nếu đang trống) để gửi lại.
    room.onMessage('chatCooldown', () => {
      showToast('Bạn gửi hơi nhanh, đợi một chút nhé');
      if (lastChatText && !chatInput.value) chatInput.value = lastChatText;
      // Nội dung đã khôi phục thì focus cũng phải ở lại ô nhập để gửi
      // lại ngay (cùng nguyên tắc với đường gửi thành công).
      if (chatOpen) chatInput.focus();
    });
    room.onMessage('chatHistory', (msg) => {
      chatList.innerHTML = '';
      chatHasHistory = true;
      for (const m of (msg && msg.messages) || []) addChatMessage(m, true);
      if (!((msg && msg.messages) || []).length) renderChatEmpty();
    });
    room.onMessage('npc:opened', onMayOpened);
    room.onMessage('npc:reply', onMayReply);
    room.onMessage('npc:closed', onMayClosed);
    room.onMessage('npc:status', onMayStatus);
    room.onMessage('npc:error', (msg) => {
      if (!msg) return;
      if (msg.code === 'busy') { mayActive = mayMax; refreshMayBusy(); }
      if (msg.code === 'no-session' && npcPanelOpen) { myMaySession = false; setNpcWaiting(false); }
    });
    room.onMessage('incense:denied', onIncenseDenied);
    room.onMessage('incense:event', onIncenseEvent);
    room.onMessage('incense:panelData', onPrayerPanelData);
    room.onMessage('incense:preloadData', onPrayerPreloadData);
    room.onMessage('welfare:data', renderWelfare);
    room.onMessage('notice:data', renderNotice);
    // Cài đặt sảnh (Admin Panel lớp 1): server gửi lúc join + broadcast
    // mỗi khi admin lưu -> áp dụng ngay, không tải lại trang.
    room.onMessage('hallSettings', (msg) => {
      applyHallSettings(msg);
      if (adminOpen) admMsg.textContent = 'Đã áp dụng cài đặt mới';
    });
    room.onMessage('admin:settingsError', (msg) => {
      if (adminOpen) admMsg.textContent = (msg && msg.msg) || 'Lưu cài đặt thất bại';
    });
    room.onMessage('welfare:notify', () => {
      showToast('🤝 Trợ cấp xã hội: số dư dưới $10 — đã cấp lại $500');
    });
    // PRELOAD khấn (Diego 10/12): nạp trước nội dung bảng khấn + làm
    // ấm texture bong bóng NGAY khi vào sảnh — người chơi còn phải đi
    // bộ tới lư hương nên tới nơi là mở bảng/bong bóng hiện tức thì.
    // Phiên vào sảnh mới (kể cả tài khoản khác trên cùng trình duyệt)
    // luôn bắt đầu với cache rỗng để nạp đúng kết quả chờ của chính
    // tài khoản này; reconnect cùng tài khoản nhận lại nguyên kết quả
    // chờ phía server (khóa theo username, không roll lại).
    prayerCache = null;
    prayerPreloadBusy = false;
    if (prayerPreloadTimer) { clearTimeout(prayerPreloadTimer); prayerPreloadTimer = null; }
    requestPrayerPreload();
    warmupPrayerAssets();
    room.onLeave(() => { statusEl.textContent = '🔴 Mất kết nối — tải lại trang để vào lại'; });
  } catch (e) {
    room = null;
    console.error(e);
    // Hiện ĐÚNG lỗi server trả về (vd "Tài khoản đang online ở nơi khác",
    // "Chưa đăng nhập"); lỗi mạng chung chung thì dùng câu mặc định.
    const raw = (e && e.message) || '';
    const serverMsg = /online|đăng nhập/i.test(raw) ? raw : '';
    authToken = '';
    showLogin(serverMsg || 'Không vào được sảnh — đăng nhập lại nhé');
  }
}

/* ============ Người chơi local + điều khiển (port từ bản Single) ============ */
// Spawn (0,0,8) quay mặt về sân khấu; camera bắt đầu ngay sau lưng nhân vật
// (camYaw 0) nên mở app là thấy cả sảnh + 3 màn hình.
let me = null; // avatar của mình — chỉ tạo sau khi đăng nhập xong (trong connect())
const state = {
  pos: new THREE.Vector3(0, 0, 8),
  vy: 0, yaw: 0, camYaw: 0, camPitch: 0.34,
  keys: new Set(), walkPhase: 0, sitting: null,
};
const input = { jump: false, interact: false };
const onKey = (down) => (e) => {
  // Đọc phím theo event.code (KeyMap — vị trí phím vật lý) để WASD/E/
  // Space chạy đúng bất kể bộ gõ Telex/VNI đang bật; đang gõ trong ô
  // nhập (chat/form) thì KeyMap trả null -> bỏ qua, chữ vào ô bình thường.
  const k = KeyMap.keyFromEvent(e);
  if (k === null) return;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (down) {
    state.keys.add(k);
    if (k === ' ') input.jump = true;
    if (k === 'e') input.interact = true;
  } else {
    state.keys.delete(k);
  }
};
addEventListener('keydown', onKey(true));
addEventListener('keyup', onKey(false));

// Kéo để xoay camera — hệ số kéo 0.0068 (×1.3) như bản Single.
let drag = null;
canvas.addEventListener('pointerdown', (e) => {
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  drag.x = e.clientX; drag.y = e.clientY;
  state.camYaw -= dx * 0.0068;
  state.camPitch = Math.max(0.05, Math.min(1.15, state.camPitch + dy * 0.004));
});
const endDrag = (e) => { if (drag && drag.id === e.pointerId) drag = null; };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

// Joystick cảm ứng (DOM có sẵn trong index.html)
const joyVec = { x: 0, y: 0 };
const joyEl = document.getElementById('joystick');
const knob = document.getElementById('joy-knob');
if ('ontouchstart' in window) joyEl.style.display = 'block';
let joyId = null;
joyEl.addEventListener('touchstart', (e) => { joyId = e.changedTouches[0].identifier; }, { passive: true });
addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) if (t.identifier === joyId) {
    const r = joyEl.getBoundingClientRect();
    let dx = t.clientX - (r.left + 55), dy = t.clientY - (r.top + 55);
    const len = Math.hypot(dx, dy); if (len > 42) { dx *= 42 / len; dy *= 42 / len; }
    knob.style.left = 35 + dx + 'px'; knob.style.top = 35 + dy + 'px';
    joyVec.x = dx / 42; joyVec.y = dy / 42;
  }
}, { passive: true });
addEventListener('touchend', (e) => {
  for (const t of e.changedTouches) if (t.identifier === joyId) { joyId = null; joyVec.x = joyVec.y = 0; knob.style.left = '35px'; knob.style.top = '35px'; }
});

const sitBtn = document.getElementById('sit-btn');
sitBtn.addEventListener('click', () => { input.interact = true; });
function nearestSeat() {
  let best = null, bd = 1.9;
  for (const s of SEATS) { const d = Math.hypot(s.x - state.pos.x, s.z - state.pos.z); if (d < bd) { bd = d; best = s; } }
  return best;
}

/* ============ Quick Navigator — ĐÃ GỠ (phản hồi test iPhone 08/12/2026) ============
   Diego test thật: thanh navigator không tiện bằng joystick -> gỡ hẳn
   khỏi giao diện, joystick cảm ứng hoạt động lại như trước (hiển thị bởi
   handler 'ontouchstart' ở khối joystick phía trên; không còn CSS
   body.touch ẩn joystick nữa). Dữ liệu NAV_ZONES trong PrayerMath/layout
   giữ nguyên phía server (vô hại, không còn client nào dùng). */

/* ============ Tương tác phím E thống nhất ============ */
// Mọi tương tác dùng chung 1 phím E + 1 nút bấm trên màn hình: hệ thống chọn
// tương tác GẦN NHẤT trong bán kính của từng điểm (mặc định 2.6m, riêng lư
// hương 5.1m — xem INTERACTABLES) và đổi nhãn gợi ý theo ngữ cảnh.
// Điểm tương tác: kệ sách (14.6, ~17 — mặt trước kệ ở z≈17.6, tường nam) và
// kho dụng cụ (-17.55, -13.8 — khớp CLOSET trong server/layout.js).
// ƯU TIÊN: điểm tương tác THẮNG ghế khi người chơi đứng trong bán kính của
// chúng — trừ khi ghế gần hơn hẳn (< 0.9m). Trước đây các điểm dùng chung
// một bán kính và so khoảng cách thuần túy nên ghế sofa lounge gần kệ cứ
// tranh mất phím E, đứng trước kệ mà E không mở được kệ.
const PROP_RADIUS = 2.6;
// Riêng lư hương dùng bán kính 5.1m (Diego chốt tăng +50% từ 3.4m phía
// server, 08/12; số này phải khớp giới hạn khoảng cách trong
// 'incense:offer' ở server/hallRoom.js). Việc chọn vẫn theo NGUYÊN TẮC
// GẦN NHẤT trong số các điểm ĐÃ LỌT bán kính của chính chúng: đứng gần
// kệ/kho/Mây/trợ cấp hơn thì các điểm đó thắng, vòng 5.1m của lư không
// cướp phím E.
const INTERACTABLES = [
  { type: 'shelf', x: 14.6, z: 16.9, label: '📚 E · Xem kệ sách' },
  { type: 'closet', x: -17.55, z: -13.8, label: '🧰 E · Kho dụng cụ' },
  { type: 'may', x: MAY_POS.x, z: MAY_POS.z, label: '💬 E · Nói chuyện với Mây' },
  { type: 'incense', x: INCENSE_POS.x, z: INCENSE_POS.z, label: '🪔 E · Dâng hương', radius: 5.1 },
  { type: 'welfare', x: WELFARE_POS.x, z: WELFARE_POS.z, label: '🤝 E · Trợ cấp xã hội' },
  { type: 'notice', x: NOTICE_POS.x, z: NOTICE_POS.z, label: '📋 E · Đọc bảng thông báo' },
];
function nearestInteractable() {
  if (state.sitting) return { type: 'stand', label: '🚶 E · Đứng dậy' };
  const seat = nearestSeat();
  const seatD = seat ? Math.hypot(seat.x - state.pos.x, seat.z - state.pos.z) : Infinity;
  let prop = null, propD = Infinity;
  for (const it of INTERACTABLES) {
    const d = Math.hypot(it.x - state.pos.x, it.z - state.pos.z);
    if (d <= (it.radius || PROP_RADIUS) && d < propD) { propD = d; prop = it; }
  }
  if (prop && seatD >= 0.9) return prop;
  if (seat) return { type: 'seat', seat, label: '🪑 E · Ngồi' };
  if (prop) return prop;
  return null;
}

// ---- Overlay kệ sách: 5 cuốn xòe rẽ quạt như bản Single (BOOKS chép nguyên
// dữ liệu bìa/giới thiệu từ Hall3D.tsx của bản Single) ----
const BOOKS = [
  {
    title: 'Lý Thuyết Sóng Elliott', sub: 'Nguyên lý sóng · Fibonacci',
    desc: 'Đếm sóng đẩy 1-2-3-4-5 và sóng điều chỉnh A-B-C — khung lý thuyết cho mọi nhịp hồi của vàng.',
    glyph: '∿∿∿', bg: 'linear-gradient(160deg,#2e3d49,#46586a 55%,#1f2b36)', ink: '#eaf3ff', accent: '#c8d6df',
    pages: [
      'Sóng là quá khứ, hãy nhìn về tương lai.',
    ],
  },
  {
    title: 'Cửu Âm Chân Kinh', sub: 'Bí kíp võ học thượng thừa',
    desc: 'Tổng cương võ học thiên hạ: muốn thắng thị trường, trước hết phải thắng chính mình.',
    glyph: '九陰真經', bg: 'linear-gradient(160deg,#2b0f14,#571d24 55%,#1c090c)', ink: '#f7e3b0', accent: '#e8b64c',
    pages: [
      'Giá xanh tay lanh bấm chốt.',
    ],
  },
  {
    title: 'Tử Vi Đoán Vận Mệnh', sub: 'Lá số · cung mệnh · vận hạn',
    desc: 'An sao, lập lá số, đoán vận mệnh — hôm nay cung Tài Bạch sáng hay tối, hợp long hay short?',
    glyph: '✦ ✧ ✦', bg: 'linear-gradient(160deg,#38202f,#57324a 55%,#241019)', ink: '#efe6ff', accent: '#d9a8c6',
    pages: [
      'Vận mệnh nằm trong bàn tay của bạn, trời đất cũng không can thiệp được.',
    ],
  },
  {
    title: 'Ichimoku Toàn Tập', sub: 'Mây Kumo · Tenkan · Kijun',
    desc: 'Nhìn xuyên mây Kumo để thấy xu hướng, hỗ trợ và kháng cự trong một cái liếc mắt.',
    glyph: '雲', bg: 'linear-gradient(160deg,#0d3f3a,#14665c 55%,#082a27)', ink: '#e2fff8', accent: '#5fe3c8',
    pages: [
      'Kẻ phàm nhân mở tưởng chuyện lên Thiên Đình.',
    ],
  },
  {
    title: 'Kinh Dịch Luận Thị Trường', sub: '64 quẻ soi chu kỳ giá',
    desc: 'Quẻ biến theo thời, thị trường cũng vậy: thịnh cực tất suy, bĩ cực thái lai — thuận thế mà đi.',
    glyph: '☰ ☱ ☲', bg: 'linear-gradient(160deg,#4a3208,#7a5514 55%,#2e1f04)', ink: '#fdf3d0', accent: '#f2cd6b',
    pages: [
      'Vận đổi sao dời, càn khôn lay chuyển, mỗi tài khoản là vẫn lỗ.',
    ],
  },
];
const shelfOverlay = document.getElementById('shelf-overlay');
const closetOverlay = document.getElementById('closet-overlay');
let shelfOpen = false, closetOpen = false, selBook = 2;
function renderBookFan() {
  const fan = document.getElementById('book-fan');
  fan.innerHTML = '';
  BOOKS.forEach((b, i) => {
    const spread = (i - (BOOKS.length - 1) / 2) * 15;
    const sel = i === selBook;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'book-card' + (sel ? ' sel' : '');
    btn.setAttribute('aria-label', 'Sách ' + b.title);
    btn.style.background = b.bg;
    btn.style.color = b.ink;
    btn.style.borderLeft = `5px solid ${b.accent}`;
    btn.style.transform = `translateX(calc(-50% + ${spread * 2.6}px)) rotate(${spread}deg) translateY(${sel ? -10 : 0}px) scale(${sel ? 1.04 : 1})`;
    btn.style.zIndex = sel ? 30 : 10 + i;
    const glyph = document.createElement('span');
    glyph.className = 'book-glyph'; glyph.style.color = b.accent; glyph.textContent = b.glyph;
    const name = document.createElement('span');
    name.className = 'book-name'; name.textContent = b.title;
    const sub = document.createElement('span');
    sub.className = 'book-sub2'; sub.textContent = b.sub;
    const rule = document.createElement('span');
    rule.className = 'book-rule'; rule.style.background = b.accent;
    const foot = document.createElement('span');
    foot.className = 'book-foot'; foot.textContent = 'Hội trường Trading';
    const inner = document.createElement('span');
    inner.className = 'book-in';
    inner.append(glyph, name, sub, rule, foot);
    btn.appendChild(inner);
    // Bấm vào một cuốn -> mở hẳn cuốn sách ra đọc (màn hình sách mở 2 trang).
    btn.addEventListener('click', () => { selBook = i; openReader(i); });
    fan.appendChild(btn);
  });
}
function openShelf() {
  openLayer('shelf'); // quy tắc một lớp: đóng mọi lớp khác trước
  shelfOpen = true;
  closeReader(true);
  renderBookFan();
  shelfOverlay.style.display = 'flex';
  // Nâng joystick lên trên overlay để gạt chọn sách được trên mobile
  // (overlay z-index 40 phủ kín màn hình, joystick mặc định nằm dưới).
  joyEl.style.zIndex = '45';
}
function closeShelf() {
  shelfOpen = false;
  closeReader(true);
  shelfOverlay.style.display = 'none';
  joyEl.style.zIndex = '';
  layerClosed('shelf');
}

/* ---- Trình đọc sách: cuốn sách mở 2 trang trong cùng overlay kệ ----
   Trang TRÁI: bìa trong (tiêu đề/sub/glyph). Trang PHẢI: nội dung trang
   hiện tại trong b.pages. Lật trang bằng nút ◀ ▶ hoặc phím mũi tên:
   một lớp giấy giả xoay rotateY quanh gáy trong ~240ms rồi đổi nội dung —
   nhẹ, không mô phỏng giấy thật. */
const bookReader = document.getElementById('book-reader');
const bookFan = document.getElementById('book-fan');
const readerText = document.getElementById('reader-text');
const readerPageno = document.getElementById('reader-pageno');
const readerPrev = document.getElementById('reader-prev');
const readerNext = document.getElementById('reader-next');
const flipPageEl = document.getElementById('flip-page');
let readerOpen = false, readerBook = 0, readerPage = 0, flipping = false;
function renderReaderPage() {
  const b = BOOKS[readerBook];
  readerText.textContent = b.pages[readerPage];
  readerPageno.textContent = `Trang ${readerPage + 1} / ${b.pages.length}`;
  readerPrev.disabled = readerPage <= 0;
  readerNext.disabled = readerPage >= b.pages.length - 1;
  // Sách chỉ 1 trang: ẩn hẳn nút lật + dòng chỉ số trang, nội dung căn giữa
  // trang cho đẹp; sách nhiều trang sau này thì tự hiện lại như cũ.
  const single = b.pages.length === 1;
  readerPrev.style.display = single ? 'none' : '';
  readerNext.style.display = single ? 'none' : '';
  readerPageno.style.display = single ? 'none' : '';
  readerText.parentElement.classList.toggle('page-single', single);
}
function openReader(i) {
  if (readerCloseTimer) { clearTimeout(readerCloseTimer); readerCloseTimer = null; }
  readerBook = i;
  readerPage = 0;
  flipping = false;
  flipPageEl.style.display = 'none';
  const b = BOOKS[i];
  const glyphEl = document.getElementById('reader-glyph');
  glyphEl.textContent = b.glyph;
  glyphEl.style.color = '#8a6b42';
  document.getElementById('reader-title').textContent = b.title;
  document.getElementById('reader-sub').textContent = b.sub;
  renderReaderPage();
  readerOpen = true;
  bookFan.style.display = 'none';
  bookReader.style.display = 'block';
  // Animation MỞ sách: 2 trang bắt đầu ở tư thế gập quanh gáy (class
  // 'folded' trong style.css) rồi bung mở trong ~460ms với easing mềm
  // easeOutQuint + trang phải lệch nhịp 40ms — chỉ transform + opacity,
  // không thư viện.
  bookReader.classList.add('folded');
  requestAnimationFrame(() => requestAnimationFrame(() => {
    bookReader.classList.remove('folded');
  }));
}
let readerCloseTimer = null;
function closeReader(silent) {
  readerOpen = false;
  flipping = false;
  flipPageEl.style.display = 'none';
  if (readerCloseTimer) { clearTimeout(readerCloseTimer); readerCloseTimer = null; }
  if (silent) {
    bookReader.classList.remove('folded');
    bookReader.style.display = 'none';
    bookFan.style.display = '';
    return;
  }
  // Animation GẬP sách: 2 trang gập lại quanh gáy (~380ms + 40ms lệch
  // nhịp của trang phải) rồi mới ẩn hẳn và hiện lại quạt chọn sách.
  bookReader.classList.add('folded');
  readerCloseTimer = setTimeout(() => {
    readerCloseTimer = null;
    bookReader.style.display = 'none';
    bookReader.classList.remove('folded');
    bookFan.style.display = 'block';
  }, 500);
}
function flipPage(dir) {
  if (!readerOpen || flipping) return;
  const np = readerPage + dir;
  if (np < 0 || np >= BOOKS[readerBook].pages.length) return;
  flipping = true;
  flipPageEl.style.display = 'block';
  if (dir > 0) {
    // Nội dung MỚI đặt sẵn bên dưới; lớp giấy (trống) đang phủ trang phải
    // xoay về phía gáy, để lộ trang mới.
    readerPage = np;
    renderReaderPage();
    flipPageEl.style.transition = 'none';
    flipPageEl.style.transform = 'rotateY(0deg)';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      flipPageEl.style.transition = 'transform .24s ease-in';
      flipPageEl.style.transform = 'rotateY(-180deg)';
    }));
    setTimeout(() => { flipPageEl.style.display = 'none'; flipping = false; }, 265);
  } else {
    // Lớp giấy từ phía gáy xoay vào, đáp xuống thành trang TRƯỚC.
    flipPageEl.style.transition = 'none';
    flipPageEl.style.transform = 'rotateY(-180deg)';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      flipPageEl.style.transition = 'transform .24s ease-out';
      flipPageEl.style.transform = 'rotateY(0deg)';
    }));
    setTimeout(() => {
      readerPage = np;
      renderReaderPage();
      flipPageEl.style.display = 'none';
      flipping = false;
    }, 250);
  }
}
readerPrev.addEventListener('click', () => flipPage(-1));
readerNext.addEventListener('click', () => flipPage(1));
document.getElementById('reader-back').addEventListener('click', () => closeReader(false));
addEventListener('keydown', (e) => {
  if (!readerOpen) return;
  const k = KeyMap.keyFromEvent(e);
  if (k === 'arrowright') { flipPage(1); state.keys.delete('arrowright'); }
  else if (k === 'arrowleft') { flipPage(-1); state.keys.delete('arrowleft'); }
});
/* ---- Điều hướng quạt sách bằng phím (khi kệ mở, chưa mở cuốn nào) ----
   A/D và ◀/▶ bước chọn 1 cuốn; W/S cũng bước (W = tiến, S = lùi); Enter
   hoặc E mở cuốn đang chọn. Nhân vật không bị di chuyển bởi các phím này:
   vòng lặp chính khóa vector di chuyển khi shelfOpen. Riêng phím E phải
   gỡ cờ input.interact ngay tại đây (handler này chạy SAU onKey) để vòng
   lặp không hiểu nhầm thành lệnh "đóng overlay". Joystick điều hướng
   quạt nằm trong vòng lặp chính (đọc joyVec + chống dội 260ms). */
let lastJoyStep = 0;
function stepBook(dir) {
  const next = Math.max(0, Math.min(BOOKS.length - 1, selBook + dir));
  if (next === selBook) return;
  selBook = next;
  renderBookFan();
}
addEventListener('keydown', (e) => {
  if (!shelfOpen || readerOpen) return;
  const k = KeyMap.keyFromEvent(e);
  if (k === null) return;
  if (k === 'a' || k === 'arrowleft') stepBook(-1);
  else if (k === 'd' || k === 'arrowright') stepBook(1);
  else if (k === 'w' || k === 'arrowup') stepBook(1);
  else if (k === 's' || k === 'arrowdown') stepBook(-1);
  else if (k === 'enter' || k === 'e') { input.interact = false; openReader(selBook); }
});
function openCloset() { openLayer('closet'); closetOpen = true; closetOverlay.style.display = 'flex'; }
function closeCloset() { closetOpen = false; closetOverlay.style.display = 'none'; layerClosed('closet'); }
document.getElementById('shelf-close').addEventListener('click', closeShelf);
document.getElementById('closet-close').addEventListener('click', closeCloset);
shelfOverlay.addEventListener('click', (e) => { if (e.target === shelfOverlay) closeShelf(); });
closetOverlay.addEventListener('click', (e) => { if (e.target === closetOverlay) closeCloset(); });

/* ============ Quản lý LỚP chức năng: một thời điểm chỉ MỘT lớp mở ============ */
// Mở bất kỳ lớp nào (kệ sách / kho đồ / panel trợ cấp / Panel Pro / chat
// sảnh / chat Mây / form báo lỗi) thì các lớp còn lại TỰ ĐÓNG: openLayer
// đóng hết các lớp khác trước khi ghi nhận lớp mới. Lớp đang mở nằm ở
// activeLayer; body mang class 'layer-open' để CSS làm mờ + khóa chạm
// các nút nổi thường trực (Chat, Báo lỗi, Pro) tránh bấm nhầm xuyên lớp.
// Mọi hàm open*/close* hiện có đều đã nối qua 2 hàm này.
let activeLayer = null;
function refreshLayerChrome() {
  document.body.classList.toggle('layer-open', !!activeLayer);
}
function layerClosed(name) {
  if (activeLayer === name) { activeLayer = null; refreshLayerChrome(); }
}
function closeLayers(except) {
  if (except !== 'shelf' && shelfOpen) closeShelf();
  if (except !== 'closet' && closetOpen) closeCloset();
  if (except !== 'welfare' && welfareOpen) closeWelfare();
  if (except !== 'notice' && noticeOpen) closeNotice();
  if (except !== 'feedback' && feedbackOpen) closeFeedback();
  if (except !== 'chat' && chatOpen) setChatOpen(false);
  if (except !== 'npc' && npcPanelOpen) closeNpcPanel();
  if (except !== 'prayer' && prayerOpen) closePrayerPanel();
  if (except !== 'admin' && adminOpen) closeAdminPanel();
  if (except !== 'pro' && proOpen) setProOpen(false);
  if (activeLayer && activeLayer !== except) activeLayer = null;
  refreshLayerChrome();
}
function openLayer(name) {
  closeLayers(name);
  activeLayer = name;
  refreshLayerChrome();
}

/* ============ Admin Panel LỚP 1 (chỉ tài khoản admin) ============ */
// Cài đặt toàn cục: độ sáng (renderer.toneMappingExposure), màu sàn
// (nhuộm lên texture gỗ), màu thảm, màu tường (nhuộm lên gradient kem),
// chữ banner sân khấu. Server giữ bản chính (hallSettings.js) và
// broadcast 'hallSettings' — client chỉ áp dụng. Nút mở panel CHỈ hiện
// với admin; server vẫn kiểm tra role ở mọi thao tác lưu (ẩn UI không
// phải là chốt chặn). Sửa trong panel = XEM TRƯỚC tại chỗ bằng bản nháp;
// bấm Lưu mới gửi server; đóng mà chưa lưu -> sơn lại bản đã lưu.
const HALL_SETTINGS_DEFAULTS = { brightness: 1.38, floor: '#ffffff', carpet: '#8a3049', wall: '#ffffff', banner: '' };
let hallSettingsCurrent = { ...HALL_SETTINGS_DEFAULTS };
let adminOpen = false;
let adminDraft = null;
const adminOverlay = document.getElementById('admin-overlay');
const adminOpenBtn = document.getElementById('admin-open-btn');
const admBright = document.getElementById('adm-bright');
const admBrightVal = document.getElementById('adm-bright-val');
const admFloor = document.getElementById('adm-floor');
const admCarpet = document.getElementById('adm-carpet');
const admWall = document.getElementById('adm-wall');
const admBanner = document.getElementById('adm-banner');
const admMsg = document.getElementById('admin-msg');

function paintHallSettings(s) {
  renderer.toneMappingExposure = s.brightness;
  if (floorMat) floorMat.color.set(s.floor);
  if (carpetMat) carpetMat.color.set(s.carpet);
  wallMat.color.set(s.wall);
  if (bannerCanvasEl && bannerTexRef) {
    drawBanner(bannerCanvasEl.getContext('2d'), s.banner);
    bannerTexRef.needsUpdate = true;
  }
}
function applyHallSettings(s) {
  if (!s) return;
  hallSettingsCurrent = { ...HALL_SETTINGS_DEFAULTS, ...s };
  paintHallSettings(hallSettingsCurrent);
  if (adminOpen) { adminDraft = { ...hallSettingsCurrent }; syncAdminPanelInputs(); }
}
function syncAdminPanelInputs() {
  const d = adminDraft || hallSettingsCurrent;
  admBright.value = d.brightness;
  admBrightVal.textContent = Number(d.brightness).toFixed(2);
  admFloor.value = d.floor;
  admCarpet.value = d.carpet;
  admWall.value = d.wall;
  admBanner.value = d.banner || '';
}
function readAdminDraft() {
  adminDraft = {
    brightness: Number(admBright.value),
    floor: admFloor.value,
    carpet: admCarpet.value,
    wall: admWall.value,
    banner: admBanner.value,
  };
  admBrightVal.textContent = Number(adminDraft.brightness).toFixed(2);
  paintHallSettings(adminDraft); // xem trước tại chỗ — CHƯA lưu server
}
function openAdminPanel() {
  if (myRole !== 'admin') return;
  openLayer('admin');
  adminOpen = true;
  adminDraft = { ...hallSettingsCurrent };
  admMsg.textContent = '';
  syncAdminPanelInputs();
  adminOverlay.style.display = 'flex';
}
function closeAdminPanel() {
  adminOpen = false;
  adminDraft = null;
  adminOverlay.style.display = 'none';
  layerClosed('admin');
  paintHallSettings(hallSettingsCurrent); // bỏ xem trước chưa lưu
}
adminOpenBtn.addEventListener('click', openAdminPanel);
document.getElementById('adm-close').addEventListener('click', closeAdminPanel);
adminOverlay.addEventListener('click', (e) => { if (e.target === adminOverlay) closeAdminPanel(); });
for (const el of [admBright, admFloor, admCarpet, admWall, admBanner]) {
  el.addEventListener('input', readAdminDraft);
}
document.getElementById('adm-save').addEventListener('click', () => {
  if (!room || myRole !== 'admin') return;
  readAdminDraft();
  admMsg.textContent = 'Đang lưu…';
  room.send('admin:settings', adminDraft);
});
document.getElementById('adm-reset').addEventListener('click', () => {
  if (!room || myRole !== 'admin') return;
  admMsg.textContent = 'Đang khôi phục mặc định…';
  room.send('admin:settingsReset', {});
});

/* ============ Panel trade ============
   Quyền trade theo TÀI KHOẢN: chỉ tài khoản đăng ký bằng Telegram (DB)
   mới trade được — server kiểm tra lại mọi lệnh, client chỉ hiện/ẩn theo
   cờ canTrade trong response /login. Tài khoản DB trade XAUUSD bằng sổ
   paper riêng trong DB (server gửi 'trade:account' + 'trade:positions');
   tài khoản cứng thấy panel ở trạng thái tạm tắt như trước.
   SL/TP: 2 chế độ nhập (theo GIÁ | theo PnL $) — client luôn quy đổi về
   GIÁ trước khi gửi (dùng TradeMath dùng chung với server), server làm
   việc bằng giá và tự kiểm tra lại. */
const TM = window.TradeMath;
const tpMsg = document.getElementById('tp-msg');
const proToggle = document.getElementById('pro-toggle');
proToggle.addEventListener('change', () => { if (room) room.send('setPro', { pro: proToggle.checked }); tpMsg.textContent = ''; });
document.getElementById('tp-buy').addEventListener('click', () => sendOrder('BUY'));
document.getElementById('tp-sell').addEventListener('click', () => sendOrder('SELL'));
document.getElementById('tp-reset').addEventListener('click', () => { if (room) room.send('resetPaper', {}); });

let myCanTrade = false;   // từ response /login (true với tài khoản DB + admin)
let myPaper = null;       // { balance, pnl, floating } — sổ paper của mình
let myPositions = [];     // vị thế của mình (server gửi qua trade:positions)
let myPending = [];       // lệnh chờ Limit của mình (server gửi qua trade:pending)
let slTpMode = 'price';   // 'price' | 'pnl'
let orderType = 'market'; // 'market' | 'limit'
let lastXauPrice = 0;     // giá XAUUSD mới nhất từ state (vòng 2Hz cập nhật)

const tpLotsEl = document.getElementById('tp-lots');
const tpSlEl = document.getElementById('tp-sl');
const tpTpEl = document.getElementById('tp-tp');
const tpLimitEl = document.getElementById('tp-limit-price');

function tpLotValue() {
  const n = TM ? TM.normalizeLots(parseFloat(tpLotsEl.value)) : null;
  return n === null ? 0.01 : n;
}
function stepLot(delta) {
  const next = TM ? TM.normalizeLots(tpLotValue() + delta) : 0.01;
  tpLotsEl.value = (next === null ? 0.01 : next).toFixed(2);
  updateSlTpPreview();
}
document.getElementById('tp-lot-minus').addEventListener('click', () => stepLot(-0.01));
document.getElementById('tp-lot-plus').addEventListener('click', () => stepLot(0.01));
tpLotsEl.addEventListener('change', () => {
  tpLotsEl.value = tpLotValue().toFixed(2);
  updateSlTpPreview();
});
tpLotsEl.addEventListener('input', updateSlTpPreview);
tpSlEl.addEventListener('input', updateSlTpPreview);
tpTpEl.addEventListener('input', updateSlTpPreview);

const tpModePriceBtn = document.getElementById('tp-mode-price');
const tpModePnlBtn = document.getElementById('tp-mode-pnl');
function setSlTpMode(mode) {
  slTpMode = mode;
  tpModePriceBtn.classList.toggle('on', mode === 'price');
  tpModePnlBtn.classList.toggle('on', mode === 'pnl');
  document.getElementById('tp-sl-label').textContent = mode === 'price' ? 'SL (giá)' : 'SL (lỗ tối đa $)';
  document.getElementById('tp-tp-label').textContent = mode === 'price' ? 'TP (giá)' : 'TP (lãi mục tiêu $)';
  updateSlTpPreview();
}
tpModePriceBtn.addEventListener('click', () => setSlTpMode('price'));
tpModePnlBtn.addEventListener('click', () => setSlTpMode('pnl'));

/* ---- Loại lệnh: Thị trường | Chờ Limit ----
   Limit: nhập GIÁ KÍCH HOẠT rồi bấm BUY LIMIT / SELL LIMIT. Buy Limit chờ
   giá rơi XUỐNG tới giá đặt, Sell Limit chờ giá lên TỚI giá đặt (server
   kiểm tra lại phía). SL/TP ở chế độ Limit quy đổi từ giá kích hoạt. */
const tpTypeMarketBtn = document.getElementById('tp-type-market');
const tpTypeLimitBtn = document.getElementById('tp-type-limit');
function setOrderType(type) {
  orderType = type;
  tpTypeMarketBtn.classList.toggle('on', type === 'market');
  tpTypeLimitBtn.classList.toggle('on', type === 'limit');
  document.getElementById('tp-market-actions').style.display = type === 'market' ? '' : 'none';
  document.getElementById('tp-limit-box').style.display = type === 'limit' ? '' : 'none';
  updateSlTpPreview();
}
tpTypeMarketBtn.addEventListener('click', () => setOrderType('market'));
tpTypeLimitBtn.addEventListener('click', () => setOrderType('limit'));
tpLimitEl.addEventListener('input', updateSlTpPreview);
document.getElementById('tp-buy-limit').addEventListener('click', () => sendLimit('BUY'));
document.getElementById('tp-sell-limit').addEventListener('click', () => sendLimit('SELL'));

function sendLimit(side) {
  if (!room) return;
  if (!myCanTrade) { tpMsg.textContent = 'Giao dịch đang tạm tắt'; return; }
  if (!lastXauPrice) { tpMsg.textContent = 'Đang chờ giá XAUUSD…'; return; }
  const trigger = tpParse(tpLimitEl);
  if (!trigger) { tpMsg.textContent = 'Hãy nhập giá kích hoạt cho lệnh chờ'; return; }
  const badSide = TM ? TM.validateLimit(side, lastXauPrice, trigger) : null;
  if (badSide) { tpMsg.textContent = badSide; return; }
  const lots = tpLotValue();
  const { sl, tp } = slTpPricesFor(side);
  const invalid = TM ? TM.validateSlTp(side, trigger, sl, tp) : null;
  if (invalid) { tpMsg.textContent = invalid; return; }
  tpMsg.textContent = '';
  room.send('placeLimit', { symbol: 'XAUUSD', side, lots, triggerPrice: trigger, sl, tp });
}

// Vẽ danh sách lệnh ĐANG CHỜ của mình (tài khoản DB): hướng, lot, giá
// kích hoạt, SL/TP và nút Hủy (server kiểm tra đúng chủ mới cho hủy).
function renderPendingOrders() {
  const wrap = document.getElementById('tp-pending-wrap');
  const box = document.getElementById('pending-orders');
  if (!wrap || !box) return;
  wrap.style.display = myCanTrade && myPending.length ? '' : 'none';
  box.innerHTML = '';
  for (const p of myPending) {
    const row = document.createElement('div');
    row.className = 'pos';
    const main = document.createElement('div');
    main.className = 'pos-main';
    const side = document.createElement('span');
    side.className = 'side-' + p.side;
    side.textContent = p.side + ' LIMIT';
    const info = document.createElement('span');
    info.textContent = `${p.symbol} ${(+p.lots).toFixed(2)} @ ${fmtPrice(p.symbol, p.trigger)}`;
    main.append(side, info);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pos-close';
    btn.textContent = 'Hủy';
    btn.addEventListener('click', () => {
      if (room) room.send('cancelLimit', { id: p.id });
    });
    const sub = document.createElement('div');
    sub.className = 'pos-sub';
    const bits = [];
    if (p.sl) bits.push('SL ' + fmtPrice(p.symbol, p.sl));
    if (p.tp) bits.push('TP ' + fmtPrice(p.symbol, p.tp));
    sub.textContent = bits.length ? bits.join(' · ') : 'Không đặt SL/TP';
    row.append(main, btn, sub);
    box.appendChild(row);
  }
}

// Đọc 1 ô nhập SL/TP: trống/không hợp lệ -> null.
function tpParse(el) {
  const v = parseFloat(el.value);
  return isFinite(v) && v > 0 ? v : null;
}

// Giá GỐC để quy đổi SL/TP: lệnh market -> giá spot hiện tại; lệnh Limit
// -> GIÁ KÍCH HOẠT (giá vào thật khi khớp), không phải spot.
function entryBasePrice() {
  if (orderType === 'limit') return tpParse(tpLimitEl) || 0;
  return lastXauPrice;
}

// Quy đổi SL/TP người dùng đang nhập -> GIÁ cho một hướng lệnh cụ thể.
// Chế độ giá: dùng thẳng. Chế độ PnL: SL = mức lỗ $ tối đa, TP = mức lãi $
// mục tiêu -> giá qua TradeMath (công thức khớp server).
function slTpPricesFor(side) {
  const lots = tpLotValue();
  const slIn = tpParse(tpSlEl);
  const tpIn = tpParse(tpTpEl);
  if (slTpMode === 'price') return { sl: slIn, tp: tpIn };
  const base = entryBasePrice();
  if (!base) return { sl: null, tp: null };
  return {
    sl: slIn === null ? null : TM.slPriceFromPnl(side, base, lots, slIn),
    tp: tpIn === null ? null : TM.tpPriceFromPnl(side, base, lots, tpIn),
  };
}

// Khung xem trước: luôn hiện CẢ HAI mặt quy đổi cho CẢ buy lẫn sell để
// người dùng thấy trước khi bấm — chế độ giá thì hiện $ tương ứng, chế độ
// PnL thì hiện giá tương ứng.
function updateSlTpPreview() {
  const box = document.getElementById('tp-preview');
  if (!box || !TM) return;
  const base = entryBasePrice();
  if (!base) {
    box.textContent = orderType === 'limit'
      ? 'Nhập giá kích hoạt để xem trước SL/TP theo giá vào lệnh.'
      : 'Đang chờ giá XAUUSD…';
    return;
  }
  const lots = tpLotValue();
  const slIn = tpParse(tpSlEl);
  const tpIn = tpParse(tpTpEl);
  if (slIn === null && tpIn === null) {
    box.textContent = 'Không đặt SL/TP — lệnh chạy tới khi bạn đóng tay.';
    return;
  }
  const line = (side) => {
    if (slTpMode === 'price') {
      const parts = [];
      if (slIn !== null) parts.push(`SL ${fmtPrice('XAUUSD', slIn)} (${money(TM.pnlAtPrice(side, base, lots, slIn))})`);
      if (tpIn !== null) parts.push(`TP ${fmtPrice('XAUUSD', tpIn)} (${money(TM.pnlAtPrice(side, base, lots, tpIn))})`);
      return parts.join(' · ');
    }
    const { sl, tp } = slTpPricesFor(side);
    const parts = [];
    if (sl !== null) parts.push(`SL ${fmtPrice('XAUUSD', sl)}`);
    if (tp !== null) parts.push(`TP ${fmtPrice('XAUUSD', tp)}`);
    return parts.join(' · ');
  };
  box.innerHTML = '';
  const mk = (label, cls, side) => {
    const div = document.createElement('div');
    const b = document.createElement('b');
    b.className = cls; b.textContent = label;
    div.append(b, document.createTextNode(' ' + line(side)));
    return div;
  };
  box.append(mk('Nếu BUY:', 'buy', 'BUY'), mk('Nếu SELL:', 'sell', 'SELL'));
}

// Áp quyền trade lên panel: tài khoản có sổ paper (DB + admin) -> ẩn Pro
// toggle + Reset (không thuộc sổ của họ), mở mọi nút; tài khoản khác ->
// khóa như trạng thái tắt.
function applyTradePerm() {
  const off = !myCanTrade;
  document.getElementById('tp-off').style.display = off ? 'block' : 'none';
  document.getElementById('pro-toggle-wrap').style.display = off ? '' : 'none';
  document.getElementById('tp-reset').style.display = off ? '' : 'none';
  for (const id of ['tp-buy', 'tp-sell', 'tp-lot-minus', 'tp-lot-plus', 'tp-mode-price', 'tp-mode-pnl',
    'tp-type-market', 'tp-type-limit', 'tp-buy-limit', 'tp-sell-limit']) {
    document.getElementById(id).disabled = off;
  }
  for (const el of [tpLotsEl, tpSlEl, tpTpEl, tpLimitEl]) el.disabled = off;
  if (off) renderPaperSummary();
}
applyTradePerm(); // trạng thái ban đầu: chưa đăng nhập -> panel ở chế độ tắt

function renderPaperSummary() {
  const bal = document.getElementById('tp-balance');
  const fl = document.getElementById('tp-floating');
  const tot = document.getElementById('tp-totalpnl');
  if (!myCanTrade || !myPaper) {
    bal.textContent = fl.textContent = tot.textContent = '—';
    return;
  }
  bal.textContent = money(myPaper.balance);
  fl.textContent = money(myPaper.floating);
  fl.className = myPaper.floating >= 0 ? 'up' : 'down';
  tot.textContent = money(myPaper.pnl);
  tot.className = myPaper.pnl >= 0 ? 'up' : 'down';
}

// Vẽ danh sách vị thế CỦA MÌNH (tài khoản DB): cấu trúc dựng lại khi tập
// vị thế đổi; giá/PnL trực tiếp cập nhật tại chỗ trong vòng 2Hz.
function renderMyPositions() {
  const box = document.getElementById('positions');
  if (!myCanTrade) return; // tài khoản cứng: vòng 2Hz vẽ vị thế dùng chung như cũ
  box.innerHTML = '';
  if (!myPositions.length) {
    box.innerHTML = '<div style="color:#cbb894;padding:4px 2px">Chưa có vị thế mở</div>';
    return;
  }
  for (const p of myPositions) {
    const row = document.createElement('div');
    row.className = 'pos';
    row.dataset.tradeId = String(p.id);
    const main = document.createElement('div');
    main.className = 'pos-main';
    const side = document.createElement('span');
    side.className = 'side-' + p.side; side.textContent = p.side;
    const info = document.createElement('span');
    info.textContent = `${p.symbol} ${(+p.lots).toFixed(2)} @ ${fmtPrice(p.symbol, p.entry)}`;
    const pnl = document.createElement('span');
    pnl.className = 'pos-pnl';
    main.append(side, info, pnl);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pos-close';
    btn.textContent = 'Đóng';
    btn.addEventListener('click', () => {
      if (room) room.send('closePosition', { id: p.id });
    });
    const sub = document.createElement('div');
    sub.className = 'pos-sub';
    const bits = [];
    if (p.sl) bits.push('SL ' + fmtPrice(p.symbol, p.sl));
    if (p.tp) bits.push('TP ' + fmtPrice(p.symbol, p.tp));
    sub.textContent = bits.length ? bits.join(' · ') : 'Không đặt SL/TP';
    const cur = document.createElement('span');
    cur.className = 'pos-cur';
    sub.append(document.createTextNode(' · Giá hiện tại: '), cur);
    row.append(main, btn, sub);
    box.appendChild(row);
  }
  updateMyPositionsLive();
}

// Cập nhật giá hiện tại + PnL trực tiếp cho từng dòng vị thế của mình.
function updateMyPositionsLive() {
  if (!myCanTrade || !TM || !lastXauPrice) return;
  const box = document.getElementById('positions');
  for (const p of myPositions) {
    const row = box.querySelector(`[data-trade-id="${p.id}"]`);
    if (!row) continue;
    const pnl = TM.pnl(p.side, p.lots, p.entry, lastXauPrice);
    const pnlEl = row.querySelector('.pos-pnl');
    if (pnlEl) {
      pnlEl.textContent = money(pnl);
      pnlEl.className = 'pos-pnl ' + (pnl >= 0 ? 'pnl-up' : 'pnl-down');
    }
    const cur = row.querySelector('.pos-cur');
    if (cur) cur.textContent = fmtPrice(p.symbol, lastXauPrice);
  }
}

/* ---- Panel Pro: đóng/mở bằng nút nổi "📈 Pro" + nút ✕ trong panel ----
   Mặc định: desktop MỞ như trước; điện thoại (<=700px) ĐÓNG — chỉ hiện
   nút nổi, mở ra là một thẻ gọn có ✕ để đóng. Panel cũng là một "lớp"
   trong quy tắc một-overlay ở trên. */
const tradePanel = document.getElementById('trade-panel');
const proOpenBtn = document.getElementById('pro-open-btn');
const accountBar = document.getElementById('account-bar');
let proOpen = !(window.matchMedia && window.matchMedia('(max-width: 700px)').matches);
function setProOpen(open, register = true) {
  proOpen = open;
  tradePanel.style.display = open ? 'block' : 'none';
  proOpenBtn.style.display = !open && room ? 'block' : 'none';
  if (open) {
    accountBar.classList.remove('open'); // thu lại hàng tài khoản cho thoáng màn hình
    if (register) openLayer('pro');
  } else {
    layerClosed('pro');
  }
}
proOpenBtn.addEventListener('click', () => setProOpen(true));
document.getElementById('tp-close').addEventListener('click', () => setProOpen(false));
if (!proOpen) tradePanel.style.display = 'none'; // điện thoại: đóng sẵn ngay từ đầu

/* ---- Hàng tài khoản thu gọn (điện thoại): chạm dòng tóm tắt xổ/thu chi tiết ---- */
document.getElementById('acc-summary').addEventListener('click', () => {
  accountBar.classList.toggle('open');
});
function sendOrder(side) {
  if (!room) return;
  if (!myCanTrade) { tpMsg.textContent = 'Giao dịch đang tạm tắt'; return; }
  if (!lastXauPrice) { tpMsg.textContent = 'Đang chờ giá XAUUSD…'; return; }
  const lots = tpLotValue();
  // Luôn gửi SL/TP dưới dạng GIÁ đã quy đổi (kể cả khi nhập theo PnL $);
  // kiểm tra phía đúng/sai ngay tại client, server kiểm tra lại lần nữa.
  const { sl, tp } = slTpPricesFor(side);
  const invalid = TM ? TM.validateSlTp(side, lastXauPrice, sl, tp) : null;
  if (invalid) { tpMsg.textContent = invalid; return; }
  tpMsg.textContent = '';
  room.send('placeOrder', { symbol: 'XAUUSD', side, lots, sl, tp });
}

/* ============ Chat sảnh (theo thiết kế bản Single) ============ */
// Khung chat ghim bên trái, nền tối mờ + blur, đầu luồng tin mờ dần; tin của
// mình bên phải (hổ phách), của người khác bên trái (than đậm, tên phía trên,
// tên admin màu đỏ). Server broadcast 'chat' + gửi 'chatHistory' lúc join.
const chatOpenBtn = document.getElementById('chat-open-btn');
const chatBadge = document.getElementById('chat-badge');
const chatPanel = document.getElementById('chat-panel');
const chatList = document.getElementById('chat-list');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
let chatOpen = false;
let chatUnread = 0;
let chatHasHistory = false;

function fmtClock(ts) {
  const d = new Date(ts || Date.now());
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
function scrollChatToBottom() { chatList.scrollTop = chatList.scrollHeight; }
function renderChatEmpty() {
  if (chatList.querySelector('.chat-empty') || chatList.children.length) return;
  const p = document.createElement('p');
  p.className = 'chat-empty';
  p.textContent = 'Chưa có tin nhắn nào. Gửi lời chào đầu tiên nhé!';
  chatList.appendChild(p);
}
function setChatOpen(open) {
  if (open) openLayer('chat'); else layerClosed('chat');
  chatOpen = open;
  chatPanel.style.display = open ? 'flex' : 'none';
  chatOpenBtn.style.display = open || !room ? 'none' : 'flex';
  if (open) {
    chatUnread = 0;
    chatBadge.style.display = 'none';
    scrollChatToBottom();
  }
}
chatOpenBtn.addEventListener('click', () => setChatOpen(true));
document.getElementById('chat-collapse').addEventListener('click', () => setChatOpen(false));

function addChatMessage(msg, fromHistory) {
  if (!msg || typeof msg.text !== 'string' || !msg.text) return;
  const empty = chatList.querySelector('.chat-empty');
  if (empty) empty.remove();
  // Tin HỆ THỐNG (nhắc nhẹ 15 phút): căn giữa, chữ xám nhỏ, không tên,
  // không bong bóng — khác hẳn tin người dùng.
  if (msg.kind === 'system') {
    const row = document.createElement('div');
    row.className = 'chat-row system';
    const p = document.createElement('p');
    p.className = 'chat-system';
    p.textContent = msg.text;
    row.appendChild(p);
    chatList.appendChild(row);
    while (chatList.children.length > 200) chatList.removeChild(chatList.firstChild);
    if (chatOpen) scrollChatToBottom();
    return;
  }
  const mine = msg.name === myName;
  const row = document.createElement('div');
  row.className = 'chat-row ' + (mine ? 'mine' : 'other');
  const col = document.createElement('div');
  col.className = 'chat-col';
  if (!mine) {
    const nm = document.createElement('span');
    nm.className = 'chat-name' + (msg.role === 'admin' ? ' admin' : '');
    nm.textContent = msg.name || 'Khách';
    col.appendChild(nm);
  }
  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble';
  bubble.appendChild(document.createTextNode(msg.text));
  const tm = document.createElement('span');
  tm.className = 'chat-time';
  tm.textContent = fmtClock(msg.ts);
  bubble.appendChild(tm);
  col.appendChild(bubble);
  row.appendChild(col);
  chatList.appendChild(row);
  while (chatList.children.length > 200) chatList.removeChild(chatList.firstChild); // khớp giới hạn 200 tin phía server
  if (chatOpen) scrollChatToBottom();
  else if (!fromHistory) {
    chatUnread++;
    chatBadge.textContent = chatUnread;
    chatBadge.style.display = 'inline-block';
  }
}
let lastChatText = '';
chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text || !room) return;
  lastChatText = text.slice(0, 300);
  room.send('chat', { text: lastChatText });
  chatInput.value = '';
  // Giữ focus ở ô nhập để gõ tiếp liền mạch (Diego báo 09/12: gửi xong
  // mất focus). Gửi bằng nút ➤ thì focus đã dời sang nút (hoặc body); không
  // kéo lại thì phím gõ tiếp rơi vào sảnh (WASD làm nhân vật di chuyển).
  // focus() chạy ngay trong handler của thao tác người dùng nên trên
  // điện thoại bàn phím ảo cũng không bị sập. Chỉ kéo khi panel đang
  // mở — người dùng chủ động đóng chat thì không giành focus.
  if (chatOpen) chatInput.focus();
});

/* ============ Chat 1-1 với NPC Mây ============ */
// Phiên do server giữ (npcMay.js): client chỉ mở bảng khi server báo
// 'npc:opened', khóa ô nhập trong lúc chờ trả lời (1 người 1 lượt), đóng bảng
// hoặc đi xa thì gửi 'npc:away' — phiên "tạm rời" 60s, quay lại bấm E là vào
// tiếp đúng hội thoại cũ (server gửi lại history khi resume).
const npcPanel = document.getElementById('npc-panel');
const npcList = document.getElementById('npc-list');
const npcForm = document.getElementById('npc-form');
const npcInput = document.getElementById('npc-input');
const npcSend = document.getElementById('npc-send');
const npcStatus = document.getElementById('npc-status');
let npcPanelOpen = false;
let myMaySession = false;  // server đang giữ phiên cho mình (kể cả lúc tạm rời)
let mayAwaySent = false;   // đã gửi npc:away cho phiên hiện tại chưa
let mayBusyOther = false;  // Mây đã ĐẦY 3/3 khách và mình không có phiên
let mayActive = 0;         // số phiên Mây đang tiếp (server báo qua npc:status)
let mayMax = 3;            // trần phiên đồng thời (server báo qua npc:status)
let npcWaiting = false;    // đang chờ Mây trả lời -> khóa ô nhập

function scrollNpcToBottom() { npcList.scrollTop = npcList.scrollHeight; }
function addNpcMessage(from, text, ts) {
  if (!text) return;
  const row = document.createElement('div');
  row.className = 'chat-row ' + (from === 'player' ? 'mine' : 'other');
  const col = document.createElement('div');
  col.className = 'chat-col';
  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble';
  bubble.appendChild(document.createTextNode(text));
  const tm = document.createElement('span');
  tm.className = 'chat-time';
  tm.textContent = fmtClock(ts);
  bubble.appendChild(tm);
  col.appendChild(bubble);
  row.appendChild(col);
  npcList.appendChild(row);
  scrollNpcToBottom();
}
function setNpcWaiting(waiting) {
  npcWaiting = waiting;
  npcInput.disabled = waiting || !myMaySession;
  npcSend.disabled = waiting || !myMaySession;
  npcStatus.textContent = waiting ? 'đang trả lời...' : (myMaySession ? '' : 'Đã kết thúc phiên');
  // Giữ focus ở ô nhập Mây (Diego duyệt sửa 09/12, cùng nguyên tắc với
  // chat sảnh): gửi tin xong ô bị disable -> focus rơi về body; khi Mây
  // trả lời (kể cả câu dự phòng/degrade) và ô được bật lại ở đây mà không
  // ai kéo focus về thì người dùng phải bấm lại vào ô mới gõ tiếp được.
  // Chỉ kéo khi panel đang mở VÀ ô thật sự được bật (còn phiên): phiên
  // kết thúc (onMayClosed đã gạt myMaySession=false trước) hay đóng bảng
  // thì ô vẫn disabled / panel đã đóng -> không giành focus.
  // Trên cảm ứng: focus() chạy trong luồng xử lý sự kiện trả lời (không
  // phải thao tác chạm) nên iOS có thể không tự bật lại bàn phím — nhưng
  // trạng thái focus vẫn đúng, chạm tiếp vào panel là gõ được ngay.
  if (!waiting && npcPanelOpen && !npcInput.disabled) npcInput.focus();
}
function openNpcPanel(history) {
  openLayer('npc'); // đóng các lớp khác (gồm chat sảnh) trước
  npcPanelOpen = true;
  npcList.innerHTML = '';
  for (const m of history || []) addNpcMessage(m.from, m.text, m.ts);
  npcPanel.style.display = 'flex';
  setChatOpen(false); // tránh hai bảng chat chồng nhau
  if ('ontouchstart' in window) joyEl.style.display = 'none'; // đang chat: ẩn joystick
  setNpcWaiting(false);
  scrollNpcToBottom();
}
function closeNpcPanel() {
  if (!npcPanelOpen) return;
  npcPanelOpen = false;
  layerClosed('npc');
  npcPanel.style.display = 'none';
  if ('ontouchstart' in window) joyEl.style.display = 'block';
  if (myMaySession && !mayAwaySent && room) {
    room.send('npc:away', {});
    mayAwaySent = true;
  }
}
document.getElementById('npc-close').addEventListener('click', closeNpcPanel);
npcForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = npcInput.value.trim();
  if (!text || !room || !myMaySession || npcWaiting) return;
  addNpcMessage('player', text, Date.now());
  npcInput.value = '';
  setNpcWaiting(true);
  room.send('npc:say', { text: text.slice(0, 300) });
});
function onMayOpened(msg) {
  myMaySession = true;
  mayAwaySent = false;
  refreshMayBusy();
  openNpcPanel(msg && msg.history);
}
function onMayReply(msg) {
  if (!msg) return;
  if (npcPanelOpen) addNpcMessage('may', msg.text, msg.ts || Date.now());
  if (msg.kind !== 'remind') setNpcWaiting(false);
}
function onMayClosed(msg) {
  myMaySession = false;
  mayAwaySent = false;
  refreshMayBusy();
  if (npcPanelOpen) {
    if (msg && msg.text) addNpcMessage('may', msg.text, Date.now());
    setNpcWaiting(false);
  }
}
// Server báo { busy, active, max }: còn khe (active < max) thì vẫn mở phiên
// được — gợi ý E hiện thêm "đang tiếp x/3 khách"; đầy 3/3 mới tính là bận.
// Người đang có phiên của mình không bao giờ bị tính là "bận".
function refreshMayBusy() {
  mayBusyOther = mayActive >= mayMax && !myMaySession;
  mayBusyTag.visible = mayActive > 0;
  if (mayActive > 0) drawMayBusyTag();
}
function onMayStatus(msg) {
  if (!msg) return;
  if (typeof msg.active === 'number') mayActive = msg.active;
  else mayActive = msg.busy ? mayMax : 0; // server cũ không có active/max
  if (typeof msg.max === 'number' && msg.max > 0) mayMax = msg.max;
  refreshMayBusy();
}

/* ============ Báo lỗi / góp ý (lưu trên server) ============ */
// POST /feedback kèm token phiên (header X-Auth-Token); server tự lấy danh
// tính từ token. Gửi xong báo "Đã gửi, cảm ơn bạn!" rồi tự đóng form.
const feedbackBtn = document.getElementById('feedback-btn');
const feedbackOverlay = document.getElementById('feedback-overlay');
const feedbackText = document.getElementById('feedback-text');
const feedbackMsg = document.getElementById('feedback-msg');
const feedbackSend = document.getElementById('feedback-send');
let feedbackOpen = false;
function openFeedback() {
  openLayer('feedback');
  feedbackOpen = true;
  feedbackMsg.textContent = '';
  feedbackMsg.className = '';
  feedbackOverlay.style.display = 'flex';
}
function closeFeedback() {
  feedbackOpen = false;
  feedbackOverlay.style.display = 'none';
  layerClosed('feedback');
}
feedbackBtn.addEventListener('click', openFeedback);
document.getElementById('feedback-close').addEventListener('click', closeFeedback);
feedbackOverlay.addEventListener('click', (e) => { if (e.target === feedbackOverlay) closeFeedback(); });
feedbackSend.addEventListener('click', async () => {
  const text = feedbackText.value.trim();
  if (!text) {
    feedbackMsg.textContent = 'Bạn chưa nhập nội dung';
    feedbackMsg.className = 'err';
    return;
  }
  feedbackSend.disabled = true;
  feedbackMsg.textContent = '';
  feedbackMsg.className = '';
  try {
    const res = await fetch('/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Auth-Token': authToken },
      body: JSON.stringify({ text: text.slice(0, 1000) }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || 'Gửi thất bại');
    feedbackText.value = '';
    feedbackMsg.textContent = 'Đã gửi, cảm ơn bạn!';
    setTimeout(closeFeedback, 900);
  } catch (err) {
    feedbackMsg.textContent = err.message || 'Gửi thất bại — thử lại sau';
    feedbackMsg.className = 'err';
  } finally {
    feedbackSend.disabled = false;
  }
});

/* ============ Dâng hương: cutscene phía client ============ */
// Bấm E -> tung ngẫu nhiên VÁI/LẠY theo PnL (pLay), gửi 'incense:offer'
// kèm anim và chạy cutscene NGAY (không chờ server): letterbox trượt
// vào, camera lướt tới lư hương, avatar bị ÉP QUAY MẶT thẳng về lư rồi
// mới cúi/lạy. Toàn bộ nhịp đã chậm lại 20% so với bản đầu (×1.25):
// cutscene 5.75s. Server từ chối (xa/cooldown) mà về kịp lúc mới bắt đầu
// (<0.9s) thì hủy cutscene + hiện dòng chờ. Khói bùng + que hương mới do
// 'incense:event' (broadcast cả phòng) kích hoạt trễ ~1.1s để khớp nhịp
// cúi đầu tiên.
// Xác suất ra LẠY theo PnL của chính người dâng (chốt với Diego 08/12,
// hạ trần 70% -> 30% ngày 09/12):
// PnL >= 0 -> 20%. PnL âm: tăng dần theo độ sâu của lỗ, tiệm cận tối đa
// 30% (tỉ lệ vái:lạy tiến tới 70:30, không bao giờ vượt):
//   p = 0.20 + 0.10 * loss/(loss + 250), loss = max(0, -pnl) theo USD.
// Mốc: pnl 0 -> 0.20 · -250 -> 0.25 · -500 -> ~0.267 · -1500 -> ~0.2857.
function pLay(pnl) {
  const loss = Math.max(0, -(pnl || 0));
  return 0.20 + 0.10 * (loss / (loss + 250));
}
// PnL cá nhân của chính mình: đọc từ state server (field pnl trên player
// của mình); dự phòng bằng số đã vẽ trên nhãn tên (pnlShown, đã làm tròn).
function myPnl() {
  if (room && room.sessionId && room.state && room.state.players) {
    const p = room.state.players.get(room.sessionId);
    if (p && typeof p.pnl === 'number') return p.pnl;
  }
  return me && me.av.pnlTag && typeof me.av.pnlTag.pnlShown === 'number' ? me.av.pnlTag.pnlShown : 0;
}
const INCENSE_CUT_MS = 5750; // 4.6s x 1.25 — cả vái lẫn lạy cùng khung giờ này
const INCENSE_CD_MS = 15000; // khớp INCENSE_COOLDOWN_MS mặc định phía server
const PM = window.PrayerMath; // lời khấn + toán camera + navigator (dùng chung server)
let cutscene = null;   // { start, anim, frame } — đang trong cutscene dâng hương
let cinePos = null;    // vị trí camera điện ảnh (nội suy mềm)
let camBlend = null;   // { from, t } — lướt camera về góc thường sau cutscene
let incenseCdUntil = 0; // mốc performance.now() hết cooldown của CHÍNH MÌNH

/* ---- Bảng chọn lời khấn (backlog Mục 1): E ở lư -> server cấp bảng
   (server quyết ô hiếm theo PnL); chọn 1 câu mới bắt đầu nghi lễ. Đóng
   bảng không chọn -> không tốn cooldown (cooldown chỉ chạy khi offer
   được server nhận).
   PRELOAD (Diego 10/12): nội dung bảng được nạp TRƯỚC ngay khi vào
   sảnh qua 'incense:preload' (server ghim kết quả roll chờ từ thời
   điểm đó — xem obtainPanelEntry phía server) và DOM nút bấm dựng sẵn
   một lần, nên mở bảng tại lư = hiện ngay từ bản nạp sẵn, 0 lần chờ
   server, 0 lần tạo DOM. Chỉ khi bản nạp sẵn chưa về kịp (mạng chậm /
   đang cooldown lúc vào sảnh) mới quay về đường xin 'incense:panel'
   như cũ. ---- */
const prayerOverlay = document.getElementById('prayer-overlay');
const prayerList = document.getElementById('prayer-list');
let prayerOpen = false;
// DOM nút khấn dựng SẴN một lần: 6 nút câu thường (nội dung cố định từ
// PrayerMath — bản client bị test khóa giống hệt bản server) + 1 nút
// câu hiếm (ẩn cho tới khi có dữ liệu) + 1 dòng trạng thái chờ.
const prayerCommonBtns = [];
let prayerRareBtn = null;
let prayerNoteEl = null;
function buildPrayerButtons() {
  prayerList.innerHTML = '';
  const mk = (rare) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'prayer-btn' + (rare ? ' rare' : '');
    b.addEventListener('click', () => {
      const text = b.dataset.text;
      if (!text) return;
      closePrayerPanel();
      startIncense({ text, rare });
    });
    prayerList.appendChild(b);
    return b;
  };
  for (const t of (PM ? PM.PRAYER_COMMON : [])) {
    const b = mk(false);
    b.dataset.text = t;
    b.textContent = t;
    prayerCommonBtns.push(b);
  }
  prayerRareBtn = mk(true);
  prayerRareBtn.style.display = 'none';
  prayerNoteEl = document.createElement('p');
  prayerNoteEl.className = 'wf-empty';
  prayerNoteEl.style.display = 'none';
  prayerList.appendChild(prayerNoteEl);
}
buildPrayerButtons();
// Điền dữ liệu vào các nút CÓ SẴN (không tạo DOM mới): câu hiếm có thì
// hiện nút hiếm với đúng câu đó, không thì ẩn.
function renderPrayerPanel(data) {
  for (const b of prayerCommonBtns) b.style.display = '';
  if (prayerNoteEl) prayerNoteEl.style.display = 'none';
  if (data && data.rare) {
    prayerRareBtn.dataset.text = data.rare;
    prayerRareBtn.innerHTML = '';
    const tag = document.createElement('span');
    tag.className = 'prayer-rare-tag';
    tag.textContent = '★ HIẾM — CHÁY TÀI KHOẢN';
    prayerRareBtn.appendChild(tag);
    prayerRareBtn.appendChild(document.createElement('br'));
    prayerRareBtn.appendChild(document.createTextNode(data.rare));
    prayerRareBtn.style.display = '';
  } else {
    prayerRareBtn.dataset.text = '';
    prayerRareBtn.style.display = 'none';
  }
}
function showPrayerLoading() {
  for (const b of prayerCommonBtns) b.style.display = 'none';
  if (prayerRareBtn) prayerRareBtn.style.display = 'none';
  if (prayerNoteEl) { prayerNoteEl.textContent = 'Đang xin bảng khấn…'; prayerNoteEl.style.display = ''; }
}
/* Cache nội dung bảng đã nạp trước. Nội dung này CHỈ đổi khi chính
   mình khấn xong (server tiêu thụ kết quả roll chờ) — ngoài thời điểm
   đó server luôn giữ nguyên một kết quả chờ cho tài khoản, nên cache
   không bao giờ cũ sai. Khấn xong -> xóa cache + hẹn nạp lại sau khi
   hết cooldown để lần mở kế tiếp cũng tức thì. */
let prayerCache = null; // { common, rare } | null
let prayerPreloadBusy = false;
let prayerPreloadTimer = null;
function requestPrayerPreload() {
  if (!room || prayerCache || prayerPreloadBusy) return;
  prayerPreloadBusy = true;
  room.send('incense:preload', {});
}
function schedulePrayerPreload(delayMs) {
  if (prayerPreloadTimer) clearTimeout(prayerPreloadTimer);
  prayerPreloadTimer = setTimeout(() => { prayerPreloadTimer = null; requestPrayerPreload(); }, Math.max(0, delayMs || 0));
}
function onPrayerPreloadData(msg) {
  prayerPreloadBusy = false;
  if (!msg || msg.error === 'far') return;
  if (msg.error === 'cooldown') {
    // Vào sảnh lúc còn cooldown (vừa khấn xong ở phiên trước): chưa có
    // gì để ghim — hẹn nạp ngay khi cooldown hết.
    incenseCdUntil = performance.now() + (msg.remainMs || 0);
    schedulePrayerPreload((msg.remainMs || 0) + 400);
    return;
  }
  prayerCache = { common: msg.common || [], rare: msg.rare || null };
}
function openPrayerPanel() {
  if (cutscene || !room) return;
  if (performance.now() < incenseCdUntil) {
    showToast(`Mới dâng hương xong, đợi thêm ${Math.max(1, Math.ceil((incenseCdUntil - performance.now()) / 1000))}s`);
    return;
  }
  openLayer('prayer');
  prayerOpen = true;
  prayerOverlay.style.display = 'flex';
  if (prayerCache) { renderPrayerPanel(prayerCache); return; }
  showPrayerLoading();
  room.send('incense:panel', {});
}
function closePrayerPanel() {
  prayerOpen = false;
  prayerOverlay.style.display = 'none';
  layerClosed('prayer');
}
document.getElementById('prayer-close').addEventListener('click', closePrayerPanel);
prayerOverlay.addEventListener('click', (e) => { if (e.target === prayerOverlay) closePrayerPanel(); });
function onPrayerPanelData(msg) {
  if (!prayerOpen || !msg) return;
  if (msg.error === 'far') { closePrayerPanel(); showToast('Lại gần lư hương hơn mới dâng hương được'); return; }
  if (msg.error === 'cooldown') {
    incenseCdUntil = performance.now() + (msg.remainMs || 0);
    schedulePrayerPreload((msg.remainMs || 0) + 400);
    closePrayerPanel();
    showToast(`Mới dâng hương xong, đợi thêm ${Math.max(1, Math.ceil((msg.remainMs || 0) / 1000))}s`);
    return;
  }
  // Đường dự phòng (chưa có bản nạp sẵn): nhận xong thì LƯU CACHE luôn
  // — các lần mở sau dùng lại, không hỏi server nữa.
  prayerCache = { common: msg.common || [], rare: msg.rare || null };
  renderPrayerPanel(prayerCache);
}

/* ---- Bong bóng lời khấn trên đầu người khấn (Mục 1): sprite canvas
   gắn vào group của avatar (của mình hoặc remote), hiện suốt cutscene
   + ~3s sau (tổng ~8.75s kể từ sự kiện). Thường = nền xám, hiếm = đỏ.
   PRELOAD (Diego 10/12): texture của bong bóng được raster + upload
   GPU TRƯỚC cho cả 11 kết hợp hợp lệ duy nhất (6 câu thường nền xám +
   5 câu hiếm nền đỏ — server chỉ broadcast câu trong hai danh sách
   này) ngay lúc vào sảnh và GIỮ trong cache; lúc khấn thật chỉ tạo
   Sprite + SpriteMaterial (rẻ) rồi gắn texture đã sẵn, không còn
   raster canvas + upload texture ngay giữa cutscene. Mỗi texture
   640x256 RGBA ≈ 0,63MB -> 11 texture ≈ 7MB GPU cố định, không phát
   sinh thêm (tắt mipmaps cho riêng texture bong bóng). Câu lạ ngoài
   hai danh sách (không xảy ra qua broadcast đã kiểm chứng) đi đường
   cũ: texture dùng một lần, dispose khi ẩn. ---- */
const speechBubbles = new Map(); // khóa sessionId|'me' -> { sprite, group, until }
const bubbleTexCache = new Map(); // khóa 'C|text' / 'R|text' -> CanvasTexture (giữ vĩnh viễn, KHÔNG dispose)
function drawBubbleCanvas(text, rare) {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 256;
  const g = c.getContext('2d');
  g.font = "600 34px 'Avenir Next','Trebuchet MS',system-ui,sans-serif";
  // Ngắt dòng theo bề rộng ~560px, tối đa 3 dòng.
  const words = String(text).split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > 540 && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  const shown = lines.slice(0, 3);
  const h = 44 + shown.length * 44;
  g.fillStyle = rare ? 'rgba(168,26,26,0.93)' : 'rgba(38,38,44,0.90)';
  g.beginPath(); g.roundRect(70, 108 - h / 2, 500, h, 22); g.fill();
  g.fillStyle = '#ffffff';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  shown.forEach((ln, i) => g.fillText(ln, 320, 108 - h / 2 + 22 + i * 44 + 2));
  return c;
}
function bubbleTexture(text, rare) {
  const key = (rare ? 'R|' : 'C|') + text;
  let tex = bubbleTexCache.get(key);
  if (tex) return tex;
  tex = new THREE.CanvasTexture(drawBubbleCanvas(text, rare));
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  bubbleTexCache.set(key, tex);
  return tex;
}
function isCachedBubbleTex(tex) {
  for (const t of bubbleTexCache.values()) if (t === tex) return true;
  return false;
}
function makeBubbleSprite(text, rare) {
  const cacheable = !!PM && (rare ? PM.PRAYER_RARE : PM.PRAYER_COMMON).includes(text);
  const tex = cacheable ? bubbleTexture(text, rare) : new THREE.CanvasTexture(drawBubbleCanvas(text, rare));
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(3.4, 1.36, 1);
  sp.position.y = 3.3;
  return sp;
}
/* Làm ấm tài nguyên khấn NGAY khi vào sảnh (gọi từ connect): raster +
   ép upload GPU cả 11 texture bong bóng, rồi render thử 2 sprite đại
   diện (xám + đỏ, thu nhỏ gần như vô hình tại vị trí lư,
   frustumCulled=false nên chắc chắn vào đường render) trong ~1,5s để
   khóa nốt đường gắn texture/material của bong bóng trước lần khấn
   đầu. Chương trình shader của SpriteMaterial vốn đã được biên dịch
   từ đầu phiên (nhãn tên avatar + thẻ bận của Mây đều là sprite) và
   khói lư dùng material đã render liên tục từ lúc nạp sảnh — hai
   nguồn đó không nằm trên đường khựng của lần khấn đầu. */
let prayerWarmed = false;
function warmupPrayerAssets() {
  if (prayerWarmed || !PM) return;
  prayerWarmed = true;
  for (const t of PM.PRAYER_COMMON) bubbleTexture(t, false);
  for (const t of PM.PRAYER_RARE) bubbleTexture(t, true);
  if (renderer && typeof renderer.initTexture === 'function') {
    for (const tex of bubbleTexCache.values()) {
      try { renderer.initTexture(tex); } catch { /* ép upload lỗi -> texture tự upload ở lần render đầu, bỏ qua */ }
    }
  }
  try {
    const grp = new THREE.Group();
    grp.position.set(INCENSE_POS.x, 1.5, INCENSE_POS.z);
    for (const [text, rare] of [[PM.PRAYER_COMMON[0], false], [PM.PRAYER_RARE[0], true]]) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTexture(text, rare), transparent: true, depthWrite: false }));
      sp.scale.set(0.01, 0.004, 1);
      sp.frustumCulled = false;
      grp.add(sp);
    }
    scene.add(grp);
    setTimeout(() => {
      scene.remove(grp);
      grp.children.forEach((sp) => { if (sp.material) sp.material.dispose(); });
    }, 1500);
  } catch { /* làm ấm chỉ là tối ưu — lỗi thì đường chính vẫn chạy như cũ */ }
}
function showSpeechBubble(key, text, rare) {
  let group = null;
  if (key === 'me' || (room && key === room.sessionId)) group = me && me.av.group;
  else { const r = remotes.get(key); group = r && r.av.group; }
  if (!group) return;
  hideSpeechBubble(key);
  const sprite = makeBubbleSprite(text, rare);
  group.add(sprite);
  speechBubbles.set(key, { sprite, group, until: performance.now() + INCENSE_CUT_MS + 3000 });
}
function hideSpeechBubble(key) {
  const b = speechBubbles.get(key);
  if (!b) return;
  speechBubbles.delete(key);
  if (b.sprite.parent) b.sprite.parent.remove(b.sprite);
  // Texture trong cache preload (11 texture cố định) KHÔNG dispose —
  // giữ để lần khấn sau dùng lại; chỉ texture dùng một lần mới dispose.
  if (b.sprite.material && b.sprite.material.map && !isCachedBubbleTex(b.sprite.material.map)) b.sprite.material.map.dispose();
  if (b.sprite.material) b.sprite.material.dispose();
}
function tickSpeechBubbles(now) {
  for (const [key, b] of speechBubbles) {
    if (now > b.until || !b.sprite.parent) hideSpeechBubble(key);
  }
}

function startIncense(prayer) {
  if (cutscene || !room) return;
  if (performance.now() < incenseCdUntil) return; // đang cooldown: im lặng bỏ qua
  const anim = Math.random() < pLay(myPnl()) ? 'lay' : 'vai';
  room.send('incense:offer', { anim, prayer: prayer || null });
  // Nghi lễ bắt đầu = server TIÊU THỤ kết quả roll chờ (nếu offer đạt):
  // bản nạp sẵn hết hiệu lực — xóa cache và hẹn nạp lượt mới ngay khi
  // hết cooldown để lần mở bảng kế tiếp cũng tức thì. Nếu offer bị
  // denied (xa/cooldown) server chưa tiêu thụ, preload hẹn lại sẽ nhận
  // NGUYÊN kết quả chờ cũ — vẫn đúng.
  prayerCache = null;
  schedulePrayerPreload(INCENSE_CD_MS + 600);
  // Khung camera fit-to-frame (Mục 2): trung điểm người<->lư + khoảng
  // cách theo FOV, tính tại vị trí đứng hiện tại.
  const frame = PM ? PM.incenseCamFrame(state.pos.x, state.pos.z, INCENSE_POS.x, INCENSE_POS.z, camera.fov)
    : null;
  cutscene = { start: performance.now(), anim, frame };
  incenseCdUntil = performance.now() + INCENSE_CD_MS; // lạc quan; server denied sẽ đồng bộ lại
  if (anim === 'lay') { bows.delete('me'); lays.set('me', performance.now()); }
  else { lays.delete('me'); bows.set('me', performance.now()); }
  // ÉP QUAY MẶT thẳng về lư hương: đặt state.yaw đích — vòng lặp chính nội
  // suy rotation.y của avatar về yaw này trong ~300ms (đúng lúc letterbox
  // trượt vào) và gửi rotY thật lên server ở nhịp 20Hz, nên người chơi
  // khác cũng thấy nhân vật quay đúng hướng trước khi cúi TỚI TRƯỚC.
  state.yaw = Math.atan2(-(INCENSE_POS.x - state.pos.x), -(INCENSE_POS.z - state.pos.z));
  cinePos = camera.position.clone();
  document.getElementById('letterbox').classList.add('on');
}
function endCutscene() {
  if (!cutscene) return;
  cutscene = null;
  document.getElementById('letterbox').classList.remove('on');
  camBlend = { from: camera.position.clone(), t: 0 };
}
function onIncenseDenied(msg) {
  if (cutscene && performance.now() - cutscene.start < 900) {
    endCutscene();
    bows.delete('me');
    lays.delete('me');
    if (me) { setBow(me.av, 0); resetLayPose(me.av); me.av._bowOn = false; me.av._layOn = false; }
  }
  if (!msg) return;
  // Đồng bộ cooldown phía client theo đúng remainMs server trả; bị từ
  // chối vì XA thì server không tính cooldown -> xóa mốc lạc quan.
  if (msg.reason === 'cooldown') {
    incenseCdUntil = performance.now() + (msg.remainMs || 0);
    schedulePrayerPreload((msg.remainMs || 0) + 400);
  }
  else if (msg.reason === 'far') incenseCdUntil = 0;
  if (msg.reason === 'far') showToast('Lại gần lư hương hơn mới dâng hương được');
  else if (msg.reason === 'prayer') showToast('Lời khấn không hợp lệ — mở lại bảng chọn khấn nhé');
  else showToast(`Mới dâng hương xong, đợi thêm ${Math.max(1, Math.ceil((msg.remainMs || 0) / 1000))}s`);
}
function onIncenseEvent(msg) {
  if (!msg) return;
  // Người dâng (kể cả người khác) cúi/lạy trên máy của mọi người, đúng
  // theo field anim server broadcast (server đã validate 'vai' | 'lay').
  if (room && msg.sessionId && msg.sessionId !== room.sessionId) {
    if (msg.anim === 'lay') { bows.delete(msg.sessionId); lays.set(msg.sessionId, performance.now()); }
    else { lays.delete(msg.sessionId); bows.set(msg.sessionId, performance.now()); }
  }
  // Bong bóng lời khấn trên đầu người dâng — hiện cho MỌI người (kể cả
  // chính người dâng) suốt cutscene + ~3s sau.
  if (msg.prayer && msg.prayer.text) showSpeechBubble(msg.sessionId, msg.prayer.text, !!msg.prayer.rare);
  setTimeout(() => {
    if (incenseNewStick) incenseNewStick.visible = true;
    smokeState.burst = 1;
  }, 1125);
}

/* ============ Panel bảng thông báo: nội quy + điểm danh dâng hương ============ */
// E trước bảng thông báo (tường trước phía tây) -> gửi 'notice:get',
// server kiểm khoảng cách rồi trả riêng 'notice:data': câu NỘI QUY (server
// gửi nguyên văn hằng số dùng cho tin chat hệ thống — client không tự giữ
// một bản sao) + bảng điểm danh hôm nay + bảng streak (chỉ tài khoản
// Telegram/DB mới có dữ liệu; mỗi ngày VN chỉ tính 1 điểm danh).
const noticeOverlay = document.getElementById('notice-overlay');
const noticeBody = document.getElementById('notice-body');
const noticeRulesText = document.getElementById('notice-rules-text');
let noticeOpen = false;
function openNotice() {
  openLayer('notice');
  noticeOpen = true;
  noticeBody.innerHTML = '<p class="wf-empty">Đang tải…</p>';
  noticeOverlay.style.display = 'flex';
  if (room) room.send('notice:get', {});
}
function closeNotice() { noticeOpen = false; noticeOverlay.style.display = 'none'; layerClosed('notice'); }
document.getElementById('notice-close').addEventListener('click', closeNotice);
noticeOverlay.addEventListener('click', (e) => { if (e.target === noticeOverlay) closeNotice(); });

function noticeBoardTable(rows, me, kind) {
  // kind: 'today' (thêm cột giờ điểm danh đầu tiên) | 'streak'
  const table = document.createElement('table');
  table.className = 'wf-table';
  const addRow = (r, isMe) => {
    const tr = document.createElement('tr');
    if (isMe) tr.className = 'notice-me';
    const tdName = document.createElement('td');
    tdName.textContent = r.name + (isMe ? ' (bạn)' : '');
    const tdStreak = document.createElement('td');
    tdStreak.className = 'num';
    tdStreak.textContent = `🔥 ${r.streak} ngày`;
    tr.append(tdName, tdStreak);
    if (kind === 'today') {
      const tdTime = document.createElement('td');
      tdTime.className = 'num';
      tdTime.textContent = r.checkedToday ? wfClock(r.firstTs) : '—';
      tr.appendChild(tdTime);
    }
    table.appendChild(tr);
  };
  for (const r of rows) addRow(r, !!r.mine);
  // Ngoài top 10: thêm dòng của chính người xem (chỉ tài khoản DB có me).
  if (me && !rows.some((r) => r.mine)) {
    addRow({ name: me.name, streak: me.streak, firstTs: me.firstTs, checkedToday: me.checkedToday }, true);
  }
  return table;
}
function renderNotice(data) {
  if (!data) return;
  noticeRulesText.textContent = data.rules || '';
  noticeBody.innerHTML = '';
  const h1 = document.createElement('p');
  h1.className = 'wf-h'; h1.textContent = 'Điểm danh dâng hương hôm nay';
  noticeBody.appendChild(h1);
  const today = data.today || [];
  if (!today.length && !data.me) {
    const p = document.createElement('p'); p.className = 'wf-empty'; p.textContent = 'Chưa có ai dâng hương hôm nay.';
    noticeBody.appendChild(p);
  } else {
    noticeBody.appendChild(noticeBoardTable(today, data.me, 'today'));
  }
  const h2 = document.createElement('p');
  h2.className = 'wf-h'; h2.textContent = 'Chuỗi ngày dâng hương (streak)';
  noticeBody.appendChild(h2);
  const streaks = data.streaks || [];
  if (!streaks.length && !data.me) {
    const p = document.createElement('p'); p.className = 'wf-empty'; p.textContent = 'Chưa có chuỗi nào.';
    noticeBody.appendChild(p);
  } else {
    noticeBody.appendChild(noticeBoardTable(streaks, data.me, 'streak'));
  }
  if (!data.me) {
    const p = document.createElement('p'); p.className = 'wf-empty';
    p.textContent = 'Bảng điểm danh chỉ tính tài khoản đăng ký qua Telegram.';
    noticeBody.appendChild(p);
  }
}

/* ============ Panel trợ cấp xã hội ============ */
// Mở panel -> gửi 'welfare:get', server kiểm khoảng cách rồi trả riêng
// 'welfare:data' (số dư của mình + bảng PnL toàn sảnh + nhật ký gần nhất).
const welfareOverlay = document.getElementById('welfare-overlay');
const welfareBody = document.getElementById('welfare-body');
let welfareOpen = false;
function openWelfare() {
  openLayer('welfare');
  welfareOpen = true;
  welfareBody.innerHTML = '<p class="wf-empty">Đang tải…</p>';
  welfareOverlay.style.display = 'flex';
  if (room) room.send('welfare:get', {});
}
function closeWelfare() { welfareOpen = false; welfareOverlay.style.display = 'none'; layerClosed('welfare'); }
document.getElementById('welfare-close').addEventListener('click', closeWelfare);
welfareOverlay.addEventListener('click', (e) => { if (e.target === welfareOverlay) closeWelfare(); });

const wfMoney = (v) => (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const wfPnl = (v) => (v < 0 ? '-$' : '+$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const wfPnlClass = (v) => (v > 0 ? 'wf-pnl-up' : v < 0 ? 'wf-pnl-down' : 'wf-pnl-zero');
function wfClock(ts) {
  const d = new Date(ts || Date.now());
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
function renderWelfare(data) {
  if (!data || !data.me) return;
  welfareBody.innerHTML = '';
  const meBox = document.createElement('div');
  meBox.className = 'wf-me';
  const balLine = document.createElement('div');
  balLine.append('Số dư của bạn: ');
  const balB = document.createElement('b'); balB.textContent = wfMoney(data.me.balance);
  balLine.appendChild(balB);
  const pnlLine = document.createElement('div');
  pnlLine.append('Tổng PnL: ');
  const pnlB = document.createElement('b');
  pnlB.className = wfPnlClass(data.me.pnl); pnlB.textContent = wfPnl(data.me.pnl);
  pnlLine.appendChild(pnlB);
  const stLine = document.createElement('div');
  stLine.className = 'wf-status';
  stLine.textContent = data.me.rescuedToday ? 'Hôm nay: đã nhận trợ cấp' : 'Hôm nay: chưa dùng trợ cấp';
  meBox.append(balLine, pnlLine, stLine);
  welfareBody.appendChild(meBox);

  const h1 = document.createElement('p');
  h1.className = 'wf-h'; h1.textContent = 'Bảng PnL toàn sảnh';
  welfareBody.appendChild(h1);
  const board = data.board || [];
  if (!board.length) {
    const p = document.createElement('p'); p.className = 'wf-empty'; p.textContent = 'Chưa có dữ liệu.';
    welfareBody.appendChild(p);
  } else {
    const table = document.createElement('table');
    table.className = 'wf-table';
    for (const row of board) {
      const tr = document.createElement('tr');
      const tdName = document.createElement('td'); tdName.textContent = row.name;
      const tdBal = document.createElement('td'); tdBal.className = 'num'; tdBal.textContent = wfMoney(row.balance);
      const tdPnl = document.createElement('td'); tdPnl.className = 'num ' + wfPnlClass(row.pnl); tdPnl.textContent = wfPnl(row.pnl);
      tr.append(tdName, tdBal, tdPnl);
      table.appendChild(tr);
    }
    welfareBody.appendChild(table);
  }

  const h2 = document.createElement('p');
  h2.className = 'wf-h'; h2.textContent = 'Nhật ký gần nhất';
  welfareBody.appendChild(h2);
  const entries = data.log || [];
  if (!entries.length) {
    const p = document.createElement('p'); p.className = 'wf-empty'; p.textContent = 'Chưa có sự kiện nào.';
    welfareBody.appendChild(p);
  } else {
    const ul = document.createElement('ul');
    ul.className = 'wf-log';
    for (const e of entries) {
      const li = document.createElement('li');
      const tm = document.createElement('span');
      tm.className = 'wf-time'; tm.textContent = wfClock(e.ts);
      li.append(tm, document.createTextNode(`${e.name} — ${e.text}`));
      ul.appendChild(li);
    }
    welfareBody.appendChild(ul);
  }
}

/* ============ Đồng bộ avatar remote + NPC (khớp state server) ============ */
const remotes = new Map(); // sessionId -> {av, tx, ty, tz, trot, anim, sitId}
const npcAvatars = [];
const NPC_SCALES = [0.97, 1.0, 1.03]; // như bản Single
function syncRemotes() {
  if (!room) return;
  const seen = new Set();
  room.state.players.forEach((p, sessionId) => {
    if (sessionId === room.sessionId) return;
    seen.add(sessionId);
    let r = remotes.get(sessionId);
    if (!r) {
      r = { av: makeAvatar({ name: p.name, nameColor: p.role === 'admin' ? '#ff3b30' : undefined, playerTag: true }), tx: p.x, ty: p.y, tz: p.z, trot: p.rotY, anim: 'idle', sitId: '' };
      remotes.set(sessionId, r);
    }
    r.tx = p.x; r.ty = p.y; r.tz = p.z; r.trot = p.rotY; r.anim = p.anim; r.sitId = p.sitId;
    if (r.av.pnlTag) r.av.pnlTag.setPnl(p.pnl); // setPnl tự bỏ qua khi giá trị không đổi
  });
  for (const [id, r] of remotes) if (!seen.has(id)) {
    // Người rời phòng: gỡ khỏi scene VÀ dispose GPU resources (trước đây
    // chỉ remove -> geometry/material/texture nhãn tích lũy theo lượt ra
    // vào). Bong bóng khấn đang treo trên đầu họ cũng dọn theo.
    hideSpeechBubble(id);
    scene.remove(r.av.group);
    disposeObject3D(r.av.group);
    remotes.delete(id);
  }
  countEl.textContent = `👥 ${seen.size + 1} người trong sảnh`;
}
function syncNpcs() {
  if (!room) return;
  room.state.npcs.forEach((n, i) => {
    if (!npcAvatars[i]) {
      npcAvatars[i] = { av: makeAvatar({ name: 'NPC', uniform: true, npc: true, scale: NPC_SCALES[i] || 1 }), tx: n.x, ty: n.y, tz: n.z, trot: n.rotY, state: 'rest' };
    }
    const r = npcAvatars[i];
    r.tx = n.x; r.ty = n.y; r.tz = n.z; r.trot = n.rotY; r.state = n.state;
    if (r.av.tool !== (n.tool === 'watering' ? 'can' : n.tool)) r.av.setTool(n.tool);
  });
}

/* ============ Cập nhật UI tài khoản / vị thế (2Hz, giữ nguyên) ============ */
const money = (v) => (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
let uiTickCount = 0;
setInterval(() => {
  uiTickCount++;
  if (!room) return;
  const st = room.state;
  // PnL cá nhân của chính mình -> nhãn tên trên đầu avatar của mình.
  const selfP = st.players && room.sessionId ? st.players.get(room.sessionId) : null;
  if (selfP && me && me.av.pnlTag) me.av.pnlTag.setPnl(selfP.pnl);
  // Panel trade giờ chỉ còn XAUUSD (tài khoản DB) — giá trực tiếp + giá
  // trên 2 nút BUY/SELL đi theo state của phòng.
  lastXauPrice = st.priceXAU || 0;
  const priceTxt = fmtPrice('XAUUSD', lastXauPrice);
  document.getElementById('tp-price').textContent = priceTxt;
  document.getElementById('tp-buy-price').textContent = lastXauPrice ? priceTxt : '';
  document.getElementById('tp-sell-price').textContent = lastXauPrice ? priceTxt : '';
  // Hàng tài khoản trên cùng: tài khoản DB hiện SỔ PAPER RIÊNG (số dư +
  // thả nổi trực tiếp); tài khoản cứng giữ số liệu phòng dùng chung như cũ.
  const bal = document.getElementById('acc-balance'), eq = document.getElementById('acc-equity'), pn = document.getElementById('acc-pnl');
  const sumBal = document.getElementById('acc-sum-balance'), sumPn = document.getElementById('acc-sum-pnl');
  if (myCanTrade && myPaper) {
    let floating = 0;
    if (TM && lastXauPrice) {
      for (const p of myPositions) floating += TM.pnl(p.side, p.lots, p.entry, lastXauPrice);
    }
    myPaper.floating = TM ? TM.round2(floating) : floating;
    bal.textContent = money(myPaper.balance);
    eq.textContent = money(myPaper.balance + myPaper.floating);
    pn.textContent = money(myPaper.floating); pn.className = myPaper.floating >= 0 ? 'up' : 'down';
    sumBal.textContent = money(myPaper.balance);
    sumPn.textContent = money(myPaper.floating); sumPn.className = myPaper.floating >= 0 ? 'up' : 'down';
    renderPaperSummary();
    updateMyPositionsLive();
  } else {
    bal.textContent = money(st.balance); eq.textContent = money(st.equity);
    const open = st.equity - st.balance;
    pn.textContent = money(open); pn.className = open >= 0 ? 'up' : 'down';
    sumBal.textContent = money(st.balance);
    sumPn.textContent = money(open); sumPn.className = open >= 0 ? 'up' : 'down';
    // Tài khoản không có quyền trade: danh sách vị thế dùng chung (chỉ
    // xem; bấm Đóng server cũng từ chối) — giữ hành vi cũ.
    const box = document.getElementById('positions');
    let html = '';
    st.positions.forEach((p) => {
      html += `<div class="pos"><span class="side-${p.side}">${p.side}</span> ${p.symbol} ${p.lots} @ ${fmtPrice(p.symbol, p.entry)}
        <span class="${p.pnl >= 0 ? 'pnl-up' : 'pnl-down'}">${money(p.pnl)}</span>
        <span style="color:#cbb894">${p.owner}</span><button data-close="${p.id}">Đóng</button></div>`;
    });
    box.innerHTML = html || '<div style="color:#cbb894;padding:4px 2px">Chưa có vị thế mở</div>';
    box.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => {
      if (!proToggle.checked) { tpMsg.textContent = 'Hãy bật Pro mode trước'; return; }
      room.send('closePosition', { id: b.getAttribute('data-close') });
    }));
  }
  updateSlTpPreview();
  // Chart 3 màn hình lớn: vẽ lại 1 lần/giây (trước đây 2 lần/giây cùng
  // nhịp UI). Mỗi lần vẽ là upload lại texture canvas 2048x1152 x3 màn —
  // nến M15 + đường giá không cần nhanh hơn 1s; panel giá vẫn 2Hz ở trên.
  if (uiTickCount % 2 === 0) {
    const bySymbol = { XAUUSD: [], EURUSD: [], BTCUSD: [] };
    st.positions.forEach((p) => {
      bySymbol[p.symbol].push({ entry: p.entry, pnl: p.pnl, side: p.side, lots: p.lots, owner: p.owner });
    });
    for (const s of SYMBOLS) drawChart(s, candleData[s], { XAUUSD: st.priceXAU, EURUSD: st.priceEUR, BTCUSD: st.priceBTC }[s], bySymbol[s]);
  }
}, 500);

/* ============ Lớp phủ đo hiệu năng (chẩn đoán tại chỗ) ============
   Chỉ bật khi URL có ?perf=1 HOẶC tài khoản admin. Hiện FPS (trung bình
   trượt + 1% low), ms/khung, draw call + tam giác + số geometry/texture
   đang sống (renderer.info — cũng là cách đếm rò rỉ GPU: vào/ra phòng
   nhiều lần mà geo/tex cứ tăng là có leak), số người trong sảnh. Ping
   phòng: colyseus.js không phơi số ping sẵn nên hiện '—'. Dữ liệu chỉ
   hiển thị tại máy này, không gửi đi đâu. */
const perfEl = document.getElementById('perf-overlay');
const perfQuery = new URLSearchParams(location.search).get('perf') === '1';
const perfFrames = []; // ms của tối đa 240 khung hình gần nhất
let perfPrevNow = 0;
function perfActive() { return perfQuery || myRole === 'admin'; }
function perfSample(now) {
  if (perfPrevNow) {
    perfFrames.push(now - perfPrevNow);
    if (perfFrames.length > 240) perfFrames.shift();
  }
  perfPrevNow = now;
}
setInterval(() => {
  if (!perfActive()) { perfEl.style.display = 'none'; return; }
  let fps = 0, low = 0, ms = 0;
  if (perfFrames.length > 10) {
    const avg = perfFrames.reduce((a, b) => a + b, 0) / perfFrames.length;
    ms = avg;
    fps = 1000 / avg;
    const sorted = [...perfFrames].sort((a, b) => a - b);
    const worst = sorted.slice(Math.floor(sorted.length * 0.99));
    low = 1000 / (worst.reduce((a, b) => a + b, 0) / worst.length);
  }
  const info = renderer.info;
  perfEl.style.display = 'block';
  perfEl.textContent =
    `FPS ${fps.toFixed(0)} · 1% low ${low.toFixed(0)} · ${ms.toFixed(1)}ms\n` +
    `draw ${info.render.calls} · tri ${(info.render.triangles / 1000).toFixed(0)}k\n` +
    `geo ${info.memory.geometries} · tex ${info.memory.textures}\n` +
    `người ${room ? remotes.size + 1 : 0} · ping —`;
}, 500);

/* ============ Vòng lặp chính (di chuyển + camera port từ bản Single) ============ */
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
let lastSend = 0, lastT = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  if (perfActive()) perfSample(now);
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  const t = now / 1000;

  if (!reducedMotion) for (const fan of fanGroups) fan.rotation.y += dt * 2.6;
  // Khói hương: tạm dừng khi tab ẩn (tiết kiệm pin + không dồn hạt).
  if (!document.hidden) updateSmoke(dt);

  // Tương tác phím E thống nhất: overlay đang mở thì E đóng lại; ngược lại
  // kích hoạt tương tác gần nhất (ngồi/đứng dậy, kệ sách, kho dụng cụ).
  if (input.interact) {
    input.interact = false;
    if (me && !cutscene) {
      if (npcPanelOpen) closeNpcPanel();
      else if (prayerOpen) closePrayerPanel();
      else if (noticeOpen) closeNotice();
      else if (welfareOpen) closeWelfare();
      else if (shelfOpen) closeShelf();
      else if (closetOpen) closeCloset();
      else if (adminOpen) closeAdminPanel();
      else {
        const it = nearestInteractable();
        if (it) {
          if (it.type === 'may') {
            // Mây đã đầy 3/3 khách thì không mở được (server cũng khóa);
            // còn khe thì mở phiên song song bình thường.
            if (!mayBusyOther && room) room.send('npc:open', {});
          } else if (it.type === 'incense') {
            openPrayerPanel();
          } else if (it.type === 'welfare') {
            openWelfare();
          } else if (it.type === 'notice') {
            openNotice();
          } else if (it.type === 'stand') {
            const seat = state.sitting;
            state.sitting = null;
            state.pos.set(
              seat.x + Math.sin(seat.yaw) * seat.standBack,
              state.pos.y,
              seat.z + Math.cos(seat.yaw) * seat.standBack,
            );
          } else if (it.type === 'seat') {
            state.sitting = it.seat;
            state.pos.set(it.seat.x, state.pos.y, it.seat.z);
            state.vy = 0;
          } else if (it.type === 'shelf') openShelf();
          else if (it.type === 'closet') openCloset();
        }
      }
    }
  }

  // Vector nhập: WASD/mũi tên + joystick. W = tiến theo hướng NHÌN của
  // camera (Diego yêu cầu: lock theo hướng màn hình, không theo nhân vật).
  let ix = joyVec.x, iz = joyVec.y;
  if (state.keys.has('w') || state.keys.has('arrowup')) iz -= 1;
  if (state.keys.has('s') || state.keys.has('arrowdown')) iz += 1;
  if (state.keys.has('a') || state.keys.has('arrowleft')) ix -= 1;
  if (state.keys.has('d') || state.keys.has('arrowright')) ix += 1;
  // Khóa di chuyển + nhảy khi: cutscene dâng hương đang chạy, hoặc overlay
  // kệ sách / kho dụng cụ / trợ cấp đang mở — lúc đó WASD + joystick chỉ
  // phục vụ giao diện overlay, TUYỆT ĐỐI không đẩy nhân vật đi.
  if (cutscene || shelfOpen || closetOpen || welfareOpen || prayerOpen || noticeOpen || adminOpen) { ix = 0; iz = 0; input.jump = false; }
  // Joystick điều hướng quạt sách: gạt ngang quá ngưỡng 0.55 thì bước
  // chọn 1 cuốn, chống dội 260ms mỗi bước (giữ gạt = bước tiếp theo nhịp).
  if (shelfOpen && !readerOpen && Math.abs(joyVec.x) > 0.55 && now - lastJoyStep > 260) {
    lastJoyStep = now;
    stepBook(joyVec.x > 0 ? 1 : -1);
  }

  const ground = groundHeight(state.pos.x, state.pos.z);
  const onGround = state.pos.y <= ground + 0.001;
  let moving = false;
  if (!state.sitting) {
    const len = Math.hypot(ix, iz);
    if (len > 0.12) {
      const nx = ix / Math.max(1, len);
      const nz = iz / Math.max(1, len);
      const sin = Math.sin(state.camYaw);
      const cos = Math.cos(state.camYaw);
      // Hướng tiến của camera trên mặt đất là (-sin, -cos); phải là (cos, -sin)
      const wx = cos * nx + sin * nz;
      const wz = -sin * nx + cos * nz;
      const speed = 12.9; // mặc định là chạy (×1.5 như bản Single)
      state.pos.x += wx * speed * dt;
      state.pos.z += wz * speed * dt;
      state.yaw = Math.atan2(-wx, -wz); // mặt model là -z: quay theo hướng chạy
      state.walkPhase += dt * 19;
      moving = true;
    } else {
      state.walkPhase = 0;
    }
    state.pos.x = clampN(state.pos.x, -18.4, 18.4);
    state.pos.z = clampN(state.pos.z, -16.8, 16.9);
    if (input.jump) {
      input.jump = false;
      if (onGround) state.vy = 7.4;
    }
  } else {
    state.yaw = state.sitting.yaw; // ngồi: quay theo hướng của ghế
    input.jump = false;
  }

  // Trọng lực + cao độ mặt đất (bậc sân khấu / sàn cao lo bằng groundHeight)
  const g2 = groundHeight(state.pos.x, state.pos.z);
  state.vy -= 19 * dt;
  state.pos.y += state.vy * dt;
  if (state.pos.y <= g2) {
    state.pos.y = g2;
    state.vy = 0;
  }

  // Avatar local (chưa đăng nhập thì chưa có avatar)
  if (me) {
    const sitY = state.sitting ? state.sitting.sitY : 0;
    me.av.group.position.set(state.pos.x, state.pos.y + sitY + (me.av._kneelY || 0), state.pos.z);
    let cur = me.av.group.rotation.y;
    let target = state.yaw;
    while (target - cur > Math.PI) target -= Math.PI * 2;
    while (target - cur < -Math.PI) target += Math.PI * 2;
    me.av.group.rotation.y = cur + (target - cur) * Math.min(1, dt * 12);
    posePlayer(me.av, state.sitting ? 'sit' : (moving ? 'run' : 'idle'), t, moving);
    applyBow(me.av, 'me', now);
    applyLay(me.av, 'me', now);
    me.av.blob.position.y = 0.02 + g2 - me.av.group.position.y;
  }

  // Gửi vị trí lên server (20Hz)
  const myAnim = state.sitting ? 'sit' : (moving ? 'run' : 'idle');
  if (room && me && now - lastSend > 50) {
    lastSend = now;
    room.send('move', {
      x: state.pos.x, y: g2, z: state.pos.z, rotY: me.av.group.rotation.y,
      anim: myAnim, sitId: state.sitting ? state.sitting.id : '',
    });
  }
  // Nút tương tác trên màn hình: nhãn đổi theo ngữ cảnh gần nhất
  sitBtn.classList.remove('cd');
  if (!me) {
    sitBtn.style.display = 'none';
  } else if (npcPanelOpen) {
    sitBtn.style.display = 'block';
    sitBtn.textContent = '✖ E · Đóng chat';
  } else if (shelfOpen || closetOpen || welfareOpen || prayerOpen || noticeOpen) {
    sitBtn.style.display = 'block';
    sitBtn.textContent = '✖ E · Đóng';
  } else if (cutscene) {
    sitBtn.style.display = 'none';
  } else {
    const it = nearestInteractable();
    sitBtn.style.display = it ? 'block' : 'none';
    // Đang cooldown dâng hương: nút XÁM + đếm ngược giây ngay trên nút,
    // bấm E lúc này bị startIncense bỏ qua im lặng (không toast, không
    // gửi offer) — server vẫn là lớp chặn cuối.
    const cdLeft = it && it.type === 'incense' ? incenseCdUntil - now : 0;
    if (it && cdLeft > 0) {
      sitBtn.classList.add('cd');
      sitBtn.textContent = `🪔 Dâng hương · ${Math.ceil(cdLeft / 1000)}s`;
    } else if (it && it.type === 'may' && mayBusyOther) {
      // Mây đầy 3/3 khách: nút XÁM (như lúc cooldown dâng hương), bấm E bị
      // handler bỏ qua nhờ mayBusyOther — server vẫn là lớp chặn cuối.
      sitBtn.classList.add('cd');
      sitBtn.textContent = `💬 Mây đang bận · ${mayActive}/${mayMax} khách`;
    } else if (it) {
      sitBtn.textContent = (it.type === 'may' && !myMaySession && mayActive > 0)
        ? `💬 E · Nói chuyện với Mây · đang tiếp ${mayActive}/${mayMax} khách`
        : it.label;
    }
  }

  // Mây: pose thở nhẹ tại chỗ. Nhân viên trợ cấp: pose NGỒI (gập chân như
  // người chơi ngồi ghế) + ngả lưng nhẹ ra sau cho chễm chệ — poseNpc reset
  // group.rotation.x mỗi lần gọi nên độ ngả phải đặt SAU poseNpc. Group
  // của NPC dùng thứ tự xoay YXZ nên rotation.x DƯƠNG = ngả ra sau theo
  // trục local (về phía lưng sofa/tường đông), đúng dù avatar quay mặt −x.
  poseNpc(mayAv, 'idle', t, false);
  poseNpc(welfareAv, 'rest', t, false);
  welfareAv.group.rotation.x = 0.09;
  welfareAv.armL.rotation.x = -0.42;
  welfareAv.armR.rotation.x = -0.42;
  if (myMaySession && !mayAwaySent && room
    && Math.hypot(state.pos.x - MAY_POS.x, state.pos.z - MAY_POS.z) > 3.4) {
    room.send('npc:away', {});
    mayAwaySent = true;
    if (npcPanelOpen) closeNpcPanel();
  }

  // Camera thứ 3 kéo xa (bản Single): kẹp trong phòng để tường không chắn tầm nhìn
  const dist = state.sitting ? 7.5 : 10.5;
  const cx = state.pos.x + Math.sin(state.camYaw) * Math.cos(state.camPitch) * dist;
  const cz = state.pos.z + Math.cos(state.camYaw) * Math.cos(state.camPitch) * dist;
  const cy = state.pos.y + 1.6 + Math.sin(state.camPitch) * dist;
  const camNormal = new THREE.Vector3(
    clampN(cx, -18.9, 18.9),
    clampN(Math.max(0.7, cy), 0.7, 12.3),
    clampN(cz, -17.3, 17.5),
  );
  if (cutscene && cinePos) {
    // Cutscene dâng hương (5.75s — nhịp đã chậm 20%): camera lướt tới
    // khung fit-to-frame (trung điểm người<->lư, tính ở startIncense qua
    // PrayerMath.incenseCamFrame), hết giờ thì tự trả điều khiển.
    if (now - cutscene.start >= INCENSE_CUT_MS) endCutscene();
    const fr = cutscene.frame;
    const target = fr ? new THREE.Vector3(fr.camX, fr.camY, fr.camZ)
      : new THREE.Vector3(INCENSE_POS.x + 2.9, 2.05, INCENSE_POS.z - 3.9);
    cinePos.lerp(target, 1 - Math.exp(-3.2 * dt));
    camera.position.copy(cinePos);
    if (fr) camera.lookAt(fr.lookX, fr.lookY, fr.lookZ);
    else camera.lookAt(INCENSE_POS.x, 1.1, INCENSE_POS.z);
  } else if (camBlend) {
    // Lướt mềm từ khung hình điện ảnh về góc camera thường (0.45s).
    camBlend.t += dt / 0.45;
    const s = camBlend.t >= 1 ? 1 : (1 - Math.pow(1 - camBlend.t, 3));
    camera.position.lerpVectors(camBlend.from, camNormal, s);
    camera.lookAt(state.pos.x, state.pos.y + 1.45, state.pos.z);
    if (camBlend.t >= 1) camBlend = null;
  } else {
    camera.position.copy(camNormal);
    camera.lookAt(state.pos.x, state.pos.y + 1.45, state.pos.z);
  }

  // Remote + NPC nội suy
  syncRemotes(); syncNpcs();
  tickSpeechBubbles(now);
  const k = 1 - Math.exp(-10 * dt);
  for (const [sid, r] of remotes) {
    const sitOff = r.anim === 'sit' ? ((SEAT_BY_ID[r.sitId] || {}).sitY ?? 0.42) : 0;
    r.av.group.position.lerp(new THREE.Vector3(r.tx, r.ty + sitOff, r.tz), k);
    r.av.group.position.y += (r.av._kneelY || 0); // độ hạ người khi LẠY (applyLay đặt)
    let dr = r.trot - r.av.group.rotation.y;
    while (dr > Math.PI) dr -= Math.PI * 2; while (dr < -Math.PI) dr += Math.PI * 2;
    r.av.group.rotation.y += dr * k;
    const mv = Math.hypot(r.tx - r.av.group.position.x, r.tz - r.av.group.position.z) > 0.05;
    posePlayer(r.av, r.anim, t, mv);
    applyBow(r.av, sid, now);
    applyLay(r.av, sid, now);
    r.av.blob.position.y = 0.02 + r.ty - r.av.group.position.y;
  }
  for (const r of npcAvatars) {
    if (!r) continue;
    const sitOff = r.state === 'rest' ? 0.18 : 0; // ghế đôn cà phê: sitY 0.18
    r.av.group.position.lerp(new THREE.Vector3(r.tx, r.ty + sitOff, r.tz), k);
    let dr = r.trot - r.av.group.rotation.y;
    while (dr > Math.PI) dr -= Math.PI * 2; while (dr < -Math.PI) dr += Math.PI * 2;
    r.av.group.rotation.y += dr * k;
    const mv = Math.hypot(r.tx - r.av.group.position.x, r.tz - r.av.group.position.z) > 0.04;
    poseNpc(r.av, r.state, t, mv);
    r.av.blob.position.y = 0.02 + r.ty - r.av.group.position.y;
  }

  renderer.render(scene, camera);
}
requestAnimationFrame(loop);
window.__hallBooted = true;
// Mở trang: thử khôi phục phiên "ghi nhớ đăng nhập" trước; không có token
// đã lưu / token bị server từ chối -> hiện form đăng nhập như bình thường.
async function bootAuth() {
  const saved = storedToken();
  if (!saved) { showLogin(); return; }
  statusEl.textContent = '🔄 Đang khôi phục phiên đăng nhập…';
  let data = null;
  let rejected = false;
  try {
    const res = await fetch('/me', { headers: { 'X-Auth-Token': saved } });
    if (res.ok) data = await res.json().catch(() => null);
    else if (res.status === 401) rejected = true;
  } catch { /* lỗi mạng: giữ bản lưu, hiện form để đăng nhập tay */ }
  if (!data) {
    if (rejected) forgetToken();
    showLogin();
    return;
  }
  authToken = saved;
  myName = data.displayName || data.username || myName;
  myRole = data.role || 'member';
  myCanTrade = data.canTrade === true;
  applyTradePerm();
  if (data.needsName) { hideLogin(); showNameOverlay(); return; }
  await connect();
}
bootAuth();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // DPR có thể đổi khi chuyển màn hình/xoay máy
  renderer.setSize(innerWidth, innerHeight);
});
addEventListener('beforeunload', () => { if (room) room.leave(); });
