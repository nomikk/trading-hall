// Phòng "hall": tối đa 20 client. Đồng bộ người chơi, NPC, giá, lệnh paper dùng chung.
// Paper trading tính phía server. Quy ước PnL:
// - XAUUSD: 0.01 lot = 1 oz -> 1 lot = 100 oz -> PnL = (giá - entry) * hướng * lots * 100
//   (giá chạy $1 ở 0.01 lot = $1, đúng quy ước của Diego).
// - EURUSD: 1 lot = 100.000 đơn vị. BTCUSD: 1 lot = 1 BTC.
// "Pro mode" ở milestone M1 chỉ là toggle không mật khẩu (placeholder, thay bằng auth ở phase sau).

const { Room, ServerError } = require('colyseus');
const { Schema, MapSchema, ArraySchema, defineTypes } = require('@colyseus/schema');
const { Feed } = require('./feed');
const { createNpcs } = require('./npcSim');
const { HALL, MAY, INCENSE, WELFARE, NOTICE } = require('./layout');
const { createMay } = require('./npcMay');
const npcBridge = require('./npcBridge');
const accounts = require('./accounts');
const adminPaper = require('./adminPaper');
const welfare = require('./welfare');
const { db } = require('./db');
const paperLedger = require('./paperLedger');
const { createTradeEngine } = require('./tradeEngine');
const chatStore = require('./chatStore');
const hallSettings = require('./hallSettings');
const perfStats = require('./perfStats');
const incenseBoard = require('./incenseBoard');
const { PRAYER_COMMON, rollRare } = require('./prayerMath');

class Player extends Schema {}
defineTypes(Player, {
  name: 'string', role: 'string', x: 'float64', y: 'float64', z: 'float64',
  rotY: 'float64', anim: 'string', sitId: 'string',
  // PnL CÁ NHÂN của tài khoản (sổ trợ cấp xã hội — welfare.js): client vẽ
  // cạnh tên người chơi trên nhãn nổi, xanh lá khi lãi / đỏ khi lỗ.
  pnl: 'float64',
});

class NpcState extends Schema {}
defineTypes(NpcState, {
  name: 'string', x: 'float64', y: 'float64', z: 'float64',
  rotY: 'float64', state: 'string', tool: 'string',
});

class TradePos extends Schema {}
defineTypes(TradePos, {
  id: 'string', owner: 'string', symbol: 'string', side: 'string',
  lots: 'float64', entry: 'float64', pnl: 'float64',
});

class HallState extends Schema {}
defineTypes(HallState, {
  players: { map: Player },
  npcs: [NpcState],
  positions: [TradePos],
  priceXAU: 'float64', priceEUR: 'float64', priceBTC: 'float64',
  balance: 'float64', equity: 'float64',
  tradingEnabled: 'boolean',
});

const START_BALANCE = 10000;
// Khu dâng hương: cooldown 15s/người phía server chống spam (env
// INCENSE_COOLDOWN_MS ghi đè được — test dùng giá trị nhỏ).
const INCENSE_COOLDOWN_RAW = parseInt(process.env.INCENSE_COOLDOWN_MS || '15000', 10);
const INCENSE_COOLDOWN_MS = Number.isFinite(INCENSE_COOLDOWN_RAW) ? INCENSE_COOLDOWN_RAW : 15000;
// Quyền giao dịch paper (Diego đổi 08/12/2026, mở thêm cho admin
// 09/12/2026): KHÔNG còn cờ toàn cục — tài khoản DB (đăng ký qua Telegram)
// và tài khoản ADMIN được trade, Khách vãng lai bị từ chối mọi thao tác
// lệnh ở server. Mỗi phiên giữ paperId trong sessionAcc: tài khoản DB ->
// accountId; admin -> id dòng "bóng" trong bảng accounts (adminPaper.js,
// vì sổ paper khóa ngoại về accounts(id)); còn lại -> không có paperId.
// Biến env TRADING_ENABLED cũ chỉ còn phản chiếu vào state.tradingEnabled
// để tương thích client/test cũ, KHÔNG quyết định quyền nữa.
const TRADING_ENABLED = process.env.TRADING_ENABLED === '1';
const TRADE_OFF_MSG = 'Giao dịch đang tạm tắt';
// Cooldown MỀM chat sảnh (Diego chốt 08/12/2026): mỗi tài khoản tối đa
// 1 tin / 2 giây, kiểm ở server theo username ổn định. Env ghi đè cho test.
const CHAT_COOLDOWN_RAW = parseInt(process.env.CHAT_COOLDOWN_MS || '2000', 10);
const CHAT_COOLDOWN_MS = Number.isFinite(CHAT_COOLDOWN_RAW) && CHAT_COOLDOWN_RAW >= 0 ? CHAT_COOLDOWN_RAW : 2000;
const SYMBOLS = ['XAUUSD', 'EURUSD', 'BTCUSD'];

// Kho KẾT QUẢ ROLL Ô HIẾM ĐANG CHỜ (pending roll) — Diego chốt
// 09/12/2026. Mỗi username có tối đa 1 kết quả roll chờ trong RAM của
// phòng: mở bảng lần đầu (chưa có chờ) mới roll một lần theo PnL lúc đó;
// các lần mở sau trả NGUYÊN kết quả đó (đóng bảng không khấn cũng giữ
// nguyên — mở/đóng liên tục để câu ô hiếm là vô ích). Chỉ khi nghi lễ
// thật sự bắt đầu (offer đạt) kết quả chờ mới bị TIÊU THỤ (consume),
// lần mở bảng sau mới roll mới. Restart server -> kho RAM trống, roll
// làm mới (chấp nhận được, Diego đã duyệt cơ chế này).
function createPendingRolls() {
  const map = new Map(); // username -> { rareText }
  return {
    // Có chờ -> trả chờ; chưa có -> roll bằng rollFn() rồi lưu làm chờ.
    obtain(username, rollFn) {
      const cur = map.get(username);
      if (cur) return cur;
      const entry = { rareText: rollFn() };
      map.set(username, entry);
      return entry;
    },
    peek(username) { return map.get(username) || null; },
    consume(username) { map.delete(username); },
    get size() { return map.size; },
  };
}

function pnlOf(pos, price) {
  if (!price) return 0;
  const dir = pos.side === 'BUY' ? 1 : -1;
  const move = (price - pos.entry) * dir;
  if (pos.symbol === 'XAUUSD') return move * pos.lots * 100;
  if (pos.symbol === 'EURUSD') return move * pos.lots * 100000;
  return move * pos.lots; // BTCUSD: 1 lot = 1 BTC
}

class HallRoom extends Room {
  onCreate() {
    this.maxClients = 20;
    this.setState(new HallState());
    this.state.players = new MapSchema();
    this.state.npcs = new ArraySchema();
    this.state.positions = new ArraySchema();
    this.state.balance = START_BALANCE;
    this.state.equity = START_BALANCE;
    this.state.tradingEnabled = TRADING_ENABLED;

    this.proSet = new Set();
    this.posSeq = 0;
    // Chống trùng tài khoản: 1 username chỉ được online 1 phiên trong phòng.
    // Trạng thái online giữ ở accounts.js (nguồn chung cho cả /accounts-status);
    // ở đây chỉ giữ chỗ tạm sau onAuth + tra sessionId -> username khi leave.
    this.pendingUsers = new Map(); // username -> mốc thời gian (đã qua onAuth, chưa kịp join)
    this.sessionUser = new Map(); // sessionId -> username
    this.sessionAcc = new Map(); // sessionId -> bản ghi auth (kèm isDb/accountId)
    this.accountSessions = new Map(); // accountId (DB) -> sessionId đang online
    // Chat: lịch sử BỀN 200 tin gần nhất qua chatStore (DB; không có
    // DATABASE_URL thì adapter in-memory giữ trong RAM của tiến trình).
    // Cooldown mềm: mốc gửi tin gần nhất theo username.
    this.chatLastAt = new Map();
    // Tin hệ thống nhắc nhẹ mỗi 15 phút khi phòng có người (chatStore).
    this.chatReminder = chatStore.createReminder({
      hasAudience: () => this.clients.length > 0,
      emit: async () => {
        try {
          const msg = await chatStore.postSystem();
          if (msg) this.broadcast('chat', msg);
        } catch (e) {
          console.error('[chat] ghi tin hệ thống lỗi:', e.message);
        }
      },
    });
    // Dâng hương: mốc dâng gần nhất theo username (cooldown phía server).
    this.incenseLast = new Map();
    // Kết quả roll ô hiếm ĐANG CHỜ theo username (createPendingRolls):
    // SERVER roll một lần rồi giữ nguyên cho tới khi bị tiêu thụ lúc
    // khấn thật; client chỉ được chọn đúng câu hiếm trong kết quả chờ
    // của chính mình (chống giả mạo câu hiếm).
    this.incensePanels = createPendingRolls();

    // NPC Mây (quầy cafe): module hội thoại riêng giữ trạng thái phiên 1-1,
    // khóa/bận, trí nhớ khách. Room chỉ chuyển tiếp message + tick 1s.
    this.may = createMay({
      send: (sessionId, type, payload) => {
        const c = this.clients.find((cl) => cl.sessionId === sessionId);
        if (c) { try { c.send(type, payload); } catch { /* client đã rời */ } }
      },
      broadcast: (type, payload) => this.broadcast(type, payload),
      // Dữ kiện sống cho Mây trả lời câu hỏi sự thật về sảnh: số NGƯỜI CHƠI
      // đang online + tên hiển thị (không tính NPC).
      live: () => {
        const names = [];
        this.state.players.forEach((p) => names.push(p.name));
        return { count: names.length, names };
      },
    });

    this.feed = new Feed();
    this.feed.init();

    // Cài đặt toàn cục cho Admin Panel lớp 1 (hallSettings.js): bắt đầu
    // bằng cache hiện tại của store rồi nạp bản đã lưu trong DB; ai vào
    // sảnh cũng nhận 'hallSettings' lúc join, admin lưu -> broadcast cho
    // MỌI client đang online áp dụng ngay không cần tải lại.
    this.hallSettings = hallSettings.get();
    hallSettings.load()
      .then((s) => {
        this.hallSettings = s;
        if (this.clients.length) this.broadcast('hallSettings', s);
      })
      .catch(() => { /* giữ mặc định */ });

    // Dòng "bóng" của admin trong bảng accounts (adminPaper.js): dựng
    // sẵn để phiên admin có paperId mà dùng sổ paper bền như tài khoản
    // DB. Lỗi DB ở đây KHÔNG được làm sập phòng — admin chỉ mất quyền
    // trade (paperId vẫn null), phần còn lại của sảnh chạy bình thường.
    this.adminPaperId = null;
    this.adminPaperReady = adminPaper.ensureAdminAccount(db)
      .then((row) => { this.adminPaperId = row ? row.id : null; return this.adminPaperId; })
      .catch((e) => {
        console.error('[paper] dựng tài khoản bóng admin lỗi:', e.message);
        return null;
      });

    // Engine paper trade cho tài khoản DB: giá lấy từ feed của phòng; vị
    // thế đang mở nạp lại từ DB (restore) để canh SL/TP tiếp sau khi server
    // khởi động lại. onClosed đồng bộ state + báo về client của chủ lệnh.
    this.tradeEngine = createTradeEngine({
      db,
      paper: paperLedger,
      priceOf: (symbol) => this.feed.price[symbol] || 0,
      onClosed: (result) => this.onEngineClosed(result),
      onFilled: (trade) => this.onEngineFilled(trade),
    });
    this.tradeEngine.restore().then(async (trades) => {
      for (const t of trades) {
        const acc = await db.getAccountById(t.account_id).catch(() => null);
        this.addStatePos(t, acc ? (acc.display_name || acc.login_username) : 'Telegram');
      }
      // Ai đang online thì nhận lại trạng thái paper của mình.
      for (const sessionId of this.accountSessions.values()) {
        const c = this.clients.find((cl) => cl.sessionId === sessionId);
        if (c) this.sendPaperState(c).catch(() => {});
      }
    }).catch((e) => console.error('[trade] restore vị thế lỗi:', e.message));

    const { npcs } = createNpcs();
    this.npcSims = npcs;
    for (const n of npcs) {
      const s = new NpcState();
      s.name = n.name; s.x = n.x; s.y = 0; s.z = n.z; s.rotY = 0; s.state = 'rest'; s.tool = 'none';
      this.state.npcs.push(s);
    }

    // Đăng ký may-api vào cầu nối để endpoint admin /npc/* (index.js) tới
    // được inbox của Mây trong chế độ não Muse.
    npcBridge.register(this.may);
    // Đăng ký phòng vào sổ đo hiệu năng cho /admin/perf (gỡ ở onDispose).
    perfStats.registerRoom(this);

    // NPC tick 10Hz
    let last = Date.now();
    this._npcTimer = setInterval(() => {
      const now = Date.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      this.npcSims.forEach((n, i) => {
        n.step(dt);
        const s = this.state.npcs[i];
        s.x = n.x; s.y = n.y; s.z = n.z; s.rotY = n.rotY;
        s.state = n.animState === 'sit' ? 'rest' : n.state;
        s.tool = n.tool;
      });
    }, 100);

    // Tick 1Hz: giá -> state, PnL trôi, equity; broadcast nến mỗi 5s
    this._tickCount = 0;
    this._tickTimer = setInterval(() => {
      this.state.priceXAU = this.feed.price.XAUUSD || 0;
      this.state.priceEUR = this.feed.price.EURUSD || 0;
      this.state.priceBTC = this.feed.price.BTCUSD || 0;
      let floating = 0;
      for (const pos of this.state.positions) {
        pos.pnl = pnlOf(pos, this.feed.price[pos.symbol]);
        floating += pos.pnl;
      }
      this.state.equity = this.state.balance + floating;
      // Canh SL/TP cho vị thế của tài khoản DB (đóng lệnh qua onClosed).
      this.tradeEngine.tick().catch((e) => console.error('[trade] tick lỗi:', e.message));
      this.may.tick(Date.now());
      // Nhắc hệ thống mỗi 15 phút (chỉ khi phòng có người — xem chatStore).
      this.chatReminder.tick(Date.now()).catch(() => {});
      this._tickCount++;
      if (this._tickCount % 5 === 0 && this.feed.ready) {
        this.broadcast('candles', { candles: this.feed.snapshot(), status: this.feed.status });
      }
    }, 1000);

    this.onMessage('move', (client, data) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || !data) return;
      const num = (v, min, max) => Math.max(min, Math.min(max, isFinite(+v) ? +v : 0));
      p.x = num(data.x, HALL.minX, HALL.maxX);
      p.z = num(data.z, HALL.minZ, HALL.maxZ);
      p.y = num(data.y, 0, 1);
      p.rotY = isFinite(+data.rotY) ? +data.rotY : 0;
      p.anim = ['idle', 'run', 'sit'].includes(data.anim) ? data.anim : 'idle';
      p.sitId = typeof data.sitId === 'string' ? data.sitId.slice(0, 32) : '';
    });

    // --- Admin Panel LỚP 1: cài đặt toàn cục (sáng/màu/banner) ---
    // Quyền kiểm Ở SERVER theo role của phiên (client ẩn nút chỉ là phụ):
    // không phải admin -> 'admin:settingsError', không lưu, không phát.
    // Lưu đạt -> validate + ghi store bền + broadcast 'hallSettings' cho
    // cả phòng áp dụng ngay.
    this.onMessage('admin:settings', async (client, data) => {
      const acc = this.sessionAcc.get(client.sessionId);
      if (!acc || acc.role !== 'admin') {
        return client.send('admin:settingsError', { msg: 'Chỉ admin mới đổi được cài đặt sảnh' });
      }
      const saved = await hallSettings.save(data).catch(() => null);
      if (!saved) {
        return client.send('admin:settingsError', { msg: 'Giá trị cài đặt không hợp lệ (màu phải dạng #rrggbb, độ sáng là số)' });
      }
      this.hallSettings = saved;
      this.broadcast('hallSettings', saved);
    });
    this.onMessage('admin:settingsReset', async (client) => {
      const acc = this.sessionAcc.get(client.sessionId);
      if (!acc || acc.role !== 'admin') {
        return client.send('admin:settingsError', { msg: 'Chỉ admin mới đổi được cài đặt sảnh' });
      }
      const saved = await hallSettings.reset().catch(() => null);
      if (!saved) {
        return client.send('admin:settingsError', { msg: 'Khôi phục mặc định thất bại, thử lại sau' });
      }
      this.hallSettings = saved;
      this.broadcast('hallSettings', saved);
    });

    this.onMessage('setPro', (client, data) => {
      // PLACEHOLDER M1: bật/tắt pro không mật khẩu. Phase auth sẽ thay bằng quyền theo tài khoản.
      if (data && data.pro) this.proSet.add(client.sessionId);
      else this.proSet.delete(client.sessionId);
      client.send('proState', { pro: this.proSet.has(client.sessionId) });
    });

    // Đặt lệnh paper: CHỈ tài khoản có sổ paper bền (DB Telegram + admin).
    // Mọi tài khoản khác bị từ chối ở server (kể cả khi client cố gửi) —
    // client của họ hiện trạng thái tạm tắt như trước. SL/TP client gửi
    // lên luôn là GIÁ đã quy đổi; engine kiểm tra lại theo giá vào thật.
    this.onMessage('placeOrder', async (client, data) => {
      const paperId = this.paperIdOf(client.sessionId);
      if (!paperId) return client.send('tradeError', { msg: TRADE_OFF_MSG });
      if (!data || !['BUY', 'SELL'].includes(data.side)) {
        return client.send('tradeError', { msg: 'Lệnh không hợp lệ' });
      }
      try {
        const trade = await this.tradeEngine.openPosition(paperId, {
          symbol: data.symbol || 'XAUUSD',
          side: data.side,
          lots: data.lots,
          sl: data.sl, tp: data.tp,
        });
        const p = this.state.players.get(client.sessionId);
        this.addStatePos(trade, p ? p.name : acc.displayName);
        await this.sendPaperState(client);
      } catch (e) {
        client.send('tradeError', { msg: e.message || 'Đặt lệnh thất bại' });
      }
    });

    // Đặt lệnh chờ Limit (GTC): chỉ tài khoản có sổ paper như lệnh market.
    // Giá kích hoạt + SL/TP (đã quy đổi về giá theo giá kích hoạt) do
    // client gửi; engine kiểm tra lại phía Limit và phía SL/TP ở server.
    this.onMessage('placeLimit', async (client, data) => {
      const paperId = this.paperIdOf(client.sessionId);
      if (!paperId) return client.send('tradeError', { msg: TRADE_OFF_MSG });
      if (!data || !['BUY', 'SELL'].includes(data.side)) {
        return client.send('tradeError', { msg: 'Lệnh không hợp lệ' });
      }
      try {
        await this.tradeEngine.placeLimit(paperId, {
          symbol: data.symbol || 'XAUUSD',
          side: data.side,
          lots: data.lots,
          triggerPrice: data.triggerPrice,
          sl: data.sl, tp: data.tp,
        });
        await this.sendPaperState(client);
      } catch (e) {
        client.send('tradeError', { msg: e.message || 'Đặt lệnh chờ thất bại' });
      }
    });

    // Hủy lệnh chờ: engine kiểm tra đúng chủ sở hữu mới cho hủy.
    this.onMessage('cancelLimit', async (client, data) => {
      const paperId = this.paperIdOf(client.sessionId);
      if (!paperId) return client.send('tradeError', { msg: TRADE_OFF_MSG });
      const rawId = data && data.id;
      const tradeId = typeof rawId === 'string' && rawId.startsWith('db')
        ? Number(rawId.slice(2)) : Number(rawId);
      if (!tradeId) return client.send('tradeError', { msg: 'Không thấy lệnh chờ cần hủy' });
      try {
        await this.tradeEngine.cancelLimit(paperId, tradeId);
        await this.sendPaperState(client);
      } catch (e) {
        client.send('tradeError', { msg: e.message || 'Hủy lệnh chờ thất bại' });
      }
    });

    // Đóng vị thế: chủ sổ đóng vị thế CỦA MÌNH theo trade id (engine tự
    // kiểm tra chủ sở hữu). Tài khoản không có sổ -> từ chối như đặt lệnh.
    this.onMessage('closePosition', async (client, data) => {
      const paperId = this.paperIdOf(client.sessionId);
      if (!paperId) return client.send('tradeError', { msg: TRADE_OFF_MSG });
      const rawId = data && data.id;
      const tradeId = typeof rawId === 'string' && rawId.startsWith('db')
        ? Number(rawId.slice(2)) : Number(rawId);
      if (!tradeId) return client.send('tradeError', { msg: 'Không thấy vị thế cần đóng' });
      try {
        await this.tradeEngine.closePosition(paperId, tradeId, 'manual');
        // Đồng bộ state + trạng thái paper do onEngineClosed đảm nhiệm.
      } catch (e) {
        client.send('tradeError', { msg: e.message || 'Đóng lệnh thất bại' });
      }
    });

    this.onMessage('resetPaper', (client) => {
      const acc = this.sessionAcc.get(client.sessionId);
      if (acc && acc.paperId) {
        return client.send('tradeError', { msg: 'Tài khoản này dùng sổ paper riêng — không có nút Reset, số dư dưới $10 sẽ được trợ cấp tự động' });
      }
      if (!this.proSet.has(client.sessionId)) return;
      this.state.balance = START_BALANCE;
      // Chỉ dọn các vị thế "dùng chung" cũ (pos_*); vị thế db_* thuộc sổ
      // riêng của từng tài khoản Telegram, reset phòng không được đụng.
      for (let i = this.state.positions.length - 1; i >= 0; i--) {
        if (!String(this.state.positions[i].id).startsWith('db')) {
          this.state.positions.splice(i, 1);
        }
      }
      // Sổ cá nhân của người reset: số dư + contributions cùng về mức khởi
      // điểm 500 (PnL về 0) và ghi log 'reset' — reset KHÔNG qua cơ chế hồi
      // vốn, để nút reset không thành đường vòng lách luật 1 lần/ngày.
      const username = this.sessionUser.get(client.sessionId);
      if (username) {
        welfare.ensure(username, this.state.players.get(client.sessionId)?.name);
        welfare.reset(username);
        this.syncWelfare(client.sessionId);
      }
    });

    // --- Khu dâng hương: bảng chọn lời khấn + nghi lễ (backlog Mục 1) ---
    // 'incense:panel': client xin nội dung bảng chọn. Server kiểm khoảng
    // cách + cooldown rồi cấp bảng: ô HIẾM lấy từ KẾT QUẢ ROLL ĐANG CHỜ
    // của người xin — chưa có chờ thì roll MỘT LẦN theo PnL lúc đó (sổ
    // DB nếu tài khoản DB, sổ RAM nếu tài khoản cứng) rồi lưu chờ; đã
    // có chờ thì trả nguyên, KHÔNG roll lại dù PnL đã đổi và dù người
    // chơi đóng/mở bảng bao nhiêu lần. Client không tự quyết được ô
    // hiếm. Mở bảng KHÔNG tốn cooldown; cooldown 15s chỉ tính từ lúc
    // nghi lễ thật sự bắt đầu ('incense:offer' đạt — cũng là lúc kết
    // quả chờ bị tiêu thụ).
    this.onMessage('incense:panel', async (client) => {
      const p = this.state.players.get(client.sessionId);
      const username = this.sessionUser.get(client.sessionId);
      const acc = this.sessionAcc.get(client.sessionId);
      if (!p || !username) return;
      const d = Math.hypot(p.x - INCENSE.x, p.z - INCENSE.z);
      if (d > 5.1) return client.send('incense:panelData', { error: 'far' });
      const now = Date.now();
      const remain = INCENSE_COOLDOWN_MS - (now - (this.incenseLast.get(username) || 0));
      if (remain > 0) return client.send('incense:panelData', { error: 'cooldown', remainMs: remain });
      const entry = await this.obtainPanelEntry(username, acc);
      client.send('incense:panelData', { common: PRAYER_COMMON, rare: entry.rareText });
    });

    // 'incense:preload': client gọi NGAY sau khi vào sảnh để nạp trước
    // nội dung bảng khấn (người chơi còn phải đi bộ tới lư — Diego đề
    // xuất 10/12 để mở bảng không còn chờ server). KHÁC 'incense:panel'
    // ở chỗ DUY NHẤT: không kiểm khoảng cách (lúc mới vào sảnh người
    // chơi ở điểm spawn, xa lư). Phần còn lại dùng CHUNG đường
    // obtainPanelEntry: kết quả roll chờ được GHIM từ thời điểm preload
    // này (thay vì từ lần mở bảng đầu) — vẫn một lần roll duy nhất cho
    // tới khi khấn thật mới tiêu thụ; reconnect xin preload lại chỉ nhận
    // NGUYÊN kết quả chờ khóa theo username, không có đường roll lại.
    // Đang cooldown (vd vào lại sảnh ngay sau khi khấn) -> trả lỗi
    // cooldown để client hẹn nạp lại sau, không ghim roll mới.
    this.onMessage('incense:preload', async (client) => {
      const p = this.state.players.get(client.sessionId);
      const username = this.sessionUser.get(client.sessionId);
      const acc = this.sessionAcc.get(client.sessionId);
      if (!p || !username) return;
      const now = Date.now();
      const remain = INCENSE_COOLDOWN_MS - (now - (this.incenseLast.get(username) || 0));
      if (remain > 0) return client.send('incense:preloadData', { error: 'cooldown', remainMs: remain });
      const entry = await this.obtainPanelEntry(username, acc);
      client.send('incense:preloadData', { common: PRAYER_COMMON, rare: entry.rareText });
    });

    // 'incense:offer': server kiểm khoảng cách + cooldown 15s/người. Hợp
    // lệ -> broadcast cho cả phòng (khói burst + avatar cúi chào + BONG
    // BÓNG lời khấn trên đầu người dâng). Không hợp lệ -> 'incense:denied'
    // riêng cho người gửi để client hủy cutscene + hiện thời gian chờ.
    // Client gửi kèm anim đã tung ngẫu nhiên theo PnL: 'vai' | 'lay'
    // (sai/thiếu -> 'vai') và prayer { text, rare } đã chọn từ bảng.
    // Câu THƯỜNG phải thuộc danh sách duyệt; câu HIẾM phải trùng đúng
    // câu trong KẾT QUẢ ROLL ĐANG CHỜ của chính người đó — sai -> denied
    // reason 'prayer', KHÔNG tính cooldown và KHÔNG tiêu thụ kết quả
    // chờ. Offer đạt -> kết quả chờ bị tiêu thụ (dù chọn câu thường,
    // câu hiếm hay luồng cũ không lời khấn).
    // Không gửi prayer (luồng cũ) -> nghi lễ chạy không lời khấn.
    this.onMessage('incense:offer', (client, data) => {
      const p = this.state.players.get(client.sessionId);
      const username = this.sessionUser.get(client.sessionId);
      const acc = this.sessionAcc.get(client.sessionId);
      if (!p || !username) return;
      const d = Math.hypot(p.x - INCENSE.x, p.z - INCENSE.z);
      // Bán kính dâng hương 5.1m (Diego chốt tăng +50% từ 3.4m, 08/12) —
      // phải khớp radius của điểm 'incense' trong INTERACTABLES phía client.
      if (d > 5.1) return client.send('incense:denied', { remainMs: 0, reason: 'far' });
      const now = Date.now();
      const remain = INCENSE_COOLDOWN_MS - (now - (this.incenseLast.get(username) || 0));
      if (remain > 0) return client.send('incense:denied', { remainMs: remain, reason: 'cooldown' });
      let prayer = null;
      if (data && data.prayer && typeof data.prayer.text === 'string') {
        const text = data.prayer.text;
        if (data.prayer.rare === true) {
          const panel = this.incensePanels.peek(username);
          if (!panel || panel.rareText !== text) {
            return client.send('incense:denied', { remainMs: 0, reason: 'prayer' });
          }
          prayer = { text, rare: true };
        } else {
          if (!PRAYER_COMMON.includes(text)) {
            return client.send('incense:denied', { remainMs: 0, reason: 'prayer' });
          }
          prayer = { text, rare: false };
        }
      }
      this.incenseLast.set(username, now);
      // Nghi lễ thật sự bắt đầu -> TIÊU THỤ kết quả roll đang chờ; lần
      // mở bảng sau (hết cooldown) mới roll mới.
      this.incensePanels.consume(username);
      // Điểm danh dâng hương (bảng thông báo): nghi lễ THẬT SỰ bắt đầu ở
      // đây (cùng thời điểm cooldown chạy) -> ghi 1 dòng log bền, CHỈ
      // cho tài khoản DB. Mở bảng chọn mà không khấn không đi qua điểm
      // này nên không tính. Tài khoản cứng dâng bình thường, không log.
      if (acc && acc.isDb) {
        db.addIncenseLog(acc.accountId).catch((e) =>
          console.error('[incense] ghi log điểm danh lỗi:', e.message));
      }
      const anim = data && data.anim === 'lay' ? 'lay' : 'vai';
      this.broadcast('incense:event', { sessionId: client.sessionId, displayName: p.name, anim, prayer });
    });

    // --- Bảng thông báo: box NỘI QUY + bảng điểm danh dâng hương ---
    // Client đứng trước bảng gửi 'notice:get'; server kiểm khoảng cách
    // rồi trả riêng 'notice:data': câu nội quy (đúng hằng số REMINDER_TEXT
    // dùng cho tin chat hệ thống — MỘT nguồn duy nhất phía server, client
    // chỉ hiển thị) + 2 bảng điểm danh (hôm nay / streak) tính từ
    // incense_logs bởi incenseBoard (unique theo ngày VN). 'me' chỉ có
    // với tài khoản DB; tài khoản cứng xem bảng bình thường, me = null.
    this.onMessage('notice:get', async (client) => {
      const p = this.state.players.get(client.sessionId);
      const username = this.sessionUser.get(client.sessionId);
      const acc = this.sessionAcc.get(client.sessionId);
      if (!p || !username) return;
      const d = Math.hypot(p.x - NOTICE.x, p.z - NOTICE.z);
      if (d > 3.6) return;
      try {
        const logs = await db.listIncenseLogs();
        const boards = incenseBoard.buildBoards(logs, Date.now());
        let me = null;
        if (acc && acc.isDb) {
          const s = boards.stats.get(Number(acc.accountId));
          me = s
            ? { name: s.name, streak: s.streak, checkedToday: s.checkedToday, firstTs: s.firstTs }
            : { name: p.name, streak: 0, checkedToday: false, firstTs: null };
        }
        const mark = (rows) => rows.map((r) => ({
          name: r.name, streak: r.streak, firstTs: r.firstTs,
          checkedToday: r.checkedToday,
          mine: !!(acc && acc.isDb && r.accountId === Number(acc.accountId)),
        }));
        client.send('notice:data', {
          rules: chatStore.REMINDER_TEXT,
          today: mark(boards.today),
          streaks: mark(boards.streaks),
          me,
        });
      } catch (e) {
        console.error('[notice] get lỗi:', e.message);
      }
    });

    // --- Panel trợ cấp xã hội: phải đứng gần quầy (server tự kiểm tra) ---
    // Trả riêng cho người hỏi: số dư/PnL của họ + bảng PnL toàn sảnh + nhật
    // ký sự kiện gần nhất (sổ welfare.js).
    this.onMessage('welfare:get', async (client) => {
      const p = this.state.players.get(client.sessionId);
      const username = this.sessionUser.get(client.sessionId);
      const acc = this.sessionAcc.get(client.sessionId);
      if (!p || !username) return;
      const d = Math.hypot(p.x - WELFARE.x, p.z - WELFARE.z);
      if (d > 3.6) return;
      try {
        // Bảng + nhật ký TOÀN SẢNH luôn gộp cả 2 sổ: RAM (tài khoản cứng)
        // và DB (tài khoản Telegram).
        const dbBoard = await paperLedger.board().catch(() => []);
        const dbLog = await paperLedger.recentLog(20).catch(() => []);
        const board = [...welfare.board(), ...dbBoard].sort((x, y) => y.pnl - x.pnl);
        const log = [...welfare.recentLog(20), ...dbLog]
          .sort((x, y) => y.ts - x.ts).slice(0, 20);
        if (acc && acc.paperId) {
          // Tài khoản có sổ bền (DB + admin): phần "của mình" đọc từ DB.
          const a = await paperLedger.ensure(acc.paperId);
          return client.send('welfare:data', {
            me: {
              balance: a.balance,
              pnl: paperLedger.pnlOf(a),
              rescuedToday: a.lastRescueDay === welfare.dayKeyVN(),
            },
            board, log,
          });
        }
        const a = welfare.ensure(username, p.name);
        client.send('welfare:data', {
          me: {
            balance: a.balance,
            pnl: welfare.pnlOf(a),
            rescuedToday: a.lastRescueDay === welfare.dayKeyVN(),
          },
          board, log,
        });
      } catch (e) {
        console.error('[welfare] get lỗi:', e.message);
      }
    });

    // Chat sảnh: tên + role lấy TỪ STATE của người gửi (không tin client tự
    // khai), cắt tối đa 300 ký tự, broadcast cho cả phòng, LƯU BỀN 200 tin
    // gần nhất (chatStore). Cooldown mềm 2s/tài khoản: vi phạm -> không
    // broadcast, không lưu, chỉ nhắc riêng người gửi qua 'chatCooldown'.
    this.onMessage('chat', async (client, data) => {
      const p = this.state.players.get(client.sessionId);
      const username = this.sessionUser.get(client.sessionId);
      if (!p || !username || !data || typeof data.text !== 'string') return;
      const text = data.text.trim().slice(0, 300);
      if (!text) return;
      const now = Date.now();
      const remain = CHAT_COOLDOWN_MS - (now - (this.chatLastAt.get(username) || 0));
      if (remain > 0) {
        try { client.send('chatCooldown', { remainMs: remain }); } catch { /* đã rời */ }
        return;
      }
      this.chatLastAt.set(username, now);
      let msg = null;
      try {
        msg = await chatStore.postUser({
          senderKey: username, senderName: p.name,
          isAdmin: p.role === 'admin', text,
        });
      } catch (e) {
        // DB ghi lỗi: chat vẫn chạy (broadcast bản tạm, chỉ là không lưu).
        console.error('[chat] ghi DB lỗi:', e.message);
        msg = { kind: 'user', name: p.name, role: p.role, text, ts: now };
      }
      if (msg) this.broadcast('chat', msg);
    });

    // --- Trò chuyện 1-1 với NPC Mây (quầy cafe) ---
    // Mở phiên: phải đứng gần quầy thật (server tự kiểm tra theo state vị trí,
    // không tin client). Danh tính lấy từ tài khoản — client không tự khai.
    this.onMessage('npc:open', async (client) => {
      const p = this.state.players.get(client.sessionId);
      const username = this.sessionUser.get(client.sessionId);
      if (!p || !username) return;
      const d = Math.hypot(p.x - MAY.x, p.z - MAY.z);
      if (d > 3.4) {
        return client.send('npc:error', { code: 'far', msg: 'Tới gần quầy cafe mới nói chuyện với Mây được' });
      }
      // Khóa trí nhớ ỔN ĐỊNH của Mây: tài khoản DB -> 'db:<account_id>'
      // (không đổi theo phiên/thiết bị, trí nhớ nằm trong DB); tài khoản
      // cứng -> username như cũ. Nạp trí nhớ từ DB vào cache trước khi mở.
      const acc = this.sessionAcc.get(client.sessionId);
      const userKey = acc && acc.isDb ? `db:${acc.accountId}` : username;
      try { await this.may.hydrate(userKey); } catch { /* lỗi nạp -> Mây dùng trí nhớ trống tạm */ }
      this.may.open({ sessionId: client.sessionId, username, userKey, displayName: p.name, role: p.role });
    });
    this.onMessage('npc:say', (client, data) => {
      this.may.say(client.sessionId, data && typeof data.text === 'string' ? data.text : '');
    });
    // Đóng bảng / đi xa: phiên vào "tạm rời" 60s (xem npcMay.js).
    this.onMessage('npc:away', (client) => this.may.away(client.sessionId));
    this.onMessage('npc:end', (client) => this.may.end(client.sessionId));
  }

  // ---- Cầu nối engine paper (tài khoản DB) <-> state phòng ----

  // Thêm vị thế DB vào state dùng chung (màn hình lớn + panel của mọi
  // người): id dạng 'db<id lệnh>' để phân biệt vị thế dùng chung cũ.
  addStatePos(trade, ownerName) {
    if (!trade || this.state.positions.findIndex((p) => p.id === 'db' + trade.id) >= 0) return;
    const pos = new TradePos();
    pos.id = 'db' + trade.id;
    pos.owner = ownerName || 'Telegram';
    pos.symbol = trade.symbol;
    pos.side = trade.side;
    pos.lots = trade.lot;
    pos.entry = trade.entry_price;
    pos.pnl = 0;
    this.state.positions.push(pos);
  }

  removeStatePos(tradeId) {
    const idx = this.state.positions.findIndex((p) => p.id === 'db' + tradeId);
    if (idx >= 0) this.state.positions.splice(idx, 1);
  }

  // Engine vừa đóng 1 lệnh (tay/SL/TP): bỏ khỏi state, cập nhật nhãn PnL
  // của chủ lệnh và đẩy trạng thái paper mới về client của họ (nếu online).
  onEngineClosed(result) {
    const trade = result && result.trade;
    if (!trade) return;
    this.removeStatePos(trade.id);
    const sessionId = this.accountSessions.get(trade.account_id);
    if (!sessionId) return;
    const client = this.clients.find((c) => c.sessionId === sessionId);
    if (!client) return;
    this.syncPaperPnl(sessionId).catch(() => {});
    this.sendPaperState(client).catch(() => {});
    if (result.rescue) {
      try { client.send('welfare:notify', { balance: result.rescue.balance }); } catch { /* đã rời */ }
    }
  }

  // Engine vừa khớp 1 lệnh chờ Limit: vị thế mới vào state dùng chung +
  // đẩy trạng thái paper mới về client của chủ lệnh (nếu đang online).
  onEngineFilled(trade) {
    if (!trade) return;
    const sessionId = this.accountSessions.get(trade.account_id);
    const client = sessionId
      ? this.clients.find((c) => c.sessionId === sessionId) : null;
    const p = client ? this.state.players.get(client.sessionId) : null;
    this.addStatePos(trade, p ? p.name : undefined);
    if (client) this.sendPaperState(client).catch(() => {});
  }

  // Nội dung bảng khấn cho một người chơi: ô hiếm lấy từ KẾT QUẢ ROLL
  // ĐANG CHỜ khóa theo username — chưa có chờ thì roll MỘT LẦN theo PnL
  // hiện tại (sổ DB nếu tài khoản DB, sổ RAM nếu tài khoản cứng) rồi
  // lưu chờ; đã có chờ thì trả nguyên, không roll lại. Dùng chung cho
  // 'incense:panel' (mở bảng tại lư) và 'incense:preload' (nạp trước
  // lúc vào sảnh) — hai đường KHÔNG bao giờ cho hai kết quả khác nhau.
  async obtainPanelEntry(username, acc) {
    let entry = this.incensePanels.peek(username);
    if (!entry) {
      let pnl = 0;
      try {
        if (acc && acc.paperId) {
          const a = await paperLedger.get(acc.paperId);
          if (a) pnl = paperLedger.pnlOf(a);
        } else {
          const a = welfare.get(username);
          if (a) pnl = welfare.pnlOf(a);
        }
      } catch { /* lỗi đọc sổ -> coi PnL 0, bảng vẫn mở bình thường */ }
      entry = this.incensePanels.obtain(username, () => rollRare(pnl));
    }
    return entry;
  }

  // Định danh sổ paper của 1 phiên (DB -> accountId, admin -> id dòng
  // bóng); không có sổ -> null. Mọi cổng lệnh đều qua đây.
  paperIdOf(sessionId) {
    const acc = this.sessionAcc.get(sessionId);
    return acc && acc.paperId ? acc.paperId : null;
  }

  // Gửi riêng cho chủ sổ paper: số dư/PnL/đang thả nổi + danh sách vị thế
  // của chính họ kèm PnL trực tiếp + lệnh đang chờ.
  async sendPaperState(client) {
    const acc = this.sessionAcc.get(client.sessionId);
    if (!acc || !acc.paperId) return;
    const a = await paperLedger.ensure(acc.paperId);
    const price = this.feed.price.XAUUSD || 0;
    const positions = this.tradeEngine.positionsOf(acc.paperId).map((t) => ({
      id: t.id, symbol: t.symbol, side: t.side, lots: t.lot,
      entry: t.entry_price, sl: t.sl, tp: t.tp,
      pnl: price ? pnlOf({ symbol: t.symbol, side: t.side, lots: t.lot, entry: t.entry_price }, price) : 0,
    }));
    client.send('trade:account', {
      balance: a.balance,
      pnl: paperLedger.pnlOf(a),
      floating: this.tradeEngine.floatingOf(acc.paperId),
    });
    client.send('trade:positions', { positions });
    const pending = this.tradeEngine.pendingOf(acc.paperId).map((t) => ({
      id: t.id, symbol: t.symbol, side: t.side, lots: t.lot,
      trigger: t.entry_price, sl: t.sl, tp: t.tp,
    }));
    client.send('trade:pending', { pending });
  }

  // Đồng bộ PnL cá nhân (sổ bền) lên state người chơi cho tài khoản có sổ.
  async syncPaperPnl(sessionId) {
    const acc = this.sessionAcc.get(sessionId);
    const p = this.state.players.get(sessionId);
    if (!acc || !acc.paperId || !p) return;
    const a = await paperLedger.get(acc.paperId);
    if (a) p.pnl = paperLedger.pnlOf(a);
  }

  // Đồng bộ PnL cá nhân (sổ welfare) lên state người chơi để client vẽ
  // cạnh tên trên nhãn nổi.
  syncWelfare(sessionId) {
    const username = this.sessionUser.get(sessionId);
    const p = this.state.players.get(sessionId);
    if (!username || !p) return;
    const a = welfare.get(username);
    if (a) p.pnl = welfare.pnlOf(a);
  }

  // Kiểm tra hồi vốn trợ cấp cho 1 client: đủ điều kiện thì sổ tự cấp về
  // 500, đồng bộ lại PnL và báo riêng cho người chơi đó ('welfare:notify').
  rescueCheck(client) {
    const username = this.sessionUser.get(client.sessionId);
    if (!username) return false;
    const r = welfare.checkRescue(username);
    if (!r) return false;
    this.syncWelfare(client.sessionId);
    try { client.send('welfare:notify', { balance: r.balance }); } catch { /* client đã rời */ }
    return true;
  }

  // Bắt buộc đăng nhập: client phải gửi options.token lấy từ POST /login.
  // Token sai/thiếu -> từ chối join. Giá trị trả về thành client.auth.
  // Chống trùng: username đã online (hoặc đang giữ chỗ sau onAuth) -> từ chối.
  async onAuth(client, options) {
    // SẢNH 3D ĐÃ ĐÓNG (Diego chốt 14/12/2026): mặc định chặn mọi lượt
    // join mới. Mở lại bằng HALL_OPEN=1 (xem server/index.js).
    if (process.env.HALL_OPEN !== '1') {
      throw new ServerError(403, 'Sảnh 3D đã đóng — chơi tiếp trên bot Telegram @ThanTai_ToDai_bot');
    }
    const acc = accounts.auth(options && options.token);
    if (!acc) throw new ServerError(400, 'Chưa đăng nhập');
    // Tài khoản DB chưa đặt tên hiển thị -> chặn join tới khi đặt xong
    // (client đang ở màn hình chọn tên bắt buộc; gọi thẳng cũng không lách được).
    if (acc.needsName) throw new ServerError(400, 'Cần đặt tên hiển thị trước khi vào sảnh');
    const now = Date.now();
    for (const [u, ts] of this.pendingUsers) {
      if (now - ts > 30000) this.pendingUsers.delete(u); // giữ chỗ quá 30s mà không join -> hết hạn
    }
    if (accounts.isOnline(acc.username) || this.pendingUsers.has(acc.username)) {
      throw new ServerError(400, 'Tài khoản đang online ở nơi khác');
    }
    this.pendingUsers.set(acc.username, now);
    return acc;
  }

  onJoin(client, options, auth) {
    const acc = auth || accounts.auth(options && options.token);
    const p = new Player();
    // Tên + role lấy TỪ TÀI KHOẢN — bỏ qua mọi tên client tự khai.
    p.name = acc ? acc.displayName : 'Khách';
    p.role = acc ? acc.role : 'member';
    p.x = 0; p.y = 0; p.z = 8; p.rotY = 0; p.anim = 'idle'; p.sitId = ''; // spawn như bản Single: giữa sảnh, quay mặt về sân khấu
    p.pnl = 0;
    this.state.players.set(client.sessionId, p);
    let loginRescue = null;
    if (acc) {
      this.pendingUsers.delete(acc.username);
      accounts.markOnline(acc.username);
      this.sessionUser.set(client.sessionId, acc.username);
      this.sessionAcc.set(client.sessionId, acc);
      if (acc.isDb) {
        acc.paperId = acc.accountId;
        this.accountSessions.set(acc.accountId, client.sessionId);
        // Tài khoản DB: sổ paper BỀN trong DB — kích hoạt lần đầu (cấp
        // 500) + kiểm tra hồi vốn ngay khi vào sảnh, bất đồng bộ để không
        // chặn join; xong thì đồng bộ nhãn PnL + gửi trạng thái paper.
        paperLedger.ensure(acc.accountId)
          .then(async () => {
            const r = await paperLedger.checkRescue(acc.accountId);
            await this.syncPaperPnl(client.sessionId);
            if (r) {
              try { client.send('welfare:notify', { balance: r.balance }); } catch { /* đã rời */ }
            }
            return this.sendPaperState(client);
          })
          .catch((e) => console.error('[paper] kích hoạt sổ khi join lỗi:', e.message));
      } else if (acc.role === 'admin') {
        // Admin (tài khoản cứng): sổ paper BỀN khóa theo dòng "bóng"
        // trong bảng accounts — chờ id sẵn sàng rồi chạy ĐÚNG luồng của
        // tài khoản DB (kích hoạt 500, hồi vốn, nhãn PnL, trạng thái
        // paper). Dòng bóng lỗi/không có -> admin chỉ mất quyền trade.
        this.adminPaperReady.then(async (paperId) => {
          if (!paperId) return;
          const cur = this.sessionAcc.get(client.sessionId);
          if (!cur) return; // đã rời phòng trong lúc chờ
          cur.paperId = paperId;
          this.accountSessions.set(paperId, client.sessionId);
          await paperLedger.ensure(paperId);
          const r = await paperLedger.checkRescue(paperId);
          await this.syncPaperPnl(client.sessionId);
          if (r) {
            try { client.send('welfare:notify', { balance: r.balance }); } catch { /* đã rời */ }
          }
          return this.sendPaperState(client);
        }).catch((e) => console.error('[paper] kích hoạt sổ admin khi join lỗi:', e.message));
      } else {
        // Sổ trợ cấp RAM: lần đầu -> cấp 500 khởi điểm. Kiểm tra hồi vốn
        // NGAY khi đăng nhập: số dư đang < $10 và hôm nay chưa cấp -> cấp luôn.
        const wa = welfare.ensure(acc.username, acc.displayName);
        p.pnl = welfare.pnlOf(wa);
        loginRescue = welfare.checkRescue(acc.username);
        if (loginRescue) p.pnl = welfare.pnlOf(welfare.get(acc.username));
      }
    }
    if (this.feed.ready) client.send('candles', { candles: this.feed.snapshot(), status: this.feed.status });
    // Gửi trễ 150ms: colyseus.js bỏ qua message tới trước khi client kịp
    // đăng ký onMessage (chỉ resolve join xong mới đăng ký được). Lịch sử
    // chat đọc từ store bền (200 tin gần nhất) — lỗi đọc thì gửi rỗng.
    setTimeout(async () => {
      try {
        let messages = [];
        try { messages = await chatStore.recent(200); }
        catch (e) { console.error('[chat] đọc lịch sử lỗi:', e.message); }
        client.send('chatHistory', { messages });
        client.send('hallSettings', this.hallSettings);
        client.send('npc:status', this.may.status());
        if (loginRescue) client.send('welfare:notify', { balance: loginRescue.balance });
        const acc2 = this.sessionAcc.get(client.sessionId);
        if (acc2 && acc2.paperId) this.sendPaperState(client).catch(() => {});
      } catch { /* client đã rời */ }
    }, 150);
    console.log(`[hall] ${p.name} (${p.role}) vào sảnh (${this.clients.length}/20)`);
  }

  onLeave(client) {
    const p = this.state.players.get(client.sessionId);
    this.state.players.delete(client.sessionId);
    this.proSet.delete(client.sessionId);
    this.may.onLeave(client.sessionId); // đang chat với Mây mà rời phòng -> nhả khóa phiên
    const acc = this.sessionAcc.get(client.sessionId);
    if (acc && acc.paperId && this.accountSessions.get(acc.paperId) === client.sessionId) {
      this.accountSessions.delete(acc.paperId);
    }
    this.sessionAcc.delete(client.sessionId);
    const username = this.sessionUser.get(client.sessionId);
    if (username) {
      this.sessionUser.delete(client.sessionId);
      accounts.markOffline(username);
      this.pendingUsers.delete(username);
    }
    console.log(`[hall] ${p ? p.name : client.sessionId} rời sảnh`);
  }

  onDispose() {
    npcBridge.unregister(this.may);
    perfStats.unregisterRoom(this);
    clearInterval(this._npcTimer);
    clearInterval(this._tickTimer);
    // Feed có interval poll 5s riêng — không dừng thì rò theo mỗi phòng hủy.
    if (this.feed) this.feed.stop();
  }

  // Kích thước các store trong phòng cho /admin/perf (perfStats cộng dồn).
  perfStores() {
    return {
      sessionUser: this.sessionUser.size,
      sessionAcc: this.sessionAcc.size,
      accountSessions: this.accountSessions.size,
      pendingUsers: this.pendingUsers.size,
      proSet: this.proSet.size,
      chatCooldowns: this.chatLastAt.size,
      incenseCooldowns: this.incenseLast.size,
      incensePanels: this.incensePanels.size,
      maySessions: this.may.status().active,
      openPositions: this.tradeEngine.openTrades.size,
      pendingOrders: this.tradeEngine.pendingTrades.size,
    };
  }
}

module.exports = { HallRoom, pnlOf, TRADING_ENABLED, CHAT_COOLDOWN_MS, createPendingRolls };
