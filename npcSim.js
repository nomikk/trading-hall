// Mô phỏng 3 NPC nhân viên chạy phía server — mọi client thấy cùng một NPC.
// Máy trạng thái: rest (ngồi ghế cafe 9-20s) -> toCloset (tay không) -> fetch (lấy dụng cụ)
// -> work (đi từng điểm, dừng làm) -> toClosetReturn -> store (cất dụng cụ) -> toRest -> rest...
// Luật cứng:
// - Mỗi route = tập con ngẫu nhiên 1..toàn bộ mục tiêu của loại đó, thứ tự ngẫu nhiên.
// - Route vừa được chọn bị cấm trong 2 lượt chọn tiếp theo trên toàn sảnh (recentPicks).
// - Hai NPC không bao giờ chạy cùng 1 route đồng thời (routesInUse).
// - NPC không bao giờ làm 2 việc liền nhau: sau mỗi route bắt buộc về nghỉ.
// - Mục tiêu của route = TOÀN BỘ vật thể loại đó trong sảnh (từ layout.js).

const { CLOSET, STOOLS, WINDOW_SPOTS, PLANT_SPOTS, TABLE_SPOTS, DINING_SPOTS, CHAIR_SPOTS, STOOL_SPOTS, FLOOR_ZONES, floorYAt } = require('./layout');

// Các điểm đến đều là điểm đứng làm việc nguyên xi của bản Single (đã kèm
// yaw quay mặt vào vật). Quy ước yaw: mặt trước model là -z (khớp client).
const ROUTES = [
  { id: 'mop', tool: 'mop', targets: () => FLOOR_ZONES.map((z) => ({ x: z.x, z: z.z })), workSec: [4, 7] },
  { id: 'chairs', tool: 'cloth', targets: () => [...CHAIR_SPOTS, ...STOOL_SPOTS], workSec: [2, 4] },
  { id: 'windows', tool: 'squeegee', targets: () => WINDOW_SPOTS, workSec: [3, 6] },
  { id: 'plants', tool: 'watering', targets: () => PLANT_SPOTS, workSec: [3, 5] },
  { id: 'tables', tool: 'cloth', targets: () => [...TABLE_SPOTS, ...DINING_SPOTS], workSec: [2, 4] },
];

const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));

function shuffled(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

class NpcScheduler {
  constructor() {
    this.recentPicks = []; // 2 route id gần nhất trên toàn sảnh
    this.routesInUse = new Set();
  }
  pick() {
    let candidates = ROUTES.filter((r) => !this.recentPicks.includes(r.id) && !this.routesInUse.has(r.id));
    if (!candidates.length) candidates = ROUTES.filter((r) => !this.routesInUse.has(r.id)); // nới luật để không kẹt
    if (!candidates.length) return null;
    const route = candidates[Math.floor(Math.random() * candidates.length)];
    this.recentPicks.push(route.id);
    while (this.recentPicks.length > 2) this.recentPicks.shift();
    this.routesInUse.add(route.id);
    const all = route.targets();
    const n = randInt(1, all.length);
    return { route, points: shuffled(all).slice(0, n) };
  }
  release(routeId) { this.routesInUse.delete(routeId); }
}

class Npc {
  constructor(idx, scheduler, seatClaims) {
    this.name = 'NPC';
    this.scheduler = scheduler;
    this.seatClaims = seatClaims;
    this.speed = 1.55;
    this.x = -14 + idx * 2; this.z = 0.5; this.y = 0; this.rotY = 0;
    this.tool = 'none';
    this.state = 'toRest';
    this.timer = 0;
    this.queue = [];       // danh sách điểm đến hiện tại
    this.afterQueue = null; // hàm gọi khi đi hết queue
    this.route = null;
    this.seat = null;
    this.workTimer = 0;
    this.stagger = idx * 6; // NPC đứng dậy so le nhau lúc mở sảnh
  }

  claimSeat() {
    const free = STOOLS.filter((s) => !this.seatClaims.has(s.id));
    if (!free.length) return null;
    const seat = free[Math.floor(Math.random() * free.length)];
    this.seatClaims.add(seat.id);
    return seat;
  }
  releaseSeat() {
    if (this.seat) { this.seatClaims.delete(this.seat.id); this.seat = null; }
  }

  goTo(points, after) {
    this.queue = points.slice();
    this.afterQueue = after || null;
  }

  startRest() {
    const seat = this.claimSeat();
    if (!seat) { this.state = 'idleWait'; this.timer = 3; return; }
    this.seat = seat;
    this.state = 'toRest';
    this.goTo([{ x: seat.x, z: seat.z }], () => {
      this.state = 'rest';
      this.rotY = seat.rotY;
      this.timer = Math.max(4, rand(9, 20) - this.stagger);
      this.stagger = 0;
    });
  }

  startRoute() {
    const picked = this.scheduler.pick();
    if (!picked) { this.state = 'idleWait'; this.timer = 4; return; }
    this.releaseSeat();
    this.route = picked;
    this.state = 'toCloset';
    this.goTo([{ x: CLOSET.x, z: CLOSET.z, yaw: Math.PI / 2 }], () => {
      this.state = 'fetch';
      this.timer = rand(1.2, 2.2);
    });
  }

  beginWork() {
    this.tool = this.route.route.tool;
    this.state = 'toWork';
    const pts = this.route.points;
    this.goTo(pts, () => {
      // hết điểm -> quay về kho cất dụng cụ
      this.state = 'toClosetReturn';
      this.goTo([{ x: CLOSET.x, z: CLOSET.z, yaw: Math.PI / 2 }], () => {
        this.state = 'store';
        this.timer = rand(1, 1.8);
      });
    });
    this.workAtEachPoint = true;
  }

  finishStore() {
    this.tool = 'none';
    if (this.route) { this.scheduler.release(this.route.route.id); this.route = null; }
    this.startRest(); // bắt buộc nghỉ giữa 2 route
  }

  step(dt) {
    switch (this.state) {
      case 'rest':
        this.timer -= dt;
        if (this.timer <= 0) this.startRoute();
        return;
      case 'idleWait':
        this.timer -= dt;
        if (this.timer <= 0) { if (this.seat) this.startRoute(); else this.startRest(); }
        return;
      case 'fetch':
        this.timer -= dt;
        if (this.timer <= 0) this.beginWork();
        return;
      case 'store':
        this.timer -= dt;
        if (this.timer <= 0) this.finishStore();
        return;
      case 'work':
        this.workTimer -= dt;
        if (this.workTimer <= 0) this.state = 'toWork';
        return;
    }
    // Các trạng thái di chuyển: đi theo queue
    if (this.state === 'toWork' && this.workAtEachPoint && this._justArrived) {
      this._justArrived = false;
      if (this.queue.length) {
        this.state = 'work';
        const [a, b] = this.route.route.workSec;
        this.workTimer = rand(a, b);
        return;
      }
    }
    const target = this.queue[0];
    if (!target) {
      const cb = this.afterQueue; this.afterQueue = null;
      if (cb) cb();
      return;
    }
    const dx = target.x - this.x;
    const dz = target.z - this.z;
    const dist = Math.hypot(dx, dz);
    const stepLen = this.speed * dt;
    if (dist <= Math.max(0.08, stepLen)) {
      this.x = target.x; this.z = target.z;
      if (typeof target.yaw === 'number') this.rotY = target.yaw; // quay mặt vào vật/kho khi tới nơi
      this.queue.shift();
      this._justArrived = true;
      if (!this.queue.length) {
        const cb = this.afterQueue; this.afterQueue = null;
        if (cb) cb();
      }
    } else {
      this.x += (dx / dist) * stepLen;
      this.z += (dz / dist) * stepLen;
      this.rotY = Math.atan2(-dx, -dz); // quy ước bản Single: mặt trước model là -z
    }
    this.y = floorYAt(this.x, this.z);
  }

  get animState() {
    if (this.state === 'rest') return 'sit';
    if (this.state === 'work' || this.state === 'fetch' || this.state === 'store') return 'work';
    return 'walk';
  }
}

function createNpcs() {
  const scheduler = new NpcScheduler();
  const seatClaims = new Set();
  const npcs = [0, 1, 2].map((i) => {
    const n = new Npc(i, scheduler, seatClaims);
    n.startRest();
    return n;
  });
  return { npcs, scheduler };
}

module.exports = { createNpcs, ROUTES };
