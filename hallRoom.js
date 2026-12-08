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
const { HALL, MAY, INCENSE, WELFARE } = require('./layout');
const { createMay } = require('./npcMay');
const npcBridge = require('./npcBridge');
const accounts = require('./accounts');
const welfare = require('./welfare');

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
// Giao dịch paper TẠM TẮT theo yêu cầu của Diego: chỉ bật khi env
// TRADING_ENABLED='1'. Tắt thì đặt/đóng lệnh bị từ chối, reset vẫn dùng được.
const TRADING_ENABLED = process.env.TRADING_ENABLED === '1';
const SYMBOLS = ['XAUUSD', 'EURUSD', 'BTCUSD'];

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
    // Chat: giữ 50 tin gần nhất trong RAM, gửi lại cho người vừa join.
    this.chatLog = [];
    // Dâng hương: mốc dâng gần nhất theo username (cooldown phía server).
    this.incenseLast = new Map();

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
      this.may.tick(Date.now());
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

    this.onMessage('setPro', (client, data) => {
      // PLACEHOLDER M1: bật/tắt pro không mật khẩu. Phase auth sẽ thay bằng quyền theo tài khoản.
      if (data && data.pro) this.proSet.add(client.sessionId);
      else this.proSet.delete(client.sessionId);
      client.send('proState', { pro: this.proSet.has(client.sessionId) });
    });

    this.onMessage('placeOrder', (client, data) => {
      if (!TRADING_ENABLED) return client.send('tradeError', { msg: 'Giao dịch đang tạm tắt' });
      if (!this.proSet.has(client.sessionId)) return client.send('tradeError', { msg: 'Chưa bật Pro mode' });
      if (!data || !SYMBOLS.includes(data.symbol) || !['BUY', 'SELL'].includes(data.side)) {
        return client.send('tradeError', { msg: 'Lệnh không hợp lệ' });
      }
      const lots = Math.max(0.01, Math.min(10, +data.lots || 0.01));
      const entry = this.feed.price[data.symbol];
      if (!entry) return client.send('tradeError', { msg: 'Chưa có giá ' + data.symbol });
      const pos = new TradePos();
      pos.id = 'pos_' + ++this.posSeq;
      const owner = this.state.players.get(client.sessionId);
      pos.owner = owner ? owner.name : 'Pro';
      pos.symbol = data.symbol;
      pos.side = data.side;
      pos.lots = lots;
      pos.entry = entry;
      pos.pnl = 0;
      this.state.positions.push(pos);
    });

    this.onMessage('closePosition', (client, data) => {
      if (!TRADING_ENABLED) return client.send('tradeError', { msg: 'Giao dịch đang tạm tắt' });
      if (!this.proSet.has(client.sessionId)) return client.send('tradeError', { msg: 'Chưa bật Pro mode' });
      const idx = this.state.positions.findIndex((p) => p.id === (data && data.id));
      if (idx < 0) return;
      const pos = this.state.positions[idx];
      const pnl = pnlOf(pos, this.feed.price[pos.symbol]);
      this.state.balance += pnl;
      this.state.positions.splice(idx, 1);
      // Sổ cá nhân của NGƯỜI CHỐT lệnh: cộng đúng delta PnL của lệnh này,
      // rồi kiểm tra hồi vốn trợ cấp (số dư có thể vừa rơi xuống dưới $10).
      const closer = this.sessionUser.get(client.sessionId);
      if (closer) {
        welfare.ensure(closer, pos.owner);
        welfare.applyTrade(closer, pnl);
        this.syncWelfare(client.sessionId);
        this.rescueCheck(client);
      }
    });

    this.onMessage('resetPaper', (client) => {
      if (!this.proSet.has(client.sessionId)) return;
      this.state.balance = START_BALANCE;
      this.state.positions.splice(0, this.state.positions.length);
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

    // --- Khu dâng hương: server kiểm khoảng cách + cooldown 15s/người ---
    // Hợp lệ -> broadcast cho cả phòng (mọi client chạy khói burst + avatar
    // người dâng cúi chào). Không hợp lệ -> 'incense:denied' riêng cho
    // người gửi để client hủy cutscene + hiện thời gian chờ còn lại.
    // Client gửi kèm anim đã tung ngẫu nhiên theo PnL của người dâng:
    // 'vai' (vái đứng 3 nhịp) | 'lay' (lạy quỳ 1 lần). Server chỉ chấp
    // nhận đúng 2 giá trị này, sai/thiếu -> 'vai'; anim được đưa vào
    // broadcast để mọi client chạy đúng animation cho avatar người dâng.
    this.onMessage('incense:offer', (client, data) => {
      const p = this.state.players.get(client.sessionId);
      const username = this.sessionUser.get(client.sessionId);
      if (!p || !username) return;
      const d = Math.hypot(p.x - INCENSE.x, p.z - INCENSE.z);
      // Bán kính dâng hương 5.1m (Diego chốt tăng +50% từ 3.4m, 08/12) —
      // phải khớp radius của điểm 'incense' trong INTERACTABLES phía client.
      if (d > 5.1) return client.send('incense:denied', { remainMs: 0, reason: 'far' });
      const now = Date.now();
      const remain = INCENSE_COOLDOWN_MS - (now - (this.incenseLast.get(username) || 0));
      if (remain > 0) return client.send('incense:denied', { remainMs: remain, reason: 'cooldown' });
      this.incenseLast.set(username, now);
      const anim = data && data.anim === 'lay' ? 'lay' : 'vai';
      this.broadcast('incense:event', { sessionId: client.sessionId, displayName: p.name, anim });
    });

    // --- Panel trợ cấp xã hội: phải đứng gần quầy (server tự kiểm tra) ---
    // Trả riêng cho người hỏi: số dư/PnL của họ + bảng PnL toàn sảnh + nhật
    // ký sự kiện gần nhất (sổ welfare.js).
    this.onMessage('welfare:get', (client) => {
      const p = this.state.players.get(client.sessionId);
      const username = this.sessionUser.get(client.sessionId);
      if (!p || !username) return;
      const d = Math.hypot(p.x - WELFARE.x, p.z - WELFARE.z);
      if (d > 3.6) return;
      const a = welfare.ensure(username, p.name);
      client.send('welfare:data', {
        me: {
          balance: a.balance,
          pnl: welfare.pnlOf(a),
          rescuedToday: a.lastRescueDay === welfare.dayKeyVN(),
        },
        board: welfare.board(),
        log: welfare.recentLog(20),
      });
    });

    // Chat sảnh: tên + role lấy TỪ STATE của người gửi (không tin client tự
    // khai), cắt tối đa 300 ký tự, broadcast cho cả phòng, giữ 50 tin gần nhất.
    this.onMessage('chat', (client, data) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || !data || typeof data.text !== 'string') return;
      const text = data.text.trim().slice(0, 300);
      if (!text) return;
      const msg = { name: p.name, role: p.role, text, ts: Date.now() };
      this.chatLog.push(msg);
      if (this.chatLog.length > 50) this.chatLog.splice(0, this.chatLog.length - 50);
      this.broadcast('chat', msg);
    });

    // --- Trò chuyện 1-1 với NPC Mây (quầy cafe) ---
    // Mở phiên: phải đứng gần quầy thật (server tự kiểm tra theo state vị trí,
    // không tin client). Danh tính lấy từ tài khoản — client không tự khai.
    this.onMessage('npc:open', (client) => {
      const p = this.state.players.get(client.sessionId);
      const username = this.sessionUser.get(client.sessionId);
      if (!p || !username) return;
      const d = Math.hypot(p.x - MAY.x, p.z - MAY.z);
      if (d > 3.4) {
        return client.send('npc:error', { code: 'far', msg: 'Tới gần quầy cafe mới nói chuyện với Mây được' });
      }
      this.may.open({ sessionId: client.sessionId, username, displayName: p.name, role: p.role });
    });
    this.onMessage('npc:say', (client, data) => {
      this.may.say(client.sessionId, data && typeof data.text === 'string' ? data.text : '');
    });
    // Đóng bảng / đi xa: phiên vào "tạm rời" 60s (xem npcMay.js).
    this.onMessage('npc:away', (client) => this.may.away(client.sessionId));
    this.onMessage('npc:end', (client) => this.may.end(client.sessionId));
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
      // Sổ trợ cấp: lần đầu -> cấp 500 khởi điểm. Kiểm tra hồi vốn NGAY khi
      // đăng nhập: số dư đang < $10 và hôm nay chưa cấp -> cấp luôn.
      const wa = welfare.ensure(acc.username, acc.displayName);
      p.pnl = welfare.pnlOf(wa);
      loginRescue = welfare.checkRescue(acc.username);
      if (loginRescue) p.pnl = welfare.pnlOf(welfare.get(acc.username));
    }
    if (this.feed.ready) client.send('candles', { candles: this.feed.snapshot(), status: this.feed.status });
    // Gửi trễ 150ms: colyseus.js bỏ qua message tới trước khi client kịp
    // đăng ký onMessage (chỉ resolve join xong mới đăng ký được).
    setTimeout(() => {
      try {
        client.send('chatHistory', { messages: this.chatLog });
        client.send('npc:status', this.may.status());
        if (loginRescue) client.send('welfare:notify', { balance: loginRescue.balance });
      } catch { /* client đã rời */ }
    }, 150);
    console.log(`[hall] ${p.name} (${p.role}) vào sảnh (${this.clients.length}/20)`);
  }

  onLeave(client) {
    const p = this.state.players.get(client.sessionId);
    this.state.players.delete(client.sessionId);
    this.proSet.delete(client.sessionId);
    this.may.onLeave(client.sessionId); // đang chat với Mây mà rời phòng -> nhả khóa phiên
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
    clearInterval(this._npcTimer);
    clearInterval(this._tickTimer);
  }
}

module.exports = { HallRoom, pnlOf, TRADING_ENABLED };
