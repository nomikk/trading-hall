// Test tự động cho bản multiplayer M1 + auth M2:
// 1) Spawn server trên cổng riêng 2577.
// 2) Đăng nhập POST /login (test1 cho A, test2 cho B) lấy token; sai mật
//    khẩu phải bị 401; join không token phải bị từ chối.
// 3) Hai client Colyseus (A, B) mang token cùng vào phòng "hall".
// 3) A di chuyển -> khẳng định B nhận được state của A với tọa độ mới.
// 4) Khẳng định nhận được nến M15 cho cả 3 mã XAUUSD/EURUSD/BTCUSD.
// 5) Khẳng định state có đúng 3 NPC.
// 6) Khẳng định quy ước PnL vàng: BUY 0.01 lot, giá +$1 -> PnL đúng +$1.
// 7) Pro A đặt lệnh paper -> khẳng định vị thế xuất hiện trong state của B.
// Chạy: npm run test:mp

const { spawn } = require('child_process');
const path = require('path');
const { Client } = require('colyseus.js');
const { pnlOf } = require('../server/hallRoom');

const PORT = 2577;
const ENDPOINT = `ws://localhost:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failures = 0;
function check(label, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
}

async function waitFor(fn, timeoutMs, label) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    let v = null;
    try { v = fn(); } catch { /* state chưa đồng bộ xong, thử lại */ }
    if (v) return v;
    await sleep(300);
  }
  throw new Error('Timeout chờ: ' + label);
}

async function main() {
  // 6) PnL vàng — kiểm tra thuần hàm trước
  const pnl1 = pnlOf({ symbol: 'XAUUSD', side: 'BUY', lots: 0.01, entry: 3600 }, 3601);
  check('PnL vàng: BUY 0.01 lot, giá +$1 -> +$1', Math.abs(pnl1 - 1) < 1e-9, `pnl=${pnl1}`);
  const pnl2 = pnlOf({ symbol: 'XAUUSD', side: 'SELL', lots: 0.10, entry: 3600 }, 3595);
  check('PnL vàng: SELL 0.10 lot, giá -$5 -> +$50', Math.abs(pnl2 - 50) < 1e-9, `pnl=${pnl2}`);

  const server = spawn('node', [path.join(__dirname, '..', 'server', 'index.js')], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stderr.on('data', (d) => process.stderr.write('[server-err] ' + d));
  try {
    await waitFor(() => true, 1, 'noop').catch(() => {});
    // chờ /health
    await (async () => {
      const start = Date.now();
      for (;;) {
        try { const r = await fetch(`http://localhost:${PORT}/health`); if (r.ok) return; } catch {}
        if (Date.now() - start > 15000) throw new Error('Server không lên sau 15s');
        await sleep(300);
      }
    })();
    check('Server boot + /health OK', true);

    // --- Auth: đăng nhập lấy token; sai mật khẩu -> 401 ---
    const login = async (username, password) => {
      const r = await fetch(`http://localhost:${PORT}/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      return { status: r.status, body: await r.json().catch(() => ({})) };
    };
    const loginA = await login('test1', 'test1');
    const loginB = await login('test2', 'test2');
    check('POST /login test1/test2 -> 200 + token', loginA.status === 200 && !!loginA.body.token
      && loginB.status === 200 && !!loginB.body.token,
      `A: role=${loginA.body.role}, name=${loginA.body.displayName}`);
    const loginBad = await login('test1', 'sai-mat-khau');
    check('POST /login sai mật khẩu -> 401', loginBad.status === 401, `status=${loginBad.status}`);

    const clientA = new Client(ENDPOINT);
    const clientB = new Client(ENDPOINT);

    // Join không token phải bị server từ chối (onAuth)
    let noTokenRejected = false;
    try {
      const clientC = new Client(ENDPOINT);
      const roomC = await clientC.joinOrCreate('hall', {});
      await roomC.leave();
    } catch { noTokenRejected = true; }
    check('Join không token bị từ chối', noTokenRejected);

    const roomA = await clientA.joinOrCreate('hall', { token: loginA.body.token });
    const roomB = await clientB.joinOrCreate('hall', { token: loginB.body.token });
    check('2 client vào được phòng hall', !!roomA && !!roomB);

    // B phải thấy A trong state — tên lấy từ tài khoản (test1), không phải tên tự khai
    const seenByB = await waitFor(() => {
      let found = null;
      roomB.state.players.forEach((p, id) => { if (p.name === 'test1') found = { id, p }; });
      return found;
    }, 10000, 'B thấy A');
    check('B nhận được player state của A', !!seenByB, seenByB ? `role=${seenByB.p.role}` : '');

    // A di chuyển -> B thấy tọa độ mới
    roomA.send('move', { x: 3.25, y: 0, z: -2.5, rotY: 1.1, anim: 'run', sitId: '' });
    const moved = await waitFor(() => {
      let p = null;
      roomB.state.players.forEach((pl) => { if (pl.name === 'test1') p = pl; });
      return p && Math.abs(p.x - 3.25) < 0.01 && Math.abs(p.z + 2.5) < 0.01 ? p : null;
    }, 10000, 'B thấy A di chuyển');
    check('B thấy A ở tọa độ mới (3.25, -2.5)', !!moved, moved ? `anim=${moved.anim}` : '');

    // NPC
    check('State có đúng 3 NPC', roomB.state.npcs.length === 3, `npcs=${roomB.state.npcs.length}`);

    // NPC phải thực sự di chuyển/đổi trạng thái theo thời gian (máy trạng thái chạy phía server)
    const npcSnap = [];
    roomB.state.npcs.forEach((n) => npcSnap.push({ x: n.x, z: n.z, state: n.state }));
    const npcMoved = await waitFor(() => {
      let moved = null;
      roomB.state.npcs.forEach((n, i) => {
        if (Math.hypot(n.x - npcSnap[i].x, n.z - npcSnap[i].z) > 0.3 || n.state !== npcSnap[i].state) moved = { i, state: n.state, tool: n.tool };
      });
      return moved;
    }, 30000, 'NPC di chuyển');
    check('NPC di chuyển/đổi trạng thái phía server', !!npcMoved, npcMoved ? `npc#${npcMoved.i} state=${npcMoved.state}, tool=${npcMoved.tool}` : '');

    // Nến 3 mã (feed nạp lúc phòng tạo; chờ tối đa 60s)
    let candleMsg = null;
    roomB.onMessage('candles', (msg) => { candleMsg = msg; });
    roomA.onMessage('candles', (msg) => { if (!candleMsg) candleMsg = msg; });
    const got = await waitFor(() => {
      if (!candleMsg) return null;
      const ok = ['XAUUSD', 'EURUSD', 'BTCUSD'].every((s) => (candleMsg.candles[s] || []).length >= 50);
      return ok ? candleMsg : null;
    }, 60000, 'nến 3 mã >= 50 nến');
    for (const s of ['XAUUSD', 'EURUSD', 'BTCUSD']) {
      const n = (got.candles[s] || []).length;
      check(`Nến ${s}: >= 50 nến M15`, n >= 50, `số nến=${n}, nguồn=${got.status[s]}`);
    }

    // Pro đặt lệnh -> B thấy vị thế
    roomA.send('setPro', { pro: true });
    await sleep(400);
    roomA.send('placeOrder', { symbol: 'XAUUSD', side: 'BUY', lots: 0.10 });
    const posSeen = await waitFor(() => {
      let found = null;
      roomB.state.positions.forEach((p) => { if (p.symbol === 'XAUUSD' && p.owner === 'test1') found = p; });
      return found;
    }, 10000, 'B thấy vị thế của A');
    check('B thấy vị thế paper của A trong state dùng chung', !!posSeen,
      posSeen ? `entry=${posSeen.entry.toFixed(2)}, lots=${posSeen.lots}` : '');

    await roomA.leave(); await roomB.leave();
  } catch (e) {
    check('Test hoàn thành không lỗi', false, e.message);
  } finally {
    server.kill('SIGTERM');
  }
  console.log(failures === 0 ? '\nALL TESTS PASSED' : `\n${failures} TEST(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
