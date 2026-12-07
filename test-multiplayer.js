// Test tự động cho bản multiplayer M1 + auth M2 + các sửa đổi theo Diego:
// 1) Spawn server trên cổng riêng 2577 với TRADING_ENABLED=1.
// 2) Đăng nhập POST /login (test1 cho A, test2 cho B) lấy token; sai mật
//    khẩu phải bị 401; join không token phải bị từ chối.
// 3) Hai client Colyseus (A, B) mang token cùng vào phòng "hall".
// 4) Chống trùng: đăng nhập lại test1 và join thêm -> phải bị từ chối.
// 5) A di chuyển -> khẳng định B nhận được state của A với tọa độ mới.
// 6) Khẳng định nhận được nến M15 cho cả 3 mã XAUUSD/EURUSD/BTCUSD.
// 7) Khẳng định state có đúng 3 NPC và NPC di chuyển phía server.
// 8) Khẳng định quy ước PnL vàng: BUY 0.01 lot, giá +$1 -> PnL đúng +$1.
// 9) Pro A đặt lệnh paper -> khẳng định vị thế xuất hiện trong state của B.
// 10) Chat: A gửi -> B nhận đúng tên/role; client join sau nhận chatHistory.
// 11) Server thứ hai KHÔNG bật TRADING_ENABLED: state.tradingEnabled=false,
//     đặt lệnh bị từ chối ("Giao dịch đang tạm tắt") và không tạo vị thế.
// 12) Vào nhanh: quick-login test3 -> 200; quick-login admin -> 403;
//     quick-login acc đang online -> 409; /accounts-status phản ánh online.
// 13) Feedback: POST kèm token lưu được; GET bằng token member -> 403;
//     GET bằng token admin đọc thấy (chỉ chạy khi có env HALL_ADMIN_PASSWORD).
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
    env: { ...process.env, PORT: String(PORT), TRADING_ENABLED: '1' },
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

    // --- Vào nhanh (Việc 5): chỉ test1..test5, admin bị 403 ---
    const quickLogin = async (username) => {
      const r = await fetch(`http://localhost:${PORT}/quick-login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
      });
      return { status: r.status, body: await r.json().catch(() => ({})) };
    };
    const getStatus = async () => {
      const r = await fetch(`http://localhost:${PORT}/accounts-status`);
      return r.json().catch(() => []);
    };
    const quickAdmin = await quickLogin('admin');
    check('POST /quick-login admin -> 403', quickAdmin.status === 403, `status=${quickAdmin.status}`);
    const quick3 = await quickLogin('test3');
    check('POST /quick-login test3 -> 200 + token', quick3.status === 200 && !!quick3.body.token
      && quick3.body.displayName === 'test3', `status=${quick3.status}`);
    const stBefore = await getStatus();
    check('/accounts-status: 5 acc test, chưa ai online',
      Array.isArray(stBefore) && stBefore.length === 5 && stBefore.every((s) => s.online === false),
      JSON.stringify(stBefore));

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

    // /accounts-status phải phản ánh test1/test2 đang online, test3 chưa;
    // quick-login vào acc đang online -> 409.
    const stIn = await getStatus();
    const onMap = Object.fromEntries((stIn || []).map((s) => [s.username, s.online]));
    check('/accounts-status phản ánh đúng ai đang online',
      onMap.test1 === true && onMap.test2 === true && onMap.test3 === false, JSON.stringify(onMap));
    const quickDup = await quickLogin('test1');
    check('POST /quick-login acc đang online -> 409', quickDup.status === 409, `status=${quickDup.status}`);

    // A di chuyển -> B thấy tọa độ mới
    roomA.send('move', { x: 3.25, y: 0, z: -2.5, rotY: 1.1, anim: 'run', sitId: '' });
    const moved = await waitFor(() => {
      let p = null;
      roomB.state.players.forEach((pl) => { if (pl.name === 'test1') p = pl; });
      return p && Math.abs(p.x - 3.25) < 0.01 && Math.abs(p.z + 2.5) < 0.01 ? p : null;
    }, 10000, 'B thấy A di chuyển');
    check('B thấy A ở tọa độ mới (3.25, -2.5)', !!moved, moved ? `anim=${moved.anim}` : '');

    // Chống trùng tài khoản: test1 đang online (roomA) -> login lại + join
    // thêm một phiên nữa phải bị server từ chối.
    const loginDup = await login('test1', 'test1');
    let dupRejected = false, dupMsg = '';
    try {
      const clientDup = new Client(ENDPOINT);
      const roomDup = await clientDup.joinOrCreate('hall', { token: loginDup.body.token });
      await roomDup.leave();
    } catch (e) { dupRejected = true; dupMsg = e.message || ''; }
    check('Join trùng tài khoản đang online bị từ chối', dupRejected, dupMsg);

    // Chat: A gửi -> B nhận được kèm đúng tên/role lấy từ tài khoản
    let chatAtB = null;
    roomB.onMessage('chat', (m) => { chatAtB = m; });
    roomA.send('chat', { text: 'Xin chào cả sảnh!' });
    const gotChat = await waitFor(() => chatAtB, 8000, 'B nhận chat của A').catch(() => null);
    check('B nhận chat của A đúng tên/role', !!gotChat && gotChat.name === 'test1' && gotChat.role === 'member'
      && gotChat.text === 'Xin chào cả sảnh!',
      gotChat ? `from=${gotChat.name}/${gotChat.role}` : 'không nhận được');

    // Client join sau (test3) phải nhận được chatHistory chứa tin vừa gửi
    const loginD = await login('test3', 'test3');
    const clientD = new Client(ENDPOINT);
    const roomD = await clientD.joinOrCreate('hall', { token: loginD.body.token });
    let history = null;
    roomD.onMessage('chatHistory', (m) => { history = m; });
    const gotHist = await waitFor(() => history, 8000, 'D nhận chatHistory').catch(() => null);
    const histHas = gotHist && (gotHist.messages || []).some((m) => m.text === 'Xin chào cả sảnh!' && m.name === 'test1');
    check('Client join sau nhận chatHistory có tin cũ', !!histHas,
      gotHist ? `số tin=${(gotHist.messages || []).length}` : 'không nhận được');
    await roomD.leave();
    await sleep(300);
    const stAfterD = await getStatus();
    const onAfterD = Object.fromEntries((stAfterD || []).map((s) => [s.username, s.online]));
    check('/accounts-status: test3 rời phòng -> offline lại', onAfterD.test3 === false, JSON.stringify(onAfterD));

    // --- Feedback (Việc 6): POST kèm token member lưu được; GET member 403;
    // GET admin đọc thấy (cần env HALL_ADMIN_PASSWORD, không ghi pass vào code) ---
    const FB_TEXT = 'Test góp ý tự động ' + Date.now();
    const postFb = await fetch(`http://localhost:${PORT}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Auth-Token': loginA.body.token },
      body: JSON.stringify({ text: FB_TEXT }),
    });
    const fbBody = await postFb.json().catch(() => ({}));
    check('POST /feedback kèm token -> 200 + id', postFb.status === 200 && fbBody.ok === true && !!fbBody.id,
      `status=${postFb.status}, id=${fbBody.id}`);
    const getFbMember = await fetch(`http://localhost:${PORT}/feedback`, {
      headers: { 'X-Auth-Token': loginB.body.token },
    });
    check('GET /feedback bằng token member -> 403', getFbMember.status === 403, `status=${getFbMember.status}`);
    const ADMIN_PW = process.env.HALL_ADMIN_PASSWORD;
    if (ADMIN_PW) {
      const loginAdmin = await login('admin', ADMIN_PW);
      const getFbAdmin = await fetch(`http://localhost:${PORT}/feedback`, {
        headers: { 'X-Auth-Token': loginAdmin.body.token },
      });
      const fbList = await getFbAdmin.json().catch(() => []);
      const fbFound = Array.isArray(fbList) && fbList.some((f) => f.text === FB_TEXT && f.username === 'test1' && f.displayName === 'test1');
      check('GET /feedback bằng token admin đọc thấy góp ý vừa gửi',
        getFbAdmin.status === 200 && fbFound, `status=${getFbAdmin.status}, tổng=${Array.isArray(fbList) ? fbList.length : '?'}`);
    } else {
      console.log('SKIP  GET /feedback bằng token admin (thiếu env HALL_ADMIN_PASSWORD)');
    }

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
    check('Server 1 (env TRADING_ENABLED=1): state.tradingEnabled = true',
      roomB.state.tradingEnabled === true, `tradingEnabled=${roomB.state.tradingEnabled}`);

    // --- NPC Mây: phiên trò chuyện 1-1 ở quầy cafe (npcMay.js) ---
    const npcA = { opened: null, replies: [], errors: [] };
    roomA.onMessage('npc:opened', (m) => { npcA.opened = m; });
    roomA.onMessage('npc:reply', (m) => { npcA.replies.push(m); });
    roomA.onMessage('npc:error', (m) => { npcA.errors.push(m); });
    const npcB = { opened: null, errors: [] };
    roomB.onMessage('npc:opened', (m) => { npcB.opened = m; });
    roomB.onMessage('npc:error', (m) => { npcB.errors.push(m); });

    // Chưa mở phiên mà gửi tin -> bị từ chối (no-session)
    roomA.send('npc:say', { text: 'Chào em' });
    const errNoSession = await waitFor(() => npcA.errors.find((e) => e.code === 'no-session'), 8000, 'npc:error no-session').catch(() => null);
    check('Mây: gửi tin khi chưa mở phiên bị từ chối', !!errNoSession, errNoSession ? errNoSession.msg : '');

    // A đang ở giữa sảnh (xa quầy) mở phiên -> bị từ chối vì xa (far)
    roomA.send('move', { x: 0, y: 0, z: 8, rotY: 0, anim: 'idle', sitId: '' });
    await sleep(400);
    roomA.send('npc:open', {});
    const errFar = await waitFor(() => npcA.errors.find((e) => e.code === 'far'), 8000, 'npc:error far').catch(() => null);
    check('Mây: mở phiên từ xa quầy bị từ chối', !!errFar, errFar ? errFar.msg : '');

    // A tới trước quầy -> mở phiên thành công, có câu chào
    roomA.send('move', { x: -17.0, y: 0, z: 10.4, rotY: -1.2, anim: 'idle', sitId: '' });
    await sleep(500);
    roomA.send('npc:open', {});
    const opened = await waitFor(() => npcA.opened, 8000, 'A mở phiên với Mây').catch(() => null);
    check('Mây: mở phiên thành công + câu chào', !!opened && typeof opened.greeting === 'string' && opened.greeting.length > 10,
      opened ? opened.greeting : 'không mở được');

    // B tới quầy mở phiên trong lúc Mây bận với A -> bị khóa (busy)
    roomB.send('move', { x: -16.8, y: 0, z: 9.0, rotY: -1.4, anim: 'idle', sitId: '' });
    await sleep(500);
    roomB.send('npc:open', {});
    const errBusy = await waitFor(() => npcB.errors.find((e) => e.code === 'busy'), 8000, 'npc:error busy').catch(() => null);
    check('Mây: người thứ hai bị khóa khi Mây đang bận', !!errBusy && !npcB.opened, errBusy ? errBusy.msg : '');

    // A gọi món trong menu -> Mây xác nhận đúng món (và ghi nhớ món quen)
    roomA.send('npc:say', { text: 'Cho anh một bạc xỉu ít đường' });
    const repOrder = await waitFor(() => npcA.replies.find((r) => /bạc xỉu/i.test(r.text || '')), 8000, 'Mây xác nhận món').catch(() => null);
    check('Mây: gọi bạc xỉu -> xác nhận đúng món', !!repOrder, repOrder ? repOrder.text : '');

    // A hỏi giá vàng -> câu né đúng LIMITS ("không rành" + chỉ màn hình/pro)
    roomA.send('npc:say', { text: 'Giá vàng hôm nay bao nhiêu em?' });
    const repPrice = await waitFor(() => npcA.replies.find((r) => /không rành/.test(r.text || '')), 8000, 'Mây né câu hỏi giá').catch(() => null);
    check('Mây: hỏi giá vàng -> né đúng mẫu LIMITS', !!repPrice && /màn hình|pro/.test(repPrice.text), repPrice ? repPrice.text : '');

    // HỒI QUY (Diego test live 07/12/2026): order 2 món trong 1 tin nhắn ->
    // phải xác nhận ĐỦ cả hai món (bản cũ nuốt mất latte đá)
    roomA.send('npc:say', { text: 'Cho anh 1 bánh mỳ que với 1 latte đá' });
    const repMulti = await waitFor(() => npcA.replies.find((r) => /bánh mì que/i.test(r.text || '') && /latte/i.test(r.text || '')), 8000, 'Mây xác nhận đủ 2 món').catch(() => null);
    check('Mây (hồi quy): order 2 món 1 tin -> xác nhận đủ bánh mì que + latte đá', !!repMulti, repMulti ? repMulti.text : '');

    // HỒI QUY: hỏi sảnh đông -> trả lời bằng DỮ KIỆN SỐNG (lúc này A+B = 2
    // người chơi, người còn lại là test2), không lạc đề chuyện cây cối
    roomA.send('npc:say', { text: 'Nay sảnh đông người tới chơi không' });
    const repCrowd = await waitFor(() => npcA.replies.find((r) => /2 người chơi/.test(r.text || '') && /test2/.test(r.text || '')), 8000, 'Mây trả lời số người trong sảnh').catch(() => null);
    check('Mây (hồi quy): hỏi sảnh đông -> nêu đúng số người sống + tên người còn lại', !!repCrowd, repCrowd ? repCrowd.text : '');

    // HỒI QUY: "Nay lỗ quá" -> thuộc nhóm câu an ủi đã duyệt trong hồ sơ
    roomA.send('npc:say', { text: 'Nay lỗ quá' });
    const repLoss = await waitFor(() => npcA.replies.find((r) => /nghỉ tí đi anh|dừng sớm một chút/.test(r.text || '')), 8000, 'Mây an ủi khách lỗ').catch(() => null);
    check('Mây (hồi quy): "Nay lỗ quá" -> câu an ủi đã duyệt', !!repLoss, repLoss ? repLoss.text : '');

    // HỒI QUY: câu ngoài vùng phủ -> fallback giữ nhịp trung thực (thừa nhận
    // chưa rõ ý + gợi ý việc cô làm được), KHÔNG bắn chuyện phiếm lạc đề
    roomA.send('npc:say', { text: 'Em có biết bơi không?' });
    const repOff = await waitFor(() => npcA.replies.find((r) => /chưa (rõ|hiểu) ý/.test(r.text || '')), 8000, 'Mây fallback trung thực').catch(() => null);
    check('Mây (hồi quy): câu ngoài vùng phủ -> fallback trung thực, không lạc đề cây cối',
      !!repOff && !/cây/.test(repOff.text), repOff ? repOff.text : '');

    // A gửi tin vô nghĩa -> Mây nhắc khéo bằng câu đùa admin (lần đầu)
    roomA.send('npc:say', { text: 'zzzzzzzzzz' });
    const repSpam = await waitFor(() => npcA.replies.find((r) => /admin/.test(r.text || '')), 8000, 'Mây nhắc spam').catch(() => null);
    check('Mây: tin vô nghĩa -> nhắc khéo (câu đùa admin tốn tiền)', !!repSpam, repSpam ? repSpam.text : '');

    // A đóng bảng (tạm rời 60s): B vẫn bị khóa; A quay lại -> resume phiên cũ
    roomA.send('npc:away', {});
    await sleep(400);
    npcB.errors.length = 0;
    roomB.send('npc:open', {});
    const errBusy2 = await waitFor(() => npcB.errors.find((e) => e.code === 'busy'), 8000, 'npc:error busy khi A tạm rời').catch(() => null);
    check('Mây: A tạm rời — B vẫn bị khóa', !!errBusy2, errBusy2 ? errBusy2.msg : '');
    npcA.opened = null;
    roomA.send('npc:open', {});
    const resumed = await waitFor(() => npcA.opened, 8000, 'A resume phiên với Mây').catch(() => null);
    check('Mây: A quay lại trong 60s -> resume đúng phiên cũ', !!resumed && resumed.resumed === true && (resumed.history || []).length >= 3,
      resumed ? `history=${(resumed.history || []).length} tin` : 'không resume được');

    // A rời phòng -> phiên tự đóng, B mở phiên được
    await roomA.leave();
    await sleep(600);
    roomB.send('npc:open', {});
    const openedB = await waitFor(() => npcB.opened, 8000, 'B mở phiên sau khi A rời phòng').catch(() => null);
    check('Mây: A rời phòng -> B mở phiên được', !!openedB && typeof openedB.greeting === 'string' && openedB.greeting.length > 10,
      openedB ? openedB.greeting : 'không mở được');
    if (openedB) { roomB.send('npc:end', {}); await sleep(300); }

    await roomB.leave();

    // --- Server 2: KHÔNG bật TRADING_ENABLED -> giao dịch tạm tắt ---
    const PORT2 = 2578;
    const env2 = { ...process.env, PORT: String(PORT2) };
    delete env2.TRADING_ENABLED;
    const server2 = spawn('node', [path.join(__dirname, '..', 'server', 'index.js')], {
      env: env2, stdio: ['ignore', 'pipe', 'pipe'],
    });
    server2.stderr.on('data', (d) => process.stderr.write('[server2-err] ' + d));
    try {
      const start2 = Date.now();
      for (;;) {
        try { const r = await fetch(`http://localhost:${PORT2}/health`); if (r.ok) break; } catch {}
        if (Date.now() - start2 > 15000) throw new Error('Server 2 không lên sau 15s');
        await sleep(300);
      }
      const loginE = await (async () => {
        const r = await fetch(`http://localhost:${PORT2}/login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: 'test4', password: 'test4' }),
        });
        return { status: r.status, body: await r.json().catch(() => ({})) };
      })();
      const clientE = new Client(`ws://localhost:${PORT2}`);
      const roomE = await clientE.joinOrCreate('hall', { token: loginE.body.token });
      // Schema bỏ qua boolean=false khi đồng bộ -> client nhận undefined;
      // "khác true" nghĩa là đang tắt (đúng mặc định của server).
      check('Server 2 (không env): tradingEnabled khác true (đang tắt)',
        roomE.state.tradingEnabled !== true, `tradingEnabled=${roomE.state.tradingEnabled}`);
      let tradeErr = null;
      roomE.onMessage('tradeError', (m) => { tradeErr = m; });
      roomE.send('setPro', { pro: true });
      await sleep(400);
      roomE.send('placeOrder', { symbol: 'XAUUSD', side: 'BUY', lots: 0.10 });
      await sleep(1500);
      check('Giao dịch tắt: đặt lệnh KHÔNG tạo vị thế', roomE.state.positions.length === 0,
        `positions=${roomE.state.positions.length}`);
      check('Giao dịch tắt: nhận tradeError "Giao dịch đang tạm tắt"',
        !!tradeErr && tradeErr.msg === 'Giao dịch đang tạm tắt', tradeErr ? `msg=${tradeErr.msg}` : 'không có tradeError');
      await roomE.leave();
    } finally {
      server2.kill('SIGTERM');
    }

    // --- Server 3: NPC_BRAIN=claude -> Mây chuyển MỌI lượt về "Muse" ---
    // Engine kịch bản KHÔNG được tự trả lời nội dung: lượt của khách (kể cả
    // câu chào mở phiên) phải thành phong bì trong GET /npc/inbox (admin),
    // và POST /npc/reply đưa đúng text vào phiên như tin của Mây. Endpoint
    // /npc/*: chưa đăng nhập -> 401, member -> 403. Các ca cần token admin
    // chỉ chạy khi có env HALL_ADMIN_PASSWORD (giống ca feedback admin).
    const PORT3 = 2579;
    const BASE3 = `http://localhost:${PORT3}`;
    const server3 = spawn('node', [path.join(__dirname, '..', 'server', 'index.js')], {
      env: { ...process.env, PORT: String(PORT3), NPC_BRAIN: 'claude' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    server3.stderr.on('data', (d) => process.stderr.write('[server3-err] ' + d));
    try {
      const start3 = Date.now();
      for (;;) {
        try { const r = await fetch(`${BASE3}/health`); if (r.ok) break; } catch {}
        if (Date.now() - start3 > 15000) throw new Error('Server 3 không lên sau 15s');
        await sleep(300);
      }
      const login3 = async (username, password) => {
        const r = await fetch(`${BASE3}/login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });
        return { status: r.status, body: await r.json().catch(() => ({})) };
      };
      const inboxNoAuth = await fetch(`${BASE3}/npc/inbox`);
      check('Brain: GET /npc/inbox không token -> 401', inboxNoAuth.status === 401, `status=${inboxNoAuth.status}`);
      const loginM3 = await login3('test4', 'test4');
      const inboxMember = await fetch(`${BASE3}/npc/inbox`, {
        headers: { 'X-Auth-Token': loginM3.body.token },
      });
      check('Brain: GET /npc/inbox bằng token member -> 403', inboxMember.status === 403, `status=${inboxMember.status}`);
      const replyMember = await fetch(`${BASE3}/npc/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Auth-Token': loginM3.body.token },
        body: JSON.stringify({ sessionId: 'bat-ky', text: 'xin chào' }),
      });
      check('Brain: POST /npc/reply bằng token member -> 403', replyMember.status === 403, `status=${replyMember.status}`);

      if (ADMIN_PW) {
        const loginAdmin3 = await login3('admin', ADMIN_PW);
        const adminH3 = { 'Content-Type': 'application/json', 'X-Auth-Token': loginAdmin3.body.token };
        const getInbox = async () => {
          const r = await fetch(`${BASE3}/npc/inbox`, { headers: adminH3 });
          return { status: r.status, body: await r.json().catch(() => ({})) };
        };
        const postReply = async (sessionId, text) => {
          const r = await fetch(`${BASE3}/npc/reply`, {
            method: 'POST', headers: adminH3, body: JSON.stringify({ sessionId, text }),
          });
          return { status: r.status, body: await r.json().catch(() => ({})) };
        };

        const loginP3 = await login3('test5', 'test5');
        const clientP = new Client(`ws://localhost:${PORT3}`);
        const roomP = await clientP.joinOrCreate('hall', { token: loginP3.body.token });
        const mayP = { opened: null, replies: [] };
        roomP.onMessage('npc:opened', (m) => { mayP.opened = m; });
        roomP.onMessage('npc:reply', (m) => { mayP.replies.push(m); });
        roomP.send('move', { x: -17.0, y: 0, z: 10.4, rotY: -1.2, anim: 'idle', sitId: '' });
        await sleep(500);
        roomP.send('npc:open', {});
        const opened3 = await waitFor(() => mayP.opened, 8000, 'mở phiên brain mode').catch(() => null);
        check('Brain: mở phiên -> opened ở chế độ brain (không có câu chào kịch bản)',
          !!opened3 && opened3.brain === true && !opened3.greeting,
          opened3 ? `brain=${opened3.brain}` : 'không mở được');

        // Phong bì 'open' phải nằm trong inbox kèm ngữ cảnh (trí nhớ + dữ kiện sống)
        const inbox1 = await getInbox();
        const envOpen = (inbox1.body.envelopes || []).find((e) => e.username === 'test5' && e.kind === 'open');
        check('Brain: phong bì open có trong inbox + đủ ngữ cảnh',
          inbox1.status === 200 && inbox1.body.brain === true && !!envOpen
            && !!envOpen.memory && typeof envOpen.memory.visits === 'number'
            && !!envOpen.live && envOpen.live.count >= 1,
          envOpen ? `visits=${envOpen.memory.visits}, live.count=${envOpen.live && envOpen.live.count}` : `status=${inbox1.status}`);

        // Muse trả lời câu chào qua /npc/reply -> client nhận đúng nguyên văn
        const GREET3 = 'Chào anh test5, em là Mây ở quầy cafe. Anh uống gì để em làm?';
        const repGreet = await postReply(roomP.sessionId, GREET3);
        const gotGreet = await waitFor(() => mayP.replies.find((r) => r.text === GREET3), 8000, 'client nhận câu chào từ Muse').catch(() => null);
        check('Brain: POST /npc/reply (câu chào) -> client nhận đúng nguyên văn như tin của Mây',
          repGreet.status === 200 && repGreet.body.ok === true && !!gotGreet,
          `status=${repGreet.status}`);

        // Khách gọi món: engine KHÔNG được tự trả lời; phong bì 'say' vào inbox
        const repliesBefore = mayP.replies.length;
        roomP.send('npc:say', { text: 'Cho anh một latte' });
        await sleep(1800); // quá thời gian engine kịch bản vẫn thường trả lời (0.5–1.1s)
        check('Brain: engine kịch bản KHÔNG tự trả lời trong chế độ claude',
          mayP.replies.length === repliesBefore, `replies=${mayP.replies.length - repliesBefore} tin lạ`);
        const inbox2 = await getInbox();
        const envSay = (inbox2.body.envelopes || []).find((e) => e.username === 'test5' && e.kind === 'say');
        check('Brain: phong bì say có trong inbox, đúng nội dung + ngữ cảnh',
          !!envSay && /latte/i.test(envSay.text || '')
            && Array.isArray(envSay.history) && envSay.history.some((h) => h.from === 'player' && /latte/i.test(h.text || ''))
            && !!envSay.live && envSay.live.count >= 1 && !!envSay.memory,
          envSay ? `text="${envSay.text}", history=${(envSay.history || []).length} tin` : 'không thấy phong bì');

        // Muse trả lời lượt gọi món -> client nhận đúng nguyên văn
        const REPLY3 = 'Latte của anh đây. Anh ngồi đợi em một chút.';
        const repSay = await postReply(roomP.sessionId, REPLY3);
        const gotReply = await waitFor(() => mayP.replies.find((r) => r.text === REPLY3), 8000, 'client nhận trả lời từ Muse').catch(() => null);
        check('Brain: POST /npc/reply (lượt gọi món) -> client nhận đúng nguyên văn',
          repSay.status === 200 && repSay.body.ok === true && !!gotReply, `status=${repSay.status}`);

        // Reply cho session không tồn tại -> lỗi rõ ràng (410 + ok:false)
        const repGone = await postReply('session-khong-ton-tai', 'alo');
        check('Brain: POST /npc/reply cho session không tồn tại -> 410 + ok:false',
          repGone.status === 410 && repGone.body.ok === false, `status=${repGone.status}, error=${repGone.body.error}`);

        // Ghi trí nhớ qua /npc/memory: admin ok, member 403
        const memAdmin = await fetch(`${BASE3}/npc/memory`, {
          method: 'POST', headers: adminH3,
          body: JSON.stringify({ username: 'test5', note: 'Khách test tự động (server 3): hay gọi latte' }),
        });
        const memAdminBody = await memAdmin.json().catch(() => ({}));
        check('Brain: POST /npc/memory bằng token admin -> ok', memAdmin.status === 200 && memAdminBody.ok === true,
          `status=${memAdmin.status}`);
        const memMember = await fetch(`${BASE3}/npc/memory`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Auth-Token': loginM3.body.token },
          body: JSON.stringify({ username: 'test5', note: 'member không được ghi' }),
        });
        check('Brain: POST /npc/memory bằng token member -> 403', memMember.status === 403, `status=${memMember.status}`);

        roomP.send('npc:end', {});
        await sleep(300);
        await roomP.leave();
      } else {
        console.log('SKIP  Brain: các ca cần token admin (thiếu env HALL_ADMIN_PASSWORD)');
      }
    } finally {
      server3.kill('SIGTERM');
    }
  } catch (e) {
    check('Test hoàn thành không lỗi', false, e.message);
  } finally {
    server.kill('SIGTERM');
  }
  console.log(failures === 0 ? '\nALL TESTS PASSED' : `\n${failures} TEST(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
