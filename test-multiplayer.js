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
// 9) Quyền trade theo tài khoản: Khách vãng lai đặt lệnh -> bị từ chối;
//    tài khoản DB (Telegram) trade được kể cả khi KHÔNG có env
//    TRADING_ENABLED (server 6 + engine unit bằng feed giả).
// 10) Chat: A gửi -> B nhận đúng tên/role; client join sau nhận chatHistory.
// 11) Server thứ hai KHÔNG bật TRADING_ENABLED: state.tradingEnabled=false,
//     đặt lệnh bị từ chối ("Giao dịch đang tạm tắt") và không tạo vị thế.
// 12) Vào nhanh: quick-login test3 -> 200; quick-login admin -> 403;
//     quick-login acc đang online -> 409; /accounts-status phản ánh online.
// 13) Feedback: POST kèm token lưu được; GET bằng token member -> 403;
//     GET bằng token admin đọc thấy (chỉ chạy khi có env HALL_ADMIN_PASSWORD).
// 14) Chat BỀN 200 tin (chatStore/adapter) + cooldown mềm 2s ở server (tin
//     bị chặn không broadcast/không lưu) + tin hệ thống nhắc mỗi 15 phút
//     (unit createReminder + server 7 phát thật trong phòng).
// 15) Rà soát trợ cấp cho tài khoản DB qua đường production (server 7) +
//     rescue qua engine khi chốt lệnh lỗ (unit paper/engine).
// 16) Trí nhớ Mây khóa theo định danh ổn định: tài khoản DB -> 'db:<id>' +
//     lưu DB (hydrate/write-through/restart vẫn nhớ); tài khoản khác nhau
//     không lẫn; không khóa theo sessionId.
// 17) Lời khấn dâng hương (backlog Mục 1+3): danh sách đúng nguyên văn
//     Diego duyệt; xác suất ô hiếm tại 3 mốc PnL; server cấp bảng chọn,
//     giả mạo câu hiếm bị denied 'prayer' không tốn cooldown; chọn câu
//     thường -> incense:event mang đúng lời khấn (bong bóng phía client).
// 18) Camera khấn fit-to-frame (Mục 2) + dữ liệu zone dùng chung: toán
//     camera (dist tăng theo separation, kẹp min/max, tâm = trung điểm);
//     8 zone đầy đủ + khớp layout/module dùng chung; nhận diện cảm ứng;
//     teleport qua 'move' đồng bộ vị trí cho client khác.
// 19) Vòng phản hồi iPhone 08/12/2026: Quick Navigator ĐÃ GỠ khỏi client
//     (không còn nav-bar/navGo/body.touch), joystick cảm ứng có mặt lại;
//     lệnh chờ LIMIT (engine unit bằng feed giả + room server6 giá thật:
//     đúng/sai phía, quy đổi PnL từ giá kích hoạt, khớp đúng giá, hủy đúng
//     chủ, khôi phục sau restart, khách bị từ chối); CSS chặn bôi chọn
//     toàn UI trừ input/textarea.
// 20) Bảng thông báo (09/12/2026): box NỘI QUY dùng đúng hằng số
//     REMINDER_TEXT của tin chat hệ thống; điểm danh dâng hương CHỈ tính
//     tài khoản DB, unique theo (tài khoản, ngày VN) — dâng nhiều lần
//     cùng ngày chỉ 1 điểm danh; streak ngày liên tiếp (hôm nay chưa
//     dâng thì neo hôm qua); xếp hạng hôm nay (streak giảm dần, hòa ->
//     điểm danh sớm hơn) + streak (hòa -> đã điểm danh hôm nay trước);
//     production qua server 8 (mở bảng chọn không khấn -> không log;
//     tài khoản cứng khấn -> không log; DB khấn 3 lần -> 1 điểm danh).
// 21) Hiệu năng + săn leak: perfStats + /admin/perf (401/403), TTL phiên
//     đăng nhập 30 ngày, pruneFlows của bot, Feed.stop() khi phòng hủy,
//     client dispose avatar + geometry dùng chung + throttle chart 1s +
//     lớp phủ ?perf=1 (khẳng định tĩnh trên source), SOAK 50 chu kỳ trên
//     server9 (join/chat/khấn/trade/leave): phòng về nền, RSS không phình.
// 22) Pending roll ô hiếm (Diego chốt 09/12/2026): roll MỘT LẦN rồi giữ
//     nguyên cho tới khi khấn thật mới tiêu thụ — mở/đóng bảng liên tục
//     không roll lại (chống câu ô hiếm); thống kê roll gieo hạt tại PnL=0
//     quanh 20%; kho chờ khóa theo username, hai tài khoản độc lập.
// 23) Focus ô chat sau khi gửi (phản hồi web 09/12/2026): handler submit
//     (chung cho Enter + nút Gửi) kéo focus về ô nhập ngay sau khi gửi;
//     đường cooldown khôi phục nội dung + giữ focus; khẳng định tĩnh:
//     node ô nhập không bị thay mới trong đường gửi.
// 24) Paper trading cho ADMIN (Diego mở quyền 09/12/2026): dòng "bóng"
//     trong bảng accounts (adminPaper) + sổ bền như tài khoản DB — unit
//     idempotent/sống qua instance mới + production server10 (admin đặt/
//     đóng lệnh được qua cổng quyền, khách vãng lai vẫn bị từ chối;
//     cần env HALL_ADMIN_PASSWORD).
// 25) Form đăng nhập: tắt tự viết hoa chữ đầu (autocapitalize/autocorrect/
//     spellcheck) ở ô username + password + trim/hạ chữ thường username
//     khi submit ở client — khẳng định tĩnh trên source (mục backlog để
//     dành, Diego hô làm 09/12/2026).
// 26) Ghi nhớ đăng nhập (Diego yêu cầu 09/12/2026, thay luật cũ không lưu
//     token bền): ô chọn mặc định BẬT; lưu TOKEN (không mật khẩu) vào
//     localStorage; mở trang khôi phục qua GET /me (token sai/hết hạn ->
//     401); đăng xuất xóa bản lưu. Production /me trên server chính +
//     khẳng định tĩnh luồng client.
// 27) Bộ lọc tên NHẸ (09/12/2026): chuẩn hóa (thường + bỏ dấu + bỏ ngăn
//     cách) -> chặn giả danh (admin/mod/quantrí/nomikk/may...) và tục tĩu
//     thường quy ở username bot + tên hiển thị web; từ ngắn 'mod'/'may'
//     so theo token; tài khoản đã tồn tại không bị quét ngược.
// 28) WASD theo event.code (09/12/2026): bộ gõ Telex/VNI biến dạng
//     event.key ('ư' cho phím W) — game đọc KeyMap.keyFromEvent theo vị
//     trí phím vật lý nên vẫn nhận di chuyển; focus ở ô nhập -> null
//     (gõ chữ bình thường, game không nhận phím).
// 29) Admin Panel LỚP 1 (09/12/2026): cài đặt toàn cục (độ sáng, màu
//     sàn/thảm/tường, chữ banner) — mặc định = diện mạo hiện tại; store
//     bền qua adapter settings; validate ở server; CHỈ admin lưu được
//     (server kiểm role), lưu xong broadcast cho cả phòng; khôi phục
//     mặc định. Production server11 + unit store/validate.
// 30) Preload khấn (Diego 10/12/2026): 'incense:preload' nạp trước nội
//     dung bảng lúc vào sảnh — không kiểm khoảng cách, ghim kết quả
//     roll chờ từ thời điểm đó (panel tại lư trả đúng kết quả đó,
//     reconnect preload lại vẫn nguyên — không đường roll lại); giả
//     mạo từ bản nạp sẵn bị denied; đang cooldown thì preload bị từ
//     chối. Phía client (tĩnh): mở bảng dùng cache + DOM dựng sẵn +
//     texture bong bóng cache/làm ấm, ẩn bong bóng không dispose
//     texture cache. Production trên server chính bằng test5.
// Chạy: npm run test:mp

const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const { Client } = require('colyseus.js');
const { pnlOf } = require('../server/hallRoom');
const welfareMod = require('../server/welfare');

// Sảnh 3D đã đóng mặc định (Diego chốt 14/12/2026) — suite mở lại bằng
// HALL_OPEN=1 để các test phòng cũ chạy được; riêng server game bot
// (serverG) ép HALL_OPEN=0 để test shutdown.
process.env.HALL_OPEN = '1';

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

  // --- Welfare (trợ cấp xã hội): unit thuần hàm qua createLedger ---
  {
    const L = welfareMod.createLedger();
    const D1 = '2026-12-08', D2 = '2026-12-09';
    const a = L.ensure('u1', 'User One');
    check('Welfare unit: khởi tạo -> balance 500, PnL 0',
      a.balance === 500 && L.pnlOf(a) === 0, `balance=${a.balance}, pnl=${L.pnlOf(a)}`);
    check('Welfare unit: số dư 500 -> không cấp', L.checkRescue('u1', D1) === null);
    L.applyTrade('u1', -490); // balance = 10 đúng ngưỡng
    check('Welfare unit: số dư đúng 10 -> KHÔNG cấp (điều kiện < 10)',
      L.get('u1').balance === 10 && L.checkRescue('u1', D1) === null, `balance=${L.get('u1').balance}`);
    L.applyTrade('u1', -0.01); // balance = 9.99
    const pnlBefore = L.pnlOf(L.get('u1'));
    const r1 = L.checkRescue('u1', D1);
    const aAfter = L.get('u1');
    check('Welfare unit: số dư 9.99 -> cấp về đúng 500, contributions tăng đúng phần cấp, PnL không nhảy',
      !!r1 && aAfter.balance === 500 && Math.abs(r1.granted - 490.01) < 1e-9
        && Math.abs(aAfter.contributions - 990.01) < 1e-9 && Math.abs(L.pnlOf(aAfter) - pnlBefore) < 1e-9,
      `granted=${r1 && r1.granted}, contributions=${aAfter.contributions}, pnl=${L.pnlOf(aAfter)} (trước ${pnlBefore})`);
    check('Welfare unit: gọi lại CÙNG ngày -> không cấp nữa', L.checkRescue('u1', D1) === null);
    L.applyTrade('u1', -495); // balance = 5
    check('Welfare unit: cùng ngày dù xuống 5 -> vẫn không cấp', L.checkRescue('u1', D1) === null);
    const r2 = L.checkRescue('u1', D2);
    check('Welfare unit: SANG NGÀY MỚI (dayKey khác) -> cấp lại được',
      !!r2 && L.get('u1').balance === 500, `balance=${L.get('u1').balance}`);
    L.applyTrade('u1', -100);
    const aReset = L.reset('u1');
    check('Welfare unit: reset -> balance 500 + contributions 500 (PnL 0)',
      aReset.balance === 500 && aReset.contributions === 500 && L.pnlOf(aReset) === 0);
    const logTypes = L.recentLog(20).map((e) => e.type);
    check('Welfare unit: log có đủ init/trade/rescue/reset',
      logTypes.includes('init') && logTypes.includes('trade') && logTypes.includes('rescue') && logTypes.includes('reset'),
      logTypes.join(','));
    const bd = L.board();
    check('Welfare unit: board có tài khoản + sắp PnL giảm dần',
      bd.length === 1 && bd[0].name === 'User One' && bd[0].balance === 500 && bd[0].pnl === 0);
    check('Welfare unit: dayKeyVN trả dạng YYYY-MM-DD',
      /^\d{4}-\d{2}-\d{2}$/.test(welfareMod.dayKeyVN(new Date('2026-12-08T03:00:00Z'))),
      welfareMod.dayKeyVN(new Date('2026-12-08T03:00:00Z')));
  }

  // --- Dâng hương: unit hàm pLay (xác suất LẠY theo PnL) ---
  // pLay sống trong client/main.js (script trình duyệt, không require
  // được) -> trích ĐÚNG đoạn source của hàm từ file đã ship rồi eval để
  // kiểm các mốc Diego chốt, tránh lệch giữa test và code thật.
  {
    const fs = require('fs');
    const src = fs.readFileSync(path.join(__dirname, '..', 'client', 'main.js'), 'utf8');
    const m = src.match(/function pLay\(pnl\) \{[\s\S]*?\n\}/);
    check('Hương unit: tìm thấy hàm pLay trong client/main.js', !!m);
    if (m) {
      const pLay = eval(`(${m[0]})`);
      const near = (a, b) => Math.abs(a - b) < 0.001;
      check('Hương unit: pLay(0) = 0.20 (PnL >= 0 -> lạy 20%)',
        near(pLay(0), 0.20) && near(pLay(300), 0.20), `p(0)=${pLay(0)}, p(300)=${pLay(300)}`);
      check('Hương unit: pLay(-250) = 0.25', near(pLay(-250), 0.25), `p=${pLay(-250)}`);
      check('Hương unit: pLay(-500) ≈ 0.267', near(pLay(-500), 0.2667), `p=${pLay(-500)}`);
      check('Hương unit: pLay(-1500) ≈ 0.2857', near(pLay(-1500), 0.2857), `p=${pLay(-1500)}`);
      check('Hương unit: lỗ cực sâu vẫn KHÔNG vượt 0.30 (tiệm cận trần 30%)',
        pLay(-100000) < 0.30 && pLay(-100000) > 0.29 && pLay(-1e9) < 0.30, `p=${pLay(-100000)}`);
    }
  }

  // --- Mây ĐA PHIÊN (3 luồng song song): unit qua createMay + hooks giả ---
  // Kiểm cơ chế KHE thuần túy (mở/đầy/busy/resume theo tài khoản/admin cắt
  // ngang/disconnect nhả khe/status) không cần dựng server — chỉ khẳng định
  // trên các message npc:opened|error|closed và status(), không phụ thuộc
  // chế độ não (mở phiên ở mọi chế độ đều phát các message này).
  {
    const { createMay, MAX_SESSIONS } = require('../server/npcMay');
    check('Mây đa phiên unit: MAX_SESSIONS mặc định = 3', MAX_SESSIONS === 3, `max=${MAX_SESSIONS}`);
    const sentU = [];
    const mayU = createMay({
      send: (sid, type, payload) => sentU.push({ sid, type, payload }),
      broadcast: () => {},
      live: () => ({ count: 5, names: ['uu1', 'uu2', 'uu3', 'uu4', 'uu5'] }),
    });
    const openedTo = (sid) => sentU.some((m) => m.sid === sid && m.type === 'npc:opened');
    const errTo = (sid, code) => sentU.some((m) => m.sid === sid && m.type === 'npc:error' && m.payload.code === code);
    mayU.open({ sessionId: 'su1', username: 'uu1', displayName: 'UU1', role: 'member' });
    mayU.open({ sessionId: 'su2', username: 'uu2', displayName: 'UU2', role: 'member' });
    mayU.open({ sessionId: 'su3', username: 'uu3', displayName: 'UU3', role: 'member' });
    check('Mây đa phiên unit: 3 người mở 3 phiên CÙNG LÚC đều được',
      openedTo('su1') && openedTo('su2') && openedTo('su3'));
    const stFull = mayU.status();
    check('Mây đa phiên unit: status báo active=3, max=3, busy=true khi đầy',
      stFull.active === 3 && stFull.max === 3 && stFull.busy === true, JSON.stringify(stFull));
    mayU.open({ sessionId: 'su4', username: 'uu4', displayName: 'UU4', role: 'member' });
    check('Mây đa phiên unit: người thứ 4 -> busy', errTo('su4', 'busy') && !openedTo('su4'));
    // Cùng tài khoản mở lại bằng sessionId mới (reconnect) -> resume đúng
    // phiên cũ, KHÔNG chiếm thêm khe
    mayU.open({ sessionId: 'su2b', username: 'uu2', displayName: 'UU2', role: 'member' });
    const resumedMsg = sentU.find((m) => m.sid === 'su2b' && m.type === 'npc:opened');
    check('Mây đa phiên unit: cùng tài khoản mở 2 lần -> resume 1 phiên, vẫn dùng 3 khe',
      !!resumedMsg && resumedMsg.payload.resumed === true && mayU.status().active === 3,
      `active=${mayU.status().active}`);
    // Admin cắt ngang khi đầy: phiên thường cũ nhất (uu1) bị đóng đúng quy
    // trình (npc:closed reason 'admin'), admin vào được, vẫn đủ 3 khe
    mayU.open({ sessionId: 'suA', username: 'admin', displayName: 'Admin', role: 'admin' });
    const cutClosed = sentU.find((m) => m.sid === 'su1' && m.type === 'npc:closed');
    check('Mây đa phiên unit: admin mở khi đầy -> cắt phiên thường cũ nhất, admin vào được',
      !!cutClosed && cutClosed.payload.reason === 'admin' && openedTo('suA') && mayU.status().active === 3,
      cutClosed ? `reason=${cutClosed.payload.reason}` : 'không thấy npc:closed cho su1');
    // Disconnect nhả khe ngay: admin rời phòng -> uu4 (bị busy lúc nãy) mở được
    mayU.onLeave('suA');
    mayU.open({ sessionId: 'su4', username: 'uu4', displayName: 'UU4', role: 'member' });
    check('Mây đa phiên unit: disconnect nhả khe -> người chờ mở được ngay',
      openedTo('su4') && mayU.status().active === 3, `active=${mayU.status().active}`);
    // Dọn dẹp: đóng hết -> active 0 (không rò phiên/timer)
    mayU.end('su2b'); mayU.end('su3'); mayU.end('su4');
    const stEmpty = mayU.status();
    check('Mây đa phiên unit: đóng hết -> active=0, busy=false',
      stEmpty.active === 0 && stEmpty.busy === false, JSON.stringify(stEmpty));
  }

  // --- Chat BỀN 200 tin (chatStore trên adapter) + bộ nhắc hệ thống ---
  {
    const { createDb: mkDb } = require('../server/db');
    const { createChatStore, createReminder, REMINDER_TEXT } = require('../server/chatStore');
    const cdb = mkDb({ forceMemory: true });
    await cdb.init();
    const store = createChatStore(cdb);
    for (let i = 1; i <= 205; i++) {
      await store.postUser({ senderKey: 'test1', senderName: 'Khách vãng lai 1', isAdmin: false, text: 'tin ' + i });
    }
    const hist = await store.recent(200);
    check('Chat bền: ghi 205 tin -> giữ đúng 200 tin MỚI NHẤT, thứ tự cũ->mới',
      hist.length === 200 && hist[0].text === 'tin 6' && hist[199].text === 'tin 205',
      `n=${hist.length}, đầu=${hist[0] && hist[0].text}, cuối=${hist[199] && hist[199].text}`);
    check('Chat bền: tin user có kind=user + name/role đúng',
      hist[0].kind === 'user' && hist[0].name === 'Khách vãng lai 1' && hist[0].role === 'member');
    const sys = await store.postSystem();
    const hist2 = await store.recent(200);
    check('Chat bền: tin hệ thống kind=system, name=null, đúng nội dung nhắc, TÍNH vào trần 200',
      sys.kind === 'system' && sys.name === null && sys.text === REMINDER_TEXT
        && hist2.length === 200 && hist2[199].kind === 'system',
      `n=${hist2.length}`);
    const store2 = createChatStore(cdb); // store mới trên CÙNG adapter = đọc lại sau "restart"
    const hist3 = await store2.recent(200);
    check('Chat bền: store mới trên cùng DB đọc lại đủ 200 tin (lịch sử sống ở DB, không ở RAM của store)',
      hist3.length === 200 && hist3[0].text === 'tin 7' && hist3[199].kind === 'system',
      `n=${hist3.length}, đầu=${hist3[0] && hist3[0].text}`);

    // Bộ nhắc: hàm tách riêng, đồng hồ tiêm tay — không chờ thật.
    let emitted = 0;
    let audience = false;
    const rem = createReminder({ intervalMs: 1000, hasAudience: () => audience, emit: async () => { emitted++; } });
    await rem.tick(10000);
    check('Reminder: phòng trống -> không phát', emitted === 0);
    audience = true;
    await rem.tick(10000);
    await rem.tick(10999);
    check('Reminder: có người nhưng chưa đủ interval -> chưa phát', emitted === 0);
    await rem.tick(11000);
    check('Reminder: đủ interval + có người -> phát đúng 1 lần', emitted === 1);
    await rem.tick(11500);
    check('Reminder: chưa đủ interval kế tiếp -> không phát thêm', emitted === 1);
    audience = false;
    await rem.tick(13000);
    audience = true;
    await rem.tick(13000);
    await rem.tick(13999);
    check('Reminder: phòng trống làm đồng hồ đặt lại -> có người quay lại KHÔNG bị nhắc ngay',
      emitted === 1, `emitted=${emitted}`);
  }

  // --- Mây: trí nhớ gắn ĐỊNH DANH ỔN ĐỊNH + bền trong DB cho tài khoản DB ---
  {
    const npcMayMod = require('../server/npcMay');
    const singletonDb = require('../server/db').db;
    await singletonDb.setNpcMemory('db:4242', { visits: 3, lastItem: 'Latte', lastTaste: 'ít đường', lastVisit: '2026-12-01T00:00:00.000Z' });
    await singletonDb.setNpcMemory('db:777', { visits: 2, lastItem: 'Trà đào', lastTaste: '', lastVisit: '2026-12-01T00:00:00.000Z' });
    npcMayMod._resetMemoryCache(); // mô phỏng server vừa khởi động: cache RAM trống
    await npcMayMod.hydrateMemory('db:4242');
    await npcMayMod.hydrateMemory('db:777');
    const snapA = npcMayMod.memorySnapshot('db:4242');
    const snapB = npcMayMod.memorySnapshot('db:777');
    check('Mây memory DB: hydrate từ DB -> nhớ visits + món quen đúng người',
      snapA.visits === 3 && snapA.lastItem === 'Latte', `visits=${snapA.visits}, item=${snapA.lastItem}`);
    check('Mây memory DB: hai tài khoản khác nhau KHÔNG lẫn trí nhớ',
      snapB.visits === 2 && snapB.lastItem === 'Trà đào' && snapA.lastItem !== snapB.lastItem);
    const sentM = [];
    const mayM = npcMayMod.createMay({
      send: (sid, type, payload) => sentM.push({ sid, type, payload }),
      broadcast: () => {},
      live: () => ({ count: 1, names: ['Khách DB'] }),
    });
    mayM.open({ sessionId: 'smem1', username: 'dbuser4242', userKey: 'db:4242', displayName: 'Khách DB', role: 'member' });
    const openedM = sentM.find((m) => m.type === 'npc:opened');
    check('Mây memory DB: mở phiên (sessionId bất kỳ) -> chào như khách quen, nhắc món Latte',
      !!openedM && String(openedM.payload.greeting || '').includes('Latte'),
      openedM ? String(openedM.payload.greeting).slice(0, 60) : 'không có npc:opened');
    await npcMayMod.flushMemoryWrites();
    const dbAfter = await singletonDb.getNpcMemory('db:4242');
    check('Mây memory DB: lượt ghé được ghi BỀN xuống DB (write-through, visits 3->4)',
      !!dbAfter && dbAfter.visits === 4, `visits=${dbAfter && dbAfter.visits}`);
    mayM.end('smem1');
    npcMayMod._resetMemoryCache(); // "restart" lần nữa + sessionId MỚI toanh
    await npcMayMod.hydrateMemory('db:4242');
    const snapBack = npcMayMod.memorySnapshot('db:4242');
    check('Mây memory DB: sau restart + sessionId mới -> vẫn trúng trí nhớ cũ (không khóa theo sessionId)',
      snapBack.visits === 4 && snapBack.lastItem === 'Latte',
      `visits=${snapBack.visits}, item=${snapBack.lastItem}`);
    await npcMayMod.addMemoryNote('db:4242', 'Khách hay ghé buổi tối');
    const dbNote = await singletonDb.getNpcMemory('db:4242');
    check('Mây memory DB: addMemoryNote theo userKey -> ghi chú bền trong DB (đường bridge dùng chung lớp khóa)',
      !!dbNote && (dbNote.notes || []).includes('Khách hay ghé buổi tối'));
  }

  // --- Rà soát TRỢ CẤP cho tài khoản DB: board/log sau khi đặt tên + rescue
  // chạy QUA ENGINE khi chốt lệnh lỗ (đường production khép kín) ---
  {
    const { createDb: mkDb } = require('../server/db');
    const { createDbAccounts } = require('../server/dbAccounts');
    const { createPaperLedger } = require('../server/paperLedger');
    const { createTradeEngine } = require('../server/tradeEngine');
    const wdb = mkDb({ forceMemory: true });
    await wdb.init();
    const wa = createDbAccounts(wdb);
    const wpaper = createPaperLedger(wdb);
    const wreg = await wa.registerWithCredentials(888001, 'welf_check', 'welf_check', 'matkhau123');
    const wId = wreg.account.id;
    await wpaper.ensure(wId);
    await wa.setDisplayName(wId, 'Welf Check');
    const wBoard = await wpaper.board();
    check('Trợ cấp DB: board hiện TÊN HIỂN THỊ sau khi đặt tên (không còn login username)',
      wBoard.some((x) => x.name === 'Welf Check' && x.balance === 500 && x.pnl === 0),
      JSON.stringify(wBoard));
    let wPrice = 4000;
    const wEngine = createTradeEngine({ db: wdb, paper: wpaper, priceOf: () => wPrice, onClosed: () => {} });
    await wEngine.restore();
    await wpaper.applyTrade(wId, -490); // số dư 500 -> 10
    const wt = await wEngine.openPosition(wId, { side: 'BUY', lots: 0.01 });
    wPrice = 3900; // giá rơi $100 -> lệnh lỗ (3900-4000)*0.01*100 = -$100
    const wClose = await wEngine.closePosition(wId, wt.id, 'manual');
    const wAfter = await wpaper.get(wId);
    check('Trợ cấp DB: chốt lệnh lỗ kéo số dư < $10 -> rescue NGAY khi chốt, về đúng 500, PnL KHÔNG nhảy vì trợ cấp',
      !!wClose.rescue && wAfter.balance === 500 && wpaper.pnlOf(wAfter) === -590,
      `balance=${wAfter.balance}, pnl=${wpaper.pnlOf(wAfter)}, rescue=${!!wClose.rescue}`);
    const wLog = await wpaper.recentLog(20);
    check('Trợ cấp DB: nhật ký có sự kiện rescue + trade mang tên hiển thị',
      wLog.some((e) => e.type === 'rescue' && e.name === 'Welf Check')
        && wLog.some((e) => e.type === 'trade' && e.name === 'Welf Check'),
      wLog.map((e) => e.type).join(','));
    await wpaper.applyTrade(wId, -496); // số dư 500 -> 4, cùng ngày
    const wt2 = await wEngine.openPosition(wId, { side: 'BUY', lots: 0.01 });
    wPrice = 3899;
    const wClose2 = await wEngine.closePosition(wId, wt2.id, 'manual');
    const wAfter2 = await wpaper.get(wId);
    check('Trợ cấp DB: rơi < $10 LẦN 2 trong cùng ngày -> KHÔNG cấp nữa (rescue=null, số dư giữ nguyên sau lỗ)',
      wClose2.rescue === null && wAfter2.balance === 3,
      `balance=${wAfter2.balance}, rescue=${JSON.stringify(wClose2.rescue)}`);
  }

  // --- Bảng thông báo: nội quy + điểm danh dâng hương (unit thuần) ---
  {
    const { REMINDER_TEXT: RTU } = require('../server/chatStore');
    check('Nội quy: hằng số REMINDER_TEXT khớp từng ký tự với câu Diego chốt',
      RTU === '🌿 Nhắc nhẹ: sảnh này chỉ là nơi chơi đùa vui vẻ, không mang ý nghĩa đầu tư hay tài chính. Nếu bạn không chấp nhận điều đó, xin vui lòng rời khỏi đây.');
    const IB = require('../server/incenseBoard');
    // vnTs(d, h, m): ngày d tháng 12/2026 lúc h:m GIỜ VIỆT NAM.
    const vnTs = (d, h, m = 0) => Date.UTC(2026, 11, d, h - 7, m);
    const NOW9 = vnTs(9, 10); // 10:00 VN ngày 09/12/2026
    check('Điểm danh: 23:59 VN thuộc ngày VN đó, 00:01 VN đã sang ngày mới',
      IB.dayKeyOf(vnTs(8, 23, 59)) === '2026-12-08' && IB.dayKeyOf(vnTs(9, 0, 1)) === '2026-12-09',
      `${IB.dayKeyOf(vnTs(8, 23, 59))} / ${IB.dayKeyOf(vnTs(9, 0, 1))}`);
    const L9 = (account_id, name, ts) => ({ account_id, name, ts });
    const logs9 = [
      L9(1, 'An', vnTs(9, 8)), L9(1, 'An', vnTs(9, 9)), L9(1, 'An', vnTs(9, 20)),
      L9(2, 'Binh', vnTs(7, 9)), L9(2, 'Binh', vnTs(8, 9)), L9(2, 'Binh', vnTs(9, 9)),
      L9(7, 'Giang', vnTs(7, 10)), L9(7, 'Giang', vnTs(8, 10)), L9(7, 'Giang', vnTs(9, 7, 30)),
      L9(3, 'Cuong', vnTs(7, 9)), L9(3, 'Cuong', vnTs(9, 11)),
      L9(4, 'Dung', vnTs(7, 9)), L9(4, 'Dung', vnTs(8, 9)),
      L9(6, 'Ha', vnTs(8, 12)), L9(6, 'Ha', vnTs(9, 10)),
      L9(8, 'Khanh', vnTs(8, 8)), L9(8, 'Khanh', vnTs(9, 6, 30)),
      L9(5, 'Em', vnTs(6, 9)), L9(5, 'Em', vnTs(7, 9)),
    ];
    const B9 = IB.buildBoards(logs9, NOW9);
    check('Điểm danh: dâng 3 lần cùng ngày -> bảng hôm nay chỉ 1 dòng, streak chỉ tính 1 ngày, giờ lấy lần đầu',
      B9.today.filter((r) => r.accountId === 1).length === 1 && B9.stats.get(1).streak === 1
        && B9.today.find((r) => r.accountId === 1).firstTs === vnTs(9, 8));
    check('Streak: 3 ngày liên tiếp -> 3; đứt 1 ngày -> 1; hôm nay chưa dâng nhưng hôm qua có -> streak vẫn sống (2)',
      B9.stats.get(2).streak === 3 && B9.stats.get(3).streak === 1 && B9.stats.get(4).streak === 2,
      `s2=${B9.stats.get(2).streak}, s3=${B9.stats.get(3).streak}, s4=${B9.stats.get(4).streak}`);
    check('Streak: lần điểm danh cuối cách 2 ngày -> streak 0, vắng mặt ở cả 2 bảng',
      B9.stats.get(5).streak === 0 && !B9.today.some((r) => r.accountId === 5)
        && !B9.streaks.some((r) => r.accountId === 5));
    check('Bảng hôm nay: xếp streak giảm dần, hòa -> điểm danh hôm nay sớm hơn đứng trước',
      JSON.stringify(B9.today.map((r) => r.name)) === JSON.stringify(['Giang', 'Binh', 'Khanh', 'Ha', 'An', 'Cuong']),
      B9.today.map((r) => r.name).join('|'));
    check('Bảng streak: hòa streak -> đã điểm danh hôm nay (sớm hơn) trước, chưa điểm danh hôm nay xếp sau',
      JSON.stringify(B9.streaks.map((r) => r.name)) === JSON.stringify(['Giang', 'Binh', 'Khanh', 'Ha', 'Dung', 'An', 'Cuong']),
      B9.streaks.map((r) => r.name).join('|'));
    // Adapter: ghi log incense + tên hiển thị + xóa tài khoản dọn log
    const { createDb: mkDbN } = require('../server/db');
    const { createDbAccounts: mkAccN } = require('../server/dbAccounts');
    const idb = mkDbN({ forceMemory: true });
    await idb.init();
    const ia = mkAccN(idb);
    const ir = await ia.registerWithCredentials(777001, 'inc_user', 'inc_user', 'incpass1');
    const iid = ir.account.id;
    await idb.addIncenseLog(iid, vnTs(9, 8));
    await idb.addIncenseLog(iid, vnTs(9, 9));
    let ilogs = await idb.listIncenseLogs();
    check('Adapter incense: ghi được log, chưa đặt tên -> tên lấy login_username',
      ilogs.length === 2 && ilogs[0].name === 'inc_user' && ilogs[0].ts === vnTs(9, 8),
      `logs=${ilogs.length}`);
    await ia.setDisplayName(iid, 'Inc User');
    ilogs = await idb.listIncenseLogs();
    check('Adapter incense: sau khi đặt tên hiển thị -> log mang tên hiển thị', ilogs[0].name === 'Inc User');
    await idb.deleteAccount(iid);
    ilogs = await idb.listIncenseLogs();
    check('Adapter incense: xóa tài khoản -> log dâng hương bị dọn sạch', ilogs.length === 0);
    // Client tĩnh: overlay + box nội quy + điểm E của bảng thông báo
    const fsN = require('fs');
    const htmlN = fsN.readFileSync(path.join(__dirname, '..', 'client', 'index.html'), 'utf8');
    const mainN = fsN.readFileSync(path.join(__dirname, '..', 'client', 'main.js'), 'utf8');
    check('Client: có overlay bảng thông báo + box "NỘI QUY SẢNH"',
      htmlN.includes('id="notice-overlay"') && htmlN.includes('NỘI QUY SẢNH'));
    check('Client: điểm tương tác E "notice" + gửi notice:get + nhận notice:data',
      mainN.includes("type: 'notice'") && mainN.includes("room.send('notice:get'") && mainN.includes("'notice:data'"));
  }

  const server = spawn('node', [path.join(__dirname, '..', 'server', 'index.js')], {
    env: { ...process.env, PORT: String(PORT), TRADING_ENABLED: '1', INCENSE_COOLDOWN_MS: '700' },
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
      && quick3.body.displayName === 'Khách vãng lai 3', `status=${quick3.status}`);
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
      roomB.state.players.forEach((p, id) => { if (p.name === 'Khách vãng lai 1') found = { id, p }; });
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
      roomB.state.players.forEach((pl) => { if (pl.name === 'Khách vãng lai 1') p = pl; });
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
    check('B nhận chat của A đúng tên/role', !!gotChat && gotChat.name === 'Khách vãng lai 1' && gotChat.role === 'member'
      && gotChat.text === 'Xin chào cả sảnh!',
      gotChat ? `from=${gotChat.name}/${gotChat.role}` : 'không nhận được');

    // Client join sau (test3) phải nhận được chatHistory chứa tin vừa gửi
    const loginD = await login('test3', 'test3');
    const clientD = new Client(ENDPOINT);
    const roomD = await clientD.joinOrCreate('hall', { token: loginD.body.token });
    let history = null;
    roomD.onMessage('chatHistory', (m) => { history = m; });
    const gotHist = await waitFor(() => history, 8000, 'D nhận chatHistory').catch(() => null);
    const histHas = gotHist && (gotHist.messages || []).some((m) => m.text === 'Xin chào cả sảnh!' && m.name === 'Khách vãng lai 1');
    check('Client join sau nhận chatHistory có tin cũ', !!histHas,
      gotHist ? `số tin=${(gotHist.messages || []).length}` : 'không nhận được');
    await roomD.leave();
    await sleep(300);
    const stAfterD = await getStatus();
    const onAfterD = Object.fromEntries((stAfterD || []).map((s) => [s.username, s.online]));
    check('/accounts-status: test3 rời phòng -> offline lại', onAfterD.test3 === false, JSON.stringify(onAfterD));

    // --- Chat: cooldown MỀM 2s (server) + tin bị chặn KHÔNG vào lịch sử bền ---
    const chatAtB2 = [];
    roomB.onMessage('chat', (m) => chatAtB2.push(m));
    let cooldownMsg = null;
    roomA.onMessage('chatCooldown', (m) => { cooldownMsg = m; });
    // 'Xin chào cả sảnh!' vừa gửi cách đây <2s (localhost chạy nhanh) —
    // chờ qua hẳn cooldown của tin đó rồi mới bắt đầu chuỗi kiểm tra.
    await sleep(2100);
    roomA.send('chat', { text: 'Tin cooldown một' });
    const cd1 = await waitFor(() => chatAtB2.find((m) => m.text === 'Tin cooldown một'), 8000, 'B nhận tin cooldown 1').catch(() => null);
    check('Chat cooldown: tin đầu (đã qua quãng nghỉ dài) -> gửi bình thường', !!cd1);
    cooldownMsg = null; // chỉ tính tín hiệu chặn của tin hai
    roomA.send('chat', { text: 'Tin cooldown hai' });
    await sleep(1500);
    check('Chat cooldown: tin thứ 2 trong <2s bị CHẶN — B không nhận, A nhận chatCooldown remainMs>0',
      !chatAtB2.some((m) => m.text === 'Tin cooldown hai') && !!cooldownMsg && cooldownMsg.remainMs > 0,
      cooldownMsg ? `remainMs=${cooldownMsg.remainMs}` : 'không có chatCooldown');
    await sleep(1600); // tổng thời gian từ tin 1 đã vượt 2s
    roomA.send('chat', { text: 'Tin cooldown ba' });
    const cd3 = await waitFor(() => chatAtB2.find((m) => m.text === 'Tin cooldown ba'), 8000, 'B nhận tin cooldown 3').catch(() => null);
    check('Chat cooldown: sau 2s -> gửi lại mượt', !!cd3);
    // Người join sau (test4): lịch sử bền có tin 1 + 3 và tin cũ, KHÔNG có tin bị chặn
    const loginE = await login('test4', 'test4');
    const clientE = new Client(ENDPOINT);
    const roomE = await clientE.joinOrCreate('hall', { token: loginE.body.token });
    let histE = null;
    roomE.onMessage('chatHistory', (m) => { histE = m; });
    const gotHistE = await waitFor(() => histE, 8000, 'E nhận chatHistory').catch(() => null);
    const textsE = gotHistE ? (gotHistE.messages || []).map((m) => m.text) : [];
    check('Chat bền (phòng thật): join sau thấy tin đã lưu, tin bị cooldown KHÔNG nằm trong lịch sử',
      textsE.includes('Xin chào cả sảnh!') && textsE.includes('Tin cooldown một')
        && textsE.includes('Tin cooldown ba') && !textsE.includes('Tin cooldown hai'),
      `số tin=${textsE.length}`);
    check('Chat bền (phòng thật): mọi tin lịch sử đều có kind user/system',
      !!gotHistE && (gotHistE.messages || []).every((m) => m.kind === 'user' || m.kind === 'system'));
    await roomE.leave();
    await sleep(300);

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
      const fbFound = Array.isArray(fbList) && fbList.some((f) => f.text === FB_TEXT && f.username === 'test1' && f.displayName === 'Khách vãng lai 1');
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

    // Quyền trade MỚI (08/12/2026): chỉ tài khoản DB (Telegram) mới trade
    // được — Khách vãng lai đặt lệnh phải bị SERVER từ chối dù env
    // TRADING_ENABLED=1 và đã bật Pro mode.
    let tradeErrA = null;
    roomA.onMessage('tradeError', (m) => { tradeErrA = m; });
    roomA.send('setPro', { pro: true });
    await sleep(400);
    roomA.send('placeOrder', { symbol: 'XAUUSD', side: 'BUY', lots: 0.10 });
    const errSeen = await waitFor(() => tradeErrA, 8000, 'A nhận tradeError').catch(() => null);
    check('Quyền trade: Khách vãng lai (test1) đặt lệnh -> tradeError "Giao dịch đang tạm tắt"',
      !!errSeen && errSeen.msg === 'Giao dịch đang tạm tắt', errSeen ? `msg=${errSeen.msg}` : 'không có tradeError');
    check('Quyền trade: lệnh của khách bị từ chối KHÔNG tạo vị thế nào',
      roomB.state.positions.length === 0, `positions=${roomB.state.positions.length}`);
    tradeErrA = null;
    roomA.send('placeLimit', { symbol: 'XAUUSD', side: 'BUY', lots: 0.10, triggerPrice: 1000 });
    const errLimSeen = await waitFor(() => tradeErrA, 8000, 'A nhận tradeError cho placeLimit').catch(() => null);
    check('Quyền trade: Khách vãng lai đặt lệnh chờ Limit -> cũng bị từ chối "Giao dịch đang tạm tắt"',
      !!errLimSeen && errLimSeen.msg === 'Giao dịch đang tạm tắt', errLimSeen ? `msg=${errLimSeen.msg}` : 'không có tradeError');
    check('Server 1 (env TRADING_ENABLED=1): state.tradingEnabled = true (gương env, không còn là quyền)',
      roomB.state.tradingEnabled === true, `tradingEnabled=${roomB.state.tradingEnabled}`);

    // --- Trợ cấp xã hội: welfare:get cạnh sofa lounge ĐÔNG tựa tường (vị trí mới) + PnL + reset ---
    let welfareData = null;
    roomA.onMessage('welfare:data', (m) => { welfareData = m; });
    // Vị trí CŨ NHẤT (bàn quầy ở x=5.2, đã bỏ): đứng đó xin dữ liệu phải
    // bị từ chối khoảng cách (server WELFARE nay ở sofa đông 18.3,9.8)
    roomA.send('move', { x: 5.2, y: 0, z: 15.6, rotY: 0, anim: 'idle', sitId: '' });
    await sleep(500);
    roomA.send('welfare:get', {});
    await sleep(1200);
    check('Welfare: đứng ở vị trí cũ (x=5.2) -> bị từ chối khoảng cách, không nhận welfare:data',
      welfareData === null, welfareData ? 'vẫn nhận được dữ liệu' : 'đúng, không có dữ liệu');
    // Vị trí vòng trước (sofa lounge phía TÂY 14.4,9.8, NPC đã dời đi):
    // đứng ngay chỗ NPC từng ngồi cũng phải bị từ chối (cách sofa đông
    // 3.9m > giới hạn 3.6m)
    roomA.send('move', { x: 14.4, y: 0, z: 9.8, rotY: 0, anim: 'idle', sitId: '' });
    await sleep(500);
    roomA.send('welfare:get', {});
    await sleep(1200);
    check('Welfare: đứng ở sofa tây (chỗ NPC vòng trước, 14.4,9.8) -> bị từ chối khoảng cách',
      welfareData === null, welfareData ? 'vẫn nhận được dữ liệu' : 'đúng, không có dữ liệu');
    // Vị trí MỚI: đứng trước sofa lounge phía ĐÔNG tựa tường (phía bàn
    // dài, x=16.6, z=9.8 — cách NPC ngồi ở 18.3,9.8 đúng 1.7m) -> nhận dữ liệu
    roomA.send('move', { x: 16.6, y: 0, z: 9.8, rotY: 0, anim: 'idle', sitId: '' });
    await sleep(500);
    roomA.send('welfare:get', {});
    const gotWelfare = await waitFor(() => welfareData, 8000, 'A nhận welfare:data').catch(() => null);
    check('Welfare: đứng trước sofa đông tựa tường (vị trí mới) -> nhận welfare:data, số dư khởi điểm đúng 500, PnL 0',
      !!gotWelfare && gotWelfare.me.balance === 500 && gotWelfare.me.pnl === 0 && gotWelfare.me.rescuedToday === false,
      gotWelfare ? `balance=${gotWelfare.me.balance}, pnl=${gotWelfare.me.pnl}` : 'không nhận được');
    check('Welfare: bảng toàn sảnh có cả test1 + test2, log có sự kiện khởi tạo của test1',
      !!gotWelfare && (gotWelfare.board || []).some((r) => r.name === 'Khách vãng lai 1') && (gotWelfare.board || []).some((r) => r.name === 'Khách vãng lai 2')
        && (gotWelfare.log || []).some((e) => e.type === 'init' && e.name === 'Khách vãng lai 1'),
      gotWelfare ? `board=${(gotWelfare.board || []).length} tài khoản` : '');
    const pnlState = await waitFor(() => {
      let p = null;
      roomB.state.players.forEach((pl) => { if (pl.name === 'Khách vãng lai 1') p = pl; });
      return p && typeof p.pnl === 'number' ? p : null;
    }, 8000, 'B thấy pnl của A trong state').catch(() => null);
    check('Welfare: PnL cá nhân có trên player state (B đọc được, = 0)',
      !!pnlState && pnlState.pnl === 0, pnlState ? `pnl=${pnlState.pnl}` : 'không thấy field pnl');

    // Reset TK (A đang là pro): sổ cá nhân về 500/500 + log 'reset'
    welfareData = null;
    roomA.send('resetPaper', {});
    await sleep(500);
    roomA.send('welfare:get', {});
    const gotWelfare2 = await waitFor(() => welfareData, 8000, 'A nhận welfare:data sau reset').catch(() => null);
    check('Welfare: resetPaper -> số dư 500, PnL 0, log có sự kiện reset của test1',
      !!gotWelfare2 && gotWelfare2.me.balance === 500 && gotWelfare2.me.pnl === 0
        && (gotWelfare2.log || []).some((e) => e.type === 'reset' && e.name === 'Khách vãng lai 1'),
      gotWelfare2 ? `balance=${gotWelfare2.me.balance}` : 'không nhận được');

    // --- Dâng hương: event broadcast + cooldown phía server ---
    const incenseEvents = [];
    let incenseDenied = null;
    roomB.onMessage('incense:event', (m) => { incenseEvents.push(m); });
    roomA.onMessage('incense:denied', (m) => { incenseDenied = m; });
    roomA.send('move', { x: 0, y: 0, z: 15.2, rotY: 0, anim: 'idle', sitId: '' });
    await sleep(500);
    roomA.send('incense:offer', {});
    const ev1 = await waitFor(() => incenseEvents.find((e) => e.displayName === 'Khách vãng lai 1'), 8000, 'B nhận incense:event lần 1').catch(() => null);
    check('Hương: offer hợp lệ -> cả phòng nhận incense:event của test1, anim mặc định = vai',
      !!ev1 && ev1.anim === 'vai',
      ev1 ? `sessionId=${(ev1.sessionId || '').slice(0, 6)}…, anim=${ev1.anim}` : 'không nhận được');
    roomA.send('incense:offer', {});
    const denied = await waitFor(() => incenseDenied, 8000, 'A nhận incense:denied').catch(() => null);
    check('Hương: offer ngay lần 2 -> bị denied vì cooldown, còn thời gian chờ > 0',
      !!denied && denied.reason === 'cooldown' && denied.remainMs > 0,
      denied ? `remainMs=${denied.remainMs}` : 'không nhận được denied');
    await sleep(900); // cooldown test chỉ 700ms (env INCENSE_COOLDOWN_MS)
    roomA.send('incense:offer', {});
    const evCount = await waitFor(() => (incenseEvents.filter((e) => e.displayName === 'Khách vãng lai 1').length >= 2 ? true : null),
      8000, 'B nhận incense:event lần 2 sau cooldown').catch(() => null);
    check('Hương: hết cooldown -> offer lại được', !!evCount, `events=${incenseEvents.length}`);
    // anim 'lay' gửi lên -> broadcast phải mang đúng anim 'lay'
    await sleep(900);
    roomA.send('incense:offer', { anim: 'lay' });
    const evLay = await waitFor(() => incenseEvents.filter((e) => e.displayName === 'Khách vãng lai 1')[2] || null,
      8000, 'B nhận incense:event lần 3 (lay)').catch(() => null);
    check('Hương: offer {anim:"lay"} -> event mang anim "lay"',
      !!evLay && evLay.anim === 'lay', evLay ? `anim=${evLay.anim}` : 'không nhận được event lần 3');
    // anim rác -> server ép về 'vai'
    await sleep(900);
    roomA.send('incense:offer', { anim: 'nhay-mua' });
    const evBogus = await waitFor(() => incenseEvents.filter((e) => e.displayName === 'Khách vãng lai 1')[3] || null,
      8000, 'B nhận incense:event lần 4 (anim rác)').catch(() => null);
    check('Hương: offer {anim:"nhay-mua"} -> server ép event về anim "vai"',
      !!evBogus && evBogus.anim === 'vai', evBogus ? `anim=${evBogus.anim}` : 'không nhận được event lần 4');
    // Bán kính MỚI 5.1m (tăng +50% từ 3.4m): đứng cách lư 4.5m — ngoài
    // bán kính cũ, trong bán kính mới -> offer vẫn hợp lệ
    await sleep(900);
    roomA.send('move', { x: 0, y: 0, z: 12.1, rotY: 0, anim: 'idle', sitId: '' });
    await sleep(500);
    roomA.send('incense:offer', {});
    const evFar = await waitFor(() => incenseEvents.filter((e) => e.displayName === 'Khách vãng lai 1')[4] || null,
      8000, 'B nhận incense:event lần 5 (cách 4.5m)').catch(() => null);
    check('Hương: đứng cách lư 4.5m (bán kính mới 5.1m) -> offer hợp lệ, có event',
      !!evFar, evFar ? 'có event lần 5' : 'không nhận được event lần 5');
    // Ngoài bán kính mới: cách lư 5.7m -> denied 'far' (server xét khoảng
    // cách trước cooldown nên denied tới ngay cả khi còn cooldown)
    incenseDenied = null;
    roomA.send('move', { x: 0, y: 0, z: 10.9, rotY: 0, anim: 'idle', sitId: '' });
    await sleep(500);
    roomA.send('incense:offer', {});
    const deniedFar = await waitFor(() => incenseDenied, 8000, 'A nhận incense:denied far').catch(() => null);
    check('Hương: đứng cách lư 5.7m (ngoài bán kính 5.1m) -> denied reason "far"',
      !!deniedFar && deniedFar.reason === 'far',
      deniedFar ? `reason=${deniedFar.reason}` : 'không nhận được denied');

    // === GIAI ĐOẠN 2 — Lời khấn (Mục 1+3) + camera (Mục 2) + Quick
    // Navigator (Mục 4) của backlog nâng cấp ===
    const PM2 = require('../server/prayerMath');
    check('Khấn: danh sách THƯỜNG đúng nguyên văn Diego duyệt (6 câu)',
      JSON.stringify(PM2.PRAYER_COMMON) === JSON.stringify([
        'Khấn ông địa phù hộ, nến xanh phủ kín màn hình.',
        'Cầu cho tay không run, lệnh không vội, tâm không loạn.',
        'Xin cho con cắt lỗ đúng lúc, chốt lời không tham.',
        'Hôm nay con chỉ xin hòa vốn, lãi là lộc thêm.',
        'Cầu cho con ngủ ngon, không giật mình mở app lúc 2 giờ sáng.',
        'All money back my home!!!',
      ]));
    check('Khấn: danh sách HIẾM đúng nguyên văn Diego duyệt (5 câu)',
      JSON.stringify(PM2.PRAYER_RARE) === JSON.stringify([
        'Con cháy gần hết rồi, xin một nến thần cứu con về bờ.',
        'Lạy ông, con xin đảo chiều ngay tại đây — con hứa về bờ là nghỉ.',
        'Tài khoản con còn dưới 10 đô, xin lộc rơi lộc vãi cho con hồi sinh.',
        'Con xin lấy vía Loki bẻ cong dòng thời gian, cho cây nến này quay đầu.',
        'Đốt hết vận xui hôm nay vào lư này, mai con làm lại từ đầu.',
      ]));
    check('Khấn: xác suất ô hiếm tại 3 mốc PnL (0 -> 0.20, -250 -> 0.25, -1500 -> ~0.2857) + lỗ cực sâu < 0.30',
      Math.abs(PM2.pRare(0) - 0.2) < 1e-9 && Math.abs(PM2.pRare(-250) - 0.25) < 1e-9
        && Math.abs(PM2.pRare(-1500) - 0.2857) < 0.001 && PM2.pRare(500) === 0.2
        && PM2.pRare(-100000) < 0.30 && PM2.pRare(-100000) > 0.29,
      `p(0)=${PM2.pRare(0)} p(-250)=${PM2.pRare(-250)} p(-1500)=${PM2.pRare(-1500)} p(-100000)=${PM2.pRare(-100000)}`);
    // Roll ô hiếm bằng RNG gieo hạt (mulberry32): thống kê 1000 lần độc
    // lập tại PnL=0 phải quanh 20% (dải rộng 10–30%); rng ép 0.99 -> null,
    // rng ép [0,0] -> trúng câu hiếm đầu tiên (tất định).
    {
      const mulberry32 = (a) => () => {
        a |= 0; a = a + 0x6D2B79F5 | 0;
        let t = Math.imul(a ^ a >>> 15, 1 | a);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
      };
      const rngStat = mulberry32(20261209);
      let rareHits = 0;
      for (let i = 0; i < 1000; i++) if (PM2.rollRare(0, rngStat)) rareHits++;
      const rate = rareHits / 1000;
      check('Khấn: mô phỏng 1000 lần roll độc lập tại PnL=0 -> tỉ lệ ô hiếm trong dải 10–30%',
        rate >= 0.10 && rate <= 0.30, `rate=${(rate * 100).toFixed(1)}% (${rareHits}/1000)`);
      check('Khấn: rollRare tất định theo rng tiêm (0.99 -> null; [0,0] -> câu hiếm đầu)',
        PM2.rollRare(0, () => 0.99) === null
          && PM2.rollRare(0, (() => { const s = [0, 0]; return () => s.shift(); })()) === PM2.PRAYER_RARE[0]);
    }
    // Kho kết quả roll ĐANG CHỜ (createPendingRolls): obtain lần 2 không
    // roll lại (dù rollFn khác/PnL đã đổi), consume xong mới roll mới, hai
    // username độc lập.
    {
      const { createPendingRolls } = require('../server/hallRoom');
      const store = createPendingRolls();
      let rollCalls = 0;
      const first = store.obtain('u1', () => { rollCalls++; return PM2.PRAYER_RARE[1]; });
      const second = store.obtain('u1', () => { rollCalls++; return PM2.PRAYER_RARE[3]; });
      check('Pending roll: mở bảng lần 2 trả NGUYÊN kết quả chờ, không roll lại (rollFn chỉ chạy 1 lần)',
        first === second && second.rareText === PM2.PRAYER_RARE[1] && rollCalls === 1,
        `calls=${rollCalls}, rare=${second.rareText}`);
      const other = store.obtain('u2', () => { rollCalls++; return null; });
      check('Pending roll: hai tài khoản không dùng chung kết quả chờ',
        other.rareText === null && store.peek('u1').rareText === PM2.PRAYER_RARE[1] && store.size === 2);
      store.consume('u1');
      const third = store.obtain('u1', () => { rollCalls++; return null; });
      check('Pending roll: sau khi tiêu thụ (khấn xong) lần mở kế mới roll lại',
        store.peek('u1') === third && third.rareText === null && rollCalls === 3 && store.peek('u2') === other,
        `calls=${rollCalls}`);
    }
    // Camera fit-to-frame: khoảng cách tăng theo separation, kẹp min/max,
    // tâm = trung điểm, camera luôn trong sảnh (phía trong phòng).
    const camA = PM2.incenseCamFrame(0, 14.4, 0, 16.6, 72);
    const camB = PM2.incenseCamFrame(3.5, 12.1, 0, 16.6, 72);
    const camFar = PM2.incenseCamFrame(0, -20, 0, 16.6, 72);
    check('Camera khấn: dist tăng theo separation và bị kẹp [4.5, 11]',
      camA.dist >= 4.5 && camB.dist > camA.dist && camFar.dist === 11,
      `d1=${camA.dist.toFixed(2)} d2=${camB.dist.toFixed(2)} dFar=${camFar.dist}`);
    check('Camera khấn: tâm khung = trung điểm người<->lư, camera ở trong sảnh',
      Math.abs(camA.midX) < 1e-9 && Math.abs(camA.midZ - 15.5) < 1e-9
        && Math.abs(camA.camX) <= 18.4 && camA.camZ <= 16.9 && camA.camZ >= -16.8
        && Math.abs(Math.hypot(camA.camX - camA.midX, camA.camZ - camA.midZ) - camA.dist) < 0.01,
      `mid=(${camA.midX},${camA.midZ}) cam=(${camA.camX.toFixed(1)},${camA.camZ.toFixed(1)})`);
    // Navigator: dữ liệu 8 zone đầy đủ + khớp giữa layout server và module.
    const layout2 = require('../server/layout');
    check('Dữ liệu zone dùng chung (giữ phía server): 8 zone, mỗi zone đủ điểm đứng + điểm nhìn + hành động',
      PM2.NAV_ZONES.length === 8 && PM2.NAV_ZONES.every((z) => z.id && z.icon && z.label
        && typeof z.x === 'number' && typeof z.z === 'number'
        && typeof z.lookX === 'number' && typeof z.lookZ === 'number' && z.action
        && (z.action !== 'seat' || !!z.seatId)),
      PM2.NAV_ZONES.map((z) => z.id).join(','));
    check('Dữ liệu zone: bảng zone ở layout server khớp module dùng chung',
      JSON.stringify(layout2.NAV_ZONES) === JSON.stringify(PM2.NAV_ZONES));
    check('Dữ liệu zone: điểm đứng các zone chức năng nằm trong bán kính tương tác của server',
      Math.hypot(PM2.NAV_ZONES.find((z) => z.id === 'incense').x - 0, PM2.NAV_ZONES.find((z) => z.id === 'incense').z - 16.6) <= 5.1
        && Math.hypot(PM2.NAV_ZONES.find((z) => z.id === 'welfare').x - 18.3, PM2.NAV_ZONES.find((z) => z.id === 'welfare').z - 9.8) <= 3.6
        && Math.hypot(PM2.NAV_ZONES.find((z) => z.id === 'may').x - (-17.55), PM2.NAV_ZONES.find((z) => z.id === 'may').z - 10.4) <= 3.4);
    check('Dữ liệu zone: hàm nhận diện cảm ứng thuần (ontouchstart / maxTouchPoints)',
      PM2.isTouchDevice({}, { maxTouchPoints: 0 }) === false
        && PM2.isTouchDevice({ ontouchstart: null }, {}) === true
        && PM2.isTouchDevice({}, { maxTouchPoints: 2 }) === true
        && PM2.isTouchDevice(null, null) === false);
    const fs = require('fs');
    const clientHtml2 = fs.readFileSync(path.join(__dirname, '..', 'client', 'index.html'), 'utf8');
    const clientMain2 = fs.readFileSync(path.join(__dirname, '..', 'client', 'main.js'), 'utf8');
    const clientCss2 = fs.readFileSync(path.join(__dirname, '..', 'client', 'style.css'), 'utf8');
    check('Client: index.html có bảng chọn khấn + nạp prayerMath.js, KHÔNG còn thanh navigator',
      clientHtml2.includes('prayer-overlay') && clientHtml2.includes('prayerMath.js')
        && !clientHtml2.includes('nav-bar'));
    check('Client: main.js có luồng xin bảng khấn + bong bóng lời khấn, KHÔNG còn navGo/body.touch',
      clientMain2.includes("room.send('incense:panel'") && clientMain2.includes('showSpeechBubble')
        && !clientMain2.includes('function navGo') && !clientMain2.includes("classList.add('touch')"));
    check('Client: joystick cảm ứng CÓ MẶT lại (phần tử + handler ontouchstart), CSS không còn ẩn joystick',
      clientHtml2.includes('id="joystick"') && clientMain2.includes("if ('ontouchstart' in window) joyEl.style.display = 'block'")
        && !clientCss2.includes('body.touch #joystick') && !clientCss2.includes('#nav-bar'));
    check('Client: CSS chặn bôi chọn/copy toàn UI (user-select + touch-callout) nhưng chừa input/textarea',
      clientCss2.includes('-webkit-user-select: none') && clientCss2.includes('user-select: none')
        && clientCss2.includes('-webkit-touch-callout: none')
        && /input, textarea\s*\{[^}]*user-select: text/.test(clientCss2));
    check('Client: panel trade có toggle Thị trường/Limit + nút Buy/Sell Limit + danh sách lệnh chờ',
      clientHtml2.includes('tp-type-limit') && clientHtml2.includes('tp-buy-limit')
        && clientHtml2.includes('tp-sell-limit') && clientHtml2.includes('pending-orders')
        && clientMain2.includes("room.send('placeLimit'") && clientMain2.includes("room.send('cancelLimit'")
        && clientMain2.includes("'trade:pending'"));
    check('Client: ghế của zone sofa/meeting tồn tại trong SEATS phía client',
      clientMain2.includes("id: 'sofa_2'") && clientMain2.includes('chair_${SEATS.length}'));
    check('prayerMath.js hai bản server/client giống hệt nhau',
      fs.readFileSync(path.join(__dirname, '..', 'server', 'prayerMath.js'), 'utf8')
        === fs.readFileSync(path.join(__dirname, '..', 'client', 'prayerMath.js'), 'utf8'));
    // Preload khấn (Diego 10/12): client nạp trước nội dung bảng lúc
    // vào sảnh (incense:preload), mở bảng dùng CACHE (0 lần chờ server),
    // DOM nút dựng sẵn một lần (buildPrayerButtons), texture bong bóng
    // giữ trong cache + làm ấm lúc connect (warmupPrayerAssets) và
    // hideSpeechBubble KHÔNG dispose texture đã cache.
    check('Preload client: connect() kích hoạt nạp trước bảng khấn + làm ấm tài nguyên khấn',
      clientMain2.includes("room.send('incense:preload', {})")
        && clientMain2.includes("room.onMessage('incense:preloadData', onPrayerPreloadData)")
        && clientMain2.includes('requestPrayerPreload();')
        && clientMain2.includes('warmupPrayerAssets();'));
    {
      const opStart = clientMain2.indexOf('function openPrayerPanel()');
      const opEnd = opStart >= 0 ? clientMain2.indexOf('\n}', opStart) : -1;
      const opSrc = opStart >= 0 && opEnd > opStart ? clientMain2.slice(opStart, opEnd) : '';
      check('Preload client: mở bảng có cache -> render ngay từ cache, KHÔNG gửi xin server',
        opSrc.includes('if (prayerCache) { renderPrayerPanel(prayerCache); return; }')
          && opSrc.includes("room.send('incense:panel', {})"),
        opSrc ? '' : 'không tìm thấy openPrayerPanel');
      check('Preload client: DOM nút khấn dựng sẵn 1 lần (buildPrayerButtons chạy ngay, render chỉ điền dữ liệu)',
        clientMain2.includes('function buildPrayerButtons()')
          && clientMain2.includes('buildPrayerButtons();')
          && clientMain2.includes('function renderPrayerPanel(data)'));
      const hbStart = clientMain2.indexOf('function hideSpeechBubble');
      const hbEnd = hbStart >= 0 ? clientMain2.indexOf('\n}', hbStart) : -1;
      const hbSrc = hbStart >= 0 && hbEnd > hbStart ? clientMain2.slice(hbStart, hbEnd) : '';
      check('Preload client: texture bong bóng cache trong bubbleTexCache (11 kết hợp) + ẩn bong bóng không dispose texture cache',
        clientMain2.includes('const bubbleTexCache = new Map()')
          && clientMain2.includes('function warmupPrayerAssets()')
          && hbSrc.includes('!isCachedBubbleTex(b.sprite.material.map)'),
        hbSrc ? '' : 'không tìm thấy hideSpeechBubble');
    }
    // Focus ô chat sau khi gửi (vòng phản hồi 09/12): handler submit là
    // đường chung cho cả Enter lẫn nút Gửi — phải kéo focus về ô nhập
    // ngay trong handler và KHÔNG thay mới node ô nhập (không innerHTML
    // trên form); handler cooldown khôi phục nội dung + giữ focus.
    {
      const csStart = clientMain2.indexOf("chatForm.addEventListener('submit'");
      const csEnd = csStart >= 0 ? clientMain2.indexOf('\n});', csStart) : -1;
      const submitSrc = csStart >= 0 && csEnd > csStart ? clientMain2.slice(csStart, csEnd) : '';
      check('Chat: handler gửi tin giữ focus ở ô nhập (focus() trong handler, node ô nhập không bị thay mới)',
        submitSrc.includes("room.send('chat', { text: lastChatText })")
          && submitSrc.includes("chatInput.value = ''")
          && submitSrc.includes('if (chatOpen) chatInput.focus();')
          && !submitSrc.includes('innerHTML'),
        submitSrc ? '' : 'không tìm thấy handler submit của chat-form');
      const cdStart = clientMain2.indexOf("onMessage('chatCooldown'");
      const cdEnd = cdStart >= 0 ? clientMain2.indexOf('});', cdStart) : -1;
      const cdSrc = cdStart >= 0 && cdEnd > cdStart ? clientMain2.slice(cdStart, cdEnd) : '';
      check('Chat: tin bị chặn cooldown -> khôi phục nội dung VÀ giữ focus ở ô nhập',
        cdSrc.includes('chatInput.value = lastChatText')
          && cdSrc.includes('if (chatOpen) chatInput.focus();'),
        cdSrc ? '' : 'không tìm thấy handler chatCooldown');
    }
    // Focus ô chat Mây (Diego duyệt sửa 09/12): setNpcWaiting là điểm duy
    // nhất bật/tắt ô nhập — khi Mây trả lời và ô được bật lại phải kéo
    // focus về (panel đang mở + ô không disabled); phiên kết thúc thì
    // onMayClosed gạt myMaySession=false TRƯỚC setNpcWaiting nên ô vẫn
    // disabled và guard không giành focus.
    {
      const swStart = clientMain2.indexOf('function setNpcWaiting');
      const swEnd = swStart >= 0 ? clientMain2.indexOf('\n}', swStart) : -1;
      const swSrc = swStart >= 0 && swEnd > swStart ? clientMain2.slice(swStart, swEnd) : '';
      check('Mây: setNpcWaiting kéo focus về ô nhập khi bật lại (panel mở + ô enabled)',
        swSrc.includes('npcInput.disabled = waiting || !myMaySession')
          && swSrc.includes('if (!waiting && npcPanelOpen && !npcInput.disabled) npcInput.focus();'),
        swSrc ? '' : 'không tìm thấy setNpcWaiting');
      const rpStart = clientMain2.indexOf('function onMayReply');
      const rpEnd = rpStart >= 0 ? clientMain2.indexOf('\n}', rpStart) : -1;
      const rpSrc = rpStart >= 0 && rpEnd > rpStart ? clientMain2.slice(rpStart, rpEnd) : '';
      check('Mây: đường trả lời (gồm dự phòng/degrade) đi qua setNpcWaiting(false) để bật lại + giữ focus',
        rpSrc.includes("if (msg.kind !== 'remind') setNpcWaiting(false);"),
        rpSrc ? '' : 'không tìm thấy onMayReply');
      const clStart = clientMain2.indexOf('function onMayClosed');
      const clEnd = clStart >= 0 ? clientMain2.indexOf('\n}', clStart) : -1;
      const clSrc = clStart >= 0 && clEnd > clStart ? clientMain2.slice(clStart, clEnd) : '';
      check('Mây: phiên kết thúc KHÔNG giành focus (myMaySession=false trước setNpcWaiting, ô vẫn disabled)',
        clSrc.indexOf('myMaySession = false;') >= 0
          && clSrc.indexOf('myMaySession = false;') < clSrc.indexOf('setNpcWaiting(false)'),
        clSrc ? '' : 'không tìm thấy onMayClosed');
    }

    // Luồng khấn qua server thật: A về gần lư, xin bảng -> server cấp 6
    // câu thường (+ hiếm hoặc không); giả mạo câu hiếm -> denied 'prayer'
    // và KHÔNG tốn cooldown; chọn câu thường -> event mang đúng lời khấn.
    await sleep(900); // hết cooldown 700ms của test từ offer trước
    roomA.send('move', { x: 0, y: 0, z: 13, rotY: 0, anim: 'idle', sitId: '' });
    await sleep(300);
    let panelData = null;
    roomA.onMessage('incense:panelData', (m) => { panelData = m; });
    roomA.send('incense:panel', {});
    const pd = await waitFor(() => panelData, 8000, 'A nhận incense:panelData').catch(() => null);
    check('Khấn: server cấp bảng gồm đúng 6 câu thường; ô hiếm (nếu có) thuộc kho hiếm',
      !!pd && JSON.stringify(pd.common) === JSON.stringify(PM2.PRAYER_COMMON)
        && (pd.rare === null || PM2.PRAYER_RARE.includes(pd.rare)),
      pd ? `rare=${pd.rare}` : 'không có panelData');
    const evCountBeforeForge = incenseEvents.filter((e) => e.displayName === 'Khách vãng lai 1').length;
    const forgedRare = PM2.PRAYER_RARE.find((t) => t !== (pd && pd.rare));
    incenseDenied = null;
    roomA.send('incense:offer', { anim: 'vai', prayer: { text: forgedRare, rare: true } });
    const deniedPrayer = await waitFor(() => incenseDenied, 8000, 'A nhận denied prayer').catch(() => null);
    await sleep(400);
    check('Khấn: giả mạo câu hiếm không được cấp -> denied "prayer", không broadcast',
      !!deniedPrayer && deniedPrayer.reason === 'prayer'
        && incenseEvents.filter((e) => e.displayName === 'Khách vãng lai 1').length === evCountBeforeForge,
      deniedPrayer ? `reason=${deniedPrayer.reason}` : 'không có denied');
    roomA.send('incense:offer', { anim: 'vai', prayer: { text: PM2.PRAYER_COMMON[0], rare: false } });
    const evPrayer = await waitFor(
      () => incenseEvents.filter((e) => e.displayName === 'Khách vãng lai 1' && e.prayer)[0] || null,
      8000, 'B nhận incense:event kèm lời khấn').catch(() => null);
    check('Khấn: mở bảng không chọn không tốn cooldown + chọn câu thường -> event mang đúng câu + rare=false',
      !!evPrayer && evPrayer.prayer.text === PM2.PRAYER_COMMON[0] && evPrayer.prayer.rare === false,
      evPrayer ? JSON.stringify(evPrayer.prayer) : 'không có event kèm prayer');
    // Pending roll (Diego chốt 09/12): mở bảng 5 lần liên tiếp KHÔNG
    // khấn -> cả 5 lần server trả Y HỆT (cờ hiếm + câu hiếm); giả mạo
    // câu hiếm khác kết quả chờ -> denied và kết quả chờ KHÔNG bị tiêu
    // thụ; khấn thật (câu thường) -> tiêu thụ, mở lại được bảng mới.
    await sleep(900); // hết cooldown 700ms của offer vừa rồi
    const panelsA = [];
    roomA.onMessage('incense:panelData', (m) => { panelsA.push(m); });
    const openPanelA = async () => {
      const before = panelsA.length;
      roomA.send('incense:panel', {});
      const got = await waitFor(() => panelsA.length > before ? panelsA[panelsA.length - 1] : null,
        8000, 'A nhận panelData (pending roll)').catch(() => null);
      return got;
    };
    const five = [];
    for (let i = 0; i < 5; i++) five.push(await openPanelA());
    const firstPanel = five[0];
    check('Pending roll: mở bảng 5 lần không khấn -> nội dung giống hệt cả 5 lần (không roll lại)',
      !!firstPanel && five.every((pd) => pd && !pd.error
        && pd.rare === firstPanel.rare && JSON.stringify(pd.common) === JSON.stringify(firstPanel.common)),
      `rare=${firstPanel && firstPanel.rare}`);
    const forgedRare2 = PM2.PRAYER_RARE.find((t) => t !== (firstPanel && firstPanel.rare));
    incenseDenied = null;
    roomA.send('incense:offer', { anim: 'vai', prayer: { text: forgedRare2, rare: true } });
    const deniedForge2 = await waitFor(() => incenseDenied, 8000, 'A nhận denied (pending)').catch(() => null);
    const afterForge = await openPanelA();
    check('Pending roll: giả mạo câu hiếm -> denied "prayer" và kết quả chờ còn nguyên',
      !!deniedForge2 && deniedForge2.reason === 'prayer'
        && !!afterForge && afterForge.rare === firstPanel.rare,
      deniedForge2 ? `reason=${deniedForge2.reason}` : 'không có denied');
    const evCountBeforeConsume = incenseEvents.filter((e) => e.displayName === 'Khách vãng lai 1' && e.prayer).length;
    incenseDenied = null;
    roomA.send('incense:offer', { anim: 'vai', prayer: { text: PM2.PRAYER_COMMON[1], rare: false } });
    const evConsume = await waitFor(
      () => {
        const mine = incenseEvents.filter((e) => e.displayName === 'Khách vãng lai 1' && e.prayer);
        return mine.length > evCountBeforeConsume ? mine[mine.length - 1] : null;
      },
      8000, 'A khấn câu thường (tiêu thụ pending)').catch(() => null);
    await sleep(900); // hết cooldown -> mở lại phải được (roll mới)
    const freshPanel = await openPanelA();
    check('Pending roll: khấn xong -> kết quả chờ bị tiêu thụ, mở lại được bảng (roll mới)',
      !!evConsume && !!freshPanel && !freshPanel.error
        && JSON.stringify(freshPanel.common) === JSON.stringify(PM2.PRAYER_COMMON),
      `ev=${!!evConsume}, denied=${incenseDenied ? incenseDenied.reason : '-'}, fresh.rare=${freshPanel && freshPanel.rare}`);
    // Preload khấn (Diego 10/12) qua server thật bằng tài khoản test5:
    // 'incense:preload' nạp trước nội dung bảng ngay khi vào sảnh —
    // KHÔNG kiểm khoảng cách (đứng ở spawn xa lư vẫn nạp được), kết quả
    // roll GHIM từ thời điểm preload và panel tại lư trả đúng kết quả
    // đó; reconnect (phiên mới, cùng tài khoản) preload lại vẫn nguyên
    // kết quả chờ — không có đường roll lại; giả mạo câu hiếm từ bản
    // nạp sẵn bị denied 'prayer' và không tiêu thụ kết quả chờ; khấn
    // xong thì preload trong cooldown bị từ chối, hết cooldown mới
    // ghim được lượt mới.
    {
      const loginP5 = await login('test5', 'test5');
      const clientP5 = new Client(ENDPOINT);
      let room5 = await clientP5.joinOrCreate('hall', { token: loginP5.body.token });
      const pre5 = [];
      const pan5 = [];
      const den5 = [];
      const hook5 = (r) => {
        r.onMessage('incense:preloadData', (m) => pre5.push(m));
        r.onMessage('incense:panelData', (m) => pan5.push(m));
        r.onMessage('incense:denied', (m) => den5.push(m));
      };
      hook5(room5);
      const nextMsg5 = async (arr, send) => {
        const before = arr.length;
        send();
        return waitFor(() => (arr.length > before ? arr[arr.length - 1] : null), 8000, 'tin preload/panel/denied của test5').catch(() => null);
      };
      // Đang ở spawn (0,0,8) — cách lư 8.6m, NGOÀI bán kính 5.1m.
      room5.send('move', { x: 0, y: 0, z: 8, rotY: 0, anim: 'idle', sitId: '' });
      await sleep(400);
      const pre1 = await nextMsg5(pre5, () => room5.send('incense:preload', {}));
      check('Preload: ở spawn xa lư vẫn nạp được bảng (không kiểm khoảng cách), đủ 6 câu thường + ô hiếm hợp lệ',
        !!pre1 && !pre1.error && JSON.stringify(pre1.common) === JSON.stringify(PM2.PRAYER_COMMON)
          && (pre1.rare === null || PM2.PRAYER_RARE.includes(pre1.rare)),
        pre1 ? `rare=${pre1.rare}` : 'không có preloadData');
      const pre2 = await nextMsg5(pre5, () => room5.send('incense:preload', {}));
      check('Preload: gọi lần 2 trả NGUYÊN kết quả đã ghim (không roll lại)',
        !!pre2 && !!pre1 && pre2.rare === pre1.rare, `rare2=${pre2 && pre2.rare}`);
      const panFar = await nextMsg5(pan5, () => room5.send('incense:panel', {}));
      check('Preload: xin panel tại chỗ xa lư vẫn bị kiểm khoảng cách như cũ (error far)',
        !!panFar && panFar.error === 'far', panFar ? `error=${panFar.error}` : 'không có panelData');
      // Tới gần lư: panel phải trả ĐÚNG nội dung đã preload.
      room5.send('move', { x: 0, y: 0, z: 13, rotY: 0, anim: 'idle', sitId: '' });
      await sleep(400);
      const pan1 = await nextMsg5(pan5, () => room5.send('incense:panel', {}));
      check('Preload: mở bảng tại lư trả đúng nội dung đã nạp trước (cùng một kết quả roll chờ)',
        !!pan1 && !!pre1 && pan1.rare === pre1.rare
          && JSON.stringify(pan1.common) === JSON.stringify(pre1.common),
        `panel.rare=${pan1 && pan1.rare}, preload.rare=${pre1 && pre1.rare}`);
      // Giả mạo câu hiếm khác kết quả đã ghim -> denied 'prayer', kết
      // quả chờ còn nguyên.
      const forged5 = PM2.PRAYER_RARE.find((t) => t !== (pre1 && pre1.rare));
      const denForge5 = await nextMsg5(den5, () => room5.send('incense:offer', { anim: 'vai', prayer: { text: forged5, rare: true } }));
      const panAfterForge = await nextMsg5(pan5, () => room5.send('incense:panel', {}));
      check('Preload: giả mạo câu hiếm từ bản nạp sẵn -> denied "prayer", kết quả chờ còn nguyên',
        !!denForge5 && denForge5.reason === 'prayer' && !!panAfterForge && !!pre1 && panAfterForge.rare === pre1.rare,
        denForge5 ? `reason=${denForge5.reason}` : 'không có denied');
      // Reconnect: rời phòng, vào lại bằng phiên MỚI (cùng tài khoản
      // test5) -> preload lại vẫn NGUYÊN kết quả chờ (khóa theo
      // username phía server sống qua reconnect).
      await room5.leave();
      await sleep(500);
      const loginP5b = await login('test5', 'test5');
      const clientP5b = new Client(ENDPOINT);
      room5 = await clientP5b.joinOrCreate('hall', { token: loginP5b.body.token });
      hook5(room5);
      const pre3 = await nextMsg5(pre5, () => room5.send('incense:preload', {}));
      check('Preload: reconnect (phiên mới, cùng tài khoản) -> vẫn nguyên kết quả chờ, KHÔNG roll lại',
        !!pre3 && !!pre1 && pre3.rare === pre1.rare, `rare3=${pre3 && pre3.rare}`);
      // Khấn thật (câu thường) từ nội dung đã preload -> event
      // broadcast mang đúng lời khấn; kết quả chờ bị tiêu thụ.
      room5.send('move', { x: 0, y: 0, z: 13, rotY: 0, anim: 'idle', sitId: '' });
      await sleep(400);
      const evBefore5 = incenseEvents.filter((e) => e.displayName === 'Khách vãng lai 5').length;
      room5.send('incense:offer', { anim: 'vai', prayer: { text: PM2.PRAYER_COMMON[2], rare: false } });
      const ev5 = await waitFor(() => {
        const mine = incenseEvents.filter((e) => e.displayName === 'Khách vãng lai 5');
        return mine.length > evBefore5 ? mine[mine.length - 1] : null;
      }, 8000, 'B nhận event khấn của test5').catch(() => null);
      check('Preload: khấn câu thường từ bản nạp sẵn -> event mang đúng lời khấn',
        !!ev5 && !!ev5.prayer && ev5.prayer.text === PM2.PRAYER_COMMON[2] && ev5.prayer.rare === false,
        ev5 ? JSON.stringify(ev5.prayer) : 'không có event');
      // Ngay sau khi khấn (cooldown test 700ms): preload bị từ chối
      // cooldown — không ghim roll mới trong lúc chờ.
      const preCd = await nextMsg5(pre5, () => room5.send('incense:preload', {}));
      check('Preload: đang cooldown sau khi khấn -> preload trả error cooldown (không ghim roll mới)',
        !!preCd && preCd.error === 'cooldown' && preCd.remainMs > 0,
        preCd ? `error=${preCd.error}, remainMs=${preCd.remainMs}` : 'không có preloadData');
      await sleep(900); // hết cooldown 700ms của test
      const pre4 = await nextMsg5(pre5, () => room5.send('incense:preload', {}));
      check('Preload: hết cooldown -> nạp lại được bảng mới (roll cũ đã tiêu thụ, ghim lượt mới)',
        !!pre4 && !pre4.error && JSON.stringify(pre4.common) === JSON.stringify(PM2.PRAYER_COMMON),
        pre4 ? `rare=${pre4.rare}` : 'không có preloadData');
      await room5.leave();
      await sleep(300);
    }
    // Teleport kiểu navigator: A "nhảy" tới điểm zone Màn hình lớn bằng
    // move thường -> B thấy A ở đúng điểm đó qua state đồng bộ.
    const screenZone = PM2.NAV_ZONES.find((z) => z.id === 'screen');
    roomA.send('move', { x: screenZone.x, y: 0, z: screenZone.z, rotY: 0, anim: 'idle', sitId: '' });
    const aAtZone = await waitFor(() => {
      const p = roomB.state.players.get(roomA.sessionId);
      return p && Math.hypot(p.x - screenZone.x, p.z - screenZone.z) < 0.6 ? p : null;
    }, 8000, 'B thấy A tại điểm zone screen').catch(() => null);
    check('Di chuyển: vị trí nhảy qua move khớp cho client khác (điểm zone Màn hình lớn)',
      !!aAtZone, aAtZone ? `A=(${aAtZone.x.toFixed(1)},${aAtZone.z.toFixed(1)})` : 'chưa đồng bộ');
    roomA.send('move', { x: 0, y: 0, z: 13, rotY: 0, anim: 'idle', sitId: '' });
    await sleep(300);

    // --- NPC Mây: phiên trò chuyện ở quầy cafe (npcMay.js) — tối đa 3
    // phiên SONG SONG (nâng cấp 08/12/2026): A + B mở cùng lúc, chat độc
    // lập; C mở luồng 3/3; D bị busy; nhả khe theo npc:end/disconnect ---
    const npcA = { opened: null, replies: [], errors: [], statuses: [] };
    roomA.onMessage('npc:opened', (m) => { npcA.opened = m; });
    roomA.onMessage('npc:reply', (m) => { npcA.replies.push(m); });
    roomA.onMessage('npc:error', (m) => { npcA.errors.push(m); });
    roomA.onMessage('npc:status', (m) => { npcA.statuses.push(m); });
    const npcB = { opened: null, replies: [], errors: [] };
    roomB.onMessage('npc:opened', (m) => { npcB.opened = m; });
    roomB.onMessage('npc:reply', (m) => { npcB.replies.push(m); });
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

    // B tới quầy mở phiên trong lúc A đang nói chuyện -> ĐƯỢC mở phiên
    // SONG SONG (luồng 2/3 — nâng cấp đa phiên 08/12/2026), câu chào riêng
    roomB.send('move', { x: -16.8, y: 0, z: 9.0, rotY: -1.4, anim: 'idle', sitId: '' });
    await sleep(500);
    roomB.send('npc:open', {});
    const openedPar = await waitFor(() => npcB.opened, 8000, 'B mở phiên song song với A').catch(() => null);
    check('Mây: B mở phiên SONG SONG với A (luồng 2/3) + câu chào riêng, không bị busy',
      !!openedPar && typeof openedPar.greeting === 'string' && openedPar.greeting.length > 10
        && !npcB.errors.find((e) => e.code === 'busy'),
      openedPar ? openedPar.greeting : 'không mở được');

    // A gọi món trong menu -> Mây xác nhận đúng món (và ghi nhớ món quen)
    roomA.send('npc:say', { text: 'Cho anh một bạc xỉu ít đường' });
    const repOrder = await waitFor(() => npcA.replies.find((r) => /bạc xỉu/i.test(r.text || '')), 8000, 'Mây xác nhận món').catch(() => null);
    check('Mây: gọi bạc xỉu -> xác nhận đúng món', !!repOrder, repOrder ? repOrder.text : '');

    // B gọi món KHÁC trong phiên của mình -> B nhận xác nhận của B; phiên
    // của A không lẫn tin của B (hai phiên độc lập thật sự)
    roomB.send('npc:say', { text: 'Cho anh một trà đào' });
    const repBOrder = await waitFor(() => npcB.replies.find((r) => /trà đào/i.test(r.text || '')), 8000, 'B nhận xác nhận trà đào').catch(() => null);
    check('Mây: B gọi trà đào trong phiên riêng -> nhận xác nhận đúng món', !!repBOrder, repBOrder ? repBOrder.text : '');
    check('Mây: phiên của A KHÔNG lẫn tin của B', !npcA.replies.some((r) => /trà đào/i.test(r.text || '')));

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
    const repCrowd = await waitFor(() => npcA.replies.find((r) => /2 người chơi/.test(r.text || '') && /Khách vãng lai 2/.test(r.text || '')), 8000, 'Mây trả lời số người trong sảnh').catch(() => null);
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

    // A đóng bảng (tạm rời 60s): phiên của B vẫn sống bình thường (B cảm
    // ơn -> vẫn có trả lời); A quay lại -> resume đúng phiên cũ của A
    roomA.send('npc:away', {});
    await sleep(400);
    roomB.send('npc:say', { text: 'Cảm ơn em nhiều' });
    const repBThanks = await waitFor(() => npcB.replies.find((r) => /Không có gì/.test(r.text || '')), 8000, 'B vẫn chat được khi A tạm rời').catch(() => null);
    check('Mây: A tạm rời — phiên của B vẫn sống (B chat tiếp được)', !!repBThanks, repBThanks ? repBThanks.text : '');
    npcA.opened = null;
    roomA.send('npc:open', {});
    const resumed = await waitFor(() => npcA.opened, 8000, 'A resume phiên với Mây').catch(() => null);
    check('Mây: A quay lại trong 60s -> resume đúng phiên cũ', !!resumed && resumed.resumed === true && (resumed.history || []).length >= 3,
      resumed ? `history=${(resumed.history || []).length} tin` : 'không resume được');

    // C (test3) vào mở luồng 3/3; D (test4) là người thứ 4 -> 'busy'.
    // npc:status phải báo đúng active/max/busy. B kết thúc phiên -> D mở
    // được ngay (nhả khe theo npc:end).
    const loginC = await login('test3', 'test3');
    const loginD2 = await login('test4', 'test4');
    const clientC = new Client(ENDPOINT);
    const roomC = await clientC.joinOrCreate('hall', { token: loginC.body.token });
    const clientD2 = new Client(ENDPOINT);
    const roomD2 = await clientD2.joinOrCreate('hall', { token: loginD2.body.token });
    const npcC = { opened: null, errors: [] };
    roomC.onMessage('npc:opened', (m) => { npcC.opened = m; });
    roomC.onMessage('npc:error', (m) => { npcC.errors.push(m); });
    const npcD = { opened: null, errors: [] };
    roomD2.onMessage('npc:opened', (m) => { npcD.opened = m; });
    roomD2.onMessage('npc:error', (m) => { npcD.errors.push(m); });
    roomC.send('move', { x: -17.2, y: 0, z: 11.2, rotY: -1.2, anim: 'idle', sitId: '' });
    roomD2.send('move', { x: -16.6, y: 0, z: 9.6, rotY: -1.4, anim: 'idle', sitId: '' });
    await sleep(500);
    roomC.send('npc:open', {});
    const openedC = await waitFor(() => npcC.opened, 8000, 'C mở phiên (luồng 3/3)').catch(() => null);
    check('Mây: C mở được phiên thứ 3 (đủ 3/3 luồng song song)',
      !!openedC && typeof openedC.greeting === 'string' && openedC.greeting.length > 10,
      openedC ? openedC.greeting : 'không mở được');
    const stFull = await waitFor(() => npcA.statuses.find((s) => s.active === 3 && s.max === 3 && s.busy === true), 8000, 'npc:status báo 3/3').catch(() => null);
    check('Mây: npc:status báo active=3, max=3, busy=true khi đầy', !!stFull, stFull ? JSON.stringify(stFull) : 'không thấy status 3/3');
    roomD2.send('npc:open', {});
    const errBusyD = await waitFor(() => npcD.errors.find((e) => e.code === 'busy'), 8000, 'D bị busy khi đầy 3/3').catch(() => null);
    check('Mây: D (người thứ 4) -> busy khi đã đầy 3/3', !!errBusyD && !npcD.opened, errBusyD ? errBusyD.msg : '');
    roomB.send('npc:end', {});
    await sleep(500);
    roomD2.send('npc:open', {});
    const openedD = await waitFor(() => npcD.opened, 8000, 'D mở phiên sau khi B nhả khe').catch(() => null);
    check('Mây: một phiên kết thúc (npc:end) -> người chờ (D) mở được ngay',
      !!openedD && typeof openedD.greeting === 'string' && openedD.greeting.length > 10,
      openedD ? openedD.greeting : 'không mở được');

    // A rời phòng (disconnect) -> phiên của A nhả khe ngay; B (vừa kết
    // thúc phiên lúc nãy) mở lại được
    await roomA.leave();
    await sleep(600);
    npcB.opened = null;
    roomB.send('npc:open', {});
    const openedB2 = await waitFor(() => npcB.opened, 8000, 'B mở lại sau khi A rời phòng').catch(() => null);
    check('Mây: A rời phòng (disconnect) -> nhả khe, B mở lại phiên được',
      !!openedB2 && typeof openedB2.greeting === 'string' && openedB2.greeting.length > 10,
      openedB2 ? openedB2.greeting : 'không mở được');
    // Dọn dẹp: đóng các phiên còn lại, C/D rời phòng
    roomB.send('npc:end', {});
    roomC.send('npc:end', {});
    roomD2.send('npc:end', {});
    await sleep(300);
    await roomC.leave();
    await roomD2.leave();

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

    // --- Server 4: NPC_BRAIN=mwapi -> Mây gọi API TRỰC TIẾP phía server ---
    // MWAPI_BASE_URL trỏ vào MOCK Anthropic Messages API chạy ngay trong
    // tiến trình test (KHÔNG dùng key thật): mock ghi lại mọi request để
    // khẳng định system prompt/ngữ cảnh/history, và có công tắc ép lỗi 500
    // để kiểm chứng câu dự phòng + degrade về scripted sau 3 lượt lỗi.
    const MOCK_PORT = 2581;
    const mockState = { requests: [], fail: false };
    const mockServer = http.createServer((req, res) => {
      if (req.method === 'POST' && req.url === '/v1/messages') {
        let raw = '';
        req.on('data', (c) => { raw += c; });
        req.on('end', () => {
          let body = {};
          try { body = JSON.parse(raw || '{}'); } catch { /* body hỏng -> cứ ghi lại */ }
          mockState.requests.push({
            body,
            auth: req.headers['authorization'] || '',
            anthropicVersion: req.headers['anthropic-version'] || '',
          });
          if (mockState.fail) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: { message: 'mock ép lỗi 500' } }));
            return;
          }
          const lastUser = [...(body.messages || [])].reverse().find((m) => m.role === 'user');
          const isOpen = !!lastUser && /chào khách/.test(String(lastUser.content || ''));
          const text = isOpen ? 'MOCK-GREETING: Chào anh, em là Mây.' : 'MOCK-REPLY: Em nghe rồi.';
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            id: 'msg_mock', type: 'message', role: 'assistant', model: body.model || 'mock',
            content: [{ type: 'text', text }],
            stop_reason: 'end_turn',
            usage: { input_tokens: 4200, output_tokens: 10 },
          }));
        });
      } else {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end('{}');
      }
    });
    await new Promise((r) => mockServer.listen(MOCK_PORT, r));

    const PORT4 = 2580;
    const BASE4 = `http://localhost:${PORT4}`;
    const server4 = spawn('node', [path.join(__dirname, '..', 'server', 'index.js')], {
      env: {
        ...process.env, PORT: String(PORT4), NPC_BRAIN: 'mwapi',
        MWAPI_KEY: 'mock-key-123', MWAPI_BASE_URL: `http://localhost:${MOCK_PORT}`,
        MWAPI_MODEL: 'mock-model-1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    server4.stderr.on('data', (d) => process.stderr.write('[server4-err] ' + d));
    try {
      const start4 = Date.now();
      for (;;) {
        try { const r = await fetch(`${BASE4}/health`); if (r.ok) break; } catch {}
        if (Date.now() - start4 > 15000) throw new Error('Server 4 không lên sau 15s');
        await sleep(300);
      }
      const login4 = async (username, password) => {
        const r = await fetch(`${BASE4}/login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });
        return { status: r.status, body: await r.json().catch(() => ({})) };
      };

      const loginW = await login4('test1', 'test1');
      const clientW = new Client(`ws://localhost:${PORT4}`);
      const roomW = await clientW.joinOrCreate('hall', { token: loginW.body.token });
      const mayW = { opened: null, replies: [] };
      roomW.onMessage('npc:opened', (m) => { mayW.opened = m; });
      roomW.onMessage('npc:reply', (m) => { mayW.replies.push(m); });
      roomW.send('move', { x: -17.0, y: 0, z: 10.4, rotY: -1.2, anim: 'idle', sitId: '' });
      await sleep(500);
      roomW.send('npc:open', {});
      const opened4 = await waitFor(() => mayW.opened, 8000, 'mở phiên mwapi mode').catch(() => null);
      check('MWAPI: mở phiên -> opened ở chế độ brain (không có câu chào kịch bản)',
        !!opened4 && opened4.brain === true && !opened4.greeting,
        opened4 ? `brain=${opened4.brain}` : 'không mở được');

      // (a) Câu chào do API soạn: client nhận đúng text mock trả
      const greetW = await waitFor(() => mayW.replies.find((r) => r.text === 'MOCK-GREETING: Chào anh, em là Mây.'),
        8000, 'client nhận câu chào từ MWAPI mock').catch(() => null);
      check('MWAPI: mở phiên -> client nhận câu chào do API trả', !!greetW, greetW ? greetW.text : 'không nhận được');

      // (a2) Mock nhận đúng request: model theo env, Bearer key, header
      // anthropic-version, system prompt có hồ sơ (menu) + ngữ cảnh khách.
      const req0 = mockState.requests[0];
      check('MWAPI: request mở phiên tới mock đúng model/key/header + system có hồ sơ và ngữ cảnh khách',
        !!req0 && req0.body.model === 'mock-model-1'
          && req0.auth === 'Bearer mock-key-123'
          && req0.anthropicVersion === '2023-06-01'
          && typeof req0.body.system === 'string'
          && req0.body.system.includes('bạc xỉu')
          && req0.body.system.includes('test1')
          && Array.isArray(req0.body.messages) && req0.body.messages.length === 1
          && req0.body.messages[0].role === 'user',
        req0 ? `model=${req0.body.model}, system=${(req0.body.system || '').length} ký tự` : 'mock chưa nhận request');

      // Chẩn đoán não qua /npc/inbox (chỉ khi có mật khẩu admin)
      if (ADMIN_PW) {
        const loginAdmin4 = await login4('admin', ADMIN_PW);
        const inbox4 = await fetch(`${BASE4}/npc/inbox`, { headers: { 'X-Auth-Token': loginAdmin4.body.token } });
        const inbox4Body = await inbox4.json().catch(() => ({}));
        check('MWAPI: /npc/inbox báo brain=false + brainMode=mwapi, envelopes rỗng',
          inbox4.status === 200 && inbox4Body.brain === false && inbox4Body.brainMode === 'mwapi'
            && Array.isArray(inbox4Body.envelopes) && inbox4Body.envelopes.length === 0,
          `brain=${inbox4Body.brain}, brainMode=${inbox4Body.brainMode}`);
      } else {
        console.log('SKIP  MWAPI: ca brainMode qua /npc/inbox (thiếu env HALL_ADMIN_PASSWORD)');
      }

      // (b) Khách nói -> mock nhận history đúng (có câu chào ở vai assistant
      // trong quá khứ của phiên — ở đây history rút gọn bắt đầu từ tin khách
      // đầu, và lượt sau phải thấy cả hai phía) -> client nhận reply của mock.
      roomW.send('npc:say', { text: 'Cho anh một latte đá' });
      const repW1 = await waitFor(() => mayW.replies.find((r) => r.text === 'MOCK-REPLY: Em nghe rồi.'),
        8000, 'client nhận trả lời MWAPI lượt 1').catch(() => null);
      check('MWAPI: khách gọi latte -> client nhận đúng text API trả', !!repW1, repW1 ? repW1.text : 'không nhận được');
      const req1 = mockState.requests[1];
      check('MWAPI: request lượt 2 mang tin khách mới ở cuối (role user)',
        !!req1 && Array.isArray(req1.body.messages)
          && req1.body.messages[req1.body.messages.length - 1].role === 'user'
          && /latte/i.test(req1.body.messages[req1.body.messages.length - 1].content || ''),
        req1 ? `messages=${(req1.body.messages || []).length}` : 'mock chưa nhận request 2');

      roomW.send('npc:say', { text: 'Sảnh hôm nay có đông không em' });
      await waitFor(() => mayW.replies.filter((r) => r.text === 'MOCK-REPLY: Em nghe rồi.').length >= 2,
        8000, 'client nhận trả lời MWAPI lượt 2').catch(() => null);
      const req2 = mockState.requests[2];
      const histOk = !!req2 && (req2.body.messages || []).some((m) => m.role === 'assistant' && /MOCK-REPLY/.test(m.content || ''))
        && (req2.body.messages || []).some((m) => m.role === 'user' && /latte/i.test(m.content || ''));
      check('MWAPI: request lượt 3 mang history có cả phía khách (latte) và phía Mây (MOCK-REPLY)',
        histOk, req2 ? `messages=${(req2.body.messages || []).length}` : 'mock chưa nhận request 3');

      // (c) Mock ép lỗi 500 -> client nhận câu dự phòng cơ học, phiên KHÔNG
      // chết; mock khỏe lại -> nói tiếp được bằng API.
      mockState.fail = true;
      roomW.send('npc:say', { text: 'Em ơi còn đó không' });
      const repFallback = await waitFor(() => mayW.replies.find((r) => /bận tay|pha dở tay/.test(r.text || '')),
        8000, 'client nhận câu dự phòng khi API lỗi').catch(() => null);
      check('MWAPI: API lỗi -> client nhận câu dự phòng trong vai, phiên vẫn sống',
        !!repFallback, repFallback ? repFallback.text : 'không nhận được câu dự phòng');
      mockState.fail = false;
      roomW.send('npc:say', { text: 'Anh quay lại rồi đây' });
      const repBack = await waitFor(() => mayW.replies.filter((r) => r.text === 'MOCK-REPLY: Em nghe rồi.').length >= 3,
        8000, 'client nhận trả lời API sau khi mock khỏe lại').catch(() => null);
      check('MWAPI: API khỏe lại -> phiên nói tiếp bằng API như thường', !!repBack);

      // Degrade: 3 lượt lỗi LIÊN TIẾP -> lượt sau do scripted engine trả
      // (mock không nhận thêm request nào cho lượt đó).
      mockState.fail = true;
      const fallbackCount = () => mayW.replies.filter((r) => /bận tay|pha dở tay/.test(r.text || '')).length;
      const fbBefore = fallbackCount();
      for (const [i, txt] of ['Câu thứ nhất đây em', 'Câu thứ hai khác nhé', 'Câu thứ ba nữa này'].entries()) {
        roomW.send('npc:say', { text: txt });
        await waitFor(() => fallbackCount() >= fbBefore + i + 1, 8000, `câu dự phòng thứ ${i + 1} khi degrade`).catch(() => null);
      }
      check('MWAPI: 3 lượt lỗi liên tiếp -> cả 3 đều có câu dự phòng', fallbackCount() >= fbBefore + 3,
        `fallback=${fallbackCount() - fbBefore}`);
      const reqCountBeforeDegraded = mockState.requests.length;
      roomW.send('npc:say', { text: 'Cho anh bạc xỉu' });
      const repDegraded = await waitFor(() => mayW.replies.find((r) => /Bạc xỉu/.test(r.text || '') && /có ngay|vẫn như cũ/.test(r.text || '')),
        8000, 'lượt degrade do scripted trả').catch(() => null);
      await sleep(1200);
      check('MWAPI: sau 3 lượt lỗi, lượt kế do SCRIPTED trả (mock không nhận thêm request)',
        !!repDegraded && mockState.requests.length === reqCountBeforeDegraded,
        repDegraded ? repDegraded.text : 'không thấy câu scripted');

      roomW.send('npc:end', {});
      await sleep(300);
      await roomW.leave();

      // (d) HAI PHIÊN SONG SONG qua mock API (test2 + test3 mở cùng lúc):
      // cả hai đều nhận câu chào API; request của phiên nào phải mang
      // system ngữ cảnh của khách đó và history CHỈ chứa tin của phiên đó
      // (không lẫn món của phiên kia).
      mockState.fail = false;
      const loginW2 = await login4('test2', 'test2');
      const loginW3 = await login4('test3', 'test3');
      const clientW2 = new Client(`ws://localhost:${PORT4}`);
      const roomW2 = await clientW2.joinOrCreate('hall', { token: loginW2.body.token });
      const clientW3 = new Client(`ws://localhost:${PORT4}`);
      const roomW3 = await clientW3.joinOrCreate('hall', { token: loginW3.body.token });
      const mayW2 = { opened: null, replies: [] };
      roomW2.onMessage('npc:opened', (m) => { mayW2.opened = m; });
      roomW2.onMessage('npc:reply', (m) => { mayW2.replies.push(m); });
      const mayW3 = { opened: null, replies: [] };
      roomW3.onMessage('npc:opened', (m) => { mayW3.opened = m; });
      roomW3.onMessage('npc:reply', (m) => { mayW3.replies.push(m); });
      roomW2.send('move', { x: -17.0, y: 0, z: 10.4, rotY: -1.2, anim: 'idle', sitId: '' });
      roomW3.send('move', { x: -16.8, y: 0, z: 9.2, rotY: -1.4, anim: 'idle', sitId: '' });
      await sleep(500);
      const reqBeforePar = mockState.requests.length;
      roomW2.send('npc:open', {});
      roomW3.send('npc:open', {});
      const greetW2 = await waitFor(() => mayW2.replies.find((r) => r.text === 'MOCK-GREETING: Chào anh, em là Mây.'),
        8000, 'phiên song song test2 nhận chào mock').catch(() => null);
      const greetW3 = await waitFor(() => mayW3.replies.find((r) => r.text === 'MOCK-GREETING: Chào anh, em là Mây.'),
        8000, 'phiên song song test3 nhận chào mock').catch(() => null);
      check('MWAPI đa phiên: 2 khách mở 2 phiên CÙNG LÚC đều nhận câu chào API', !!greetW2 && !!greetW3);
      roomW2.send('npc:say', { text: 'Cho anh một espresso' });
      roomW3.send('npc:say', { text: 'Cho anh một cacao nóng' });
      const repPar2 = await waitFor(() => mayW2.replies.find((r) => r.text === 'MOCK-REPLY: Em nghe rồi.'),
        8000, 'phiên test2 nhận reply mock').catch(() => null);
      const repPar3 = await waitFor(() => mayW3.replies.find((r) => r.text === 'MOCK-REPLY: Em nghe rồi.'),
        8000, 'phiên test3 nhận reply mock').catch(() => null);
      check('MWAPI đa phiên: cả 2 phiên đều nhận trả lời API cho lượt của mình', !!repPar2 && !!repPar3);
      const parReqs = mockState.requests.slice(reqBeforePar);
      const lastUserOf = (req) => {
        const ms = (req && req.body.messages) || [];
        const u = [...ms].reverse().find((m) => m.role === 'user');
        return u ? String(u.content || '') : '';
      };
      const reqEsp = parReqs.find((r) => /espresso/i.test(lastUserOf(r)));
      const reqCacao = parReqs.find((r) => /cacao/i.test(lastUserOf(r)));
      check('MWAPI đa phiên: request phiên espresso mang ngữ cảnh test2, history KHÔNG chứa cacao',
        !!reqEsp && (reqEsp.body.system || '').includes('test2')
          && !/cacao/i.test(JSON.stringify(reqEsp.body.messages || [])),
        reqEsp ? 'đúng phiên test2' : 'không thấy request espresso');
      check('MWAPI đa phiên: request phiên cacao mang ngữ cảnh test3, history KHÔNG chứa espresso',
        !!reqCacao && (reqCacao.body.system || '').includes('test3')
          && !/espresso/i.test(JSON.stringify(reqCacao.body.messages || [])),
        reqCacao ? 'đúng phiên test3' : 'không thấy request cacao');
      roomW2.send('npc:end', {});
      roomW3.send('npc:end', {});
      await sleep(300);
      await roomW2.leave();
      await roomW3.leave();
    } finally {
      server4.kill('SIGTERM');
      mockServer.close();
    }

    // --- Server 5: NPC_BRAIN=mwapi nhưng THIẾU MWAPI_KEY -> scripted ---
    const PORT5 = 2582;
    const BASE5 = `http://localhost:${PORT5}`;
    const env5 = { ...process.env, PORT: String(PORT5), NPC_BRAIN: 'mwapi' };
    delete env5.MWAPI_KEY;
    delete env5.MWAPI_BASE_URL;
    delete env5.MWAPI_MODEL;
    const server5 = spawn('node', [path.join(__dirname, '..', 'server', 'index.js')], {
      env: env5,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    server5.stderr.on('data', (d) => process.stderr.write('[server5-err] ' + d));
    try {
      const start5 = Date.now();
      for (;;) {
        try { const r = await fetch(`${BASE5}/health`); if (r.ok) break; } catch {}
        if (Date.now() - start5 > 15000) throw new Error('Server 5 không lên sau 15s');
        await sleep(300);
      }
      const login5 = async (username, password) => {
        const r = await fetch(`${BASE5}/login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });
        return { status: r.status, body: await r.json().catch(() => ({})) };
      };
      if (ADMIN_PW) {
        const loginAdmin5 = await login5('admin', ADMIN_PW);
        const inbox5 = await fetch(`${BASE5}/npc/inbox`, { headers: { 'X-Auth-Token': loginAdmin5.body.token } });
        const inbox5Body = await inbox5.json().catch(() => ({}));
        check('MWAPI thiếu key: /npc/inbox báo brainMode=scripted',
          inbox5.status === 200 && inbox5Body.brainMode === 'scripted' && inbox5Body.brain === false,
          `brainMode=${inbox5Body.brainMode}`);
      }
      const loginS5 = await login5('test2', 'test2');
      const clientS5 = new Client(`ws://localhost:${PORT5}`);
      const roomS5 = await clientS5.joinOrCreate('hall', { token: loginS5.body.token });
      const mayS5 = { opened: null, replies: [] };
      roomS5.onMessage('npc:opened', (m) => { mayS5.opened = m; });
      roomS5.onMessage('npc:reply', (m) => { mayS5.replies.push(m); });
      roomS5.send('move', { x: -17.0, y: 0, z: 10.4, rotY: -1.2, anim: 'idle', sitId: '' });
      await sleep(500);
      roomS5.send('npc:open', {});
      const opened5 = await waitFor(() => mayS5.opened, 8000, 'mở phiên server 5').catch(() => null);
      check('MWAPI thiếu key: mở phiên -> câu chào SCRIPTED như cũ (không phải brain mode)',
        !!opened5 && typeof opened5.greeting === 'string' && opened5.greeting.length > 10 && !opened5.brain,
        opened5 ? opened5.greeting : 'không mở được');
      roomS5.send('npc:say', { text: 'Cho anh một latte' });
      // Trí nhớ khách bền qua các lần chạy test: nếu test2 đã có món quen là
      // latte từ lần chạy trước, scripted trả dạng "vẫn như cũ" thay vì
      // "có ngay" — cả hai đều là xác nhận đúng của engine kịch bản.
      const repS5 = await waitFor(() => mayS5.replies.find((r) => /Latte/.test(r.text || '') && /có ngay|vẫn như cũ/.test(r.text || '')),
        8000, 'scripted xác nhận latte ở server 5').catch(() => null);
      check('MWAPI thiếu key: gọi latte -> scripted xác nhận như cũ', !!repS5, repS5 ? repS5.text : '');
      roomS5.send('npc:end', {});
      await sleep(300);
      await roomS5.leave();
    } finally {
      server5.kill('SIGTERM');
    }
    // --- Mục 5: Bot Telegram + tài khoản DB (unit + webhook mock) ---
    {
      const { createDb } = require('../server/db');
      const { createDbAccounts } = require('../server/dbAccounts');
      const udb = createDb({ forceMemory: true });
      await udb.init();
      const ua = createDbAccounts(udb);
      const r1 = await ua.registerByTelegram(555001, 'Alice_Wonder');
      check('DB unit: /start mới -> tạo tài khoản, username từ tg username, mật khẩu 12 ký tự sạch',
        r1.created && r1.account.login_username === 'alice_wonder'
        && typeof r1.password === 'string' && r1.password.length === 12 && !/[0O1lI]/.test(r1.password),
        `user=${r1.account && r1.account.login_username}`);
      const r2 = await ua.registerByTelegram(555001, 'Alice_Wonder');
      check('DB unit: trùng tg_id -> trả tài khoản cũ, KHÔNG cấp mật khẩu mới',
        !r2.created && r2.password === null && r2.account.login_username === 'alice_wonder');
      const r3 = await ua.registerByTelegram(555002, 'alice_wonder');
      check('DB unit: tg username bị trùng -> sinh username biến thể khác',
        r3.created && r3.account.login_username !== 'alice_wonder', `user=${r3.account.login_username}`);
      const rAdmin = await ua.registerByTelegram(555003, 'admin');
      check('DB unit: tg username trùng tài khoản cứng (admin) -> không được dùng',
        rAdmin.created && rAdmin.account.login_username !== 'admin', `user=${rAdmin.account.login_username}`);
      const vOk = await ua.verifyLogin('alice_wonder', r1.password);
      check('DB unit: verifyLogin đúng mật khẩu -> phiên needsName=true',
        !!vOk && !!vOk.token && vOk.needsName === true);
      const vBad = await ua.verifyLogin('alice_wonder', 'sai-mat-khau');
      check('DB unit: verifyLogin sai mật khẩu -> null', vBad === null);
      const named = await ua.setDisplayName(r1.account.id, 'Alice Nguyen');
      check('DB unit: đặt tên lần 1 OK', named.display_name === 'Alice Nguyen');
      let code2 = '';
      try { await ua.setDisplayName(r1.account.id, 'Ten Khac'); } catch (e) { code2 = e.code; }
      check('DB unit: đặt tên lần 2 bị từ chối tuyệt đối (ALREADY_SET)', code2 === 'ALREADY_SET', code2);
      let codeDup = '';
      try { await ua.setDisplayName(r3.account.id, 'alice nguyen'); } catch (e) { codeDup = e.code; }
      check('DB unit: trùng tên khác hoa/thường bị từ chối (UNIQUE_NAME)', codeDup === 'UNIQUE_NAME', codeDup);
      let codeInv = '';
      try { await ua.setDisplayName(r3.account.id, 'ab'); } catch (e) { codeInv = e.code; }
      check('DB unit: tên sai quy tắc bị từ chối (INVALID_NAME)', codeInv === 'INVALID_NAME', codeInv);
      const rp = await ua.resetPasswordByTelegram(555001);
      const vOld = await ua.verifyLogin('alice_wonder', r1.password);
      const vNew = await ua.verifyLogin('alice_wonder', rp.password);
      check('DB unit: resetpass -> mật khẩu cũ chết, mật khẩu mới dùng được',
        !!rp && vOld === null && !!vNew && vNew.needsName === false);
    }

    // --- Tên đăng nhập + mật khẩu TỰ CHỌN qua bot (dbAccounts) ---
    {
      const { createDb } = require('../server/db');
      const { createDbAccounts } = require('../server/dbAccounts');
      const cdb = createDb({ forceMemory: true });
      await cdb.init();
      const ca = createDbAccounts(cdb);
      const f1 = await ca.checkChosenUsername('Diego_Test');
      check('Bot unit: username viết hoa -> reason=case + có gợi ý',
        !f1.ok && f1.reason === 'case' && !!f1.suggestion, JSON.stringify(f1));
      const f2 = await ca.checkChosenUsername('ab');
      check('Bot unit: username quá ngắn -> reason=length', !f2.ok && f2.reason === 'length');
      const f3 = await ca.checkChosenUsername('ten dep!');
      check('Bot unit: username có khoảng trắng/ký tự lạ -> reason=chars', !f3.ok && f3.reason === 'chars');
      const f4 = await ca.checkChosenUsername('admin');
      check('Bot unit: username "admin" -> reason=reserved', !f4.ok && f4.reason === 'reserved');
      const okA = await ca.checkChosenUsername('diego_dep');
      check('Bot unit: username hợp lệ + đang trống -> ok', okA.ok === true && okA.username === 'diego_dep');
      const rc = await ca.registerWithCredentials(888001, 'diego_dep', 'diego_dep', 'matkhau_tu_chon');
      check('Bot unit: registerWithCredentials tạo tài khoản bằng mật khẩu tự chọn', rc.created === true);
      const rcDup = await ca.registerWithCredentials(888001, 'diego_dep', 'diego_dep', 'khac_12345');
      check('Bot unit: registerWithCredentials trùng tg_id -> created=false, không đổi mật khẩu',
        rcDup.created === false);
      const f5 = await ca.checkChosenUsername('diego_dep');
      check('Bot unit: username đã có người dùng -> reason=taken + gợi ý khác tên gốc',
        !f5.ok && f5.reason === 'taken' && !!f5.suggestion && f5.suggestion !== 'diego_dep', JSON.stringify(f5));
      const vChosen = await ca.verifyLogin('diego_dep', 'matkhau_tu_chon');
      check('Bot unit: đăng nhập web bằng mật khẩu TỰ CHỌN được', !!vChosen && vChosen.needsName === true);
      const sp = await ca.setPasswordByTelegram(888001, 'mk_moi_456');
      const vOldC = await ca.verifyLogin('diego_dep', 'matkhau_tu_chon');
      const vNewC = await ca.verifyLogin('diego_dep', 'mk_moi_456');
      check('Bot unit: setPasswordByTelegram -> mật khẩu cũ chết ngay, mới dùng được',
        !!sp && vOldC === null && !!vNewC);
    }

    // --- Trang đăng nhập: link bot Telegram + script tradeMath ---
    {
      const fs = require('fs');
      const html = fs.readFileSync(path.join(__dirname, '..', 'client', 'index.html'), 'utf8');
      check('Login: có nút "Đăng ký bằng Telegram" trỏ thẳng t.me/Dangki_tradinghall_bot (tab mới)',
        html.includes('href="https://t.me/Dangki_tradinghall_bot"') && html.includes('target="_blank"')
        && html.includes('Đăng ký bằng Telegram'));
      check('Login: client nạp tradeMath.js (hàm quy đổi dùng chung với server)',
        html.includes('src="./tradeMath.js"'));
    }

    // --- TradeMath: quy đổi giá <-> PnL hai chiều, cả BUY lẫn SELL ---
    {
      const TM = require('../server/tradeMath');
      const near = (a, b) => Math.abs(a - b) < 1e-9;
      check('TradeMath: PnL BUY 0.01 lot giá +$1 -> +$1', near(TM.pnl('BUY', 0.01, 4000, 4001), 1));
      check('TradeMath: PnL SELL 0.10 lot giá -$5 -> +$50', near(TM.pnl('SELL', 0.10, 4000, 3995), 50));
      check('TradeMath: PnL BUY 0.25 lot giá -$8 -> -$200', near(TM.pnl('BUY', 0.25, 4000, 3992), -200));
      const tpB = TM.tpPriceFromPnl('BUY', 4000, 0.10, 150);
      check('TradeMath: BUY 0.10 lot lãi $150 -> TP = 4015, round-trip PnL đúng $150',
        near(tpB, 4015) && near(TM.pnlAtPrice('BUY', 4000, 0.10, tpB), 150), `tp=${tpB}`);
      const slB = TM.slPriceFromPnl('BUY', 4000, 0.10, 50);
      check('TradeMath: BUY 0.10 lot lỗ $50 -> SL = 3995, PnL tại SL = -$50',
        near(slB, 3995) && near(TM.pnlAtPrice('BUY', 4000, 0.10, slB), -50), `sl=${slB}`);
      const tpS = TM.tpPriceFromPnl('SELL', 4000, 0.20, 80);
      const slS = TM.slPriceFromPnl('SELL', 4000, 0.20, 80);
      check('TradeMath: SELL 0.20 lot: TP = 3996 / SL = 4004, round-trip đúng ±$80',
        near(tpS, 3996) && near(slS, 4004)
        && near(TM.pnlAtPrice('SELL', 4000, 0.20, tpS), 80)
        && near(TM.pnlAtPrice('SELL', 4000, 0.20, slS), -80), `tp=${tpS}, sl=${slS}`);
      check('TradeMath: validateSlTp BUY — SL trên giá vào bị lỗi, đúng phía -> null',
        !!TM.validateSlTp('BUY', 4000, 4010, null) && TM.validateSlTp('BUY', 4000, 3990, 4020) === null);
      check('TradeMath: validateSlTp SELL — TP trên/SL dưới giá vào bị lỗi, đúng phía -> null',
        !!TM.validateSlTp('SELL', 4000, null, 4010) && !!TM.validateSlTp('SELL', 4000, 3990, null)
        && TM.validateSlTp('SELL', 4000, 4020, 3980) === null);
      check('TradeMath: normalizeLots — bước 0.01, kẹp [0.01, 10], rác -> null',
        TM.normalizeLots(0.123) === 0.12 && TM.normalizeLots(99) === 10
        && TM.normalizeLots(0.001) === 0.01 && TM.normalizeLots('abc') === null);
      check('TradeMath: hitSlTp — BUY/SELL chạm đúng phía',
        TM.hitSlTp('BUY', 3990, 4020, 3989) === 'sl' && TM.hitSlTp('BUY', 3990, 4020, 4021) === 'tp'
        && TM.hitSlTp('SELL', 4020, 3980, 4021) === 'sl' && TM.hitSlTp('SELL', 4020, 3980, 3979) === 'tp'
        && TM.hitSlTp('BUY', 3990, 4020, 4005) === null);
      check('TradeMath Limit: validateLimit — Buy Limit phải DƯỚI giá hiện tại, Sell Limit phải TRÊN',
        TM.validateLimit('BUY', 4000, 3990) === null && !!TM.validateLimit('BUY', 4000, 4000)
        && !!TM.validateLimit('BUY', 4000, 4010)
        && TM.validateLimit('SELL', 4000, 4010) === null && !!TM.validateLimit('SELL', 4000, 4000)
        && !!TM.validateLimit('SELL', 4000, 3990) && !!TM.validateLimit('BUY', 4000, -5));
      check('TradeMath Limit: hitLimit — BUY khớp khi spot <= giá đặt, SELL khi spot >= giá đặt',
        TM.hitLimit('BUY', 3990, 3990) === true && TM.hitLimit('BUY', 3990, 3985) === true
        && TM.hitLimit('BUY', 3990, 3991) === false
        && TM.hitLimit('SELL', 4010, 4010) === true && TM.hitLimit('SELL', 4010, 4015) === true
        && TM.hitLimit('SELL', 4010, 4009) === false);
      // Chế độ PnL của lệnh Limit: gốc quy đổi là GIÁ KÍCH HOẠT (3990),
      // không phải spot (4000): lỗ $50 ở 0.10 lot -> SL = 3990 - 5 = 3985.
      check('TradeMath Limit: quy đổi PnL -> giá SL/TP lấy GIÁ KÍCH HOẠT làm gốc (không phải spot)',
        near(TM.slPriceFromPnl('BUY', 3990, 0.10, 50), 3985)
        && near(TM.tpPriceFromPnl('BUY', 3990, 0.10, 150), 4005)
        && near(TM.slPriceFromPnl('SELL', 4010, 0.10, 50), 4015)
        && TM.slPriceFromPnl('BUY', 3990, 0.10, 50) !== TM.slPriceFromPnl('BUY', 4000, 0.10, 50));
    }

    // --- Sổ paper DB (paperLedger) + engine trade bằng FEED GIẢ ---
    {
      const { createDb } = require('../server/db');
      const { createDbAccounts } = require('../server/dbAccounts');
      const { createPaperLedger } = require('../server/paperLedger');
      const { createTradeEngine } = require('../server/tradeEngine');
      const pdb = createDb({ forceMemory: true });
      await pdb.init();
      const pa = createDbAccounts(pdb);
      const paper = createPaperLedger(pdb);
      const reg = await pa.registerWithCredentials(777001, 'paper_user', 'paper_user', 'matkhau123');
      const accId = reg.account.id;
      const e1 = await paper.ensure(accId);
      check('Paper DB: ensure lần đầu cấp đúng $500, contributions 500, PnL 0',
        e1.balance === 500 && e1.contributions === 500 && paper.pnlOf(e1) === 0);
      const e2 = await paper.ensure(accId);
      check('Paper DB: ensure lần 2 KHÔNG cấp trùng', e2.balance === 500 && e2.contributions === 500);
      await paper.applyTrade(accId, -495);
      const afterLoss = await paper.get(accId);
      check('Paper DB: chốt lỗ -$495 -> số dư 5, PnL -495',
        afterLoss.balance === 5 && paper.pnlOf(afterLoss) === -495);
      const r1 = await paper.checkRescue(accId, '2026-12-08');
      check('Paper DB: số dư < $10 -> trợ cấp về đúng 500 và PnL KHÔNG nhảy (vẫn -495)',
        !!r1 && r1.balance === 500 && paper.pnlOf(await paper.get(accId)) === -495);
      const r2 = await paper.checkRescue(accId, '2026-12-08');
      check('Paper DB: trợ cấp tối đa 1 lần/ngày', r2 === null);
      await paper.applyTrade(accId, -496);
      const r3 = await paper.checkRescue(accId, '2026-12-08');
      const r4 = await paper.checkRescue(accId, '2026-12-09');
      check('Paper DB: qua ngày mới (giờ VN) mới được trợ cấp tiếp', r3 === null && !!r4 && r4.balance === 500);
      const boardP = await paper.board();
      check('Paper DB: board có tài khoản, tên = tên đăng nhập khi chưa đặt tên hiển thị',
        boardP.some((x) => x.name === 'paper_user' && x.balance === 500));

      let fakePrice = 4000;
      const engine = createTradeEngine({ db: pdb, paper, priceOf: () => fakePrice, onClosed: () => {} });
      await engine.restore();
      const t1 = await engine.openPosition(accId, { side: 'BUY', lots: 0.10, sl: 3990, tp: 4020 });
      check('Engine: mở BUY 0.10 @4000 SL 3990 TP 4020 -> trade open đã ghi DB',
        t1.status === 'open' && t1.entry_price === 4000 && (await pdb.getTrade(t1.id)).status === 'open');
      let sltpErr = '';
      try { await engine.openPosition(accId, { side: 'BUY', lots: 0.10, sl: 4010 }); } catch (e) { sltpErr = e.code; }
      check('Engine: BUY với SL nằm TRÊN giá vào -> từ chối (BAD_SLTP)', sltpErr === 'BAD_SLTP', sltpErr);
      let symErr = '';
      try { await engine.openPosition(accId, { symbol: 'EURUSD', side: 'BUY', lots: 0.10 }); } catch (e) { symErr = e.code; }
      check('Engine: mã khác XAUUSD -> từ chối (BAD_SYMBOL)', symErr === 'BAD_SYMBOL', symErr);
      fakePrice = 4005;
      const tick0 = await engine.tick();
      check('Engine: giá chưa chạm SL/TP -> tick không đóng lệnh nào',
        tick0.length === 0 && engine.positionsOf(accId).length === 1);
      fakePrice = 4020;
      const tick1 = await engine.tick();
      const balAfterTp = (await paper.get(accId)).balance;
      check('Engine: chạm TP -> đóng reason=tp, PnL +$200, số dư 700, DB ghi closed + pnl',
        tick1.length === 1 && tick1[0].trade.close_reason === 'tp' && tick1[0].pnl === 200
        && balAfterTp === 700 && (await pdb.getTrade(t1.id)).status === 'closed'
        && (await pdb.getTrade(t1.id)).pnl === 200,
        `pnl=${tick1[0] && tick1[0].pnl}, bal=${balAfterTp}`);
      const t2 = await engine.openPosition(accId, { side: 'SELL', lots: 0.01, sl: 4030, tp: 3990 });
      fakePrice = 4031;
      const tick2 = await engine.tick();
      check('Engine: SELL chạm SL -> đóng reason=sl, PnL -$11, số dư 689',
        tick2.length === 1 && tick2[0].trade.close_reason === 'sl' && tick2[0].pnl === -11
        && (await paper.get(accId)).balance === 689, `pnl=${tick2[0] && tick2[0].pnl}`);
      const reg2 = await pa.registerWithCredentials(777002, 'paper_two', 'paper_two', 'matkhau123');
      await paper.ensure(reg2.account.id);
      fakePrice = 4020;
      const t3 = await engine.openPosition(accId, { side: 'BUY', lots: 0.02 });
      let ownErr = '';
      try { await engine.closePosition(reg2.account.id, t3.id, 'manual'); } catch (e) { ownErr = e.code; }
      check('Engine: đóng vị thế của NGƯỜI KHÁC -> từ chối (NOT_OWNER)', ownErr === 'NOT_OWNER', ownErr);
      fakePrice = 4040;
      const manual = await engine.closePosition(accId, t3.id, 'manual');
      check('Engine: đóng tay -> reason=manual, PnL (4040-4020)x0.02x100 = +$40',
        manual.trade.close_reason === 'manual' && manual.pnl === 40, `pnl=${manual.pnl}`);
      const reg3 = await pa.registerWithCredentials(777003, 'paper_broke', 'paper_broke', 'matkhau123');
      await paper.ensure(reg3.account.id);
      await paper.applyTrade(reg3.account.id, -500);
      let balErr = '';
      try { await engine.openPosition(reg3.account.id, { side: 'BUY', lots: 0.01 }); } catch (e) { balErr = e.code; }
      check('Engine: số dư = 0 -> mở lệnh bị từ chối (NO_BALANCE)', balErr === 'NO_BALANCE', balErr);
      const t4 = await engine.openPosition(accId, { side: 'BUY', lots: 0.05, sl: 4000 });
      const engine2 = createTradeEngine({ db: pdb, paper, priceOf: () => fakePrice, onClosed: () => {} });
      const restored = await engine2.restore();
      check('Engine: "boot lại" -> restore nạp lại đúng vị thế đang open',
        restored.some((t) => t.id === t4.id) && engine2.positionsOf(accId).some((t) => t.id === t4.id),
        `restored=${restored.length}`);
      fakePrice = 3999;
      const tickR = await engine2.tick();
      check('Engine: vị thế khôi phục vẫn được canh SL sau boot lại',
        tickR.some((r) => r.trade.id === t4.id && r.trade.close_reason === 'sl'));

      // --- Lệnh chờ Limit (feed giả, giá hiện tại 4000) ---
      fakePrice = 4000;
      const l1 = await engine.placeLimit(accId, { side: 'BUY', lots: 0.10, triggerPrice: 3990, sl: 3980, tp: 4020 });
      check('Engine Limit: đặt Buy Limit 3990 (dưới giá 4000) -> status pending, ghi DB, chưa thành vị thế',
        l1.status === 'pending' && (await pdb.getTrade(l1.id)).status === 'pending'
        && engine.pendingOf(accId).some((t) => t.id === l1.id)
        && !engine.positionsOf(accId).some((t) => t.id === l1.id));
      let limErr1 = '';
      try { await engine.placeLimit(accId, { side: 'BUY', lots: 0.10, triggerPrice: 4010 }); } catch (e) { limErr1 = e.code; }
      check('Engine Limit: Buy Limit với giá kích hoạt TRÊN giá hiện tại -> từ chối (BAD_LIMIT)',
        limErr1 === 'BAD_LIMIT', limErr1);
      let limErr2 = '';
      try { await engine.placeLimit(accId, { side: 'SELL', lots: 0.10, triggerPrice: 3990 }); } catch (e) { limErr2 = e.code; }
      check('Engine Limit: Sell Limit với giá kích hoạt DƯỚI giá hiện tại -> từ chối (BAD_LIMIT)',
        limErr2 === 'BAD_LIMIT', limErr2);
      let limErr3 = '';
      try { await engine.placeLimit(accId, { side: 'BUY', lots: 0.10, triggerPrice: 3990, sl: 3995 }); } catch (e) { limErr3 = e.code; }
      check('Engine Limit: SL kiểm theo GIÁ KÍCH HOẠT (SL 3995 > giá vào 3990 của BUY) -> từ chối (BAD_SLTP)',
        limErr3 === 'BAD_SLTP', limErr3);
      const l2 = await engine.placeLimit(accId, { side: 'SELL', lots: 0.05, triggerPrice: 4010 });
      check('Engine Limit: đặt Sell Limit 4010 (trên giá 4000) -> pending', l2.status === 'pending');
      let ownLimErr = '';
      try { await engine.cancelLimit(reg2.account.id, l2.id); } catch (e) { ownLimErr = e.code; }
      check('Engine Limit: hủy lệnh chờ của NGƯỜI KHÁC -> từ chối (NOT_OWNER)', ownLimErr === 'NOT_OWNER', ownLimErr);
      const cancelled = await engine.cancelLimit(accId, l2.id);
      check('Engine Limit: chủ lệnh hủy -> DB ghi cancelled, hết trong danh sách chờ',
        cancelled.status === 'cancelled' && (await pdb.getTrade(l2.id)).status === 'cancelled'
        && !engine.pendingOf(accId).some((t) => t.id === l2.id));
      let cancelAgainErr = '';
      try { await engine.cancelLimit(accId, l2.id); } catch (e) { cancelAgainErr = e.code; }
      check('Engine Limit: hủy lại lệnh đã hủy -> NOT_FOUND', cancelAgainErr === 'NOT_FOUND', cancelAgainErr);
      fakePrice = 3995;
      await engine.tick();
      check('Engine Limit: giá 3995 chưa chạm giá kích hoạt 3990 -> lệnh vẫn chờ',
        engine.pendingOf(accId).some((t) => t.id === l1.id)
        && !engine.positionsOf(accId).some((t) => t.id === l1.id));
      fakePrice = 3990;
      await engine.tick();
      const filledRow = await pdb.getTrade(l1.id);
      check('Engine Limit: giá chạm 3990 -> KHỚP thành vị thế mở, giá vào đúng = giá kích hoạt',
        filledRow.status === 'open' && filledRow.entry_price === 3990
        && engine.positionsOf(accId).some((t) => t.id === l1.id)
        && !engine.pendingOf(accId).some((t) => t.id === l1.id),
        `status=${filledRow.status}, entry=${filledRow.entry_price}`);
      fakePrice = 3980;
      const tickL = await engine.tick();
      check('Engine Limit: vị thế vừa khớp được canh SL tiếp -> chạm SL 3980 đóng reason=sl, PnL -$100',
        tickL.some((r) => r.trade.id === l1.id && r.trade.close_reason === 'sl' && r.pnl === -100),
        `closed=${tickL.length}`);
      const l3 = await engine.placeLimit(accId, { side: 'BUY', lots: 0.02, triggerPrice: 3950 });
      const engine3 = createTradeEngine({ db: pdb, paper, priceOf: () => fakePrice, onClosed: () => {} });
      await engine3.restore();
      check('Engine Limit: "boot lại" -> restore nạp lại đúng lệnh đang chờ',
        engine3.pendingOf(accId).some((t) => t.id === l3.id));
      fakePrice = 3949;
      await engine3.tick();
      check('Engine Limit: lệnh chờ khôi phục vẫn khớp khi giá quét qua (vào = 3950)',
        engine3.positionsOf(accId).some((t) => t.id === l3.id && t.entry_price === 3950)
        && (await pdb.getTrade(l3.id)).status === 'open');
      const del = await pdb.deleteAccount(reg2.account.id);
      check('Admin delete (DB): xóa tài khoản + sổ paper của họ, tài khoản khác nguyên vẹn',
        del === true && (await pdb.getAccountById(reg2.account.id)) === null
        && (await pdb.getPaperAccount(reg2.account.id)) === null
        && !!(await pdb.getAccountById(accId)) && !!(await paper.get(accId)));
    }

    // --- Bot flow unit: /huy giữa chừng, hết hạn 5 phút, xóa tin mật khẩu ---
    {
      const { createDb } = require('../server/db');
      const { createDbAccounts } = require('../server/dbAccounts');
      const { createTelegramBot } = require('../server/telegramBot');
      const bdb = createDb({ forceMemory: true });
      await bdb.init();
      const ba = createDbAccounts(bdb);
      const calls = [];
      const mock = http.createServer((rq, rs) => {
        let buf = '';
        rq.on('data', (c) => { buf += c; });
        rq.on('end', () => {
          let body = {};
          try { body = JSON.parse(buf || '{}'); } catch { /* bỏ qua */ }
          const m = /\/bot[^/]+\/(\w+)/.exec(rq.url || '');
          calls.push({ method: m ? m[1] : '?', body });
          rs.writeHead(200, { 'Content-Type': 'application/json' });
          rs.end(JSON.stringify({ ok: true, result: true }));
        });
      });
      await new Promise((r) => mock.listen(0, r));
      const bot = createTelegramBot({
        db: bdb, dbAccounts: ba, token: 'UNITTOKEN',
        apiBase: `http://localhost:${mock.address().port}`, publicBaseUrl: 'http://localhost',
      });
      let mid = 1;
      const say = (text, fromId = 999001) => bot.handleMessage({
        message_id: mid++, from: { id: fromId, username: 'unit_user' },
        chat: { id: fromId, type: 'private' }, text,
      });
      const lastText = () => {
        const s = calls.filter((c) => c.method === 'sendMessage').pop();
        return s ? s.body.text : '';
      };
      await say('/start');
      check('Bot flow: /start chưa có tài khoản -> hỏi TÊN ĐĂNG NHẬP',
        /TÊN ĐĂNG NHẬP/.test(lastText()), lastText().slice(0, 60));
      await say('/huy');
      check('Bot flow: /huy giữa chừng -> hủy luồng', /Đã hủy/.test(lastText()));
      await say('ten_gi_do');
      check('Bot flow: sau /huy, tin thường được xử lý như NGOÀI luồng (danh sách lệnh)',
        lastText().includes('/start') && lastText().includes('/myinfo'));
      await say('/start');
      const flowRec = bot._flows.get(999001);
      if (flowRec) flowRec.updatedAt = Date.now() - 6 * 60 * 1000;
      await say('ten_dep');
      check('Bot flow: quá 5 phút không phản hồi -> tự hủy, báo hết hạn, KHÔNG tạo tài khoản',
        /hết hạn/.test(lastText()) && (await ba.getByTelegram(999001)) === null, lastText().slice(0, 60));
      await say('/start');
      await say('unit_name1');
      const pwMid = mid;
      await say('secret123');
      const delCalls = calls.filter((c) => c.method === 'deleteMessage');
      check('Bot flow: tin chứa mật khẩu bị bot gọi deleteMessage xóa (best-effort)',
        delCalls.some((c) => c.body.message_id === pwMid),
        `ids=${delCalls.map((c) => c.body.message_id).join(',')}`);
      await say('secret123');
      check('Bot flow: tin thành công chứa <code>unit_name1</code> và KHÔNG in lại mật khẩu',
        lastText().includes('<code>unit_name1</code>') && !lastText().includes('secret123'),
        lastText().slice(0, 80));
      mock.close();
    }

    // Server 2 + mock Telegram API: webhook /start, /resetpass, login web,
    // chặn join khi needsName, đặt tên xong join được.
    {
      const PORT2 = 2578, TGPORT = 2579;
      const tgCalls = [];
      const tgMock = http.createServer((rq, rs) => {
        let buf = '';
        rq.on('data', (c) => { buf += c; });
        rq.on('end', () => {
          let body = {};
          try { body = JSON.parse(buf || '{}'); } catch { /* bỏ qua */ }
          const m = /\/bot[^/]+\/(\w+)/.exec(rq.url || '');
          tgCalls.push({ method: m ? m[1] : '?', body });
          rs.writeHead(200, { 'Content-Type': 'application/json' });
          rs.end(JSON.stringify({ ok: true, result: true }));
        });
      });
      await new Promise((r) => tgMock.listen(TGPORT, r));
      const server2 = spawn('node', [path.join(__dirname, '..', 'server', 'index.js')], {
        env: {
          ...process.env, PORT: String(PORT2), TRADING_ENABLED: '1',
          TELEGRAM_BOT_TOKEN: 'TESTTOKEN123', TELEGRAM_API_BASE: `http://localhost:${TGPORT}`,
          HALL_TEST_TG: '1', PUBLIC_BASE_URL: `http://localhost:${PORT2}`,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      server2.stderr.on('data', (d) => process.stderr.write('[server2-err] ' + d));
      try {
        await (async () => {
          const start = Date.now();
          for (;;) {
            try { const r = await fetch(`http://localhost:${PORT2}/health`); if (r.ok) return; } catch {}
            if (Date.now() - start > 15000) throw new Error('Server2 không lên sau 15s');
            await sleep(300);
          }
        })();
        const wh = tgCalls.find((c) => c.method === 'setWebhook');
        check('Bot: boot gọi setWebhook kèm secret_token', !!wh && !!wh.body.secret_token
          && String(wh.body.url || '').includes('/telegram/webhook'));
        const secret = wh.body.secret_token;
        const sendUpdate = async (update, sec) => {
          const r = await fetch(`http://localhost:${PORT2}/telegram/webhook`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-telegram-bot-api-secret-token': sec },
            body: JSON.stringify(update),
          });
          return r.status;
        };
        let msgSeq = 100;
        const upd = (text, chatType = 'private', chatId = 111222333) => ({
          update_id: Math.floor(Math.random() * 1e9),
          message: { message_id: ++msgSeq, from: { id: 111222333, username: 'diego_test' }, chat: { id: chatId, type: chatType }, text },
        });
        const lastSent = () => tgCalls.filter((c) => c.method === 'sendMessage').pop();
        const lastText = () => { const m = lastSent(); return m ? (m.body.text || '') : ''; };
        const badSec = await sendUpdate(upd('/start'), 'sai-secret');
        check('Bot: webhook sai secret -> 403', badSec === 403, `status=${badSec}`);
        const sentBefore = tgCalls.filter((c) => c.method === 'sendMessage').length;
        await sendUpdate(upd('/start', 'group', -999), secret);
        const sentAfterGroup = tgCalls.filter((c) => c.method === 'sendMessage').length;
        check('Bot: tin từ group bị bỏ qua (không trả lời)', sentAfterGroup === sentBefore);
        // Luồng hội thoại TỰ CHỌN (Diego chốt): /start -> hỏi tên -> hỏi
        // mật khẩu -> nhập lại -> tạo tài khoản. Bot KHÔNG tự sinh nữa.
        const st1 = await sendUpdate(upd('/start'), secret);
        check('Bot: /start chưa có tài khoản -> hỏi TÊN ĐĂNG NHẬP (không cấp sẵn gì)',
          st1 === 200 && /TÊN ĐĂNG NHẬP/.test(lastText()), lastText().slice(0, 60));
        await sendUpdate(upd('Diego_Test'), secret);
        check('Bot: username viết hoa -> báo lỗi chữ THƯỜNG + gợi ý',
          /THƯỜNG/.test(lastText()) && lastText().includes('Gợi ý'), lastText().slice(0, 80));
        await sendUpdate(upd('diego_test'), secret);
        check('Bot: username hợp lệ -> xác nhận trong <code> + hỏi mật khẩu',
          lastText().includes('<code>diego_test</code>') && /MẬT KHẨU/.test(lastText()), lastText().slice(0, 80));
        await sendUpdate(upd('matkhau1'), secret);
        const pwMsgId = msgSeq;
        check('Bot: nhập mật khẩu -> bot xóa tin mật khẩu + hỏi nhập lại xác nhận',
          tgCalls.some((c) => c.method === 'deleteMessage' && c.body.message_id === pwMsgId)
          && /xác nhận/.test(lastText()), lastText().slice(0, 60));
        await sendUpdate(upd('matkhau_khac'), secret);
        check('Bot: nhập lại LỆCH -> báo không khớp, quay về bước mật khẩu',
          /không khớp/.test(lastText()), lastText().slice(0, 60));
        await sendUpdate(upd('matkhau1'), secret);
        await sendUpdate(upd('matkhau1'), secret);
        check('Bot: khớp xác nhận -> tạo tài khoản, tin chứa <code>diego_test</code>, KHÔNG in mật khẩu',
          /thành công/.test(lastText()) && lastText().includes('<code>diego_test</code>')
          && !lastText().includes('matkhau1'), lastText().slice(0, 80));
        const pw1 = 'matkhau1';
        await sendUpdate(upd('/start'), secret);
        check('Bot: /start khi ĐÃ có tài khoản -> báo tên trong <code> + nhắc /resetpass',
          /đã có tài khoản/.test(lastText()) && lastText().includes('<code>diego_test</code>')
          && lastText().includes('/resetpass'), lastText().slice(0, 80));
        const login2 = async (username, password) => {
          const r = await fetch(`http://localhost:${PORT2}/login`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password }),
          });
          return { status: r.status, body: await r.json().catch(() => ({})) };
        };
        const lg = await login2('diego_test', pw1);
        check('Bot: đăng nhập web bằng tài khoản bot cấp -> 200 + needsName=true + canTrade=true',
          lg.status === 200 && !!lg.body.token && lg.body.needsName === true && lg.body.canTrade === true,
          `status=${lg.status}, canTrade=${lg.body.canTrade}`);
        let joinBlocked = false, blockMsg = '';
        try {
          const c = new Client(`ws://localhost:${PORT2}`);
          const rm = await c.joinOrCreate('hall', { token: lg.body.token });
          await rm.leave();
        } catch (e) { joinBlocked = true; blockMsg = e.message || ''; }
        check('Bot: chưa đặt tên -> join phòng bị CHẶN', joinBlocked, blockMsg);
        const setName = async (token, name) => {
          const r = await fetch(`http://localhost:${PORT2}/set-display-name`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token },
            body: JSON.stringify({ name }),
          });
          return { status: r.status, body: await r.json().catch(() => ({})) };
        };
        const snBad = await setName(lg.body.token, 'ab');
        check('Bot: đặt tên sai quy tắc -> 400', snBad.status === 400, `status=${snBad.status}`);
        const sn = await setName(lg.body.token, 'Diego Test');
        check('Bot: POST /set-display-name -> 200', sn.status === 200 && sn.body.displayName === 'Diego Test',
          `status=${sn.status}`);
        const sn2 = await setName(lg.body.token, 'Ten Khac Nua');
        check('Bot: đặt tên lần 2 qua API -> 409', sn2.status === 409, `status=${sn2.status}`);
        const client2 = new Client(`ws://localhost:${PORT2}`);
        const room2 = await client2.joinOrCreate('hall', { token: lg.body.token });
        const selfP = await waitFor(() => {
          try {
            const p = room2.state && room2.state.players ? room2.state.players.get(room2.sessionId) : null;
            return p && p.name ? p : null;
          } catch { return null; }
        }, 8000, 'player của tài khoản DB xuất hiện trong state').catch(() => null);
        check('Bot: đặt tên xong join được, tên hiển thị đúng trong state',
          !!selfP && selfP.name === 'Diego Test', selfP ? `name=${selfP.name}` : 'không thấy player');
        await room2.leave();
        await sleep(300);
        // /resetpass: luồng đặt mật khẩu MỚI TỰ CHỌN (mật khẩu + nhập lại).
        await sendUpdate(upd('/resetpass'), secret);
        check('Bot: /resetpass -> hỏi mật khẩu mới tự chọn', /MẬT KHẨU MỚI/.test(lastText()), lastText().slice(0, 60));
        await sendUpdate(upd('newpass99'), secret);
        await sendUpdate(upd('newpass99'), secret);
        check('Bot: đặt mật khẩu mới khớp xác nhận -> thành công + <code>diego_test</code>',
          /Đổi mật khẩu thành công/.test(lastText()) && lastText().includes('<code>diego_test</code>'),
          lastText().slice(0, 80));
        const lgOld = await login2('diego_test', pw1);
        const lgNew = await login2('diego_test', 'newpass99');
        check('Bot: sau resetpass mật khẩu cũ 401, mật khẩu TỰ CHỌN mới 200 + needsName=false',
          lgOld.status === 401 && lgNew.status === 200 && lgNew.body.needsName === false);
        await sendUpdate(upd('/myinfo'), secret);
        check('Bot: /myinfo trả tên hiển thị đã đặt + tên đăng nhập trong <code>',
          lastText().includes('Diego Test') && lastText().includes('<code>diego_test</code>'), lastText().slice(0, 80));
        await sendUpdate(upd('/lenhla'), secret);
        check('Bot: lệnh lạ -> trả danh sách lệnh',
          lastText().includes('/start') && lastText().includes('/myinfo'));
      } finally {
        server2.kill('SIGTERM');
        tgMock.close();
      }
    }

    // --- Bot game Telegram MỚI: THẮP HƯƠNG + XIN QUẺ (Diego chốt 14/12/2026) ---
    // Unit (mock API, in-memory DB) + production (server thật spawn với
    // TELEGRAM_GAME_BOT_TOKEN). Bot riêng, webhook riêng
    // /telegram/game/webhook — không đụng bot đăng ký hay long-poll.
    {
      const { createDb: mkDbG } = require('../server/db');
      const { createDbAccounts: mkAccG } = require('../server/dbAccounts');
      const { createPaperLedger: mkPlG } = require('../server/paperLedger');
      const { createGameBot: mkBotG, isKhanTrigger: isKhanG, isThaphuongTrigger: isTrigG, isXinqueTrigger: isXinG, BOT_COMMANDS: CMDS_G, BOT_KHAN_COOLDOWN_MS: BOT_KHAN_CD_G, BOT_THAPHUONG_COOLDOWN_MS: BOT_PHOTO_CD_G, GAME_CHAT_ID: GAME_CHAT_G, REDIRECT_TEXT: REDIRECT_G, XINQUE_AFTER_HOURS_TEXT: XINQUE_AFTER_HOURS_G, rollBotPrayer: rollBotPrayerG, cooldownThaphuongText: cooldownThaphuongG, cooldownKhanText: cooldownKhanG, fmtCooldownMinutes: fmtCooldownMinutesG, isXinqueHours: isXinqueHoursG, vnDayKey: vnDayKeyG, drewXinqueToday: drewXinqueTodayG } = require('../server/gameBot');
      const WELF = require('../server/welfare');
      const PMG = require('../server/prayerMath');
      const FMG = require('../server/fortuneMath');
      // --- Nhận diện trigger (thuần) ---
      check('GameBot trigger: /thaphuong trong nhóm -> khớp',
        isTrigG('/thaphuong', 'supergroup', 'ThanTai_ToDai_bot'));
      check('GameBot trigger: /thaphuong@ThanTai_ToDai_bot + chữ thừa -> khớp',
        isTrigG('/thaphuong@ThanTai_ToDai_bot xin khấn', 'supergroup', 'ThanTai_ToDai_bot'));
      check('GameBot trigger: /THAPHUONG hoa/thường -> khớp',
        isTrigG('/THAPHUONG', 'group', 'ThanTai_ToDai_bot'));
      check('GameBot trigger: /thaphuongx -> KHÔNG khớp',
        !isTrigG('/thaphuongx', 'supergroup', 'ThanTai_ToDai_bot'));
      check('GameBot trigger: @ThanTai_ToDai_bot thaphuong (hoa/thường) -> khớp',
        isTrigG('@thantai_todai_bot THAPHUONG', 'supergroup', 'ThanTai_ToDai_bot'));
      check('GameBot trigger: @bot_khac thaphuong -> KHÔNG khớp',
        !isTrigG('@bot_khac thaphuong', 'supergroup', 'ThanTai_ToDai_bot'));
      check('GameBot trigger: mention mà chưa biết tên bot -> KHÔNG khớp (an toàn)',
        !isTrigG('@ThanTai_ToDai_bot thaphuong', 'supergroup', null));
      check('GameBot trigger: DM bare "thaphuong" -> khớp',
        isTrigG('thaphuong', 'private', 'ThanTai_ToDai_bot'));
      check('GameBot trigger: nhóm bare "thaphuong" -> KHÔNG khớp',
        !isTrigG('thaphuong', 'supergroup', 'ThanTai_ToDai_bot'));
      check('GameBot trigger: tin thường / /xinque -> KHÔNG khớp',
        !isTrigG('xin chào mọi người', 'supergroup', 'ThanTai_ToDai_bot')
        && !isTrigG('/xinque', 'private', 'ThanTai_ToDai_bot'));
      check('GameBot trigger: /khan trong nhóm -> khớp',
        isKhanG('/khan', 'supergroup', 'ThanTai_ToDai_bot'));
      check('GameBot trigger: /khan@ThanTai_ToDai_bot + chữ thừa -> khớp',
        isKhanG('/khan@ThanTai_ToDai_bot xin khấn', 'supergroup', 'ThanTai_ToDai_bot'));
      check('GameBot trigger: /KHAN hoa/thường -> khớp',
        isKhanG('/KHAN', 'group', 'ThanTai_ToDai_bot'));
      check('GameBot trigger: /khanx -> KHÔNG khớp',
        !isKhanG('/khanx', 'supergroup', 'ThanTai_ToDai_bot'));
      check('GameBot trigger: @ThanTai_ToDai_bot khan -> khớp',
        isKhanG('@thantai_todai_bot KHAN', 'supergroup', 'ThanTai_ToDai_bot'));
      check('GameBot trigger: @bot_khac khan -> KHÔNG khớp',
        !isKhanG('@bot_khac khan', 'supergroup', 'ThanTai_ToDai_bot'));
      check('GameBot trigger: DM bare "khan" -> khớp',
        isKhanG('khan', 'private', 'ThanTai_ToDai_bot'));
      check('GameBot trigger: nhóm bare "khan" -> KHÔNG khớp',
        !isKhanG('khan', 'supergroup', 'ThanTai_ToDai_bot'));
      check('GameBot trigger: /khan không khớp thaphuong và ngược lại',
        !isKhanG('/thaphuong', 'supergroup', 'ThanTai_ToDai_bot')
        && !isTrigG('/khan', 'supergroup', 'ThanTai_ToDai_bot'));
      // --- Unit: thời gian còn lại tới 00:00 VN tiếp theo (welfare.js) ---
      const tVN = (s) => Date.parse(`2026-12-14T${s}+07:00`);
      check('Cooldown VN: 23:00 -> còn 1 giờ',
        WELF.fmtTimeUntilNextDayVN(tVN('23:00:00')) === '1 giờ',
        WELF.fmtTimeUntilNextDayVN(tVN('23:00:00')));
      check('Cooldown VN: 00:30 -> còn 23 giờ 30 phút',
        WELF.fmtTimeUntilNextDayVN(tVN('00:30:00')) === '23 giờ 30 phút');
      check('Cooldown VN: 23:59 -> còn 1 phút',
        WELF.fmtTimeUntilNextDayVN(tVN('23:59:00')) === '1 phút');
      check('Cooldown VN: 23:59:30 -> còn 1 phút (làm tròn lên, không bao giờ 0)',
        WELF.fmtTimeUntilNextDayVN(tVN('23:59:30')) === '1 phút');
      check('Cooldown VN: 10:00 -> còn 14 giờ',
        WELF.fmtTimeUntilNextDayVN(tVN('10:00:00')) === '14 giờ');
      check('Cooldown VN: 22:40 -> còn 1 giờ 20 phút',
        WELF.fmtTimeUntilNextDayVN(tVN('22:40:00')) === '1 giờ 20 phút');
      // Ranh giới ngày khớp dayKeyVN: cộng đúng số phút còn lại thì sang
      // ngày mới, trừ 1 phút thì vẫn cùng ngày.
      for (const s of ['00:30:00', '10:00:00', '23:00:00', '23:59:00']) {
        const t = tVN(s);
        const { hours, minutes } = WELF.timeUntilNextDayVN(t);
        const totalMin = hours * 60 + minutes;
        check(`Cooldown VN: mốc ${s} khớp ranh giới ngày của dayKeyVN`,
          WELF.dayKeyVN(new Date(t + totalMin * 60000)) !== WELF.dayKeyVN(new Date(t))
          && WELF.dayKeyVN(new Date(t + (totalMin - 1) * 60000)) === WELF.dayKeyVN(new Date(t)),
          `${hours}h${minutes}m`);
      }
      // --- Unit: cooldown khấn 10 phút + thắp hương ảnh 30 phút (Diego chốt
      // 19/12/2026: /khan nhận vai khấn chữ của /thaphuong cũ, /thaphuong
      // chuyển sang trả ảnh) + xin quẻ 1 lần/ngày theo ngày VN, khung
      // 00:00–19:30 VN (Diego chốt 19/12/2026) ---
      check('Cooldown khấn 10 phút: BOT_KHAN_COOLDOWN_MS đúng 10 phút; thắp hương ảnh 30 phút: BOT_THAPHUONG_COOLDOWN_MS đúng 30 phút',
        BOT_KHAN_CD_G === 10 * 60 * 1000 && BOT_PHOTO_CD_G === 30 * 60 * 1000,
        `khan=${BOT_KHAN_CD_G} photo=${BOT_PHOTO_CD_G}`);
      check('Cooldown phút: fmtCooldownMinutes làm tròn lên, không bao giờ 0, tối đa theo maxMin (mặc định 10, ảnh 30)',
        fmtCooldownMinutesG(600000) === 10 && fmtCooldownMinutesG(599999) === 10
        && fmtCooldownMinutesG(300000) === 5 && fmtCooldownMinutesG(30001) === 1
        && fmtCooldownMinutesG(60000) === 1 && fmtCooldownMinutesG(1) === 1
        && fmtCooldownMinutesG(0) === 1 && fmtCooldownMinutesG(11 * 60000) === 10
        && fmtCooldownMinutesG(30 * 60000, 30) === 30 && fmtCooldownMinutesG(31 * 60000, 30) === 30
        && fmtCooldownMinutesG(5 * 60000, 30) === 5);
      check('Cooldown thắp hương ảnh: câu "khói nghi ngút" cũ, báo phút dạng "30p" tối đa 30 (Diego chốt 19/12/2026)',
        cooldownThaphuongG(30 * 60000) === 'Khói nghi ngút lắm rồi cho ta thở với, 30p nữa thắp nhang lại nhé.'
        && cooldownThaphuongG(600000) === 'Khói nghi ngút lắm rồi cho ta thở với, 10p nữa thắp nhang lại nhé.'
        && cooldownThaphuongG(30000) === 'Khói nghi ngút lắm rồi cho ta thở với, 1p nữa thắp nhang lại nhé.');
      check('Cooldown khấn: câu "đợi Ta hiểu..." đúng nguyên văn Diego chốt 19/12/2026, báo phút dạng "10 phút"',
        cooldownKhanG(600000) === 'đợi Ta hiểu xem con đang xin cái gì đã, rồi hẵng khấn tiếp, quay lại sau 10 phút nhé.'
        && cooldownKhanG(300000) === 'đợi Ta hiểu xem con đang xin cái gì đã, rồi hẵng khấn tiếp, quay lại sau 5 phút nhé.'
        && cooldownKhanG(60000) === 'đợi Ta hiểu xem con đang xin cái gì đã, rồi hẵng khấn tiếp, quay lại sau 1 phút nhé.');
      check('Menu lệnh: đủ 3 lệnh khan + thaphuong + xinque, đúng mô tả + thứ tự',
        CMDS_G.length === 3 && CMDS_G[0].command === 'khan'
        && CMDS_G[0].description === 'Khấn một lời cầu (mỗi 10 phút)'
        && CMDS_G[1].command === 'thaphuong'
        && CMDS_G[1].description === 'Thắp hương, xem ảnh nhang khói (mỗi 30 phút)'
        && CMDS_G[2].command === 'xinque');
      check('Xin quẻ 1 lần/ngày: vnDayKey cùng ngày VN thì bằng nhau, khác ngày thì khác (ranh giới 00:00 VN)',
        vnDayKeyG(Date.parse('2026-12-16T00:00:00+07:00')) !== vnDayKeyG(Date.parse('2026-12-15T23:59:00+07:00'))
        && vnDayKeyG(Date.parse('2026-12-16T19:29:00+07:00')) === vnDayKeyG(Date.parse('2026-12-16T00:00:00+07:00'))
        && vnDayKeyG(Date.parse('2026-12-16T23:59:00+07:00')) === vnDayKeyG(Date.parse('2026-12-16T00:00:00+07:00'))
        && vnDayKeyG(Date.parse('2026-12-17T00:00:00+07:00')) === vnDayKeyG(Date.parse('2026-12-16T23:59:00+07:00')) + 1);
      check('Xin quẻ 1 lần/ngày: drewXinqueToday chỉ đúng khi log gần nhất cùng ngày VN',
        drewXinqueTodayG([{ account_id: 1, ts: Date.parse('2026-12-16T10:00:00+07:00') }], 1, Date.parse('2026-12-16T19:00:00+07:00'))
        && !drewXinqueTodayG([{ account_id: 1, ts: Date.parse('2026-12-16T10:00:00+07:00') }], 1, Date.parse('2026-12-17T00:05:00+07:00'))
        && !drewXinqueTodayG([{ account_id: 1, ts: Date.parse('2026-12-16T10:00:00+07:00') }], 2, Date.parse('2026-12-16T19:00:00+07:00'))
        && !drewXinqueTodayG([], 1, Date.parse('2026-12-16T19:00:00+07:00')));
      check('Xin quẻ 1 lần/ngày: menu lệnh mô tả "mỗi ngày 1 quẻ, trước 19h30"',
        CMDS_G.find((c) => c.command === 'xinque').description === 'Rút một quẻ Kinh Dịch (mỗi ngày 1 quẻ, trước 19h30)');
      check('Khung xin quẻ VN 00:00–19:30: 00:00 và 19:29 được, 19:30 và 23:40 không',
        isXinqueHoursG(Date.parse('2026-12-16T00:00:00+07:00'))
        && isXinqueHoursG(Date.parse('2026-12-16T19:29:00+07:00'))
        && !isXinqueHoursG(Date.parse('2026-12-16T19:30:00+07:00'))
        && !isXinqueHoursG(Date.parse('2026-12-16T23:40:00+07:00')));
      check('Khung xin quẻ: câu "để mai" đúng nguyên văn Diego chốt',
        XINQUE_AFTER_HOURS_G === 'giờ xin quẻ gì nữa để mai luôn đi con');
      // --- Unit: auto-provision + luật cooldown (thắp hương 10 phút, xin quẻ 1 lần/ngày + khung giờ) + định dạng trả lời ---
      const gdb = mkDbG({ forceMemory: true });
      await gdb.init();
      const ga = mkAccG(gdb);
      const gpl = mkPlG(gdb);
      const gcalls = [];
      const gmock = http.createServer((rq, rs) => {
        let buf = '';
        rq.on('data', (c) => { buf += c; });
        rq.on('end', () => {
          let body = {};
          try { body = JSON.parse(buf || '{}'); } catch { /* bỏ qua */ }
          const m = /\/bot[^/]+\/(\w+)/.exec(rq.url || '');
          gcalls.push({ method: m ? m[1] : '?', body, raw: buf });
          rs.writeHead(200, { 'Content-Type': 'application/json' });
          rs.end(JSON.stringify({ ok: true, result: true }));
        });
      });
      await new Promise((r) => gmock.listen(0, r));
      let gnow = Date.parse('2026-12-14T10:00:00+07:00');
      const gbot = mkBotG({
        db: gdb, dbAccounts: ga, paperLedger: gpl, token: 'GAMETOKEN',
        apiBase: `http://localhost:${gmock.address().port}`, publicBaseUrl: 'http://localhost',
        botUsername: 'ThanTai_ToDai_bot', nowFn: () => gnow,
        rng: () => 0.99, // khấn thường cố định: check định dạng bên dưới yêu cầu dạng thường (dạng hiếm không có dấu ")
      });
      let gmid = 1;
      const gsay = (text, from, chat) => gbot.handleMessage({ message_id: gmid++, from, chat, text });
      const guser = (id, firstName, username) => ({ id, first_name: firstName, username });
      const ggroup = { id: -1002199771359, type: 'supergroup' };
      const gdm = (id) => ({ id, type: 'private' });
      const gsends = () => gcalls.filter((c) => c.method === 'sendMessage');
      const gphotos = () => gcalls.filter((c) => c.method === 'sendPhoto');
      const glast = () => gsends().pop();
      const glastPhoto = () => gphotos().pop();
      const glastText = () => { const m = glast(); return m ? (m.body.text || '') : ''; };
      const glogs = async () => (await gdb.listIncenseLogs()).length;
      const gplogs = async () => (await gdb.listIncensePhotoLogs()).length;
      const r1 = await gsay('/khan', guser(777001, 'An', 'an_nguyen'), ggroup);
      const acc1 = await ga.getByTelegram(777001);
      check('GameBot: /khan nhóm -> tự tạo tài khoản login tg777001, tên hiển thị "An"',
        r1.handled && !r1.already && acc1 && acc1.login_username === 'tg777001'
        && acc1.display_name === 'An', acc1 ? `login=${acc1.login_username} name=${acc1.display_name}` : 'không thấy tài khoản');
      check('GameBot: tin trả lời mention tg://user?id=777001 + câu khấn trong ngoặc kép, parse_mode HTML + reply đúng tin',
        glastText().includes('tg://user?id=777001') && glastText().includes('đã khấn: "')
        && glast().body.parse_mode === 'HTML' && glast().body.reply_to_message_id === 1
        && (PMG.PRAYER_COMMON.some((p) => glastText().includes(p))
          || PMG.PRAYER_RARE.some((p) => glastText().includes(p))),
        glastText().slice(0, 80));
      const logs1 = await glogs();
      await gsay('/khan', guser(777001, 'An', 'an_nguyen'), ggroup);
      check('GameBot: gọi lại ngay (trong cooldown 10 phút) -> từ chối mềm 1 dòng "đợi Ta hiểu..." còn 10 phút, KHÔNG ghi thêm log',
        glastText() === cooldownKhanG(BOT_KHAN_CD_G)
        && glastText() === 'đợi Ta hiểu xem con đang xin cái gì đã, rồi hẵng khấn tiếp, quay lại sau 10 phút nhé.'
        && !glastText().includes('đã khấn')
        && (await glogs()) === logs1, glastText());
      gnow += 9 * 60 * 1000; // còn 1 phút cooldown
      await gsay('/khan', guser(777001, 'An', 'an_nguyen'), ggroup);
      check('GameBot: còn đúng 1 phút cooldown -> "đợi Ta hiểu..." còn 1 phút nữa, KHÔNG ghi thêm log',
        glastText() === cooldownKhanG(60 * 1000)
        && glastText() === 'đợi Ta hiểu xem con đang xin cái gì đã, rồi hẵng khấn tiếp, quay lại sau 1 phút nhé.'
        && (await glogs()) === logs1, glastText());
      gnow += 60 * 1000; // đúng 10 phút sau lần khấn đầu -> hết cooldown
      await gsay('/khan', guser(777001, 'An', 'an_nguyen'), ggroup);
      check('GameBot: đúng 10 phút sau lần khấn -> hết cooldown, khấn lại được, log tăng 1',
        glastText().includes('đã khấn') && (await glogs()) === logs1 + 1);
      gnow += 5 * 60 * 1000; // còn 5 phút cooldown sau lần khấn thứ hai
      await gsay('/khan', guser(777001, 'An', 'an_nguyen'), ggroup);
      check('GameBot: còn 5 phút cooldown -> "đợi Ta hiểu..." còn 5 phút nữa, KHÔNG ghi thêm log',
        glastText() === 'đợi Ta hiểu xem con đang xin cái gì đã, rồi hẵng khấn tiếp, quay lại sau 5 phút nhé.'
        && (await glogs()) === logs1 + 1, glastText());
      gnow += 5 * 60 * 1000; // đúng 10 phút sau lần khấn thứ hai -> hết cooldown
      await gsay('/khan', guser(777001, 'An', 'an_nguyen'), ggroup);
      check('GameBot: hết cooldown lần nữa -> khấn lại được, log tăng 1',
        glastText().includes('đã khấn') && (await glogs()) === logs1 + 2);
      gnow = Date.parse('2026-12-15T23:30:00+07:00'); // cùng ngày VN, đã qua cooldown từ lâu
      await gsay('/khan', guser(777001, 'An', 'an_nguyen'), ggroup);
      check('GameBot: KHÔNG còn giới hạn ngày — cùng ngày VN, hết cooldown là khấn lại được, log tăng 1',
        glastText().includes('đã khấn') && (await glogs()) === logs1 + 3);
      const rM = await gsay('@ThanTai_ToDai_bot khan', guser(777002, 'Bình', 'binh'), ggroup);
      check('GameBot: dạng mention @bot + khan -> khớp',
        rM.handled && glastText().includes('tg://user?id=777002'));
      const rD = await gsay('khan', guser(777003, 'Chi', 'chi'), gdm(777003));
      check('GameBot: DM bare "khan" -> chỉ trả 1 dòng hướng về nhóm (phạm vi chat duy nhất)',
        rD.handled && rD.redirected && glastText() === REDIRECT_G);
      const beforeBot = gsends().length;
      await gsay('/khan', { id: 9288046809, is_bot: true, username: 'btczz_bot' }, ggroup);
      await gsay('xin chào mọi người', guser(777004, 'Dung', 'dung'), ggroup);
      check('GameBot: tin bot khác + tin thường -> bỏ qua im lặng',
        gsends().length === beforeBot);
      const rFake = await gsay('/khan Lời khấn giả mạo của tôi', guser(777005, 'Giả', 'gia'), ggroup);
      check('GameBot: CHỨNG THỰC — chữ người dùng gõ kèm lệnh không bao giờ lọt vào tin trả lời',
        rFake.handled && !glastText().includes('giả mạo')
        && (PMG.PRAYER_COMMON.some((p) => glastText().includes(p))
          || PMG.PRAYER_RARE.some((p) => glastText().includes(p))),
        glastText().slice(0, 80));
      await gsay('/khan', guser(777006, 'Admin', 'admin_fake'), ggroup);
      const accF = await ga.getByTelegram(777006);
      check('GameBot: tên Telegram dính bộ lọc (Admin) -> tên hiển thị rơi về khach<id>',
        !!accF && /^khach\d+$/.test(accF.display_name || ''), `name=${accF && accF.display_name}`);
      await ga.registerByTelegram(888002, 'cu_nguoi');
      await gsay('/khan', guser(888002, 'Cụ', 'cu_nguoi'), ggroup);
      const accOld = await ga.getByTelegram(888002);
      check('GameBot: tài khoản đã có (bot đăng ký cũ) -> dùng lại, login giữ nguyên',
        !!accOld && accOld.login_username === 'cu_nguoi', `login=${accOld && accOld.login_username}`);
      // Định dạng hiếm/thường qua rng tiêm được.
      const botRare = mkBotG({
        db: gdb, dbAccounts: ga, paperLedger: gpl, token: 'GAMETOKEN',
        apiBase: `http://localhost:${gmock.address().port}`, publicBaseUrl: 'http://localhost',
        botUsername: 'ThanTai_ToDai_bot', nowFn: () => gnow, rng: () => 0,
      });
      await botRare.handleMessage({ message_id: 900, from: guser(777101, 'Hiếm', 'hiem'), chat: ggroup, text: '/khan' });
      check('GameBot: câu hiếm -> <b> + <blockquote> + dòng 🔥 Lời khấn hiếm',
        glastText().includes('<b>') && glastText().includes('<blockquote>')
        && glastText().includes('🔥 Lời khấn hiếm')
        && PMG.PRAYER_RARE.some((p) => glastText().includes(p)), glastText().slice(0, 120));
      const botCommon = mkBotG({
        db: gdb, dbAccounts: ga, paperLedger: gpl, token: 'GAMETOKEN',
        apiBase: `http://localhost:${gmock.address().port}`, publicBaseUrl: 'http://localhost',
        botUsername: 'ThanTai_ToDai_bot', nowFn: () => gnow, rng: () => 0.99,
      });
      await botCommon.handleMessage({ message_id: 901, from: guser(777102, 'Thường', 'thuong'), chat: ggroup, text: '/khan' });
      check('GameBot: câu thường -> ngoặc kép, KHÔNG có <b>/<blockquote>',
        glastText().includes('đã khấn: "') && !glastText().includes('<b>')
        && !glastText().includes('<blockquote>'), glastText().slice(0, 80));
      // Mô phỏng tỉ lệ hiếm CỐ ĐỊNH của bot qua đúng hàm rollBotPrayer
      // (không phụ thuộc PnL — đường cong chỉ còn trong sảnh).
      // 2000 lượt, tỉ lệ hiếm kỳ vọng 10% (mỗi lời hiếm 2%).
      let seed = 123456789;
      const lcg = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
      let rareN = 0;
      const rarePer = {};
      for (let i = 0; i < 2000; i++) {
        const r = rollBotPrayerG(lcg);
        if (r.rare) { rareN++; rarePer[r.prayer] = (rarePer[r.prayer] || 0) + 1; }
      }
      const rareCounts = Object.values(rarePer);
      check('GameBot: mô phỏng 2000 lượt khấn bot -> tỉ lệ hiếm quanh 10% (5–15%)',
        rareN >= 100 && rareN <= 300, `rare=${rareN}/2000`);
      check('GameBot: 5 lời hiếm chia đều — mỗi lời xuất hiện xấp xỉ nhau (không lệch hẳn về một lời)',
        rareCounts.length === 5 && Math.min(...rareCounts) >= 10 && Math.max(...rareCounts) <= 100,
        `mỗi lời: ${rareCounts.join('/')}`);
      // Tài khoản đang lỗ sâu (PnL=-1500) vẫn roll theo tỉ lệ cố định:
      // rng 0.05 -> hiếm, rng 0.5 -> thường (PnL không ảnh hưởng bot).
      const mkGBot = (overrides = {}) => mkBotG({
        db: gdb, dbAccounts: ga, paperLedger: gpl, token: 'GAMETOKEN',
        apiBase: `http://localhost:${gmock.address().port}`, publicBaseUrl: 'http://localhost',
        botUsername: 'ThanTai_ToDai_bot', nowFn: () => gnow, ...overrides,
      });
      const accLoss = await gbot._ensureAccount(guser(777301, 'Lỗ', 'lo'));
      await gpl.ensure(accLoss.account.id);
      await gpl.applyTrade(accLoss.account.id, -1500);
      check('GameBot: tài khoản lỗ sâu PnL=-1500 đã ghi sổ',
        Math.abs(gpl.pnlOf(await gpl.get(accLoss.account.id)) + 1500) < 1e-9,
        `pnl=${gpl.pnlOf(await gpl.get(accLoss.account.id))}`);
      await mkGBot({ rng: () => 0.05 }).handleMessage({ message_id: 910, from: guser(777301, 'Lỗ', 'lo'), chat: ggroup, text: '/khan' });
      check('GameBot: tài khoản lỗ sâu, rng 0.05 -> vẫn ra lời khấn HIẾM (tỉ lệ cố định)',
        glastText().includes('<b>') && glastText().includes('🔥 Lời khấn hiếm'), glastText().slice(0, 80));
      const accLoss2 = await gbot._ensureAccount(guser(777302, 'Lỗ2', 'lo2'));
      await gpl.ensure(accLoss2.account.id);
      await gpl.applyTrade(accLoss2.account.id, -1500);
      await mkGBot({ rng: () => 0.5 }).handleMessage({ message_id: 911, from: guser(777302, 'Lỗ2', 'lo2'), chat: ggroup, text: '/khan' });
      check('GameBot: tài khoản lỗ sâu, rng 0.5 -> ra lời khấn THƯỜNG (tỉ lệ cố định)',
        glastText().includes('đã khấn: "') && !glastText().includes('<b>'), glastText().slice(0, 80));
      // --- Thắp hương ảnh (/thaphuong): 1 ảnh ngẫu nhiên, CHỈ ảnh
      // không caption, cooldown 30 phút, sổ RIÊNG incense_photo_logs
      // (Diego chốt 19/12/2026) ---
      const plogsBefore = await gplogs();
      const klogsBeforePhoto = await glogs();
      const sendsBeforePhoto = gsends().length;
      const rP1 = await gsay('/thaphuong', guser(777001, 'An', 'an_nguyen'), ggroup);
      check('GameBot thaphuong ảnh: /thaphuong -> gửi 1 ảnh (sendPhoto, không caption), tên ảnh đúng rng 0.99 -> tấm cuối pexels-9547310.jpg, reply vào tin kích hoạt',
        rP1.handled && !rP1.already && rP1.photo === 'pexels-9547310.jpg'
        && gphotos().length === 1 && (glastPhoto().raw || '').includes('filename="pexels-9547310.jpg"')
        && (glastPhoto().raw || '').includes('reply_to_message_id')
        && gsends().length === sendsBeforePhoto, rP1.photo || 'không có ảnh');
      check('GameBot thaphuong ảnh: chỉ ghi incense_photo_logs (+1), KHÔNG động incense_logs của /khan',
        (await gplogs()) === plogsBefore + 1 && (await glogs()) === klogsBeforePhoto);
      await gsay('/thaphuong', guser(777001, 'An', 'an_nguyen'), ggroup);
      check('GameBot thaphuong ảnh: gọi lại ngay (trong cooldown 30 phút) -> 1 dòng "khói nghi ngút" còn 30p, KHÔNG gửi thêm ảnh, KHÔNG ghi thêm log',
        glastText() === cooldownThaphuongG(BOT_PHOTO_CD_G)
        && glastText() === 'Khói nghi ngút lắm rồi cho ta thở với, 30p nữa thắp nhang lại nhé.'
        && gphotos().length === 1 && (await gplogs()) === plogsBefore + 1, glastText());
      gnow += 29 * 60 * 1000; // còn 1 phút cooldown ảnh
      await gsay('/thaphuong', guser(777001, 'An', 'an_nguyen'), ggroup);
      check('GameBot thaphuong ảnh: còn đúng 1 phút cooldown -> "khói nghi ngút" còn 1p nữa, KHÔNG gửi thêm ảnh',
        glastText() === cooldownThaphuongG(60 * 1000)
        && glastText() === 'Khói nghi ngút lắm rồi cho ta thở với, 1p nữa thắp nhang lại nhé.'
        && gphotos().length === 1 && (await gplogs()) === plogsBefore + 1, glastText());
      gnow += 60 * 1000; // đúng 30 phút sau lần xem ảnh đầu -> hết cooldown
      const rP2 = await gsay('/thaphuong', guser(777001, 'An', 'an_nguyen'), ggroup);
      check('GameBot thaphuong ảnh: đúng 30 phút sau -> hết cooldown, xem ảnh lại được, log ảnh tăng 1',
        rP2.handled && !rP2.already && rP2.photo === 'pexels-9547310.jpg'
        && gphotos().length === 2 && (await gplogs()) === plogsBefore + 2);
      const rKAfterPhoto = await gsay('/khan', guser(777001, 'An', 'an_nguyen'), ggroup);
      check('GameBot độc lập: vừa xem ảnh xong vẫn khấn được ngay (sổ ảnh không chặn /khan)',
        rKAfterPhoto.handled && !rKAfterPhoto.already && glastText().includes('đã khấn'));
      const rPFresh = await gsay('/thaphuong', guser(777150, 'MớiA', 'moia'), ggroup);
      const rKFresh = await gsay('/khan', guser(777150, 'MớiA', 'moia'), ggroup);
      check('GameBot độc lập: user mới xem ảnh rồi khấn ngay -> cả hai đều được',
        rPFresh.handled && !rPFresh.already && rKFresh.handled && !rKFresh.already);
      const botNoPhoto = mkBotG({
        db: gdb, dbAccounts: ga, paperLedger: gpl, token: 'GAMETOKEN',
        apiBase: `http://localhost:${gmock.address().port}`, publicBaseUrl: 'http://localhost',
        botUsername: 'ThanTai_ToDai_bot', nowFn: () => gnow, rng: () => 0.99,
        incenseDir: '/tmp/khong-co-thu-muc-anh-nay',
      });
      const photosBeforeEmpty = gphotos().length;
      const plogsBeforeEmpty = await gplogs();
      await botNoPhoto.handleMessage({ message_id: 920, from: guser(777160, 'Trong', 'trong'), chat: ggroup, text: '/thaphuong' });
      check('GameBot thaphuong ảnh: thư mục ảnh trống -> trả 1 dòng text báo chuẩn bị, KHÔNG gửi ảnh, KHÔNG ghi log',
        glastText() === 'Ảnh nhang khói đang chuẩn bị, con quay lại sau nhé.'
        && gphotos().length === photosBeforeEmpty && (await gplogs()) === plogsBeforeEmpty, glastText());
      // --- Xin quẻ: trigger + 1 lượt/ngày + độc lập với thắp hương ---
      check('GameBot xinque: bộ quẻ đủ 16 (4 Cát + 12 còn lại), tên + lời giải không rỗng',
        FMG.FORTUNE_ALL.length === 16 && FMG.FORTUNE_CAT.length === 4 && FMG.FORTUNE_REST.length === 12
        && FMG.FORTUNE_ALL.every((q) => q.name && q.text));
      check('GameBot xinque trigger: /xinque trong nhóm -> khớp',
        isXinG('/xinque', 'supergroup', 'ThanTai_ToDai_bot'));
      check('GameBot xinque trigger: /xinque@ThanTai_ToDai_bot -> khớp',
        isXinG('/xinque@ThanTai_ToDai_bot', 'supergroup', 'ThanTai_ToDai_bot'));
      check('GameBot xinque trigger: @ThanTai_ToDai_bot xinque -> khớp',
        isXinG('@ThanTai_ToDai_bot xinque', 'supergroup', 'ThanTai_ToDai_bot'));
      check('GameBot xinque trigger: DM bare "xinque" -> khớp',
        isXinG('xinque', 'private', 'ThanTai_ToDai_bot'));
      check('GameBot xinque trigger: @bot_khac xinque / /thaphuong -> KHÔNG khớp xinque',
        !isXinG('@bot_khac xinque', 'supergroup', 'ThanTai_ToDai_bot')
        && !isXinG('/thaphuong', 'supergroup', 'ThanTai_ToDai_bot'));
      const flogs = async () => (await gdb.listFortuneLogs()).length;
      const ilogsBeforeQ = await glogs();
      const flogsBeforeQ = await flogs();
      gnow = Date.parse('2026-12-16T10:00:00+07:00'); // trong khung xin quẻ 00:00–19:30 VN (trước đó 23:30 đã qua giờ)
      const rQ1 = await gsay('/xinque', guser(777001, 'An', 'an_nguyen'), ggroup);
      check('GameBot xinque: rút quẻ -> trả lời có mention + "quẻ của con hôm nay" + tên 1 quẻ trong bộ 16',
        rQ1.handled && !rQ1.already && glastText().includes('tg://user?id=777001')
        && glastText().includes('quẻ của con hôm nay')
        && FMG.FORTUNE_ALL.some((q) => glastText().includes(q.name)),
        glastText().slice(0, 100));
      check('GameBot xinque: rút quẻ chỉ ghi fortune_logs, không động incense_logs',
        (await glogs()) === ilogsBeforeQ && (await flogs()) === flogsBeforeQ + 1);
      const rQAgain = await gsay('/xinque', guser(777001, 'An', 'an_nguyen'), ggroup);
      check('GameBot xinque: gọi lại ngay trong ngày -> 1 dòng "để mai", không ghi thêm log',
        rQAgain.handled && rQAgain.already && glastText() === XINQUE_AFTER_HOURS_G
        && glastText() === 'giờ xin quẻ gì nữa để mai luôn đi con'
        && !glastText().includes('quẻ của con hôm nay')
        && (await flogs()) === flogsBeforeQ + 1, glastText());
      gnow = Date.parse('2026-12-16T19:00:00+07:00'); // cùng ngày, vẫn trong khung 00:00–19:30
      await gsay('/xinque', guser(777001, 'An', 'an_nguyen'), ggroup);
      check('GameBot xinque: cuối ngày (19:00, 9 giờ sau lần rút) vẫn 1 dòng "để mai", không ghi thêm log',
        glastText() === XINQUE_AFTER_HOURS_G
        && (await flogs()) === flogsBeforeQ + 1, glastText());
      gnow = Date.parse('2026-12-17T00:05:00+07:00'); // qua 00:00 VN -> ngày mới, rút lại được dù chưa đủ 24 giờ
      const rQ2 = await gsay('/xinque', guser(777001, 'An', 'an_nguyen'), ggroup);
      check('GameBot xinque: qua 00:00 VN sang ngày mới -> rút lại được, log tăng 1',
        rQ2.handled && !rQ2.already && glastText().includes('quẻ của con hôm nay')
        && (await flogs()) === flogsBeforeQ + 2, glastText());
      const rQI = await gsay('/xinque', guser(777401, 'Độc', 'doc'), ggroup);
      const rTI = await gsay('/thaphuong', guser(777401, 'Độc', 'doc'), ggroup);
      check('GameBot: rút quẻ trước rồi thắp hương sau cùng lúc -> cả hai đều được (độc lập)',
        rQI.handled && !rQI.already && rTI.handled && !rTI.already);
      const rTI2 = await gsay('/thaphuong', guser(777402, 'Lập', 'lap'), ggroup);
      const rQI2 = await gsay('/xinque', guser(777402, 'Lập', 'lap'), ggroup);
      check('GameBot: thắp hương trước rồi rút quẻ sau cùng lúc -> cả hai đều được (độc lập)',
        rTI2.handled && !rTI2.already && rQI2.handled && !rQI2.already);
      const rQFake = await gsay('/xinque lời giả của tôi', guser(777403, 'GiảQ', 'giaq'), ggroup);
      check('GameBot xinque: CHỨNG THỰC — chữ người dùng gõ không lọt vào tin trả lời',
        rQFake.handled && !glastText().includes('lời giả')
        && FMG.FORTUNE_ALL.some((q) => glastText().includes(q.name)), glastText().slice(0, 100));
      await mkGBot({ rng: () => 0 }).handleMessage({ message_id: 920, from: guser(777404, 'Cát', 'cat'), chat: ggroup, text: '/xinque' });
      check('GameBot xinque: quẻ Cát -> <b> + <blockquote> + dòng 🍀 Quẻ Cát',
        glastText().includes('<b>') && glastText().includes('<blockquote>')
        && glastText().includes('🍀 Quẻ Cát')
        && FMG.FORTUNE_CAT.some((q) => glastText().includes(q.name)), glastText().slice(0, 120));
      await mkGBot({ rng: () => 0.5 }).handleMessage({ message_id: 921, from: guser(777405, 'BìnhQ', 'binhq'), chat: ggroup, text: '/xinque' });
      check('GameBot xinque: quẻ bậc khác -> hiện thường, KHÔNG có <b>/<blockquote>',
        glastText().includes('quẻ của con hôm nay: "') && !glastText().includes('<b>')
        && !glastText().includes('<blockquote>')
        && FMG.FORTUNE_REST.some((q) => glastText().includes(q.name)), glastText().slice(0, 100));
      // --- /start + /help đã BỎ HẲN (Diego chốt 14/12/2026): bot không
      // trả lời gì, không tạo tài khoản, không ghi log — cả trong nhóm
      // lẫn ngoài nhóm (kể cả DM và group khác) ---
      const sendsBeforeSH = gsends().length;
      const accsBeforeSH = (await gdb.listAccounts()).length;
      const logsBeforeSH = await glogs();
      const rStart = await gsay('/start', guser(777501, 'Mới', 'moi'), ggroup);
      const rHelp = await gsay('/help', guser(777501, 'Mới', 'moi'), ggroup);
      const rStartMention = await gsay('@ThanTai_ToDai_bot start', guser(777501, 'Mới', 'moi'), ggroup);
      const rHelpMention = await gsay('@ThanTai_ToDai_bot help', guser(777501, 'Mới', 'moi'), ggroup);
      check('GameBot /start + /help đã bỏ: trong nhóm -> không trả lời gì',
        rStart.handled === false && rHelp.handled === false
        && rStartMention.handled === false && rHelpMention.handled === false
        && gsends().length === sendsBeforeSH, `sends thêm=${gsends().length - sendsBeforeSH}`);
      check('GameBot /start + /help đã bỏ: trong nhóm -> KHÔNG tạo tài khoản, KHÔNG ghi log',
        (await gdb.listAccounts()).length === accsBeforeSH
        && (await glogs()) === logsBeforeSH);
      const rStartDM = await gsay('/start', guser(777502, 'DmS', 'dms'), gdm(777502));
      const rHelpOut = await gsay('/help', guser(777503, 'Ngoai', 'ngoai'), { id: -1005652834444, type: 'supergroup' });
      check('GameBot /start + /help đã bỏ: DM và group khác -> cũng không trả lời gì',
        rStartDM.handled === false && rHelpOut.handled === false
        && gsends().length === sendsBeforeSH);
      check('GameBot /start + /help đã bỏ: ngoài nhóm -> KHÔNG tạo tài khoản, KHÔNG ghi log',
        (await gdb.listAccounts()).length === accsBeforeSH
        && (await glogs()) === logsBeforeSH);
      // --- Phạm vi chat duy nhất: ngoài -1002199771359 thì chỉ trả 1
      // dòng hướng về nhóm, KHÔNG tạo tài khoản, KHÔNG ghi log ---
      check('GameBot scope: GAME_CHAT_ID đúng -1002199771359',
        GAME_CHAT_G === -1002199771359, `id=${GAME_CHAT_G}`);
      const accsBeforeScope = (await gdb.listAccounts()).length;
      const logsBeforeScope = await glogs();
      await gsay('/thaphuong', guser(777601, 'Lạc', 'lac'), { id: -1005652834444, type: 'supergroup' });
      check('GameBot scope: group test -1005652834444 -> chỉ 1 dòng hướng về nhóm, không thực thi',
        glastText() === REDIRECT_G && !glastText().includes('đã khấn'), glastText());
      check('GameBot scope: lệnh từ group khác -> KHÔNG tạo tài khoản, KHÔNG ghi log',
        (await gdb.listAccounts()).length === accsBeforeScope
        && (await glogs()) === logsBeforeScope);
      await gsay('/thaphuong', guser(777602, 'Dm', 'dm'), gdm(777602));
      check('GameBot scope: DM bare "thaphuong" -> cũng chỉ 1 dòng hướng về nhóm',
        glastText() === REDIRECT_G);
      check('GameBot scope: DM -> KHÔNG tạo tài khoản, KHÔNG ghi log',
        (await gdb.listAccounts()).length === accsBeforeScope
        && (await glogs()) === logsBeforeScope);
      await gsay('/xinque', guser(777603, 'LạcQ', 'lacq'), { id: -1005652834444, type: 'supergroup' });
      check('GameBot scope: /xinque từ group khác -> 1 dòng hướng về nhóm',
        glastText() === REDIRECT_G);
      await gsay('/khan', guser(777605, 'LạcK', 'lack'), { id: -1005652834444, type: 'supergroup' });
      check('GameBot scope: /khan từ group khác -> 1 dòng hướng về nhóm',
        glastText() === REDIRECT_G);
      const rScopeOk = await gsay('/khan', guser(777604, 'Đúng', 'dung'), ggroup);
      check('GameBot scope: lệnh từ -1002199771359 -> thực thi bình thường',
        rScopeOk.handled && !rScopeOk.redirected && glastText().includes('đã khấn'));
      // 2000 lượt, tỉ lệ Cát kỳ vọng 10% (mỗi quẻ Cát 2,5%).
      let seedF = 987654321;
      const lcgF = () => { seedF = (seedF * 1103515245 + 12345) % 2147483648; return seedF / 2147483648; };
      let catN = 0;
      const catPer = {};
      for (let i = 0; i < 2000; i++) {
        const f = FMG.drawFortune(lcgF);
        if (f.tier === 'cat') { catN++; catPer[f.name] = (catPer[f.name] || 0) + 1; }
      }
      const catCounts = Object.values(catPer);
      check('GameBot xinque: mô phỏng 2000 lượt rút -> tỉ lệ Cát quanh 10% (5–15%)',
        catN >= 100 && catN <= 300, `cat=${catN}/2000`);
      check('GameBot xinque: 4 quẻ Cát chia đều — mỗi quẻ xuất hiện xấp xỉ nhau (không lệch hẳn về một quẻ)',
        catCounts.length === 4 && Math.min(...catCounts) >= 10 && Math.max(...catCounts) <= 100,
        `mỗi quẻ: ${catCounts.join('/')}`);
      // Xin quẻ: ngày hôm sau (vẫn trong khung 00:00–19:30 VN) -> rút lại được.
      gnow += 24 * 60 * 60 * 1000; // 2026-12-18 00:05, sang ngày mới
      const rQNext = await gsay('/xinque', guser(777001, 'An', 'an_nguyen'), ggroup);
      check('GameBot xinque: ngày hôm sau, trong khung -> rút lại được',
        rQNext.handled && !rQNext.already && glastText().includes('quẻ của con hôm nay'));
      // Sau 19:30 VN: xin quẻ chỉ nhận 1 dòng "để mai", KHÔNG rút,
      // KHÔNG ghi log — dù đã rút hôm nay hay chưa rút (giờ đóng cửa
      // trả 1 dòng chung cho mọi lượt xin).
      gnow = Date.parse('2026-12-18T20:00:00+07:00');
      const flogsBeforeLate = await flogs();
      await gsay('/xinque', guser(777001, 'An', 'an_nguyen'), ggroup);
      check('GameBot xinque: sau 19:30 VN -> chỉ trả 1 dòng "để mai", KHÔNG rút, KHÔNG ghi log',
        glastText() === XINQUE_AFTER_HOURS_G
        && glastText() === 'giờ xin quẻ gì nữa để mai luôn đi con'
        && (await flogs()) === flogsBeforeLate, glastText());
      const accsBeforeLate = (await gdb.listAccounts()).length;
      await gsay('/xinque', guser(777009, 'Muộn', 'muon'), ggroup);
      check('GameBot xinque: sau 19:30 VN, user mới -> cũng chỉ 1 dòng "để mai", KHÔNG tạo tài khoản, KHÔNG ghi log',
        glastText() === XINQUE_AFTER_HOURS_G
        && (await gdb.listAccounts()).length === accsBeforeLate
        && (await flogs()) === flogsBeforeLate, glastText());
      // Webhook: sai secret -> 403; đúng secret -> 200 + gửi lời khấn.
      const mkReq = (headers, body) => ({ headers, body });
      const mkRes = () => {
        const r = { statusCode: 200, body: null };
        r.status = (c) => { r.statusCode = c; return r; };
        r.json = (o) => { r.body = o; return r; };
        return r;
      };
      const secG = await gbot._getSecret();
      const resBad = mkRes();
      await gbot.webhookHandler(mkReq({ 'x-telegram-bot-api-secret-token': 'sai-secret' },
        { update_id: 1, message: { message_id: 950, from: guser(777201, 'Webhook', 'wh'), chat: ggroup, text: '/khan' } }), resBad);
      check('GameBot webhook: sai secret -> 403', resBad.statusCode === 403, `status=${resBad.statusCode}`);
      const resOk = mkRes();
      const sendsBeforeWh = gsends().length;
      await gbot.webhookHandler(mkReq({ 'x-telegram-bot-api-secret-token': secG },
        { update_id: 2, message: { message_id: 951, from: guser(777201, 'Webhook', 'wh'), chat: ggroup, text: '/khan' } }), resOk);
      check('GameBot webhook: đúng secret -> 200 + gửi lời khấn qua mock API',
        resOk.statusCode === 200 && resOk.body && resOk.body.ok === true
        && gsends().length === sendsBeforeWh + 1 && glastText().includes('đã khấn'));
      // setMyCommands lúc boot: gọi start() qua mock API, kiểm tra
      // payload — đúng 3 lệnh + đúng mô tả + scope chat -1002199771359.
      await gbot.start();
      const cmdCall = gcalls.find((c) => c.method === 'setMyCommands');
      check('GameBot setMyCommands: boot đăng ký đúng 3 lệnh, đúng mô tả, scope chat -1002199771359',
        !!cmdCall && JSON.stringify(cmdCall.body.commands) === JSON.stringify(CMDS_G)
        && cmdCall.body.scope && cmdCall.body.scope.type === 'chat'
        && cmdCall.body.scope.chat_id === -1002199771359,
        cmdCall ? JSON.stringify(cmdCall.body) : 'không thấy setMyCommands');
      // --- setWebhook dính 429 lúc boot (như log Render 23:59:27 ngày
      // 14/12/2026: "Too Many Requests: retry after 1"): thử lại tôn
      // trọng retry after, tối đa 5 lần; setMyCommands chạy độc lập dù
      // setWebhook thất bại hẳn. sleepFn ghi lại thời gian chờ thay vì
      // chờ thật nên test chạy nhanh. ---
      const countCalls = (calls, method) => calls.filter((c) => c.method === method).length;
      const mkRetryBot = async (script) => {
        const calls = [];
        const sleeps = [];
        const mock = http.createServer((rq, rs) => {
          let buf = '';
          rq.on('data', (c) => { buf += c; });
          rq.on('end', () => {
            let body = {};
            try { body = JSON.parse(buf || '{}'); } catch { /* bỏ qua */ }
            const m = /\/bot[^/]+\/(\w+)/.exec(rq.url || '');
            const method = m ? m[1] : '?';
            calls.push({ method, body });
            if (method === 'setWebhook') {
              const next = script.length ? script.shift() : { ok: true };
              if (!next.ok && !next.error) {
                const payload = { ok: false, error_code: 429, description: next.description || 'Too Many Requests' };
                if (typeof next.retryAfterSec === 'number') payload.parameters = { retry_after: next.retryAfterSec };
                rs.writeHead(429, { 'Content-Type': 'application/json' });
                rs.end(JSON.stringify(payload));
                return;
              }
              if (next.error) {
                rs.writeHead(next.status || 400, { 'Content-Type': 'application/json' });
                rs.end(JSON.stringify({ ok: false, error_code: next.status || 400, description: next.error }));
                return;
              }
            }
            rs.writeHead(200, { 'Content-Type': 'application/json' });
            rs.end(JSON.stringify({ ok: true, result: { username: 'ThanTai_ToDai_bot' } }));
          });
        });
        await new Promise((r) => mock.listen(0, r));
        const rdb = mkDbG({ forceMemory: true });
        await rdb.init();
        const bot = mkBotG({
          db: rdb, dbAccounts: mkAccG(rdb), paperLedger: mkPlG(rdb), token: 'GAMETOKEN',
          apiBase: `http://localhost:${mock.address().port}`, publicBaseUrl: 'http://localhost',
          botUsername: 'ThanTai_ToDai_bot', nowFn: () => gnow,
          sleepFn: (ms) => { sleeps.push(ms); return Promise.resolve(); },
        });
        return { bot, calls, sleeps, close: () => mock.close() };
      };
      {
        const t1 = await mkRetryBot([
          { ok: false, description: 'Too Many Requests: retry after 1' },
          { ok: false, description: 'Too Many Requests', retryAfterSec: 3 },
        ]);
        let threw1 = null;
        try { await t1.bot.start(); } catch (e) { threw1 = e; }
        const cmd1 = t1.calls.find((c) => c.method === 'setMyCommands');
        check('GameBot setWebhook 429: thử lại rồi đăng ký được, chờ đúng retry after (1s + 3s qua parameters), menu đủ 2 lệnh',
          threw1 === null && countCalls(t1.calls, 'setWebhook') === 3
          && JSON.stringify(t1.sleeps) === JSON.stringify([1000, 3000])
          && !!cmd1 && JSON.stringify(cmd1.body.commands) === JSON.stringify(CMDS_G)
          && cmd1.body.scope.chat_id === -1002199771359,
          `webhook=${countCalls(t1.calls, 'setWebhook')} sleeps=${JSON.stringify(t1.sleeps)} threw=${threw1 && threw1.message}`);
        t1.close();
      }
      {
        const t2 = await mkRetryBot(Array.from({ length: 9 }, () => ({ ok: false, description: 'Too Many Requests: retry after 1' })));
        let threw2 = null;
        try { await t2.bot.start(); } catch (e) { threw2 = e; }
        check('GameBot setWebhook 429 mãi: start() KHÔNG throw, chỉ thử đúng 5 lần (chờ 4 lần), setMyCommands vẫn chạy',
          threw2 === null && countCalls(t2.calls, 'setWebhook') === 5
          && JSON.stringify(t2.sleeps) === JSON.stringify([1000, 1000, 1000, 1000])
          && countCalls(t2.calls, 'setMyCommands') === 1,
          `webhook=${countCalls(t2.calls, 'setWebhook')} sleeps=${JSON.stringify(t2.sleeps)} threw=${threw2 && threw2.message}`);
        t2.close();
      }
      {
        const t3 = await mkRetryBot([{ error: 'Unauthorized', status: 401 }]);
        let threw3 = null;
        try { await t3.bot.start(); } catch (e) { threw3 = e; }
        check('GameBot setWebhook lỗi không phải 429: không thử lại, start() KHÔNG throw, setMyCommands vẫn chạy',
          threw3 === null && countCalls(t3.calls, 'setWebhook') === 1
          && t3.sleeps.length === 0 && countCalls(t3.calls, 'setMyCommands') === 1,
          `webhook=${countCalls(t3.calls, 'setWebhook')} sleeps=${JSON.stringify(t3.sleeps)} threw=${threw3 && threw3.message}`);
        t3.close();
      }
      {
        const t4 = await mkRetryBot([{ ok: false, description: 'Too Many Requests' }]);
        let threw4 = null;
        try { await t4.bot.start(); } catch (e) { threw4 = e; }
        check('GameBot setWebhook 429 không rõ retry after: chờ mặc định 2 giây rồi đăng ký được',
          threw4 === null && countCalls(t4.calls, 'setWebhook') === 2
          && JSON.stringify(t4.sleeps) === JSON.stringify([2000])
          && countCalls(t4.calls, 'setMyCommands') === 1,
          `webhook=${countCalls(t4.calls, 'setWebhook')} sleeps=${JSON.stringify(t4.sleeps)} threw=${threw4 && threw4.message}`);
        t4.close();
      }
      gmock.close();
      // --- Production: server thật spawn với TELEGRAM_GAME_BOT_TOKEN ---
      const PORTG = 2591, TGPORTG = 2592;
      const BASEG = `http://localhost:${PORTG}`;
      const tgCallsG = [];
      const tgMockG = http.createServer((rq, rs) => {
        let buf = '';
        rq.on('data', (c) => { buf += c; });
        rq.on('end', () => {
          let body = {};
          try { body = JSON.parse(buf || '{}'); } catch { /* bỏ qua */ }
          const m = /\/bot[^/]+\/(\w+)/.exec(rq.url || '');
          tgCallsG.push({ method: m ? m[1] : '?', body });
          rs.writeHead(200, { 'Content-Type': 'application/json' });
          rs.end(JSON.stringify({ ok: true, result: { username: 'ThanTai_ToDai_bot' } }));
        });
      });
      await new Promise((r) => tgMockG.listen(TGPORTG, r));
      const serverG = spawn('node', [path.join(__dirname, '..', 'server', 'index.js')], {
        env: {
          ...process.env, PORT: String(PORTG),
          TELEGRAM_GAME_BOT_TOKEN: 'GAMETESTTOKEN', TELEGRAM_GAME_API_BASE: `http://localhost:${TGPORTG}`,
          HALL_TEST_TG: '1', PUBLIC_BASE_URL: BASEG, HALL_OPEN: '0',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      serverG.stderr.on('data', (d) => process.stderr.write('[serverG-err] ' + d));
      try {
        await (async () => {
          const start = Date.now();
          for (;;) {
            try { const r = await fetch(`${BASEG}/health`); if (r.ok) return; } catch {}
            if (Date.now() - start > 15000) throw new Error('ServerG không lên sau 15s');
            await sleep(300);
          }
        })();
        // /health trả ngay khi server bắt đầu lắng nghe, còn setWebhook
        // chạy bất đồng bộ sau initDb trong callback listen — chờ tới
        // 10 giây thay vì kiểm tra ngay (tránh race làm test chập chờn).
        await waitFor(() => tgCallsG.find((c) => c.method === 'setWebhook'), 10000, 'serverG gọi setWebhook').catch(() => null);
        const whG = tgCallsG.find((c) => c.method === 'setWebhook');
        check('GameBot production: boot gọi setWebhook về /telegram/game/webhook kèm secret_token',
          !!whG && !!whG.body.secret_token && String(whG.body.url || '').includes('/telegram/game/webhook'),
          whG ? String(whG.body.url) : 'không thấy setWebhook');
        const cmdG = tgCallsG.find((c) => c.method === 'setMyCommands');
        check('GameBot production: boot gọi setMyCommands đúng 3 lệnh + scope chat -1002199771359',
          !!cmdG && JSON.stringify(cmdG.body.commands) === JSON.stringify(CMDS_G)
          && cmdG.body.scope && cmdG.body.scope.type === 'chat'
          && cmdG.body.scope.chat_id === -1002199771359,
          cmdG ? JSON.stringify(cmdG.body) : 'không thấy setMyCommands');
        const secretG = whG && whG.body.secret_token;
        const sendUpdG = async (update, sec) => {
          const r = await fetch(`${BASEG}/telegram/game/webhook`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-telegram-bot-api-secret-token': sec },
            body: JSON.stringify(update),
          });
          return r.status;
        };
        let msgSeqG = 200;
        const updG = (text, fromId = 777111) => ({
          update_id: Math.floor(Math.random() * 1e9),
          message: {
            message_id: ++msgSeqG,
            from: { id: fromId, first_name: 'Prod', username: 'prod_user' },
            chat: { id: -1002199771359, type: 'supergroup' }, text,
          },
        });
        const lastTextG = () => {
          const m = tgCallsG.filter((c) => c.method === 'sendMessage').pop();
          return m ? (m.body.text || '') : '';
        };
        const badG = await sendUpdG(updG('/khan'), 'sai-secret');
        check('GameBot production: webhook sai secret -> 403', badG === 403, `status=${badG}`);
        const okG = await sendUpdG(updG('/thaphuong'), secretG);
        check('GameBot production: /thaphuong qua webhook thật -> 200 + mock API nhận sendPhoto',
          okG === 200 && tgCallsG.some((c) => c.method === 'sendPhoto'),
          `sendPhoto=${tgCallsG.some((c) => c.method === 'sendPhoto')}`);
        const againG = await sendUpdG(updG('/thaphuong'), secretG);
        check('GameBot production: gọi lại ngay (trong cooldown 30 phút) -> từ chối mềm 1 dòng "khói nghi ngút" còn 30p',
          againG === 200 && lastTextG().startsWith('Khói nghi ngút lắm rồi cho ta thở với, ')
          && /Khói nghi ngút lắm rồi cho ta thở với, 30p nữa thắp nhang lại nhé\.$/.test(lastTextG()), lastTextG());
        const okK = await sendUpdG(updG('/khan'), secretG);
        check('GameBot production: /khan qua webhook thật -> 200 + mock API nhận lời khấn có mention',
          okK === 200 && lastTextG().includes('tg://user?id=777111') && lastTextG().includes('đã khấn'),
          lastTextG().slice(0, 80));
        const againK = await sendUpdG(updG('/khan'), secretG);
        check('GameBot production: gọi lại /khan ngay (trong cooldown 10 phút) -> 1 dòng "đợi Ta hiểu..." còn 10 phút',
          againK === 200 && lastTextG() === 'đợi Ta hiểu xem con đang xin cái gì đã, rồi hẵng khấn tiếp, quay lại sau 10 phút nhé.', lastTextG());
        const inHoursQ = isXinqueHoursG(Date.now());
        const okQ = await sendUpdG(updG('/xinque', 777112), secretG);
        check('GameBot production: /xinque qua webhook thật -> 200 + mock API nhận quẻ (trong khung giờ; sau 19:30 VN thì nhận 1 dòng "để mai")',
          okQ === 200 && (inHoursQ ? lastTextG().includes('quẻ của con hôm nay') : lastTextG() === XINQUE_AFTER_HOURS_G), lastTextG().slice(0, 80));
        const againQ = await sendUpdG(updG('/xinque', 777112), secretG);
        check('GameBot production: rút quẻ lại ngay trong ngày -> 200 + 1 dòng "để mai" (trong khung hay sau 19:30 VN đều vậy)',
          againQ === 200 && lastTextG() === XINQUE_AFTER_HOURS_G, lastTextG());
        // --- Shutdown sảnh 3D (serverG chạy với HALL_OPEN=0): trang
        // thông báo thay client, chặn join phòng hall, /health + webhook
        // bot vẫn sống ---
        const rootG = await fetch(`${BASEG}/`);
        const rootTextG = await rootG.text();
        check('Shutdown sảnh: GET / trả trang thông báo có link bot, không còn client 3D',
          rootG.status === 200 && rootTextG.includes('t.me/ThanTai_ToDai_bot')
          && rootTextG.includes('Thần Tài Tổ Đại')
          && !rootTextG.includes('main.js') && !rootTextG.includes('<canvas')
          && !rootTextG.includes('three.min.js'), rootTextG.slice(0, 120));
        const idxG = await fetch(`${BASEG}/index.html`);
        const idxTextG = await idxG.text();
        check('Shutdown sảnh: GET /index.html cũng trả trang thông báo',
          idxG.status === 200 && idxTextG.includes('t.me/ThanTai_ToDai_bot'), idxTextG.slice(0, 80));
        const healthG = await fetch(`${BASEG}/health`);
        check('Shutdown sảnh: /health vẫn 200 (keep-awake)', healthG.status === 200);
        let hallErrG = '';
        try {
          const cH = new Client(`ws://localhost:${PORTG}`);
          await cH.joinOrCreate('hall', {});
        } catch (e) { hallErrG = String((e && e.message) || e); }
        check('Shutdown sảnh: join phòng hall bị từ chối',
          /Sảnh 3D đã đóng/.test(hallErrG), hallErrG.slice(0, 120));
      } finally {
        serverG.kill('SIGTERM');
        tgMockG.close();
      }
      // Server chính (không có TELEGRAM_GAME_BOT_TOKEN) chạy bình thường:
      // route game không được mount -> 404, /health vẫn OK.
      const noTok = await fetch(`http://localhost:${PORT}/telegram/game/webhook`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      }).then((r) => r.status).catch(() => -1);
      check('GameBot: server không có token game -> route /telegram/game/webhook không mount (404/403) nhưng server vẫn sống',
        noTok === 404 || noTok === 403, `status=${noTok}`);
    }

    // --- Server 6: tài khoản DB GIAO DỊCH PAPER (không env TRADING_ENABLED)
    // + endpoint admin xóa/reset tài khoản DB ---
    {
      const PORT6 = 2583, TGPORT6 = 2584;
      const BASE6 = `http://localhost:${PORT6}`;
      const tgCalls6 = [];
      const tgMock6 = http.createServer((rq, rs) => {
        let buf = '';
        rq.on('data', (c) => { buf += c; });
        rq.on('end', () => {
          let body = {};
          try { body = JSON.parse(buf || '{}'); } catch { /* bỏ qua */ }
          const m = /\/bot[^/]+\/(\w+)/.exec(rq.url || '');
          tgCalls6.push({ method: m ? m[1] : '?', body });
          rs.writeHead(200, { 'Content-Type': 'application/json' });
          rs.end(JSON.stringify({ ok: true, result: true }));
        });
      });
      await new Promise((r) => tgMock6.listen(TGPORT6, r));
      const env6 = {
        ...process.env, PORT: String(PORT6),
        TELEGRAM_BOT_TOKEN: 'TESTTOKEN666', TELEGRAM_API_BASE: `http://localhost:${TGPORT6}`,
        HALL_TEST_TG: '1', PUBLIC_BASE_URL: BASE6,
      };
      delete env6.TRADING_ENABLED; // điểm mấu chốt: DB trade KHÔNG cần cờ toàn cục
      const server6 = spawn('node', [path.join(__dirname, '..', 'server', 'index.js')], {
        env: env6, stdio: ['ignore', 'pipe', 'pipe'],
      });
      server6.stderr.on('data', (d) => process.stderr.write('[server6-err] ' + d));
      try {
        await (async () => {
          const start = Date.now();
          for (;;) {
            try { const r = await fetch(`${BASE6}/health`); if (r.ok) return; } catch {}
            if (Date.now() - start > 15000) throw new Error('Server6 không lên sau 15s');
            await sleep(300);
          }
        })();
        const wh6 = tgCalls6.find((c) => c.method === 'setWebhook');
        const secret6 = wh6 && wh6.body.secret_token;
        check('Server6: bot setWebhook xong (có secret)', !!secret6);
        let seq6 = 200;
        const sendUpd6 = async (text, tgId, tgUser) => {
          const r = await fetch(`${BASE6}/telegram/webhook`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-telegram-bot-api-secret-token': secret6 },
            body: JSON.stringify({
              update_id: Math.floor(Math.random() * 1e9),
              message: {
                message_id: ++seq6, from: { id: tgId, username: tgUser },
                chat: { id: tgId, type: 'private' }, text,
              },
            }),
          });
          return r.status;
        };
        const registerViaBot = async (tgId, tgUser, chosen, pw) => {
          await sendUpd6('/start', tgId, tgUser);
          await sendUpd6(chosen, tgId, tgUser);
          await sendUpd6(pw, tgId, tgUser);
          await sendUpd6(pw, tgId, tgUser);
        };
        await registerViaBot(111222333, 'trade_user', 'trade_user', 'trade123');
        await registerViaBot(222333444, 'trade_two', 'trade_two', 'trade456');
        const login6 = async (username, password) => {
          const r = await fetch(`${BASE6}/login`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password }),
          });
          return { status: r.status, body: await r.json().catch(() => ({})) };
        };
        const lgT = await login6('trade_user', 'trade123');
        check('Server6: login tài khoản DB -> canTrade=true',
          lgT.status === 200 && lgT.body.canTrade === true, `canTrade=${lgT.body.canTrade}`);
        const setName6 = async (token, name) => {
          const r = await fetch(`${BASE6}/set-display-name`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token },
            body: JSON.stringify({ name }),
          });
          return r.status;
        };
        check('Server6: đặt tên hiển thị cho tài khoản trade', (await setName6(lgT.body.token, 'Trade User')) === 200);
        const lgG = await login6('test1', 'test1');
        check('Server6: login Khách vãng lai -> canTrade=false',
          lgG.status === 200 && lgG.body.canTrade === false, `canTrade=${lgG.body.canTrade}`);

        const clientT = new Client(`ws://localhost:${PORT6}`);
        const roomT = await clientT.joinOrCreate('hall', { token: lgT.body.token });
        const clientG = new Client(`ws://localhost:${PORT6}`);
        const roomG = await clientG.joinOrCreate('hall', { token: lgG.body.token });
        let acctMsg = null, posMsg = null, errT = null, errG = null;
        roomT.onMessage('trade:account', (m) => { acctMsg = m; });
        roomT.onMessage('trade:positions', (m) => { posMsg = m; });
        roomT.onMessage('tradeError', (m) => { errT = m; });
        roomG.onMessage('tradeError', (m) => { errG = m; });
        const gotAcct = await waitFor(() => acctMsg, 10000, 'tài khoản DB nhận trade:account').catch(() => null);
        check('Server6: vào sảnh -> nhận trade:account với số dư paper đúng $500',
          !!gotAcct && gotAcct.balance === 500 && gotAcct.pnl === 0,
          gotAcct ? `balance=${gotAcct.balance}` : 'không nhận được');
        const px = await waitFor(() => (roomT.state.priceXAU > 0 ? roomT.state.priceXAU : null),
          60000, 'giá XAUUSD thật nạp lên').catch(() => null);
        check('Server6: giá XAUUSD (feed Swissquote) đã có để trade', !!px, `price=${px}`);
        if (px) {
          roomG.send('setPro', { pro: true });
          await sleep(300);
          roomG.send('placeOrder', { symbol: 'XAUUSD', side: 'BUY', lots: 0.05 });
          const gErr = await waitFor(() => errG, 8000, 'khách nhận tradeError').catch(() => null);
          check('Server6: Khách vãng lai đặt lệnh -> server từ chối "Giao dịch đang tạm tắt"',
            !!gErr && gErr.msg === 'Giao dịch đang tạm tắt', gErr ? gErr.msg : 'không có lỗi');
          roomT.send('placeOrder', { symbol: 'EURUSD', side: 'BUY', lots: 0.05 });
          const symErr = await waitFor(() => errT, 8000, 'DB nhận lỗi sai mã').catch(() => null);
          check('Server6: tài khoản DB đặt lệnh EURUSD -> bị từ chối (chỉ XAUUSD)',
            !!symErr && /XAUUSD/.test(symErr.msg || ''), symErr ? symErr.msg : 'không có lỗi');
          errT = null;
          const pNow = roomT.state.priceXAU;
          roomT.send('placeOrder', {
            symbol: 'XAUUSD', side: 'BUY', lots: 0.05,
            sl: Math.round((pNow - 5) * 100) / 100, tp: Math.round((pNow + 10) * 100) / 100,
          });
          const posInState = await waitFor(() => {
            let f = null;
            roomG.state.positions.forEach((p) => {
              if (String(p.id).startsWith('db') && p.owner === 'Trade User') f = p;
            });
            return f;
          }, 10000, 'vị thế DB hiện trong state dùng chung').catch(() => null);
          check('Server6: DB đặt BUY XAUUSD -> vị thế hiện trong state (khách cũng thấy)',
            !!posInState && posInState.side === 'BUY' && Math.abs(posInState.lots - 0.05) < 1e-9,
            posInState ? `id=${posInState.id}, entry=${posInState.entry}` : 'không thấy vị thế');
          const gotPos = await waitFor(() => (posMsg && posMsg.positions.length === 1 ? posMsg : null),
            8000, 'DB nhận trade:positions').catch(() => null);
          check('Server6: chủ lệnh nhận trade:positions kèm SL/TP đã đặt',
            !!gotPos && gotPos.positions[0].sl > 0 && gotPos.positions[0].tp > 0,
            gotPos ? `sl=${gotPos.positions[0].sl}, tp=${gotPos.positions[0].tp}` : 'không nhận được');
          const tradeId = gotPos ? gotPos.positions[0].id : null;
          errT = null;
          const pNow2 = roomT.state.priceXAU;
          roomT.send('placeOrder', {
            symbol: 'XAUUSD', side: 'BUY', lots: 0.01,
            sl: Math.round((pNow2 + 5) * 100) / 100, // SL nằm TRÊN giá vào của BUY -> sai phía
          });
          const slErr = await waitFor(() => errT, 8000, 'DB nhận lỗi SL sai phía').catch(() => null);
          check('Server6: BUY với SL trên giá vào -> server từ chối kèm lý do',
            !!slErr && /SL phải THẤP hơn/.test(slErr.msg || ''), slErr ? slErr.msg : 'không có lỗi');
          if (tradeId) {
            posMsg = null;
            roomT.send('closePosition', { id: tradeId });
            const closedGone = await waitFor(() => {
              let any = false;
              roomG.state.positions.forEach((p) => { if (p.id === 'db' + tradeId) any = true; });
              return !any ? true : null;
            }, 10000, 'vị thế biến mất khỏi state sau đóng tay').catch(() => null);
            const posEmpty = await waitFor(() => (posMsg && posMsg.positions.length === 0 ? posMsg : null),
              8000, 'trade:positions rỗng sau đóng').catch(() => null);
            check('Server6: đóng tay -> vị thế mất khỏi state + trade:positions rỗng',
              !!closedGone && !!posEmpty);
          }
          // --- Lệnh chờ Limit qua phòng thật (giá spot thật) ---
          let pendMsg = null;
          roomT.onMessage('trade:pending', (m) => { pendMsg = m; });
          const pLim = roomT.state.priceXAU;
          roomT.send('placeLimit', {
            symbol: 'XAUUSD', side: 'BUY', lots: 0.05,
            triggerPrice: Math.round((pLim - 30) * 100) / 100, // sâu dưới giá: không khớp ngay
          });
          const gotPend = await waitFor(() => (pendMsg && pendMsg.pending.length === 1 ? pendMsg : null),
            8000, 'DB nhận trade:pending 1 lệnh').catch(() => null);
          check('Server6: DB đặt Buy Limit dưới giá hiện tại -> nhận trade:pending với đúng giá kích hoạt',
            !!gotPend && Math.abs(gotPend.pending[0].trigger - Math.round((pLim - 30) * 100) / 100) < 0.011,
            gotPend ? `trigger=${gotPend.pending[0].trigger}` : 'không nhận được');
          errT = null;
          roomT.send('placeLimit', {
            symbol: 'XAUUSD', side: 'BUY', lots: 0.05,
            triggerPrice: Math.round((pLim + 30) * 100) / 100, // TRÊN giá hiện tại -> sai phía Buy Limit
          });
          const limErr = await waitFor(() => errT, 8000, 'DB nhận lỗi Limit sai phía').catch(() => null);
          check('Server6: Buy Limit với giá kích hoạt TRÊN giá hiện tại -> server từ chối kèm lý do',
            !!limErr && /THẤP hơn giá hiện tại/.test(limErr.msg || ''), limErr ? limErr.msg : 'không có lỗi');
          errG = null;
          roomG.send('placeLimit', {
            symbol: 'XAUUSD', side: 'BUY', lots: 0.05,
            triggerPrice: Math.round((pLim - 30) * 100) / 100,
          });
          const gLimErr = await waitFor(() => errG, 8000, 'khách nhận tradeError placeLimit').catch(() => null);
          check('Server6: Khách vãng lai đặt lệnh chờ Limit -> server từ chối "Giao dịch đang tạm tắt"',
            !!gLimErr && gLimErr.msg === 'Giao dịch đang tạm tắt', gLimErr ? gLimErr.msg : 'không có lỗi');
          if (gotPend) {
            pendMsg = null;
            roomT.send('cancelLimit', { id: gotPend.pending[0].id });
            const pendEmpty = await waitFor(() => (pendMsg && pendMsg.pending.length === 0 ? pendMsg : null),
              8000, 'trade:pending rỗng sau hủy').catch(() => null);
            check('Server6: chủ lệnh hủy lệnh chờ -> trade:pending rỗng', !!pendEmpty);
          }
        }
        await roomT.leave();
        await roomG.leave();

        // --- Endpoint admin: danh sách + xóa/reset tài khoản DB ---
        const noTok = await fetch(`${BASE6}/admin/db-accounts`);
        check('Admin: GET /admin/db-accounts không token -> 401', noTok.status === 401, `status=${noTok.status}`);
        const memberTok = await fetch(`${BASE6}/admin/db-accounts`, {
          headers: { 'X-Auth-Token': lgT.body.token },
        });
        check('Admin: GET /admin/db-accounts bằng token member -> 403', memberTok.status === 403, `status=${memberTok.status}`);
        const ADMIN_PW6 = process.env.HALL_ADMIN_PASSWORD;
        if (ADMIN_PW6) {
          const lgA = await login6('admin', ADMIN_PW6);
          const admH = { 'X-Auth-Token': lgA.body.token };
          const listR = await fetch(`${BASE6}/admin/db-accounts`, { headers: admH });
          const list = await listR.json().catch(() => []);
          const rowT = Array.isArray(list) ? list.find((a) => a.login_username === 'trade_user') : null;
          check('Admin: GET danh sách thấy trade_user, KHÔNG có password_hash',
            listR.status === 200 && !!rowT && !('password_hash' in rowT) && String(rowT.tg_id) === '111222333',
            `status=${listR.status}, found=${!!rowT}`);
          const delMember = await fetch(`${BASE6}/admin/db-accounts/${rowT ? rowT.id : 0}`, {
            method: 'DELETE', headers: { 'X-Auth-Token': lgT.body.token },
          });
          check('Admin: DELETE bằng token member -> 403', delMember.status === 403, `status=${delMember.status}`);
          const delR = await fetch(`${BASE6}/admin/db-accounts/${rowT ? rowT.id : 0}`, {
            method: 'DELETE', headers: admH,
          });
          check('Admin: DELETE bằng token admin -> 200', delR.status === 200, `status=${delR.status}`);
          const lgDead = await login6('trade_user', 'trade123');
          check('Admin: sau khi xóa, đăng nhập cũ chết (401)', lgDead.status === 401, `status=${lgDead.status}`);
          const lgTwo = await login6('trade_two', 'trade456');
          check('Admin: tài khoản DB khác (trade_two) vẫn nguyên vẹn sau khi xóa',
            lgTwo.status === 200, `status=${lgTwo.status}`);
          const sentBefore6 = tgCalls6.filter((c) => c.method === 'sendMessage').length;
          await sendUpd6('/start', 111222333, 'trade_user');
          const sentAfter6 = tgCalls6.filter((c) => c.method === 'sendMessage').pop();
          check('Admin: tg_id vừa bị xóa nhắn /start -> được ĐĂNG KÝ LẠI từ đầu (hỏi tên)',
            !!sentAfter6 && /TÊN ĐĂNG NHẬP/.test(sentAfter6.body.text || '')
            && tgCalls6.filter((c) => c.method === 'sendMessage').length > sentBefore6,
            sentAfter6 ? String(sentAfter6.body.text).slice(0, 50) : 'không có tin');
        } else {
          check('Admin: (bỏ qua ca xóa bằng admin — thiếu env HALL_ADMIN_PASSWORD)', true);
        }
      } finally {
        server6.kill('SIGTERM');
        tgMock6.close();
      }
    }

    // --- Server 7: RÀ SOÁT TRỢ CẤP cho tài khoản DB qua đường production
    // (bot -> login -> join -> welfare:get) + tin hệ thống nhắc 15p trong
    // phòng thật (CHAT_REMINDER_MS rút xuống 1200ms cho test) ---
    {
      const PORT7 = 2585, TGPORT7 = 2586;
      const BASE7 = `http://localhost:${PORT7}`;
      const tgCalls7 = [];
      const tgMock7 = http.createServer((rq, rs) => {
        let buf = '';
        rq.on('data', (c) => { buf += c; });
        rq.on('end', () => {
          let body = {};
          try { body = JSON.parse(buf || '{}'); } catch { /* bỏ qua */ }
          const m = /\/bot[^/]+\/(\w+)/.exec(rq.url || '');
          tgCalls7.push({ method: m ? m[1] : '?', body });
          rs.writeHead(200, { 'Content-Type': 'application/json' });
          rs.end(JSON.stringify({ ok: true, result: true }));
        });
      });
      await new Promise((r) => tgMock7.listen(TGPORT7, r));
      const server7 = spawn('node', [path.join(__dirname, '..', 'server', 'index.js')], {
        env: {
          ...process.env, PORT: String(PORT7),
          TELEGRAM_BOT_TOKEN: 'TESTTOKEN777', TELEGRAM_API_BASE: `http://localhost:${TGPORT7}`,
          HALL_TEST_TG: '1', PUBLIC_BASE_URL: BASE7, CHAT_REMINDER_MS: '1200',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      server7.stderr.on('data', (d) => process.stderr.write('[server7-err] ' + d));
      try {
        await (async () => {
          const start = Date.now();
          for (;;) {
            try { const r = await fetch(`${BASE7}/health`); if (r.ok) return; } catch {}
            if (Date.now() - start > 15000) throw new Error('Server7 không lên sau 15s');
            await sleep(300);
          }
        })();
        const { REMINDER_TEXT: RT7 } = require('../server/chatStore');
        const wh7 = tgCalls7.find((c) => c.method === 'setWebhook');
        const secret7 = wh7 && wh7.body.secret_token;
        let seq7 = 300;
        const sendUpd7 = async (text, tgId, tgUser) => {
          await fetch(`${BASE7}/telegram/webhook`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-telegram-bot-api-secret-token': secret7 },
            body: JSON.stringify({
              update_id: Math.floor(Math.random() * 1e9),
              message: {
                message_id: ++seq7, from: { id: tgId, username: tgUser },
                chat: { id: tgId, type: 'private' }, text,
              },
            }),
          });
        };
        await sendUpd7('/start', 333444555, 'welf_user');
        await sendUpd7('welf_user', 333444555, 'welf_user');
        await sendUpd7('welfpass1', 333444555, 'welf_user');
        await sendUpd7('welfpass1', 333444555, 'welf_user');
        const login7 = async (username, password) => {
          const r = await fetch(`${BASE7}/login`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password }),
          });
          return { status: r.status, body: await r.json().catch(() => ({})) };
        };
        const lgW = await login7('welf_user', 'welfpass1');
        const snW = await fetch(`${BASE7}/set-display-name`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Auth-Token': lgW.body.token },
          body: JSON.stringify({ name: 'Welf User' }),
        });
        check('Server7: tài khoản DB đăng ký + đặt tên xong', snW.status === 200, `status=${snW.status}`);
        const lgH = await login7('test1', 'test1');
        const clientW = new Client(`ws://localhost:${PORT7}`);
        const roomW = await clientW.joinOrCreate('hall', { token: lgW.body.token });
        const clientH = new Client(`ws://localhost:${PORT7}`);
        const roomH = await clientH.joinOrCreate('hall', { token: lgH.body.token });
        // Tin hệ thống: phòng có người -> sau ~1 chu kỳ phải nhận được qua
        // broadcast 'chat' với kind=system và đúng nguyên văn Diego chốt.
        const sysMsgs = [];
        roomH.onMessage('chat', (m) => { if (m && m.kind === 'system') sysMsgs.push(m); });
        const gotSys = await waitFor(() => sysMsgs[0], 12000, 'nhận tin hệ thống nhắc').catch(() => null);
        check('Server7: tin hệ thống tự phát khi phòng có người, kind=system, đúng nguyên văn',
          !!gotSys && gotSys.text === RT7, gotSys ? gotSys.text.slice(0, 40) : 'không nhận được');
        // Panel trợ cấp của tài khoản DB (đứng trước sofa đông như ca cũ)
        let welfData = null;
        roomW.onMessage('welfare:data', (m) => { welfData = m; });
        roomW.send('move', { x: 16.6, y: 0, z: 9.8, rotY: 0, anim: 'idle', sitId: '' });
        await sleep(500);
        roomW.send('welfare:get', {});
        const gotWelf = await waitFor(() => welfData, 8000, 'DB nhận welfare:data').catch(() => null);
        check('Trợ cấp DB (production): panel hiện số dư $500, PnL 0, hôm nay chưa trợ cấp',
          !!gotWelf && gotWelf.me.balance === 500 && gotWelf.me.pnl === 0 && gotWelf.me.rescuedToday === false,
          gotWelf ? `balance=${gotWelf.me.balance}, pnl=${gotWelf.me.pnl}` : 'không nhận được');
        check('Trợ cấp DB (production): bảng toàn sảnh GỘP đúng tài khoản DB (từ DB) + tài khoản cứng (RAM)',
          !!gotWelf && (gotWelf.board || []).some((r) => r.name === 'Welf User')
            && (gotWelf.board || []).some((r) => r.name === 'Khách vãng lai 1'),
          gotWelf ? `board=${(gotWelf.board || []).map((r) => r.name).join('|')}` : '');
        check('Trợ cấp DB (production): nhật ký gộp có sự kiện init của CẢ hai phía',
          !!gotWelf && (gotWelf.log || []).some((e) => e.type === 'init' && e.name === 'Welf User')
            && (gotWelf.log || []).some((e) => e.type === 'init' && e.name === 'Khách vãng lai 1'),
          gotWelf ? (gotWelf.log || []).map((e) => `${e.type}:${e.name}`).join('|') : '');
        const pnlW = await waitFor(() => {
          let p = null;
          roomH.state.players.forEach((pl) => { if (pl.name === 'Welf User') p = pl; });
          return p && typeof p.pnl === 'number' ? p : null;
        }, 8000, 'H thấy nhãn PnL của người chơi DB').catch(() => null);
        check('Trợ cấp DB (production): nhãn PnL trên đầu người chơi DB khớp panel (= 0)',
          !!pnlW && pnlW.pnl === 0 && !!gotWelf && gotWelf.me.pnl === pnlW.pnl,
          pnlW ? `label=${pnlW.pnl}` : 'không thấy player');
        // Người join sau: tin hệ thống đã phát nằm trong lịch sử bền
        const lgL = await login7('test2', 'test2');
        const clientL = new Client(`ws://localhost:${PORT7}`);
        const roomL = await clientL.joinOrCreate('hall', { token: lgL.body.token });
        let histL = null;
        roomL.onMessage('chatHistory', (m) => { histL = m; });
        const gotHistL = await waitFor(() => histL, 8000, 'L nhận chatHistory server7').catch(() => null);
        check('Server7: tin hệ thống đã lưu bền — người join sau thấy trong lịch sử',
          !!gotHistL && (gotHistL.messages || []).some((m) => m.kind === 'system' && m.text === RT7),
          gotHistL ? `số tin=${(gotHistL.messages || []).length}` : 'không nhận được');
        await roomL.leave();
        await roomW.leave();
        await roomH.leave();
      } finally {
        server7.kill('SIGTERM');
        tgMock7.close();
      }
    }

    // --- Server 8: BẢNG THÔNG BÁO qua đường production (bot -> login ->
    // join -> dâng hương -> notice:get): nội quy đúng hằng số; tài khoản
    // cứng khấn KHÔNG log; mở bảng chọn không khấn KHÔNG log; tài khoản
    // DB khấn 3 lần cùng ngày -> đúng 1 điểm danh, streak 1 ---
    {
      const PORT8 = 2587, TGPORT8 = 2588;
      const BASE8 = `http://localhost:${PORT8}`;
      const tgCalls8 = [];
      const tgMock8 = http.createServer((rq, rs) => {
        let buf = '';
        rq.on('data', (c) => { buf += c; });
        rq.on('end', () => {
          let body = {};
          try { body = JSON.parse(buf || '{}'); } catch { /* bỏ qua */ }
          const m = /\/bot[^/]+\/(\w+)/.exec(rq.url || '');
          tgCalls8.push({ method: m ? m[1] : '?', body });
          rs.writeHead(200, { 'Content-Type': 'application/json' });
          rs.end(JSON.stringify({ ok: true, result: true }));
        });
      });
      await new Promise((r) => tgMock8.listen(TGPORT8, r));
      const server8 = spawn('node', [path.join(__dirname, '..', 'server', 'index.js')], {
        env: {
          ...process.env, PORT: String(PORT8),
          TELEGRAM_BOT_TOKEN: 'TESTTOKEN888', TELEGRAM_API_BASE: `http://localhost:${TGPORT8}`,
          HALL_TEST_TG: '1', PUBLIC_BASE_URL: BASE8, INCENSE_COOLDOWN_MS: '300',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      server8.stderr.on('data', (d) => process.stderr.write('[server8-err] ' + d));
      try {
        await (async () => {
          const start = Date.now();
          for (;;) {
            try { const r = await fetch(`${BASE8}/health`); if (r.ok) return; } catch {}
            if (Date.now() - start > 15000) throw new Error('Server8 không lên sau 15s');
            await sleep(300);
          }
        })();
        const { REMINDER_TEXT: RT8 } = require('../server/chatStore');
        const wh8 = tgCalls8.find((c) => c.method === 'setWebhook');
        const secret8 = wh8 && wh8.body.secret_token;
        let seq8 = 400;
        const sendUpd8 = async (text, tgId, tgUser) => {
          await fetch(`${BASE8}/telegram/webhook`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-telegram-bot-api-secret-token': secret8 },
            body: JSON.stringify({
              update_id: Math.floor(Math.random() * 1e9),
              message: {
                message_id: ++seq8, from: { id: tgId, username: tgUser },
                chat: { id: tgId, type: 'private' }, text,
              },
            }),
          });
        };
        await sendUpd8('/start', 888999000, 'note_user');
        await sendUpd8('note_user', 888999000, 'note_user');
        await sendUpd8('notepass1', 888999000, 'note_user');
        await sendUpd8('notepass1', 888999000, 'note_user');
        const login8 = async (username, password) => {
          const r = await fetch(`${BASE8}/login`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password }),
          });
          return { status: r.status, body: await r.json().catch(() => ({})) };
        };
        const lgN = await login8('note_user', 'notepass1');
        const snN = await fetch(`${BASE8}/set-display-name`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Auth-Token': lgN.body.token },
          body: JSON.stringify({ name: 'Note User' }),
        });
        check('Server8: tài khoản DB đăng ký qua bot + đặt tên xong', snN.status === 200, `status=${snN.status}`);
        const lgH8 = await login8('test1', 'test1');
        const clientN = new Client(`ws://localhost:${PORT8}`);
        const roomN = await clientN.joinOrCreate('hall', { token: lgN.body.token });
        const clientH8 = new Client(`ws://localhost:${PORT8}`);
        const roomH8 = await clientH8.joinOrCreate('hall', { token: lgH8.body.token });
        let noticeN = null, noticeH = null;
        roomN.onMessage('notice:data', (m) => { noticeN = m; });
        roomH8.onMessage('notice:data', (m) => { noticeH = m; });
        const evNames = [];
        roomH8.onMessage('incense:event', (m) => { evNames.push(m.displayName); });
        // 1) Tài khoản CỨNG (test1) dâng hương bình thường nhưng KHÔNG log
        roomH8.send('move', { x: 0, y: 0, z: 15.2, rotY: 0, anim: 'idle', sitId: '' });
        await sleep(500);
        roomH8.send('incense:offer', {});
        const evLegacy = await waitFor(() => evNames.find((n) => n === 'Khách vãng lai 1'), 8000, 'event khấn của test1').catch(() => null);
        check('Server8: tài khoản cứng dâng hương -> vẫn có incense:event', !!evLegacy);
        roomH8.send('move', { x: -14.6, y: 0, z: 15.5, rotY: 0, anim: 'idle', sitId: '' });
        await sleep(500);
        roomH8.send('notice:get', {});
        const gotNoticeH = await waitFor(() => noticeH, 8000, 'test1 nhận notice:data').catch(() => null);
        check('Bảng thông báo: nội quy trả về đúng hằng số REMINDER_TEXT từng ký tự',
          !!gotNoticeH && gotNoticeH.rules === RT8);
        check('Bảng thông báo: tài khoản cứng vừa khấn -> bảng hôm nay VẪN TRỐNG (không log), me=null',
          !!gotNoticeH && (gotNoticeH.today || []).length === 0 && gotNoticeH.me === null,
          gotNoticeH ? `today=${(gotNoticeH.today || []).length}` : 'không nhận được');
        // 2) Tài khoản DB mở bảng chọn lời khấn nhưng KHÔNG khấn -> không log
        roomN.send('move', { x: 0, y: 0, z: 15.2, rotY: 0, anim: 'idle', sitId: '' });
        await sleep(500);
        let panelData8 = null;
        roomN.onMessage('incense:panelData', (m) => { panelData8 = m; });
        roomN.send('incense:panel', {});
        const gotPanel8 = await waitFor(() => panelData8, 8000, 'DB nhận incense:panelData').catch(() => null);
        check('Server8: DB mở được bảng chọn lời khấn', !!gotPanel8 && !gotPanel8.error);
        roomN.send('move', { x: -14.6, y: 0, z: 15.5, rotY: 0, anim: 'idle', sitId: '' });
        await sleep(500);
        roomN.send('notice:get', {});
        const gotNoticeN1 = await waitFor(() => noticeN, 8000, 'DB nhận notice:data lần 1').catch(() => null);
        check('Bảng thông báo: mở bảng chọn mà không khấn -> KHÔNG điểm danh (today trống, me chưa điểm danh)',
          !!gotNoticeN1 && (gotNoticeN1.today || []).length === 0
            && !!gotNoticeN1.me && gotNoticeN1.me.checkedToday === false && gotNoticeN1.me.streak === 0,
          gotNoticeN1 ? `today=${(gotNoticeN1.today || []).length}` : 'không nhận được');
        // 3) DB khấn THẬT 3 lần cùng ngày -> đúng 1 điểm danh, streak 1
        roomN.send('move', { x: 0, y: 0, z: 15.2, rotY: 0, anim: 'idle', sitId: '' });
        await sleep(500);
        for (let i = 0; i < 3; i++) {
          roomN.send('incense:offer', {});
          await waitFor(() => evNames.filter((n) => n === 'Note User').length >= i + 1 ? true : null,
            8000, `event khấn lần ${i + 1} của Note User`).catch(() => null);
          await sleep(450); // cooldown test 300ms
        }
        noticeN = null;
        roomN.send('move', { x: -14.6, y: 0, z: 15.5, rotY: 0, anim: 'idle', sitId: '' });
        await sleep(500);
        roomN.send('notice:get', {});
        const gotNoticeN2 = await waitFor(() => noticeN, 8000, 'DB nhận notice:data lần 2').catch(() => null);
        const myRow = gotNoticeN2 && (gotNoticeN2.today || []).find((r) => r.name === 'Note User');
        check('Bảng thông báo: DB khấn 3 lần cùng ngày -> bảng hôm nay đúng 1 dòng của họ, streak 1, đánh dấu mine',
          !!gotNoticeN2 && (gotNoticeN2.today || []).length === 1 && !!myRow
            && myRow.streak === 1 && myRow.mine === true && typeof myRow.firstTs === 'number',
          gotNoticeN2 ? `today=${JSON.stringify(gotNoticeN2.today)}` : 'không nhận được');
        check('Bảng thông báo: dòng cá nhân (me) khớp — streak 1, đã điểm danh hôm nay; bảng streak có họ',
          !!gotNoticeN2 && !!gotNoticeN2.me && gotNoticeN2.me.streak === 1 && gotNoticeN2.me.checkedToday === true
            && (gotNoticeN2.streaks || []).some((r) => r.name === 'Note User' && r.streak === 1),
          gotNoticeN2 ? `me=${JSON.stringify(gotNoticeN2.me)}` : 'không nhận được');
        // 4) Đứng xa bảng -> server không trả dữ liệu
        noticeN = null;
        roomN.send('move', { x: 0, y: 0, z: 0, rotY: 0, anim: 'idle', sitId: '' });
        await sleep(500);
        roomN.send('notice:get', {});
        await sleep(1200);
        check('Bảng thông báo: đứng xa bảng -> không nhận notice:data', noticeN === null);
        await roomN.leave();
        await roomH8.leave();
      } finally {
        server8.kill('SIGTERM');
        tgMock8.close();
      }
    }

    // --- 21) Hiệu năng + săn leak: perfStats/endpoint, TTL phiên, prune
    // luồng bot, Feed.stop, dispose avatar phía client (khẳng định tĩnh
    // trên source đã ship như các ca client trước) + SOAK 50 chu kỳ trên
    // server9: store trở về nền + RSS tiến trình con không phình.
    {
      const perf = require('../server/perfStats');
      perf.startMonitor();
      const fakeRoom = {
        clients: [{}, {}, {}],
        state: { players: new Map([['a', {}], ['b', {}]]) },
        perfStores: () => ({ chatCooldowns: 2, openPositions: 1 }),
      };
      perf.registerRoom(fakeRoom);
      const snapP = perf.roomsSnapshot();
      check('Perf: roomsSnapshot cộng đúng phòng/client/người chơi/store',
        snapP.rooms >= 1 && snapP.clients >= 3 && snapP.players >= 2
          && snapP.stores.chatCooldowns >= 2 && snapP.stores.openPositions >= 1,
        JSON.stringify(snapP));
      perf.unregisterRoom(fakeRoom);
      check('Perf: unregisterRoom gỡ phòng khỏi sổ đo',
        perf.roomsSnapshot().rooms === snapP.rooms - 1);
      const lagP = perf.eventLoopLag();
      check('Perf: eventLoopLag trả số hợp lệ (last >= 0, max >= last)',
        typeof lagP.lastMs === 'number' && lagP.lastMs >= 0 && lagP.maxMs >= lagP.lastMs);
    }
    {
      const accMod = require('../server/accounts');
      const sA = accMod.login('test1', 'test1');
      check('Perf: login tạo phiên có createdAt', !!sA && typeof accMod._sessions.get(sA.token).createdAt === 'number');
      const recA = accMod._sessions.get(sA.token);
      recA.createdAt = Date.now() - accMod.SESSION_TTL_MS - 1000;
      check('Perf: phiên quá hạn 30 ngày -> auth null và bị xóa khỏi Map',
        accMod.auth(sA.token) === null && !accMod._sessions.has(sA.token));
      const sB = accMod.login('test2', 'test2');
      check('Perf: phiên mới auth bình thường; sessionCount khớp Map',
        !!accMod.auth(sB.token) && accMod.sessionCount() === accMod._sessions.size);
    }
    {
      const { createDb: mkDbP } = require('../server/db');
      const { createDbAccounts: mkAccP } = require('../server/dbAccounts');
      const { createTelegramBot: mkBotP } = require('../server/telegramBot');
      const dbP = mkDbP({ forceMemory: true });
      await dbP.init();
      const botP = mkBotP({
        db: dbP, dbAccounts: mkAccP(dbP), token: 'PERFTOKEN',
        apiBase: 'http://127.0.0.1:1', publicBaseUrl: 'http://localhost',
      });
      botP._flows.set(111, { kind: 'register', step: 'username', updatedAt: Date.now() - botP._FLOW_TTL_MS - 1000 });
      botP._flows.set(222, { kind: 'register', step: 'username', updatedAt: Date.now() });
      botP._pruneFlows();
      check('Perf: pruneFlows dọn luồng hết hạn, giữ luồng còn hạn',
        !botP._flows.has(111) && botP._flows.has(222));
    }
    {
      const { Feed: FeedCls } = require('../server/feed');
      const fFeed = new FeedCls();
      fFeed._timer = setInterval(() => {}, 60000);
      fFeed.stop();
      check('Perf: Feed.stop() clear interval poll (rò timer khi phòng hủy)', fFeed._timer === null);
    }
    {
      const fsP = require('fs');
      const srcMain = fsP.readFileSync(path.join(__dirname, '..', 'client', 'main.js'), 'utf8');
      const srcHtml = fsP.readFileSync(path.join(__dirname, '..', 'client', 'index.html'), 'utf8');
      check('Perf client: disposeObject3D được gọi ở đường rời phòng (syncRemotes)',
        srcMain.includes('function disposeObject3D') && srcMain.includes('disposeObject3D(r.av.group)'));
      check('Perf client: geometry avatar dùng chung qua sharedGeo (>= 8 điểm dùng)',
        (srcMain.match(/sharedGeo\('/g) || []).length >= 8,
        `số điểm=${(srcMain.match(/sharedGeo\('/g) || []).length}`);
      check('Perf client: chart màn hình lớn throttle 1s (uiTickCount % 2)',
        srcMain.includes('uiTickCount % 2'));
      check('Perf client: pixel ratio kẹp min(dpr, 2)',
        /setPixelRatio\(Math\.min\(window\.devicePixelRatio, 2\)\)/.test(srcMain));
      check('Perf client: lớp phủ đo có mặt (?perf=1 hoặc admin) + thẻ #perf-overlay',
        srcMain.includes("get('perf') === '1'") && srcMain.includes('perfActive')
          && srcHtml.includes('id="perf-overlay"'));
    }
    // --- Soak server9: 50 chu kỳ join -> chat -> dâng hương -> trade -> leave ---
    {
      const PORT9 = 2589, TGPORT9 = 2590;
      const BASE9 = `http://localhost:${PORT9}`;
      const tgCalls9 = [];
      const tgMock9 = http.createServer((rq, rs) => {
        let buf = '';
        rq.on('data', (c) => { buf += c; });
        rq.on('end', () => {
          let body = {};
          try { body = JSON.parse(buf || '{}'); } catch { /* bỏ qua */ }
          const m = /\/bot[^/]+\/(\w+)/.exec(rq.url || '');
          tgCalls9.push({ method: m ? m[1] : '?', body });
          rs.writeHead(200, { 'Content-Type': 'application/json' });
          rs.end(JSON.stringify({ ok: true, result: true }));
        });
      });
      await new Promise((r) => tgMock9.listen(TGPORT9, r));
      const server9 = spawn('node', [path.join(__dirname, '..', 'server', 'index.js')], {
        env: {
          ...process.env, PORT: String(PORT9),
          TELEGRAM_BOT_TOKEN: 'TESTTOKEN999', TELEGRAM_API_BASE: `http://localhost:${TGPORT9}`,
          HALL_TEST_TG: '1', PUBLIC_BASE_URL: BASE9,
          CHAT_COOLDOWN_MS: '0', INCENSE_COOLDOWN_MS: '0',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      server9.stderr.on('data', (d) => process.stderr.write('[server9-err] ' + d));
      try {
        await (async () => {
          const start = Date.now();
          for (;;) {
            try { const r = await fetch(`${BASE9}/health`); if (r.ok) return; } catch {}
            if (Date.now() - start > 15000) throw new Error('Server9 không lên sau 15s');
            await sleep(300);
          }
        })();
        // /admin/perf: chưa đăng nhập -> 401; member -> 403.
        const perfNoTok = await fetch(`${BASE9}/admin/perf`);
        check('Perf: GET /admin/perf không token -> 401', perfNoTok.status === 401, `status=${perfNoTok.status}`);
        const lgGuest = await (await fetch(`${BASE9}/login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: 'test1', password: 'test1' }),
        })).json();
        const perfMember = await fetch(`${BASE9}/admin/perf`, { headers: { 'X-Auth-Token': lgGuest.token } });
        check('Perf: GET /admin/perf bằng token member -> 403', perfMember.status === 403, `status=${perfMember.status}`);
        // Đăng ký tài khoản DB qua bot mock (mẫu server8).
        const wh9 = tgCalls9.find((c) => c.method === 'setWebhook');
        const secret9 = wh9 && wh9.body.secret_token;
        let seq9 = 900;
        const sendUpd9 = async (text, tgId, tgUser) => {
          await fetch(`${BASE9}/telegram/webhook`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-telegram-bot-api-secret-token': secret9 },
            body: JSON.stringify({
              update_id: Math.floor(Math.random() * 1e9),
              message: {
                message_id: ++seq9, from: { id: tgId, username: tgUser },
                chat: { id: tgId, type: 'private' }, text,
              },
            }),
          });
        };
        await sendUpd9('/start', 999111000, 'soak_user');
        await sendUpd9('soak_user', 999111000, 'soak_user');
        await sendUpd9('soakpass1', 999111000, 'soak_user');
        await sendUpd9('soakpass1', 999111000, 'soak_user');
        const login9 = async () => {
          const r = await fetch(`${BASE9}/login`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: 'soak_user', password: 'soakpass1' }),
          });
          return r.json();
        };
        const lg9 = await login9();
        const sn9 = await fetch(`${BASE9}/set-display-name`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Auth-Token': lg9.token },
          body: JSON.stringify({ name: 'Soak User' }),
        });
        check('Soak: đăng ký DB + đặt tên xong', sn9.status === 200, `status=${sn9.status}`);

        const fsS = require('fs');
        const rssKb = (pid) => {
          try {
            const m = /VmRSS:\s+(\d+)\s+kB/.exec(fsS.readFileSync(`/proc/${pid}/status`, 'utf8'));
            return m ? +m[1] : null;
          } catch { return null; }
        };
        let filledCount = 0;
        const cycle9 = async (i) => {
          const lg = await login9();
          const client = new Client(`ws://localhost:${PORT9}`);
          const room = await client.joinOrCreate('hall', { token: lg.token });
          let positions = null;
          room.onMessage('trade:positions', (m) => { positions = m.positions; });
          room.send('chat', { text: 'soak tin ' + i });
          room.send('move', { x: 0, y: 0, z: 15.2, rotY: 0, anim: 'idle', sitId: '' });
          await sleep(250);
          room.send('incense:offer', {});
          await sleep(120);
          room.send('placeOrder', { side: 'BUY', symbol: 'XAUUSD', lots: 0.01 });
          await sleep(600);
          if (positions && positions.length) {
            filledCount++;
            room.send('closePosition', { id: positions[0].id });
            await sleep(250);
          }
          await room.leave();
          await sleep(120);
        };
        for (let i = 0; i < 5; i++) await cycle9(i); // làm nóng (nạp feed/engine)
        await sleep(2000);
        const rss0 = rssKb(server9.pid);
        for (let i = 5; i < 50; i++) await cycle9(i);
        await sleep(2500);
        const rss1 = rssKb(server9.pid);
        check('Soak: 50 chu kỳ xong, server9 còn sống + /health OK',
          server9.exitCode === null && (await (await fetch(`${BASE9}/health`)).json()).ok === true);
        if (rss0 !== null && rss1 !== null) {
          const deltaMB = (rss1 - rss0) / 1024;
          check('Soak: RSS tiến trình server không phình bất thường sau 45 chu kỳ (ngưỡng 60MB)',
            deltaMB < 60, `RSS ${Math.round(rss0 / 1024)}MB -> ${Math.round(rss1 / 1024)}MB (Δ ${deltaMB.toFixed(1)}MB, lệnh khớp ${filledCount} chu kỳ)`);
        } else {
          check('Soak: RSS không đọc được /proc (bỏ qua khẳng định bộ nhớ)', true, 'không có /proc');
        }
        // Probe: phòng trở về nền — chỉ còn probe, lịch sử chat bị trần 200.
        const lgP = await login9();
        const clientP = new Client(`ws://localhost:${PORT9}`);
        const roomP = await clientP.joinOrCreate('hall', { token: lgP.token });
        let histP = null;
        roomP.onMessage('chatHistory', (m) => { histP = m; });
        const playersN = await waitFor(() => roomP.state && roomP.state.players ? roomP.state.players.size : null, 8000, 'probe nhận state').catch(() => null);
        check('Soak: sau 50 chu kỳ, phòng trở về nền (chỉ còn probe online)', playersN === 1, `players=${playersN}`);
        const gotHistP = await waitFor(() => histP, 8000, 'probe nhận chatHistory').catch(() => null);
        check('Soak: lịch sử chat bị trần 200 tin dù đã gửi 50+ tin soak',
          !!gotHistP && gotHistP.messages.length <= 200 && gotHistP.messages.length >= 40,
          gotHistP ? `len=${gotHistP.messages.length}` : 'không nhận được');
        await roomP.leave();
      } finally {
        server9.kill('SIGTERM');
        tgMock9.close();
      }
    }

    // --- 24) Paper trading cho ADMIN: dòng bóng + sổ bền (unit) ---
    {
      const { createDb: mkDbA } = require('../server/db');
      const { createPaperLedger: mkLedgerA } = require('../server/paperLedger');
      const { createDbAccounts: mkAccA } = require('../server/dbAccounts');
      const adminPaper = require('../server/adminPaper');
      const adb = mkDbA({ forceMemory: true });
      await adb.init();
      const a1 = await adminPaper.ensureAdminAccount(adb);
      check('AdminPaper unit: dựng được dòng bóng admin (login_username=admin, id nguyên)',
        !!a1 && a1.login_username === 'admin' && Number.isInteger(a1.id), a1 ? `id=${a1.id}` : 'null');
      const a2 = await adminPaper.ensureAdminAccount(adb);
      check('AdminPaper unit: gọi lại -> CÙNG dòng (idempotent, không tạo trùng)',
        !!a2 && a2.id === a1.id);
      check('AdminPaper unit: dòng bóng có tên hiển thị để bảng PnL JOIN được',
        typeof a1.display_name === 'string' && a1.display_name.length > 0, `name=${a1.display_name}`);
      const ledA1 = mkLedgerA(adb);
      const acctA = await ledA1.ensure(a1.id);
      check('AdminPaper unit: sổ admin khởi tạo 500, PnL 0',
        acctA.balance === 500 && ledA1.pnlOf(acctA) === 0);
      await ledA1.applyTrade(a1.id, -120);
      // Instance ledger MỚI trên cùng db = mô phỏng server restart đọc lại.
      const ledA2 = mkLedgerA(adb);
      const rereadA = await ledA2.get(a1.id);
      check('AdminPaper unit: sổ sống qua "restart" (instance mới đọc lại số dư 380)',
        !!rereadA && rereadA.balance === 380, rereadA ? `balance=${rereadA.balance}` : 'mất sổ');
      const boardA = await ledA2.board();
      check('AdminPaper unit: bảng PnL toàn sảnh có dòng admin (PnL -120, kèm tên)',
        boardA.some((r) => r.name === a1.display_name && r.balance === 380 && r.pnl === -120),
        JSON.stringify(boardA));
      const vShadow = await mkAccA(adb).verifyLogin('admin', 'bat-ky-mat-khau-nao');
      check('AdminPaper unit: verifyLogin qua dòng bóng luôn null (mật khẩu dòng bóng không dùng được)',
        vShadow === null);
    }

    // --- 24b) Production server10: admin trade được, khách bị từ chối ---
    {
      const ADMIN_PW10 = process.env.HALL_ADMIN_PASSWORD;
      if (!ADMIN_PW10) {
        console.log('SKIP  Server10 admin trade (thiếu env HALL_ADMIN_PASSWORD)');
      } else {
        const PORT10 = 2591;
        const BASE10 = `http://localhost:${PORT10}`;
        const server10 = spawn('node', [path.join(__dirname, '..', 'server', 'index.js')], {
          env: { ...process.env, PORT: String(PORT10) },
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        server10.stderr.on('data', (d) => process.stderr.write('[server10-err] ' + d));
        try {
          await (async () => {
            const start = Date.now();
            for (;;) {
              try { const r = await fetch(`${BASE10}/health`); if (r.ok) return; } catch {}
              if (Date.now() - start > 15000) throw new Error('Server10 không lên sau 15s');
              await sleep(300);
            }
          })();
          const login10 = async (username, password) => {
            const r = await fetch(`${BASE10}/login`, {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ username, password }),
            });
            return { status: r.status, body: await r.json().catch(() => ({})) };
          };
          const lgAdmin10 = await login10('admin', ADMIN_PW10);
          check('Server10: /login admin -> 200 + canTrade=true',
            lgAdmin10.status === 200 && lgAdmin10.body.canTrade === true,
            `status=${lgAdmin10.status}, canTrade=${lgAdmin10.body.canTrade}`);
          const lgGuest10 = await login10('test5', 'test5');
          check('Server10: /login khách vãng lai -> canTrade=false',
            lgGuest10.status === 200 && lgGuest10.body.canTrade === false);
          const roomAd = await new Client(`ws://localhost:${PORT10}`)
            .joinOrCreate('hall', { token: lgAdmin10.body.token });
          const roomG5 = await new Client(`ws://localhost:${PORT10}`)
            .joinOrCreate('hall', { token: lgGuest10.body.token });
          let acctAd = null, posAd = null, errAd = null, errG5 = null, posG5 = null;
          roomAd.onMessage('trade:account', (m) => { acctAd = m; });
          roomAd.onMessage('trade:positions', (m) => { posAd = m; });
          roomAd.onMessage('tradeError', (m) => { errAd = m; });
          roomG5.onMessage('tradeError', (m) => { errG5 = m; });
          roomG5.onMessage('trade:positions', (m) => { posG5 = m; });
          const gotAcctAd = await waitFor(() => acctAd, 10000, 'admin nhận trade:account').catch(() => null);
          check('Server10: admin vào sảnh -> nhận sổ paper bền (balance 500)',
            !!gotAcctAd && gotAcctAd.balance === 500 && gotAcctAd.pnl === 0,
            gotAcctAd ? `balance=${gotAcctAd.balance}` : 'không nhận được');
          // Nhãn PnL trên đầu admin: player state của admin có pnl=0 và
          // tên 'nomikk' — khách nhìn thấy trong state dùng chung.
          const px10 = await waitFor(() => (roomAd.state.priceXAU > 0 ? roomAd.state.priceXAU : null),
            60000, 'giá XAUUSD thật nạp lên (server10)').catch(() => null);
          check('Server10: giá XAUUSD (feed) đã có để trade', !!px10, `price=${px10}`);
          if (px10) {
            roomG5.send('placeOrder', { symbol: 'XAUUSD', side: 'BUY', lots: 0.01 });
            const gErr10 = await waitFor(() => errG5, 8000, 'khách nhận tradeError (server10)').catch(() => null);
            check('Server10: khách vãng lai đặt lệnh -> server từ chối "Giao dịch đang tạm tắt"',
              !!gErr10 && gErr10.msg === 'Giao dịch đang tạm tắt', gErr10 ? gErr10.msg : 'không có lỗi');
            await sleep(500);
            check('Server10: khách bị từ chối -> không nhận vị thế nào',
              !posG5 || posG5.positions.length === 0);
            roomAd.send('placeOrder', { symbol: 'XAUUSD', side: 'BUY', lots: 0.01 });
            const gotPosAd = await waitFor(() => (posAd && posAd.positions.length === 1 ? posAd : null),
              10000, 'admin có 1 vị thế').catch(() => null);
            check('Server10: ADMIN đặt lệnh market ĐƯỢC qua cổng quyền (1 vị thế)',
              !!gotPosAd && !errAd, errAd ? errAd.msg : '');
            const inState10 = await waitFor(() => {
              let f = null;
              roomG5.state.positions.forEach((p) => {
                if (String(p.id).startsWith('db') && p.owner === 'nomikk') f = p;
              });
              return f;
            }, 10000, 'vị thế admin hiện trong state dùng chung').catch(() => null);
            check('Server10: vị thế admin hiện trong state chung với owner=nomikk (khách cũng thấy)',
              !!inState10, inState10 ? `id=${inState10.id}` : 'không thấy');
            if (gotPosAd) {
              const tid10 = gotPosAd.positions[0].id;
              posAd = null;
              roomAd.send('closePosition', { id: tid10 });
              const posEmptyAd = await waitFor(() => (posAd && posAd.positions.length === 0 ? posAd : null),
                10000, 'admin đóng hết vị thế').catch(() => null);
              check('Server10: admin đóng vị thế của mình được', !!posEmptyAd);
            }
          }
          await roomAd.leave();
          await roomG5.leave();
        } finally {
          server10.kill('SIGTERM');
        }
      }
    }

    // --- 25) Form đăng nhập: tắt tự viết hoa + hạ chữ thường khi submit ---
    {
      const fsL = require('fs');
      const htmlL = fsL.readFileSync(path.join(__dirname, '..', 'client', 'index.html'), 'utf8');
      const mainL = fsL.readFileSync(path.join(__dirname, '..', 'client', 'main.js'), 'utf8');
      const userTag = (htmlL.match(/<input id="login-user"[^>]*>/) || [''])[0];
      const passTag = (htmlL.match(/<input id="login-pass"[^>]*>/) || [''])[0];
      check('Login: ô username có autocapitalize="none" + autocorrect="off" + spellcheck="false" + autocomplete="username"',
        userTag.includes('autocapitalize="none"') && userTag.includes('autocorrect="off"')
          && userTag.includes('spellcheck="false"') && userTag.includes('autocomplete="username"'),
        userTag);
      check('Login: ô password có autocapitalize="none" + autocorrect="off" + spellcheck="false" + autocomplete="current-password"',
        passTag.includes('autocapitalize="none"') && passTag.includes('autocorrect="off"')
          && passTag.includes('spellcheck="false"') && passTag.includes('autocomplete="current-password"'),
        passTag);
      check('Login: submit trim + hạ chữ thường username ở client trước khi gửi',
        mainL.includes("document.getElementById('login-user').value.trim().toLowerCase()"));
      const nameTag = (htmlL.match(/<input id="name-input"[^>]*>/) || [''])[0];
      check('Login: ô TÊN HIỂN THỊ không bị gắn autocapitalize (viết hoa là đúng cho tên người)',
        !!nameTag && !nameTag.includes('autocapitalize'), nameTag);
    }

    // --- 26) Ghi nhớ đăng nhập: GET /me (production) + luồng client ---
    {
      const meOk = await fetch(`http://localhost:${PORT}/me`, {
        headers: { 'X-Auth-Token': loginA.body.token },
      });
      const meBody = await meOk.json().catch(() => ({}));
      check('Remember: GET /me bằng token hợp lệ -> 200 + đúng tài khoản/role/canTrade',
        meOk.status === 200 && meBody.username === 'test1' && meBody.role === 'member'
          && meBody.canTrade === false && meBody.needsName === false,
        `status=${meOk.status}, body=${JSON.stringify(meBody)}`);
      const meBad = await fetch(`http://localhost:${PORT}/me`, {
        headers: { 'X-Auth-Token': 'token-khong-ton-tai-123456' },
      });
      check('Remember: GET /me bằng token sai -> 401 (client sẽ xóa bản lưu)',
        meBad.status === 401, `status=${meBad.status}`);
      const meNone = await fetch(`http://localhost:${PORT}/me`);
      check('Remember: GET /me không token -> 401', meNone.status === 401, `status=${meNone.status}`);
      const ADMIN_PW26 = process.env.HALL_ADMIN_PASSWORD;
      if (ADMIN_PW26) {
        const lgMeAdmin = await login('admin', ADMIN_PW26);
        const meAdmin = await fetch(`http://localhost:${PORT}/me`, {
          headers: { 'X-Auth-Token': lgMeAdmin.body.token },
        });
        const meAdminBody = await meAdmin.json().catch(() => ({}));
        check('Remember: GET /me của admin -> role=admin + canTrade=true',
          meAdmin.status === 200 && meAdminBody.role === 'admin' && meAdminBody.canTrade === true,
          JSON.stringify(meAdminBody));
      } else {
        console.log('SKIP  Remember: /me admin (thiếu env HALL_ADMIN_PASSWORD)');
      }
      // Luồng client (tĩnh): ô chọn mặc định bật, lưu token có điều kiện
      // theo ô chọn, khôi phục qua /me lúc boot, đăng xuất xóa bản lưu,
      // và TUYỆT ĐỐI không có dòng nào lưu mật khẩu vào localStorage.
      const fsR = require('fs');
      const htmlR = fsR.readFileSync(path.join(__dirname, '..', 'client', 'index.html'), 'utf8');
      const mainR = fsR.readFileSync(path.join(__dirname, '..', 'client', 'main.js'), 'utf8');
      const cbTag = (htmlR.match(/<input type="checkbox" id="login-remember"[^>]*>/) || [''])[0];
      check('Remember client: ô "Ghi nhớ đăng nhập" có mặt và mặc định BẬT (checked)',
        !!cbTag && cbTag.includes('checked'), cbTag);
      check('Remember client: rememberToken chỉ lưu token khi ô chọn đang bật',
        mainR.includes("if (token && cb && cb.checked) localStorage.setItem(REMEMBER_KEY, token);"));
      check('Remember client: boot khôi phục qua GET /me bằng token đã lưu + gọi bootAuth()',
        mainR.includes("fetch('/me', { headers: { 'X-Auth-Token': saved } })")
          && mainR.includes('bootAuth();'));
      const logoutSrc = (mainR.match(/logoutBtn\.addEventListener\('click', \(\) => \{[\s\S]*?\}\);/) || [''])[0];
      check('Remember client: nút Đăng xuất xóa bản ghi nhớ (forgetToken trong handler)',
        logoutSrc.includes('forgetToken();'), logoutSrc.slice(0, 80));
      check('Remember client: KHÔNG lưu mật khẩu vào localStorage ở bất kỳ đâu',
        !/localStorage\.setItem\([^)]*pass/i.test(mainR));
      check('Remember client: luật cũ "mỗi lần mở trang đăng nhập lại" đã gỡ khỏi boot',
        !mainR.includes('Không lưu phiên: mỗi lần mở trang đều phải đăng nhập lại'));
    }

    // --- 27) Bộ lọc tên nhẹ: unit nameFilter + tích hợp dbAccounts ---
    {
      const nf = require('../server/nameFilter');
      check('NameFilter: "Admin123" -> reserved (hạ chữ thường trước khi so)',
        nf.checkName('Admin123').reason === 'reserved');
      check('NameFilter: biến thể ngăn cách/dấu "Àd.mín" -> reserved',
        nf.checkName('Àd.mín').reason === 'reserved');
      check('NameFilter: giả chủ sảnh "nomikk_fake" -> reserved',
        nf.checkName('nomikk_fake').reason === 'reserved');
      check('NameFilter: "Quan Tri Vien" (bỏ dấu -> quantri) -> reserved',
        nf.checkName('Quan Tri Vien').reason === 'reserved');
      check('NameFilter: giả NPC — tên "Mây" -> reserved; "Maya" -> ok (từ ngắn so token)',
        nf.checkName('Mây').reason === 'reserved' && nf.checkName('Maya').ok === true);
      check('NameFilter: "mod" -> reserved; "modz_pro" -> ok (từ ngắn so token)',
        nf.checkName('mod').reason === 'reserved' && nf.checkName('modz_pro').ok === true);
      check('NameFilter: tục có dấu "Địt Mẹ" -> profanity; không dấu "ditme123" -> profanity',
        nf.checkName('Địt Mẹ').reason === 'profanity' && nf.checkName('ditme123').reason === 'profanity');
      check('NameFilter: tên hợp lệ "tiendzpro" + "anh_tuan_99" -> ok',
        nf.checkName('tiendzpro').ok === true && nf.checkName('anh_tuan_99').ok === true);
      const { createDb: mkDbF } = require('../server/db');
      const { createDbAccounts: mkAccF } = require('../server/dbAccounts');
      const fdb = mkDbF({ forceMemory: true });
      await fdb.init();
      const fa = mkAccF(fdb);
      const cA = await fa.checkChosenUsername('admin123');
      check('NameFilter bot: username "admin123" (đúng định dạng) -> reason=reserved + gợi ý sạch bộ lọc',
        !cA.ok && cA.reason === 'reserved' && !!cA.suggestion && nf.checkName(cA.suggestion).ok,
        JSON.stringify(cA));
      const cB = await fa.checkChosenUsername('ditme_xyz');
      check('NameFilter bot: username tục -> reason=profanity + gợi ý sạch bộ lọc',
        !cB.ok && cB.reason === 'profanity' && !!cB.suggestion && nf.checkName(cB.suggestion).ok,
        JSON.stringify(cB));
      const cC = await fa.checkChosenUsername('tiendzpro');
      check('NameFilter bot: username hợp lệ "tiendzpro" -> ok', cC.ok === true && cC.username === 'tiendzpro');
      const regF = await fa.registerWithCredentials(666001, 'filter_user', 'filter_user', 'matkhau123');
      let codeF1 = '';
      try { await fa.setDisplayName(regF.account.id, 'Nomikk'); } catch (e) { codeF1 = e.code; }
      check('NameFilter web: đặt tên hiển thị giả chủ sảnh "Nomikk" -> BAD_NAME', codeF1 === 'BAD_NAME', codeF1);
      let codeF2 = '';
      try { await fa.setDisplayName(regF.account.id, 'Địt Mẹ'); } catch (e) { codeF2 = e.code; }
      check('NameFilter web: đặt tên hiển thị tục (có dấu) -> BAD_NAME', codeF2 === 'BAD_NAME', codeF2);
      const namedF = await fa.setDisplayName(regF.account.id, 'Tiến Dz Pro');
      check('NameFilter web: tên hiển thị hợp lệ "Tiến Dz Pro" -> đặt được',
        namedF.display_name === 'Tiến Dz Pro');
      // Không quét ngược: dữ liệu cũ ghi thẳng qua adapter (như tài khoản
      // tồn tại từ trước bộ lọc) -> tài khoản vẫn đăng nhập bình thường.
      const regOld = await fa.registerWithCredentials(666002, 'old_timer', 'old_timer', 'matkhau123');
      await fdb.setDisplayName(regOld.account.id, 'Admin Xưa', 'admin xưa');
      const vOldF = await fa.verifyLogin('old_timer', 'matkhau123');
      check('NameFilter: tài khoản ĐÃ TỒN TẠI không bị quét ngược (vẫn đăng nhập được)',
        !!vOldF && vOldF.displayName === 'Admin Xưa');
    }

    // --- 28) WASD theo event.code: mô phỏng sự kiện phím bị bộ gõ biến dạng ---
    {
      const KeyMap = require('../server/keyMap');
      const body = { tagName: 'BODY' };
      check('KeyMap: key bị Telex biến dạng (key="ư", code="KeyW") -> vẫn ra "w"',
        KeyMap.keyFromEvent({ key: 'ư', code: 'KeyW', target: body }) === 'w');
      check('KeyMap: code KeyA/KeyS/KeyD/KeyE/Space -> a/s/d/e/space bất kể key bị biến dạng',
        KeyMap.keyFromEvent({ key: 'a', code: 'KeyA', target: body }) === 'a'
          && KeyMap.keyFromEvent({ key: 'ớ', code: 'KeyS', target: body }) === 's'
          && KeyMap.keyFromEvent({ key: 'd', code: 'KeyD', target: body }) === 'd'
          && KeyMap.keyFromEvent({ key: 'e', code: 'KeyE', target: body }) === 'e'
          && KeyMap.keyFromEvent({ key: ' ', code: 'Space', target: body }) === ' ');
      check('KeyMap: mũi tên + Enter theo code',
        KeyMap.keyFromEvent({ key: 'ArrowUp', code: 'ArrowUp', target: body }) === 'arrowup'
          && KeyMap.keyFromEvent({ key: 'Enter', code: 'Enter', target: body }) === 'enter');
      check('KeyMap: focus ở INPUT/TEXTAREA/SELECT -> null (gõ chữ bình thường, game không nhận)',
        KeyMap.keyFromEvent({ key: 'w', code: 'KeyW', target: { tagName: 'INPUT' } }) === null
          && KeyMap.keyFromEvent({ key: 'w', code: 'KeyW', target: { tagName: 'TEXTAREA' } }) === null
          && KeyMap.keyFromEvent({ key: 'w', code: 'KeyW', target: { tagName: 'SELECT' } }) === null);
      // Mô phỏng đúng vòng lặp chính: nạp phím qua keyFromEvent vào
      // state.keys rồi tính vector di chuyển như main.js (w -> iz -= 1).
      const keys = new Set();
      for (const ev of [
        { key: 'ư', code: 'KeyW', target: body },
        { key: 'd', code: 'KeyD', target: body },
      ]) {
        const k = KeyMap.keyFromEvent(ev);
        if (k !== null) keys.add(k);
      }
      let ix = 0, iz = 0;
      if (keys.has('w') || keys.has('arrowup')) iz -= 1;
      if (keys.has('s') || keys.has('arrowdown')) iz += 1;
      if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
      if (keys.has('d') || keys.has('arrowright')) ix += 1;
      check('KeyMap: mô phỏng vòng lặp — W bị biến dạng + D -> vector tiến + phải (iz=-1, ix=1)',
        iz === -1 && ix === 1, `ix=${ix}, iz=${iz}`);
      const keysInInput = new Set();
      const kIn = KeyMap.keyFromEvent({ key: 'w', code: 'KeyW', target: { tagName: 'INPUT' } });
      if (kIn !== null) keysInInput.add(kIn);
      check('KeyMap: mô phỏng vòng lặp — đang focus ô chat thì tập phím di chuyển rỗng',
        keysInInput.size === 0);
      const fsK = require('fs');
      const mainK = fsK.readFileSync(path.join(__dirname, '..', 'client', 'main.js'), 'utf8');
      const htmlK = fsK.readFileSync(path.join(__dirname, '..', 'client', 'index.html'), 'utf8');
      check('KeyMap client: cả 3 handler phím (game/kệ sách/trang sách) đều qua KeyMap.keyFromEvent',
        (mainK.match(/KeyMap\.keyFromEvent\(e\)/g) || []).length >= 3,
        `số điểm=${(mainK.match(/KeyMap\.keyFromEvent\(e\)/g) || []).length}`);
      check('KeyMap client: handler game không còn đọc e.key.toLowerCase() trực tiếp',
        !mainK.includes('const k = e.key.toLowerCase();'));
      check('KeyMap client: index.html nạp keyMap.js trước main.js',
        htmlK.includes('src="./keyMap.js"') && htmlK.indexOf('src="./keyMap.js"') < htmlK.indexOf('src="./main.js"'));
      check('keyMap.js hai bản server/client giống hệt nhau',
        fsK.readFileSync(path.join(__dirname, '..', 'server', 'keyMap.js'), 'utf8')
          === fsK.readFileSync(path.join(__dirname, '..', 'client', 'keyMap.js'), 'utf8'));
    }

    // --- 29) Admin Panel lớp 1: unit store/validate ---
    {
      const { createDb: mkDbS } = require('../server/db');
      const hs = require('../server/hallSettings');
      check('HallSettings: DEFAULTS đúng diện mạo hiện tại (1.38/#ffffff/#8a3049/#ffffff/banner rỗng)',
        hs.DEFAULTS.brightness === 1.38 && hs.DEFAULTS.floor === '#ffffff'
          && hs.DEFAULTS.carpet === '#8a3049' && hs.DEFAULTS.wall === '#ffffff'
          && hs.DEFAULTS.banner === '');
      check('HallSettings: validate kẹp độ sáng vào [0.5, 2.0] + hạ chữ thường hex',
        hs.validate({ brightness: 99 }).brightness === 2
          && hs.validate({ brightness: 0.01 }).brightness === 0.5
          && hs.validate({ floor: '#FFAA00' }).floor === '#ffaa00');
      check('HallSettings: validate từ chối màu sai định dạng / độ sáng không phải số / banner không phải chuỗi',
        hs.validate({ floor: 'red' }) === null && hs.validate({ carpet: '#12345' }) === null
          && hs.validate({ brightness: 'abc' }) === null && hs.validate({ banner: 5 }) === null
          && hs.validate(null) === null);
      check('HallSettings: banner cắt ở 42 ký tự + bỏ ký tự điều khiển',
        hs.validate({ banner: 'x'.repeat(60) }).banner.length === 42
          && hs.validate({ banner: 'a\u0007b' }).banner === 'ab');
      const sdb = mkDbS({ forceMemory: true });
      await sdb.init();
      const store1 = hs.createHallSettings(sdb);
      const d0 = await store1.load();
      check('HallSettings: store mới -> mặc định (chưa ai lưu gì)',
        d0.brightness === 1.38 && d0.carpet === '#8a3049' && d0.banner === '');
      const savedS = await store1.save({
        brightness: 1.6, floor: '#dddddd', carpet: '#224466', wall: '#eeeeee', banner: 'CHAO MUNG',
      });
      check('HallSettings: save hợp lệ -> trả bộ đã validate',
        !!savedS && savedS.brightness === 1.6 && savedS.banner === 'CHAO MUNG');
      const badSave = await store1.save({ wall: 'khong-phai-hex' });
      check('HallSettings: save giá trị sai -> null và cache giữ nguyên bản tốt',
        badSave === null && store1.get().wall === '#eeeeee');
      const store2 = hs.createHallSettings(sdb); // instance mới trên cùng db = restart
      const loadedS = await store2.load();
      check('HallSettings: instance mới load lại đúng bản đã lưu (bền qua store)',
        loadedS.brightness === 1.6 && loadedS.carpet === '#224466' && loadedS.banner === 'CHAO MUNG',
        JSON.stringify(loadedS));
      const rstS = await store2.reset();
      check('HallSettings: reset -> về đúng DEFAULTS',
        !!rstS && rstS.brightness === 1.38 && rstS.carpet === '#8a3049' && rstS.banner === '');
    }

    // --- 29b) Production server11: quyền admin + broadcast ---
    {
      const PORT11 = 2592;
      const BASE11 = `http://localhost:${PORT11}`;
      const server11 = spawn('node', [path.join(__dirname, '..', 'server', 'index.js')], {
        env: { ...process.env, PORT: String(PORT11) },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      server11.stderr.on('data', (d) => process.stderr.write('[server11-err] ' + d));
      try {
        await (async () => {
          const start = Date.now();
          for (;;) {
            try { const r = await fetch(`${BASE11}/health`); if (r.ok) return; } catch {}
            if (Date.now() - start > 15000) throw new Error('Server11 không lên sau 15s');
            await sleep(300);
          }
        })();
        const login11 = async (username, password) => {
          const r = await fetch(`${BASE11}/login`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password }),
          });
          return { status: r.status, body: await r.json().catch(() => ({})) };
        };
        const lgM11 = await login11('test1', 'test1');
        const roomM11 = await new Client(`ws://localhost:${PORT11}`)
          .joinOrCreate('hall', { token: lgM11.body.token });
        const setsM = [];
        let errM = null;
        roomM11.onMessage('hallSettings', (m) => { setsM.push(m); });
        roomM11.onMessage('admin:settingsError', (m) => { errM = m; });
        const gotDef = await waitFor(() => setsM.find((s) => s && s.brightness === 1.38) || null,
          10000, 'member nhận hallSettings mặc định').catch(() => null);
        check('Server11: người chơi vào sảnh -> nhận cài đặt mặc định (brightness 1.38, carpet #8a3049)',
          !!gotDef && gotDef.carpet === '#8a3049' && gotDef.banner === '',
          gotDef ? JSON.stringify(gotDef) : 'không nhận được');
        // Member cố lưu -> server từ chối, KHÔNG broadcast bản mới.
        const nBefore = setsM.length;
        roomM11.send('admin:settings', { brightness: 1.9, floor: '#000000', carpet: '#000000', wall: '#000000', banner: 'HACK' });
        const gotErrM = await waitFor(() => errM, 8000, 'member nhận settingsError').catch(() => null);
        await sleep(700);
        check('Server11: MEMBER gửi admin:settings -> bị từ chối ở server (settingsError)',
          !!gotErrM && /Chỉ admin/.test(gotErrM.msg || ''), gotErrM ? gotErrM.msg : 'không có lỗi');
        check('Server11: member bị từ chối -> không có broadcast cài đặt mới nào',
          setsM.slice(nBefore).every((s) => !s || s.brightness !== 1.9),
          `tổng hallSettings nhận=${setsM.length}`);
        const ADMIN_PW11 = process.env.HALL_ADMIN_PASSWORD;
        if (!ADMIN_PW11) {
          console.log('SKIP  Server11 admin lưu cài đặt (thiếu env HALL_ADMIN_PASSWORD)');
        } else {
          const lgA11 = await login11('admin', ADMIN_PW11);
          const roomA11 = await new Client(`ws://localhost:${PORT11}`)
            .joinOrCreate('hall', { token: lgA11.body.token });
          let errA = null;
          roomA11.onMessage('admin:settingsError', (m) => { errA = m; });
          const nM = setsM.length;
          roomA11.send('admin:settings', {
            brightness: 1.55, floor: '#cccccc', carpet: '#112233', wall: '#f0f0f0', banner: 'SAN MOI',
          });
          const gotNew = await waitFor(() => setsM.slice(nM).find((s) => s && s.brightness === 1.55) || null,
            10000, 'member nhận broadcast cài đặt mới').catch(() => null);
          check('Server11: ADMIN lưu -> broadcast cho cả phòng (member nhận brightness 1.55, carpet #112233, banner "SAN MOI")',
            !!gotNew && gotNew.carpet === '#112233' && gotNew.banner === 'SAN MOI',
            gotNew ? JSON.stringify(gotNew) : 'không nhận được');
          // Giá trị sai -> settingsError cho admin, không broadcast.
          const nM2 = setsM.length;
          errA = null;
          roomA11.send('admin:settings', { floor: 'khong-phai-hex' });
          const gotErrA = await waitFor(() => errA, 8000, 'admin nhận settingsError giá trị sai').catch(() => null);
          await sleep(700);
          check('Server11: admin lưu màu sai định dạng -> settingsError, không broadcast',
            !!gotErrA && setsM.slice(nM2).every((s) => !s || s.floor !== 'khong-phai-hex'));
          // Khôi phục mặc định -> broadcast bản DEFAULTS.
          const nM3 = setsM.length;
          roomA11.send('admin:settingsReset', {});
          const gotReset = await waitFor(() => setsM.slice(nM3).find((s) => s && s.brightness === 1.38 && s.carpet === '#8a3049') || null,
            10000, 'member nhận broadcast khôi phục mặc định').catch(() => null);
          check('Server11: admin khôi phục mặc định -> broadcast bộ DEFAULTS',
            !!gotReset && gotReset.banner === '', gotReset ? JSON.stringify(gotReset) : 'không nhận được');
          await roomA11.leave();
        }
        await roomM11.leave();
      } finally {
        server11.kill('SIGTERM');
      }
    }

    // --- 29c) Client tĩnh: panel admin + áp dụng cài đặt ---
    {
      const fsA = require('fs');
      const htmlA = fsA.readFileSync(path.join(__dirname, '..', 'client', 'index.html'), 'utf8');
      const mainA = fsA.readFileSync(path.join(__dirname, '..', 'client', 'main.js'), 'utf8');
      check('AdminPanel client: overlay + nút mở + đủ 5 điều khiển (sáng/sàn/thảm/tường/banner)',
        htmlA.includes('id="admin-overlay"') && htmlA.includes('id="admin-open-btn"')
          && htmlA.includes('id="adm-bright"') && htmlA.includes('id="adm-floor"')
          && htmlA.includes('id="adm-carpet"') && htmlA.includes('id="adm-wall"')
          && htmlA.includes('id="adm-banner"'));
      check('AdminPanel client: áp dụng vào đúng núm sẵn có (exposure + màu vật liệu + vẽ lại banner)',
        mainA.includes('renderer.toneMappingExposure = s.brightness')
          && mainA.includes('floorMat.color.set(s.floor)')
          && mainA.includes('carpetMat.color.set(s.carpet)')
          && mainA.includes('wallMat.color.set(s.wall)')
          && mainA.includes('drawBanner(bannerCanvasEl.getContext'));
      check('AdminPanel client: nút mở chỉ hiện với admin + mở panel qua luật một-overlay',
        mainA.includes("adminOpenBtn.style.display = myRole === 'admin' ? 'inline-flex' : 'none'")
          && mainA.includes("openLayer('admin')")
          && mainA.includes("if (except !== 'admin' && adminOpen) closeAdminPanel();"));
      check('AdminPanel client: nhận hallSettings từ server (join + broadcast) và gửi lưu qua room',
        mainA.includes("room.onMessage('hallSettings'")
          && mainA.includes("room.send('admin:settings', adminDraft)")
          && mainA.includes("room.send('admin:settingsReset', {})"));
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
