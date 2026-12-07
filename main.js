// Client hội trường Trading 3D (multiplayer M1).
// Three.js bản global (three.min.js) + Colyseus global, cùng origin với server — không dùng module/importmap để tương thích mọi trình duyệt điện thoại.
// Neo phong cách: 60% gỗ ấm/kem, 30% xám chất liệu, 10% xanh/đỏ Binance + đèn ấm.

/* ============ Hằng số bố cục (khớp server/layout.js) ============ */
const CHAIRS = [];
for (const rz of [-4, -1, 2, 5]) for (const cx of [-7.5, -6, -4.5, -3, -1.5, 1.5, 3, 4.5, 6, 7.5])
  CHAIRS.push({ id: `chair_${CHAIRS.length}`, x: cx, z: rz, rotY: Math.PI, y: 0 });
const CAFE_TABLES = [{ x: -16, z: -2 }, { x: -16, z: 3 }, { x: -12.5, z: 0.5 }];
const STOOLS = [];
for (const t of CAFE_TABLES) for (const [dx, dz] of [[1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1]])
  STOOLS.push({ id: `stool_${STOOLS.length}`, x: t.x + dx, z: t.z + dz, rotY: Math.atan2(-dx, -dz), y: 0 });
const SOFAS = [
  { id: 'sofa_0', x: 16.7, z: -0.6, rotY: 0, y: 0.5 }, { id: 'sofa_1', x: 16.7, z: 2.6, rotY: Math.PI, y: 0.5 },
  { id: 'sofa_2', x: 14.9, z: 1, rotY: Math.PI / 2, y: 0.5 }, { id: 'sofa_3', x: 18.5, z: 1, rotY: -Math.PI / 2, y: 0.5 },
];
const SITTING = [...CHAIRS, ...STOOLS, ...SOFAS];
const PLANTS = [[-20, 12.5], [20, 12.5], [-20, -13], [20, -13], [10, -8.5], [-10.5, 12.5]];
const floorYAt = (x, z) => (x >= 12 && x <= 21.4 && z >= -4 && z <= 6) ? 0.5 : (z <= -10.5 ? 0.6 : 0);

const PALETTE = {
  wood: 0x8a6844, woodDark: 0x5d4630, cream: 0xe9dcc3, wall: 0xd9c9a8,
  grey: 0x8d8d94, greyDark: 0x55555c, leather: 0x9a6a44, fabric: 0x7a7f87,
  up: 0x0ecb81, down: 0xf6465d, warm: 0xffd9a0,
};
const PLAYER_COLORS = [0xc96f4a, 0x4a7fc9, 0x7fc94a, 0xc94a7f, 0x4ac9b8, 0xb8c94a, 0x9a4ac9, 0xc9a24a];

/* ============ Renderer / Scene ============ */
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.physicallyCorrectLights = true; // khớp hành vi ánh sáng của three bản mới (bản global r147 mặc định legacy)
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = false;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2a2016);
scene.fog = new THREE.Fog(0x2a2016, 55, 110);

const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 200);

const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x8a6844, 0.75); // sáng ngày lạnh từ cửa sổ + nền ấm
scene.add(hemi);
const stageLight = new THREE.PointLight(0xffd9a0, 60, 40, 1.8);
stageLight.position.set(0, 9, -11);
scene.add(stageLight);
const warmLight2 = new THREE.PointLight(0xffc98a, 30, 30, 1.8);
warmLight2.position.set(-16, 5, 1);
scene.add(warmLight2);

/* ============ Vật liệu / hình học dùng chung (tránh leak) ============ */
const MAT = {};
for (const [k, v] of Object.entries(PALETTE)) MAT[k] = new THREE.MeshLambertMaterial({ color: v });
MAT.white = new THREE.MeshLambertMaterial({ color: 0xf5f0e6 });
MAT.dark = new THREE.MeshLambertMaterial({ color: 0x2e2a26 });
MAT.glass = new THREE.MeshLambertMaterial({ color: 0xbfd9e8, transparent: true, opacity: 0.35 });
MAT.leaf = new THREE.MeshLambertMaterial({ color: 0x4a7d3a });
MAT.screen = new THREE.MeshBasicMaterial({ color: 0xffffff });

const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  sph: new THREE.SphereGeometry(0.5, 12, 10),
};
function box(w, h, d, mat, x, y, z, parent = scene) {
  const m = new THREE.Mesh(GEO.box, mat);
  m.scale.set(w, h, d); m.position.set(x, y, z); parent.add(m); return m;
}
function contactShadow(x, z, r, y = 0.011) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); scene.add(m);
}

/* ============ Dựng sảnh ============ */
// Sàn gỗ ấm + thảm đỏ lối đi giữa
{
  const floor = box(44, 0.1, 30, MAT.wood, 0, -0.05, 0);
  floor.material = new THREE.MeshLambertMaterial({ color: 0x9a7850 });
  box(2.2, 0.02, 20, new THREE.MeshLambertMaterial({ color: 0x8e2f35 }), 0, 0.012, 0.5);
  // Tường kem
  box(44, 13, 0.3, MAT.wall, 0, 6.5, -15.15); box(44, 13, 0.3, MAT.wall, 0, 6.5, 15.15);
  box(0.3, 13, 30, MAT.wall, -22.15, 6.5, 0); box(0.3, 13, 30, MAT.wall, 22.15, 6.5, 0);
  box(44, 0.3, 30, MAT.cream, 0, 13, 0); // trần
  // Sân khấu
  box(30, 0.6, 4.5, MAT.woodDark, 0, 0.3, -12.7);
  // Lounge sàn nâng + bậc
  box(9.4, 0.5, 10, MAT.woodDark, 16.7, 0.25, 1);
  box(0.8, 0.25, 3, MAT.woodDark, 11.8, 0.125, 1);
}
// Cửa sổ + cảnh núi ngoài cửa (canvas texture vẽ 1 lần)
function mountainTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#a8c4de'); grad.addColorStop(0.6, '#d7e4ee'); grad.addColorStop(1, '#eef2ee');
  g.fillStyle = grad; g.fillRect(0, 0, 512, 256);
  g.fillStyle = 'rgba(120,140,160,0.55)';
  g.beginPath(); g.moveTo(0, 190);
  for (let x = 0; x <= 512; x += 64) g.lineTo(x, 190 - Math.abs(Math.sin(x * 0.02)) * 90 - 20);
  g.lineTo(512, 256); g.lineTo(0, 256); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 26; i++) { const x = Math.random() * 512, y = 150 + Math.random() * 90; g.beginPath(); g.ellipse(x, y, 26 + Math.random() * 30, 7, 0, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); return t;
}
const mountainTex = mountainTexture();
function window_(x, z, rotY) {
  const grp = new THREE.Group(); grp.position.set(x, 5.4, z); grp.rotation.y = rotY; scene.add(grp);
  const view = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 4.4), new THREE.MeshBasicMaterial({ map: mountainTex }));
  view.position.z = -0.25; grp.add(view);
  const frame = new THREE.Mesh(GEO.box, MAT.woodDark); frame.scale.set(5.8, 4.8, 0.18); frame.position.z = 0.12; grp.add(frame);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 4.4), MAT.glass); glass.position.z = 0.24; grp.add(glass);
  box(0.12, 4.4, 0.1, MAT.woodDark, 0, 0, 0.26, grp); box(5.4, 0.12, 0.1, MAT.woodDark, 0, 0, 0.26, grp);
  // rèm đỏ 2 bên
  box(0.7, 5, 0.15, new THREE.MeshLambertMaterial({ color: 0x8e2f35 }), -3.1, 0, 0.2, grp);
  box(0.7, 5, 0.15, new THREE.MeshLambertMaterial({ color: 0x8e2f35 }), 3.1, 0, 0.2, grp);
}
window_(21.9, -6, -Math.PI / 2); window_(21.9, 3, -Math.PI / 2);
window_(-21.9, -12.5, Math.PI / 2); window_(-21.9, 10, Math.PI / 2);
window_(-8, 14.9, Math.PI); window_(8, 14.9, Math.PI);

// Ghế họp
for (const ch of CHAIRS) {
  const g = new THREE.Group(); g.position.set(ch.x, 0, ch.z); g.rotation.y = ch.rotY; scene.add(g);
  box(0.55, 0.08, 0.5, MAT.fabric, 0, 0.45, 0, g);
  box(0.55, 0.6, 0.08, MAT.fabric, 0, 0.78, 0.26, g);
  box(0.5, 0.45, 0.42, MAT.greyDark, 0, 0.22, 0, g);
  contactShadow(ch.x, ch.z, 0.42);
}
// Cafe: quầy + bàn tròn + ghế đôn
{
  box(1.2, 1.1, 9, MAT.woodDark, -20.6, 0.55, 1.5);
  box(1.5, 0.08, 9.4, MAT.cream, -20.6, 1.14, 1.5);
  box(0.9, 1.5, 2.2, MAT.grey, -20.9, 0.75, 5.5); // máy pha cafe
  for (const t of CAFE_TABLES) {
    const top = new THREE.Mesh(GEO.cyl, MAT.cream); top.scale.set(1.7, 0.07, 1.7); top.position.set(t.x, 0.74, t.z); scene.add(top);
    const leg = new THREE.Mesh(GEO.cyl, MAT.greyDark); leg.scale.set(0.12, 0.72, 0.12); leg.position.set(t.x, 0.37, t.z); scene.add(leg);
    contactShadow(t.x, t.z, 0.95);
  }
  for (const s of STOOLS) {
    const m = new THREE.Mesh(GEO.cyl, MAT.leather); m.scale.set(0.62, 0.5, 0.62); m.position.set(s.x, 0.25, s.z); scene.add(m);
    contactShadow(s.x, s.z, 0.36);
  }
}
// Lounge: bàn dài + sofa + kệ sách
{
  box(1.4, 0.08, 3.4, MAT.wood, 16.7, 1.24, 1);
  box(1.2, 0.7, 3.2, MAT.woodDark, 16.7, 0.85, 1);
  for (const s of SOFAS) {
    const g = new THREE.Group(); g.position.set(s.x, 0.5, s.z); g.rotation.y = s.rotY; scene.add(g);
    box(1.9, 0.45, 0.8, MAT.fabric, 0, 0.35, 0, g);
    box(1.9, 0.55, 0.2, MAT.fabric, 0, 0.75, -0.32, g);
    contactShadow(s.x, s.z, 1.05, 0.511);
  }
  box(0.5, 2.6, 4.5, MAT.woodDark, 21.2, 1.8, -1.5); // kệ sách
  for (let i = 0; i < 12; i++) box(0.3, 0.5 + (i % 3) * 0.12, 0.32, new THREE.MeshLambertMaterial({ color: PLAYER_COLORS[i % PLAYER_COLORS.length] }), 20.9, 1 + Math.floor(i / 4) * 0.8, -3 + (i % 4) * 0.95);
  contactShadow(16.7, 1, 2.1, 0.511);
}
// Cây xanh
for (const [px, pz] of PLANTS) {
  const pot = new THREE.Mesh(GEO.cyl, MAT.leather); pot.scale.set(0.7, 0.55, 0.7); pot.position.set(px, floorYAt(px, pz) + 0.27, pz); scene.add(pot);
  const leaf = new THREE.Mesh(GEO.sph, MAT.leaf); leaf.scale.set(1.15, 1.3, 1.15); leaf.position.set(px, floorYAt(px, pz) + 1.25, pz); scene.add(leaf);
  contactShadow(px, pz, 0.5, floorYAt(px, pz) + 0.011);
}
// Kho dụng cụ (áp tường tây, sườn nam sân khấu) + biển
{
  box(2.6, 3, 0.15, MAT.grey, -19.8, 1.5, -5.6);
  box(2.6, 3, 0.15, MAT.grey, -19.8, 1.5, -8.8);
  box(0.15, 3, 3.2, MAT.grey, -18.55, 1.5, -7.2);
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d'); g.fillStyle = '#3a3f45'; g.fillRect(0, 0, 512, 96);
  g.fillStyle = '#ffd98a'; g.font = 'bold 52px sans-serif'; g.textAlign = 'center'; g.fillText('KHO DỤNG CỤ', 256, 66);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.45), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) }));
  sign.position.set(-18.45, 2.6, -7.2); sign.rotation.y = Math.PI / 2; scene.add(sign);
}
// Đèn chùm + quạt trần (tĩnh cho nhẹ)
for (const [lx, lz] of [[0, -6], [-12, 4], [12, 4]]) {
  box(0.08, 1.2, 0.08, MAT.greyDark, lx, 12.4, lz);
  const lamp = new THREE.Mesh(GEO.sph, new THREE.MeshBasicMaterial({ color: 0xffe2b0 }));
  lamp.scale.set(0.9, 0.5, 0.9); lamp.position.set(lx, 11.7, lz); scene.add(lamp);
}

/* ============ 3 màn hình lớn ============ */
const SYMBOLS = ['XAUUSD', 'EURUSD', 'BTCUSD'];
const screens = {};
SYMBOLS.forEach((sym, i) => {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576;
  const tex = new THREE.CanvasTexture(c);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 5.3), new THREE.MeshBasicMaterial({ map: tex }));
  mesh.position.set((i - 1) * 10.1, 6.4, -14.95); scene.add(mesh);
  const frame = box(9.8, 5.7, 0.15, MAT.dark, (i - 1) * 10.1, 6.4, -15.05);
  screens[sym] = { canvas: c, ctx: c.getContext('2d'), tex };
  drawChart(sym, [], 0, []);
});

const candleData = { XAUUSD: [], EURUSD: [], BTCUSD: [] };
let feedStatus = {};
function fmtPrice(sym, v) {
  if (!v) return '—';
  return sym === 'EURUSD' ? v.toFixed(5) : v.toFixed(2);
}
function drawChart(sym, candles, price, positions) {
  const { ctx, tex } = screens[sym];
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
  // Giá hiện tại
  if (price) {
    ctx.strokeStyle = '#ffd98a'; ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.moveTo(0, y(price)); ctx.lineTo(W, y(price)); ctx.stroke(); ctx.setLineDash([]);
  }
  // Đường entry các vị thế đang mở (xanh lá nếu đang lãi, đỏ nếu đang lỗ — kiểu Binance)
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

/* ============ Avatar ============ */
function nameSprite(name, color = '#fff') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(20,14,8,0.62)'; g.beginPath(); g.roundRect(28, 8, 200, 46, 12); g.fill();
  g.fillStyle = color; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText(name, 128, 42);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  sp.scale.set(1.9, 0.48, 1); sp.position.y = 2.05; return sp;
}
function makeTool(tool) {
  const g = new THREE.Group();
  if (tool === 'mop') {
    box(0.05, 1.1, 0.05, MAT.woodDark, 0, 0, 0, g);
    box(0.3, 0.16, 0.1, MAT.white, 0, -0.58, 0, g);
  } else if (tool === 'squeegee') {
    box(0.04, 0.8, 0.04, MAT.greyDark, 0, 0, 0, g);
    box(0.34, 0.06, 0.06, MAT.grey, 0, 0.42, 0, g);
  } else if (tool === 'watering') {
    box(0.26, 0.22, 0.2, MAT.up === undefined ? MAT.grey : new THREE.MeshLambertMaterial({ color: 0x3f7fbf }), 0, -0.1, 0, g);
    box(0.2, 0.04, 0.04, MAT.greyDark, 0.16, -0.02, 0, g);
  } else { // cloth
    box(0.2, 0.06, 0.16, MAT.white, 0, 0, 0, g);
  }
  g.position.set(0.34, 1.05, 0.18);
  return g;
}
function makeAvatar({ name, color, uniform = false, npc = false }) {
  const g = new THREE.Group();
  const bodyMat = uniform ? new THREE.MeshLambertMaterial({ color: 0x2e3440 }) : new THREE.MeshLambertMaterial({ color });
  const legsMat = uniform ? MAT.dark : MAT.greyDark;
  const body = box(0.52, 0.62, 0.3, bodyMat, 0, 1.06, 0, g);
  if (uniform) box(0.54, 0.4, 0.32, new THREE.MeshLambertMaterial({ color: 0x6b543a }), 0, 0.98, 0, g); // tạp dề
  const head = new THREE.Mesh(GEO.sph, new THREE.MeshLambertMaterial({ color: 0xe8b98d }));
  head.scale.set(0.42, 0.46, 0.42); head.position.y = 1.62; g.add(head);
  const cap = new THREE.Mesh(GEO.cyl, uniform ? new THREE.MeshLambertMaterial({ color: 0xb08a3e }) : bodyMat);
  cap.scale.set(0.46, 0.12, 0.46); cap.position.y = 1.82; g.add(cap);
  const armL = box(0.13, 0.55, 0.13, bodyMat, -0.34, 1.08, 0, g);
  const armR = box(0.13, 0.55, 0.13, bodyMat, 0.34, 1.08, 0, g);
  const legL = box(0.16, 0.62, 0.16, legsMat, -0.13, 0.42, 0, g);
  const legR = box(0.16, 0.62, 0.16, legsMat, 0.13, 0.42, 0, g);
  // Điểm neo tay/l chân: xoay quanh khớp — xấp xỉ bằng cách dịch hình học
  for (const part of [armL, armR]) { part.geometry = GEO.box; }
  g.add(nameSprite(name, npc ? '#ffd98a' : '#ffffff'));
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 18), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.25, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012; g.add(shadow);
  scene.add(g);
  return { group: g, armL, armR, legL, legR, body, toolObj: null, setTool(tool) {
    if (this.toolObj) { g.remove(this.toolObj); this.toolObj = null; }
    if (tool && tool !== 'none') { this.toolObj = makeTool(tool); g.add(this.toolObj); }
  } };
}
function animateAvatar(av, anim, t, moving) {
  const sw = moving ? Math.sin(t * 9) * 0.55 : 0;
  if (anim === 'sit') {
    av.legL.rotation.x = -1.5; av.legR.rotation.x = -1.5;
    av.armL.rotation.x = -0.35; av.armR.rotation.x = -0.35;
    av.group.children.forEach(() => {});
    av.body.position.y = 0.82;
  } else if (anim === 'work') {
    av.legL.rotation.x = 0; av.legR.rotation.x = 0;
    av.armR.rotation.x = Math.sin(t * 5.2) * 0.7 - 0.4;
    av.armL.rotation.x = Math.sin(t * 5.2) * 0.25;
    av.body.position.y = 1.06;
  } else {
    av.legL.rotation.x = sw; av.legR.rotation.x = -sw;
    av.armL.rotation.x = -sw * 0.8; av.armR.rotation.x = sw * 0.8;
    av.body.position.y = 1.06;
  }
}

/* ============ Kết nối Colyseus ============ */
const statusEl = document.getElementById('conn-status');
const countEl = document.getElementById('player-count');
let myName = localStorage.getItem('hall_display_name');
if (!myName) {
  myName = (prompt('Tên hiển thị của bạn trong hội trường?', '') || 'Khách').trim().slice(0, 20) || 'Khách';
  localStorage.setItem('hall_display_name', myName);
}
let room = null;
const endpoint = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host;
async function connect() {
  try {
    const client = new Colyseus.Client(endpoint);
    room = await client.joinOrCreate('hall', { name: myName });
    statusEl.textContent = '🟢 Đã kết nối — ' + myName;
    room.onMessage('candles', (msg) => {
      for (const s of SYMBOLS) if (msg.candles[s]) candleData[s] = msg.candles[s];
      feedStatus = msg.status || {};
    });
    room.onMessage('tradeError', (msg) => { tpMsg.textContent = msg.msg || 'Lỗi lệnh'; });
    room.onLeave(() => { statusEl.textContent = '🔴 Mất kết nối — tải lại trang để vào lại'; });
  } catch (e) {
    statusEl.textContent = '🔴 Không kết nối được server: ' + e.message;
    console.error(e);
  }
}

/* ============ Người chơi local ============ */
const me = {
  pos: new THREE.Vector3(0, 0, 11), rotY: Math.PI, anim: 'idle',
  sitting: null, // seat object hoặc null
  av: makeAvatar({ name: myName, color: PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)] }),
};
me.av.group.position.copy(me.pos);
const keys = {};
addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'KeyE') toggleSit(); });
addEventListener('keyup', (e) => { keys[e.code] = false; });

let camYaw = Math.PI, camPitch = 0.32;
let dragging = false, lastPX = 0, lastPY = 0;
canvas.addEventListener('pointerdown', (e) => { dragging = true; lastPX = e.clientX; lastPY = e.clientY; });
addEventListener('pointermove', (e) => {
  if (!dragging) return;
  camYaw -= (e.clientX - lastPX) * 0.0052;
  camPitch = Math.max(0.05, Math.min(1.1, camPitch + (e.clientY - lastPY) * 0.004));
  lastPX = e.clientX; lastPY = e.clientY;
});
addEventListener('pointerup', () => { dragging = false; });

// Joystick cảm ứng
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
sitBtn.addEventListener('click', toggleSit);
function nearestSeat() {
  let best = null, bd = 1.5;
  for (const s of SITTING) { const d = Math.hypot(s.x - me.pos.x, s.z - me.pos.z); if (d < bd) { bd = d; best = s; } }
  return best;
}
function toggleSit() {
  if (me.sitting) { me.sitting = null; me.anim = 'idle'; return; }
  const s = nearestSeat();
  if (s) { me.sitting = s; me.pos.set(s.x, s.y, s.z); me.rotY = s.rotY; me.anim = 'sit'; }
}

/* ============ Panel trade ============ */
const tpMsg = document.getElementById('tp-msg');
const proToggle = document.getElementById('pro-toggle');
proToggle.addEventListener('change', () => { if (room) room.send('setPro', { pro: proToggle.checked }); tpMsg.textContent = ''; });
document.getElementById('tp-buy').addEventListener('click', () => sendOrder('BUY'));
document.getElementById('tp-sell').addEventListener('click', () => sendOrder('SELL'));
document.getElementById('tp-reset').addEventListener('click', () => { if (room) room.send('resetPaper', {}); });
function sendOrder(side) {
  if (!room) return;
  if (!proToggle.checked) { tpMsg.textContent = 'Hãy bật Pro mode trước'; return; }
  room.send('placeOrder', {
    symbol: document.getElementById('tp-symbol').value,
    side, lots: parseFloat(document.getElementById('tp-lots').value) || 0.01,
  });
}

/* ============ Đồng bộ avatar remote + NPC ============ */
const remotes = new Map(); // sessionId -> {av, target}
const npcAvatars = [];
function syncRemotes() {
  if (!room) return;
  const seen = new Set();
  room.state.players.forEach((p, sessionId) => {
    if (sessionId === room.sessionId) return;
    seen.add(sessionId);
    let r = remotes.get(sessionId);
    if (!r) {
      r = { av: makeAvatar({ name: p.name, color: PLAYER_COLORS[sessionId.charCodeAt(0) % PLAYER_COLORS.length] }), tx: p.x, ty: p.y, tz: p.z, trot: p.rotY, anim: 'idle' };
      remotes.set(sessionId, r);
    }
    r.tx = p.x; r.ty = p.y; r.tz = p.z; r.trot = p.rotY; r.anim = p.anim;
  });
  for (const [id, r] of remotes) if (!seen.has(id)) { scene.remove(r.av.group); remotes.delete(id); }
  countEl.textContent = `👥 ${seen.size + 1} người trong sảnh`;
}
function syncNpcs() {
  if (!room) return;
  room.state.npcs.forEach((n, i) => {
    if (!npcAvatars[i]) npcAvatars[i] = { av: makeAvatar({ name: 'NPC', uniform: true, npc: true }), tx: n.x, ty: n.y, tz: n.z, trot: n.rotY, state: 'rest', tool: 'none' };
    const r = npcAvatars[i];
    r.tx = n.x; r.ty = n.y; r.tz = n.z; r.trot = n.rotY; r.state = n.state;
    if (r.tool !== n.tool) { r.tool = n.tool; r.av.setTool(n.tool); }
  });
}

/* ============ Cập nhật UI tài khoản / vị thế (2Hz) ============ */
const money = (v) => (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
setInterval(() => {
  if (!room) return;
  const st = room.state;
  document.getElementById('tp-price').textContent = fmtPrice(document.getElementById('tp-symbol').value,
    { XAUUSD: st.priceXAU, EURUSD: st.priceEUR, BTCUSD: st.priceBTC }[document.getElementById('tp-symbol').value]);
  const bal = document.getElementById('acc-balance'), eq = document.getElementById('acc-equity'), pn = document.getElementById('acc-pnl');
  bal.textContent = money(st.balance); eq.textContent = money(st.equity);
  const open = st.equity - st.balance;
  pn.textContent = money(open); pn.className = open >= 0 ? 'up' : 'down';
  const box = document.getElementById('positions');
  let html = '';
  const bySymbol = { XAUUSD: [], EURUSD: [], BTCUSD: [] };
  st.positions.forEach((p) => {
    bySymbol[p.symbol].push({ entry: p.entry, pnl: p.pnl, side: p.side, lots: p.lots, owner: p.owner });
    html += `<div class="pos"><span class="side-${p.side}">${p.side}</span> ${p.symbol} ${p.lots} @ ${fmtPrice(p.symbol, p.entry)}
      <span class="${p.pnl >= 0 ? 'pnl-up' : 'pnl-down'}">${money(p.pnl)}</span>
      <span style="color:#cbb894">${p.owner}</span><button data-close="${p.id}">Đóng</button></div>`;
  });
  box.innerHTML = html || '<div style="color:#cbb894;padding:4px 2px">Chưa có vị thế mở</div>';
  box.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => {
    if (!proToggle.checked) { tpMsg.textContent = 'Hãy bật Pro mode trước'; return; }
    room.send('closePosition', { id: b.getAttribute('data-close') });
  }));
  for (const s of SYMBOLS) drawChart(s, candleData[s], { XAUUSD: st.priceXAU, EURUSD: st.priceEUR, BTCUSD: st.priceBTC }[s], bySymbol[s]);
}, 500);

/* ============ Vòng lặp chính ============ */
let lastSend = 0, lastT = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  const t = now / 1000;

  // Di chuyển local
  let mx = 0, mz = 0;
  if (!me.sitting) {
    if (keys.KeyW || keys.ArrowUp) mz -= 1;
    if (keys.KeyS || keys.ArrowDown) mz += 1;
    if (keys.KeyA || keys.ArrowLeft) mx -= 1;
    if (keys.KeyD || keys.ArrowRight) mx += 1;
    mx += joyVec.x; mz += joyVec.y;
    const len = Math.hypot(mx, mz);
    if (len > 0.05) {
      const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
      const wx = (mx * cos - mz * sin), wz = (mx * sin + mz * cos);
      const speed = 5.6;
      me.pos.x += (wx / Math.max(1, len)) * speed * dt;
      me.pos.z += (wz / Math.max(1, len)) * speed * dt;
      me.pos.x = Math.max(-21.4, Math.min(21.4, me.pos.x));
      me.pos.z = Math.max(-14.4, Math.min(14.4, me.pos.z));
      me.rotY = Math.atan2(wx, wz);
      me.anim = 'run';
    } else me.anim = 'idle';
  }
  me.pos.y = floorYAt(me.pos.x, me.pos.z);
  me.av.group.position.set(me.pos.x, me.pos.y + (me.sitting ? 0.42 : 0), me.pos.z);
  me.av.group.rotation.y = me.rotY;
  animateAvatar(me.av, me.anim, t, me.anim === 'run');

  // Gửi vị trí lên server (20Hz khi thay đổi)
  if (room && now - lastSend > 50) {
    lastSend = now;
    room.send('move', { x: me.pos.x, y: me.pos.y, z: me.pos.z, rotY: me.rotY, anim: me.anim, sitId: me.sitting ? me.sitting.id : '' });
  }
  sitBtn.style.display = (!me.sitting && nearestSeat()) || me.sitting ? 'block' : 'none';
  sitBtn.textContent = me.sitting ? '🚶 Đứng dậy' : '🪑 Ngồi';

  // Camera thứ 3
  const dist = 7.6, h = 2.4;
  const cx = me.pos.x - Math.sin(camYaw) * Math.cos(camPitch) * dist;
  const cz = me.pos.z - Math.cos(camYaw) * Math.cos(camPitch) * dist;
  const cy = me.pos.y + Math.sin(camPitch) * dist + 0.6;
  camera.position.lerp(new THREE.Vector3(cx, Math.max(0.7, cy), cz), 1 - Math.exp(-8 * dt));
  camera.lookAt(me.pos.x, me.pos.y + 1.35, me.pos.z);

  // Remote + NPC nội suy
  syncRemotes(); syncNpcs();
  const k = 1 - Math.exp(-10 * dt);
  for (const r of remotes.values()) {
    r.av.group.position.lerp(new THREE.Vector3(r.tx, r.ty + (r.anim === 'sit' ? 0.42 : 0), r.tz), k);
    let dr = r.trot - r.av.group.rotation.y;
    while (dr > Math.PI) dr -= Math.PI * 2; while (dr < -Math.PI) dr += Math.PI * 2;
    r.av.group.rotation.y += dr * k;
    const moving = Math.hypot(r.tx - r.av.group.position.x, r.tz - r.av.group.position.z) > 0.05;
    animateAvatar(r.av, r.anim, t, moving);
  }
  for (const r of npcAvatars) {
    if (!r) continue;
    r.av.group.position.lerp(new THREE.Vector3(r.tx, r.ty, r.tz), k);
    let dr = r.trot - r.av.group.rotation.y;
    while (dr > Math.PI) dr -= Math.PI * 2; while (dr < -Math.PI) dr += Math.PI * 2;
    r.av.group.rotation.y += dr * k;
    const moving = Math.hypot(r.tx - r.av.group.position.x, r.tz - r.av.group.position.z) > 0.04;
    animateAvatar(r.av, r.state === 'rest' ? 'sit' : (r.state === 'work' || r.state === 'fetch' || r.state === 'store') ? 'work' : 'idle', t, moving);
    if (r.state === 'rest') r.av.group.position.y = r.ty + 0.42;
  }

  renderer.render(scene, camera);
}
requestAnimationFrame(loop);
window.__hallBooted = true;
connect();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
addEventListener('beforeunload', () => { if (room) room.leave(); });
