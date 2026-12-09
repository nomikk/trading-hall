// Feed giá phía server: lấy dữ liệu 1 lần, gộp nến M15, broadcast cho mọi client.
// - BTCUSD: Binance Vision (data-api.binance.vision) — klines 15m + ticker.
// - EURUSD: Kraken public OHLC/Ticker.
// - XAUUSD: lịch sử PAXG (Binance Vision, token neo 1 oz vàng) dịch theo chênh lệch
//   so với spot Swissquote tại thời điểm khởi động; giá live + nến hiện tại từ spot
//   Swissquote. Nếu Swissquote lỗi -> dùng PAXG trực tiếp và ghi rõ trong status.

const BINANCE_VISION = 'https://data-api.binance.vision';
const M15 = 15 * 60 * 1000;
const MAX_CANDLES = 130;

async function fetchJson(url, timeoutMs = 9000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

class Feed {
  constructor() {
    this.candles = { XAUUSD: [], EURUSD: [], BTCUSD: [] };
    this.price = { XAUUSD: 0, EURUSD: 0, BTCUSD: 0 };
    this.status = { XAUUSD: 'pending', EURUSD: 'pending', BTCUSD: 'pending' };
    this.xauOffset = 0; // Swissquote spot - PAXG, áp cho nến lịch sử PAXG
    this.ready = false;
  }

  bucketStart(ts) { return Math.floor(ts / M15) * M15; }

  pushPrice(symbol, price, ts = Date.now()) {
    if (!price || !isFinite(price)) return;
    this.price[symbol] = price;
    const arr = this.candles[symbol];
    const b = this.bucketStart(ts);
    const last = arr[arr.length - 1];
    if (last && last.t === b) {
      last.h = Math.max(last.h, price);
      last.l = Math.min(last.l, price);
      last.c = price;
    } else {
      arr.push({ t: b, o: price, h: price, l: price, c: price });
      while (arr.length > MAX_CANDLES) arr.shift();
    }
  }

  setHistory(symbol, rows) {
    this.candles[symbol] = rows.slice(-MAX_CANDLES);
    const last = this.candles[symbol][this.candles[symbol].length - 1];
    if (last) this.price[symbol] = last.c;
  }

  async loadBTC() {
    const rows = await fetchJson(`${BINANCE_VISION}/api/v3/klines?symbol=BTCUSDT&interval=15m&limit=${MAX_CANDLES}`);
    this.setHistory('BTCUSD', rows.map((r) => ({ t: r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4] })));
    this.status.BTCUSD = 'Binance Vision';
  }

  async loadEUR() {
    const data = await fetchJson('https://api.kraken.com/0/public/OHLC?pair=EURUSD&interval=15');
    if (data.error && data.error.length) throw new Error(data.error.join(','));
    const key = Object.keys(data.result).find((k) => k !== 'last');
    const rows = data.result[key];
    this.setHistory('EURUSD', rows.map((r) => ({ t: r[0] * 1000, o: +r[1], h: +r[2], l: +r[3], c: +r[4] })));
    this.status.EURUSD = 'Kraken';
  }

  async swissquoteMid() {
    const data = await fetchJson('https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD');
    const entry = Array.isArray(data) ? data[0] : null;
    const prices = entry && entry.spreadProfilePrices;
    if (!prices || !prices.length) throw new Error('Swissquote: empty response');
    const p = prices.find((x) => x.spreadProfile === 'prime') || prices[0];
    return (p.bid + p.ask) / 2;
  }

  async loadXAU() {
    const rows = await fetchJson(`${BINANCE_VISION}/api/v3/klines?symbol=PAXGUSDT&interval=15m&limit=${MAX_CANDLES}`);
    const hist = rows.map((r) => ({ t: r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4] }));
    let spot = null;
    try {
      spot = await this.swissquoteMid();
    } catch (e) {
      console.warn('[feed] Swissquote spot lỗi lúc khởi động:', e.message);
    }
    if (spot) {
      const paxgLast = hist[hist.length - 1].c;
      this.xauOffset = spot - paxgLast;
      for (const c of hist) { c.o += this.xauOffset; c.h += this.xauOffset; c.l += this.xauOffset; c.c += this.xauOffset; }
      this.setHistory('XAUUSD', hist);
      this.pushPrice('XAUUSD', spot);
      this.status.XAUUSD = 'Swissquote spot + PAXG history (Binance Vision)';
    } else {
      this.setHistory('XAUUSD', hist);
      this.status.XAUUSD = 'FALLBACK: PAXG only (Swissquote không tới được)';
    }
  }

  async poll() {
    // BTC
    try {
      const t = await fetchJson(`${BINANCE_VISION}/api/v3/ticker/price?symbol=BTCUSDT`, 6000);
      this.pushPrice('BTCUSD', parseFloat(t.price));
    } catch (e) { console.warn('[feed] BTC poll lỗi:', e.message); }
    // EUR
    try {
      const data = await fetchJson('https://api.kraken.com/0/public/Ticker?pair=EURUSD', 6000);
      const key = Object.keys(data.result || {})[0];
      if (key) this.pushPrice('EURUSD', parseFloat(data.result[key].c[0]));
    } catch (e) { console.warn('[feed] EUR poll lỗi:', e.message); }
    // XAU
    try {
      const mid = await this.swissquoteMid();
      this.pushPrice('XAUUSD', mid);
      if (this.status.XAUUSD.startsWith('FALLBACK')) this.status.XAUUSD = 'Swissquote spot + PAXG history (Binance Vision)';
    } catch (e) {
      try {
        const t = await fetchJson(`${BINANCE_VISION}/api/v3/ticker/price?symbol=PAXGUSDT`, 6000);
        this.pushPrice('XAUUSD', parseFloat(t.price) + this.xauOffset);
        this.status.XAUUSD = 'FALLBACK tạm thời: PAXG + offset (Swissquote poll lỗi)';
      } catch (e2) { console.warn('[feed] XAU poll lỗi cả 2 nguồn:', e.message, '/', e2.message); }
    }
  }

  async init() {
    const results = await Promise.allSettled([this.loadBTC(), this.loadEUR(), this.loadXAU()]);
    const names = ['BTCUSD', 'EURUSD', 'XAUUSD'];
    results.forEach((r, i) => {
      if (r.status === 'rejected') {
        this.status[names[i]] = `FAILED: ${r.reason.message}`;
        console.error(`[feed] Nạp lịch sử ${names[i]} thất bại:`, r.reason.message);
      }
    });
    this.ready = true;
    console.log('[feed] trạng thái nguồn:', JSON.stringify(this.status));
    this.poll();
    this._timer = setInterval(() => this.poll(), 5000);
  }

  // Dừng poll nền — HallRoom gọi ở onDispose. Thiếu bước này, mỗi phòng
  // bị hủy (Colyseus tự hủy phòng trống) để lại 1 interval poll 5s chạy
  // vĩnh viễn trong tiến trình: rò timer + fetch mạng vô hạn.
  stop() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }

  snapshot() {
    const out = {};
    for (const s of Object.keys(this.candles)) out[s] = this.candles[s].map((c) => [c.t, c.o, c.h, c.l, c.c]);
    return out;
  }
}

module.exports = { Feed };
