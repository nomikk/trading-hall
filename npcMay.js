// NPC Mây — nhân viên pha chế quầy cafe (NPC AI đầu tiên của sảnh).
// Giai đoạn 1: NPC TĨNH đứng trước quầy cafe, "não" là ENGINE KỊCH BẢN viết
// theo hồ sơ nhân vật đã duyệt (files/ho-so-may-pha-che.md): giọng ngắn, lịch
// sự, xưng em — gọi anh, không "dạ/nha/ạ" cuối câu, không mời nước mặc định,
// không tư vấn đầu tư (LIMITS), nhớ khách theo ID đăng nhập.
// Toàn bộ câu trả lời đi qua MỘT hàm reply(ctx) duy nhất — sau này thay bằng
// lời gọi API mô hình thì chỉ thay thân hàm này, client/server xung quanh giữ
// nguyên.
// Nguyên tắc (Diego chốt 07/12/2026): các file .md là GIỚI HẠN + THÔNG TIN TRA
// CỨU, không phải kịch bản bám sát từng câu. reply() tách hai nhánh rõ ràng:
// (a) answerKnown — tra cứu/hành động xác định: menu, order, chỉ đường, dữ
//     kiện sống của sảnh, giới hạn (LIMITS), thông tin được phép chia sẻ.
// (b) trò chuyện tự do — hiện tại trả FALLBACK TRUNG THỰC (thừa nhận chưa rõ
//     ý + gợi ý việc cô làm được), KHÔNG bắn chuyện phiếm đóng hộp lạc đề.
//     Sau này nhánh (b) là nơi gọi mô hình AI.
//
// CHẾ ĐỘ NÃO CLAUDE (NPC_BRAIN=claude, kế hoạch mục 8 — Diego chốt 07/12/2026:
// "Muse + .md = Mây", MỌI phiên đều chuyển về Muse xử lý):
// - Engine kịch bản KHÔNG trả lời nội dung nữa. Mỗi lượt của khách (kể cả câu
//   chào mở phiên) được đóng gói thành "phong bì" vào inbox; Muse (admin)
//   đọc qua GET /npc/inbox và trả lời qua POST /npc/reply (xem index.js +
//   npcBridge.js). Trí nhớ chưng cất ghi qua POST /npc/memory.
// - Server chỉ giữ CƠ CHẾ: khóa phiên, hẹn giờ, bộ đếm tin vô nghĩa (spam rõ
//   ràng vẫn bị chặn phía server như cũ), trần lượt — và đóng gói NGỮ CẢNH
//   SỐNG vào phong bì (trí nhớ khách, số người trong sảnh, lịch sử gần).
// - Đang chờ Muse trả lời thì đồng hồ idle KHÔNG chạy (chỉ chạy khi tới
//   lượt khách). Phong bì chờ quá 4 phút -> một câu giữ nhịp cơ học, phiên
//   vẫn mở, phong bì vẫn nằm trong inbox.
// - Thiếu env NPC_BRAIN=claude -> mặc định chế độ kịch bản như cũ, an toàn.
//
// CHẾ ĐỘ NÃO MWAPI (NPC_BRAIN=mwapi, Diego duyệt 08/12/2026 "thay não cho
// Mây"): server gọi TRỰC TIẾP trạm MWAPI (Anthropic Messages API, xem
// npcBrainMwapi.js) với system prompt chưng cất từ hồ sơ (npcProfile.js).
// Mọi lượt — kể cả câu chào mở phiên — đi qua API; engine kịch bản chỉ còn
// là đường degrade an toàn: API lỗi 3 lượt LIÊN TIẾP trong một phiên thì
// phần còn lại của phiên đó do scripted trả lời. Thiếu MWAPI_KEY -> mode tự
// rơi về scripted + log cảnh báo (không bao giờ chết vì thiếu env).
//
// Cơ chế phiên (kế hoạch mục 9 + 10):
// - 1 NPC — tối đa 3 người trò chuyện CÙNG LÚC (MAX_SESSIONS phiên song
//   song, mỗi phiên độc lập); người thứ 4 mở phiên -> lỗi 'busy'.
// - Admin được cắt ngang: mở khi đầy -> cắt phiên thường cũ nhất lấy khe.
// - Đóng bảng / đi xa -> "tạm rời" 60s: quay lại mở tiếp đúng phiên cũ.
// - 2 phút không tương tác -> kết thúc (nhắc "còn đó không?" ở giây 90).
// - 5 tin vô nghĩa LIÊN TIẾP -> kết thúc lịch sự + cooldown 5 phút với Mây.
// - Trần phiên: 30 lượt hoặc 20 phút.
// Trí nhớ khóa theo ĐỊNH DANH ỔN ĐỊNH (không theo sessionId): tài khoản
// cứng theo username, lưu file data/npc-may-memory.json; tài khoản DB theo
// 'db:<account_id>', lưu xuống DB (bảng npc_memory) — xem khối trí nhớ ở dưới.

const fs = require('fs');
const path = require('path');
const npcProfile = require('./npcProfile');
const { createMwapiBrain, configFromEnv: mwapiConfigFromEnv } = require('./npcBrainMwapi');

const DATA_DIR = path.join(__dirname, '..', 'data');
const FILE = path.join(DATA_DIR, 'npc-may-memory.json');
const MEM_MAX = 200;

// Vị trí cố định của Mây: ngay trước quầy cafe, đối diện khách (khớp layout.js
// và client/main.js). Server dùng để kiểm tra người mở phiên có đứng gần thật.
const MAY_POS = { x: -17.55, z: 10.4 };
const OPEN_MAX_DIST = 3.4; // client gợi ý ở 2.6m, server nới thêm chút cho trễ đồng bộ

const IDLE_REMIND_MS = 90 * 1000;
const IDLE_END_MS = 120 * 1000;
const AWAY_MS = 60 * 1000;
const SESSION_MAX_MS = 20 * 60 * 1000;
const MAX_TURNS = 30;
const NONSENSE_LIMIT = 5;
const COOLDOWN_MS = 5 * 60 * 1000;
// Số phiên trò chuyện ĐỒNG THỜI tối đa với Mây (Diego duyệt nâng 1 -> 3 khi
// Mây chạy não API, 08/12/2026). Env NPC_MAX_SESSIONS ghi đè; tối thiểu 1.
const MAX_SESSIONS_RAW = parseInt(process.env.NPC_MAX_SESSIONS || '3', 10);
const MAX_SESSIONS = Number.isFinite(MAX_SESSIONS_RAW) && MAX_SESSIONS_RAW > 0 ? MAX_SESSIONS_RAW : 3;

// Chế độ não: 'claude' = mọi lượt chuyển về Muse qua inbox; 'mwapi' = gọi
// API trực tiếp phía server; còn lại (hoặc mwapi thiếu key) = kịch bản.
const BRAIN_NAME = String(process.env.NPC_BRAIN || '').trim().toLowerCase();
const BRAIN_CLAUDE = BRAIN_NAME === 'claude';
const MWAPI_CONFIG = mwapiConfigFromEnv();
const BRAIN_MWAPI = BRAIN_NAME === 'mwapi' && !!MWAPI_CONFIG.apiKey;
const BRAIN_MODE = BRAIN_MWAPI ? 'mwapi' : BRAIN_CLAUDE ? 'claude' : 'scripted';
if (BRAIN_NAME === 'mwapi' && !MWAPI_CONFIG.apiKey) {
  console.warn('[npc-may] NPC_BRAIN=mwapi nhưng THIẾU MWAPI_KEY — Mây rơi về não kịch bản (scripted).');
}
let mwapiBrain = null;
if (BRAIN_MWAPI) {
  mwapiBrain = createMwapiBrain(MWAPI_CONFIG);
  console.log(`[npc-may] Não MWAPI bật: model=${MWAPI_CONFIG.model}, base=${MWAPI_CONFIG.baseUrl}`);
}
const BRAIN_HOLD_MS = 4 * 60 * 1000; // phong bì chờ quá lâu -> câu giữ nhịp
const BRAIN_HOLD_TEXT = 'Em đang bận tay một chút, anh đợi em lát. Em quay lại ngay.';
// Câu dự phòng cơ học khi não MWAPI lỗi/timeout: ngắn, trong vai, phiên
// không chết. 2 biến thể xoay theo lượt cho đỡ máy móc.
const MWAPI_FALLBACKS = [
  'Em đang bận tay một chút, anh đợi em lát.',
  'Em pha dở tay ly này, anh đợi em một chút.',
];
// Tin user tổng hợp cho lượt mở phiên ở chế độ MWAPI (không lưu vào history).
const MWAPI_OPEN_MSG = '[Khách vừa tới quầy và mở phiên trò chuyện. Hãy chào khách trong vai Mây. Nếu phần ngữ cảnh cho biết khách quen (đã ghé nhiều lần, có món quen) thì chào như khách quen và nhắc món cũ; nếu khách mới thì chào và giới thiệu quầy ngắn gọn.]';

/* ================= Trí nhớ khách (khóa theo ĐỊNH DANH ỔN ĐỊNH) =================
   Khóa trí nhớ (userKey) do hallRoom cấp khi mở phiên — KHÔNG BAO GIỜ là
   sessionId của Colyseus (đổi mỗi lần reconnect):
   - Tài khoản DB (Telegram): 'db:<account_id>' — id không đổi theo phiên/
     thiết bị, và bản ghi được LƯU XUỐNG DB (bảng npc_memory qua adapter
     db.js) để Render restart không quên khách quen. RAM ở đây chỉ là cache;
     hallRoom gọi hydrateMemory(userKey) nạp từ DB trước khi mở phiên.
   - Tài khoản cứng: username đăng nhập — giữ nguyên hành vi cũ (cache RAM
     + file data/npc-may-memory.json).
   Cả hai đường não (bridge claude qua phong bì + mwapi qua system prompt)
   đều đọc qua memorySnapshot(userKey) và ghi qua cùng lớp này. */
const { db: memoryDb } = require('./db');

const isDbKey = (key) => typeof key === 'string' && key.startsWith('db:');

let memory = {};
function loadFileMemory() {
  try {
    const obj = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (obj && typeof obj === 'object') return obj;
  } catch { /* chưa có file -> trí nhớ trống */ }
  return {};
}
memory = loadFileMemory();

const hydratedDbKeys = new Set(); // khóa db: đã nạp từ DB trong tiến trình này
const pendingDbWrites = new Set(); // promise ghi DB đang bay (test chờ flush)

function persistDbKey(key) {
  if (!memory[key]) return;
  const snapshot = JSON.parse(JSON.stringify(memory[key]));
  const p = Promise.resolve()
    .then(() => memoryDb.setNpcMemory(key, snapshot))
    .catch((e) => console.warn('[npc-may] Ghi trí nhớ DB lỗi:', e.message))
    .finally(() => pendingDbWrites.delete(p));
  pendingDbWrites.add(p);
}

function saveMemory() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    // File chỉ giữ khóa legacy (tài khoản cứng); khóa db: sống ở DB.
    const legacy = {};
    for (const k of Object.keys(memory)) if (!isDbKey(k)) legacy[k] = memory[k];
    const keys = Object.keys(legacy);
    if (keys.length > MEM_MAX) {
      keys.sort((a, b) => String(legacy[a].lastVisit || '').localeCompare(String(legacy[b].lastVisit || '')));
      for (const k of keys.slice(0, keys.length - MEM_MAX)) delete legacy[k];
    }
    fs.writeFileSync(FILE, JSON.stringify(legacy, null, 2));
  } catch (e) {
    console.warn('[npc-may] Không ghi được trí nhớ:', e.message);
  }
  for (const k of Object.keys(memory)) if (isDbKey(k)) persistDbKey(k);
}

// Nạp trí nhớ của 1 khóa db: từ DB vào cache (chỉ nạp 1 lần/tiến trình).
// Lỗi DB -> dùng bản ghi trống tạm thời, KHÔNG chặn cuộc trò chuyện.
async function hydrateMemory(key) {
  if (!isDbKey(key) || hydratedDbKeys.has(key)) return memory[key] || null;
  hydratedDbKeys.add(key);
  try {
    const data = await memoryDb.getNpcMemory(key);
    if (data && typeof data === 'object') memory[key] = { visits: 0, lastItem: '', lastTaste: '', lastVisit: '', ...data };
  } catch (e) {
    console.warn('[npc-may] Nạp trí nhớ DB lỗi:', e.message);
  }
  return memory[key] || null;
}

// Chờ mọi lượt ghi DB đang bay hoàn tất (test dùng để khẳng định đã bền).
async function flushMemoryWrites() {
  while (pendingDbWrites.size) await Promise.all([...pendingDbWrites]);
}

// CHỈ CHO TEST: xóa cache RAM + cờ đã-nạp (mô phỏng server khởi động lại)
// — dữ liệu DB và file không bị đụng; khóa legacy được nạp lại từ file.
function _resetMemoryCache() {
  memory = loadFileMemory();
  hydratedDbKeys.clear();
}

function memOf(key) {
  if (!memory[key]) memory[key] = { visits: 0, lastItem: '', lastTaste: '', lastVisit: '' };
  return memory[key];
}

// Bản sao đóng băng của trí nhớ một khách — đính vào phong bì gửi Muse để
// Muse trả lời có nhớ khách mà không cần đọc file/DB.
function memorySnapshot(key) {
  return JSON.parse(JSON.stringify(memOf(key)));
}

// Muse chưng cất trí nhớ sau phiên (POST /npc/memory): GỘP thêm một dòng
// tóm tắt vào mem.notes — chỉ thêm, không ghi đè các trường cũ (món quen,
// số lần ghé... giữ nguyên). Trùng nguyên văn thì bỏ qua; giữ tối đa 20 dòng
// gần nhất. key = userKey nếu biết ('db:<id>'), không thì username (cũ).
async function addMemoryNote(key, note) {
  const u = String(key || '').trim();
  const n = String(note || '').trim().slice(0, 300);
  if (!u || !n) return false;
  await hydrateMemory(u);
  const mem = memOf(u);
  if (!Array.isArray(mem.notes)) mem.notes = [];
  if (!mem.notes.includes(n)) mem.notes.push(n);
  if (mem.notes.length > 20) mem.notes.splice(0, mem.notes.length - 20);
  mem.lastVisit = new Date().toISOString();
  saveMemory();
  await flushMemoryWrites();
  return true;
}

/* ================= Chuẩn hóa tiếng Việt để bắt ý ================= */
function fold(s) {
  return String(s || '').toLowerCase().normalize('NFD')
    .replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

/* ================= Menu (ROLE — thuộc làu làu) ================= */
const MENU = [
  { name: 'Cafe đen đá', keys: ['cafe den da', 'cafe den', 'den da'] },
  { name: 'Nâu đá', keys: ['cafe nau da', 'cafe nau', 'nau da', 'nau'] },
  { name: 'Bạc xỉu', keys: ['bac xiu'] },
  { name: 'Espresso', keys: ['espresso'] },
  { name: 'Latte', keys: ['latte'] },
  { name: 'Cappuccino', keys: ['cappuccino', 'capuccino'] },
  { name: 'Trà đào', keys: ['tra dao'] },
  { name: 'Trà chanh', keys: ['tra chanh'] },
  { name: 'Sinh tố bơ', keys: ['sinh to bo'] },
  { name: 'Cacao nóng', keys: ['cacao nong', 'cacao'] },
  { name: 'Croissant', keys: ['banh croissant', 'croissant'] },
  { name: 'Mousse chocolate', keys: ['mousse chocolate', 'mousse'] },
  { name: 'Bánh mì que pate', keys: ['banh mi que pate', 'banh mi que', 'banh my que', 'pate'] },
];
const MENU_TEXT = 'Menu quầy em: đồ uống có cafe đen đá, nâu đá, bạc xỉu, espresso, latte, cappuccino, trà đào, trà chanh, sinh tố bơ, cacao nóng. Bánh có croissant, mousse chocolate, bánh mì que pate. Anh chọn món nào, em làm liền.';

// Khẩu vị/tính chất đi kèm một món: quét đoạn chữ NGAY SAU món đó (tới trước
// món kế tiếp). Thứ tự ưu tiên: cụm dài trước, "đá/nóng" đứng riêng sau cùng
// (vd "latte đá" -> Latte + đá; "nâu đá ít đường" -> món đã gồm "đá" trong
// tên, đoạn sau chỉ còn "ít đường").
const TASTE_PATTERNS = [
  ['khong duong', 'không đường'],
  ['it duong', 'ít đường'],
  ['khong da', 'không đá'],
  ['it da', 'ít đá'],
  ['them sua', 'thêm sữa'],
  ['nhieu sua', 'nhiều sữa'],
  ['da', 'đá'],
  ['nong', 'nóng'],
];
function tasteIn(seg) {
  const s = ' ' + seg + ' ';
  for (const [k, label] of TASTE_PATTERNS) if (s.includes(' ' + k + ' ')) return label;
  return '';
}

// Tìm MỌI món trong menu xuất hiện trong tin nhắn (order nhiều món một lúc):
// trả [{ name, taste }] theo thứ tự xuất hiện. Ưu tiên key dài để 'nau da'
// thắng 'nau', và các món không được chồng lấn nhau.
function findItems(f) {
  const padded = ' ' + f + ' ';
  const hits = [];
  for (const item of MENU) {
    for (const k of item.keys) {
      let idx = padded.indexOf(' ' + k + ' ');
      while (idx >= 0) {
        hits.push({ name: item.name, start: idx + 1, end: idx + 1 + k.length, len: k.length });
        idx = padded.indexOf(' ' + k + ' ', idx + 1);
      }
    }
  }
  hits.sort((a, b) => b.len - a.len || a.start - b.start);
  const taken = [];
  const chosen = [];
  for (const h of hits) {
    if (taken.some(([s, e]) => h.start < e && s < h.end)) continue;
    taken.push([h.start, h.end]);
    chosen.push(h);
  }
  chosen.sort((a, b) => a.start - b.start);
  return chosen.map((h, i) => {
    const segEnd = i + 1 < chosen.length ? chosen[i + 1].start : Math.min(padded.length, h.end + 16);
    return { name: h.name, taste: tasteIn(padded.slice(h.end, segEnd)) };
  });
}

/* ================= Bộ lọc tin vô nghĩa (rẻ, phía server) ================= */
// Theo kế hoạch: ký tự rác/gõ loạn, trùng lặp nguyên văn tin trước, spam.
// Từ đệm bình thường ("ừ", "ok"...) KHÔNG tính là vô nghĩa.
const FILLER_OK = new Set(['u', 'um', 'ok', 'vâng', 'vang', 'e', 'oi', 'ha', 'hihi', 'hehe']);
function isNonsense(text, prevFolded) {
  const f = fold(text).trim();
  if (!f) return true;
  if (!/[a-z0-9]/.test(f)) return true; // toàn ký tự rác / emoji / dấu câu
  if (FILLER_OK.has(f)) return false;
  if (prevFolded && f === prevFolded) return true; // gửi trùng nguyên văn tin trước
  if (/(.)\1{4,}/.test(f)) return true; // một ký tự lặp >= 5 lần: "zzzzzz", "aaaaa"
  const letters = f.replace(/[^a-z]/g, '');
  if (letters.length >= 5 && !/[aeiouy]/.test(letters)) return true; // gõ loạn toàn phụ âm
  if (f.length <= 1) return true; // 1 ký tự lẻ không thuộc nhóm từ đệm
  return false;
}

/* ================= Não kịch bản v1 =================
   reply(ctx) -> { text, end?, items?, serve? }
   ctx: { text (gốc), f (đã fold), name, mem, turns, live }
   live: dữ kiện sống của sảnh do hallRoom truyền vào qua hooks.live()
   ({ count, names } — chỉ tính NGƯỜI CHƠI, không tính NPC), null nếu thiếu.
   Đây là điểm thay thế duy nhất khi nâng lên API mô hình. */
function greeting(mem, name) {
  if (mem && mem.visits >= 2) {
    if (mem.lastItem) {
      const taste = mem.lastTaste ? ' ' + mem.lastTaste : '';
      return `Anh ${name} quay lại rồi. Vẫn ${mem.lastItem}${taste} như cũ, hay hôm nay đổi món khác?`;
    }
    return `Anh ${name} quay lại rồi. Hôm nay uống gì?`;
  }
  return `Chào ${name}, lần đầu ghé quầy em thì phải. Em là Mây, pha chế ở quầy cafe này. Cần tỉnh táo thì đen đá, muốn nhẹ nhàng thì bạc xỉu.`;
}

// Nhánh (b) hiện tại: fallback trung thực khi không bắt được ý nào thuộc
// vùng tra cứu/hành động. TUYỆT ĐỐI không bắn chuyện phiếm đóng hộp lạc đề
// (câu chuyện cây cối ở bản cũ chính là lỗi Diego bắt được 07/12/2026).
const FALLBACKS = [
  'Câu đó em chưa rõ ý anh. Anh nói rõ hơn một chút — còn gọi món, xem menu, hay hỏi đường trong sảnh thì em giúp được ngay.',
  'Em chưa hiểu ý anh lắm. Mình quay lại chuyện quầy: anh gọi món, xem menu, hay cần em chỉ đường tới chỗ nào trong sảnh?',
];

function reply(ctx) {
  const known = answerKnown(ctx);
  if (known) return known;
  // Nhánh (b) trò chuyện tự do: sau này thay bằng lời gọi mô hình AI.
  return { text: FALLBACKS[Math.abs(ctx.turns) % FALLBACKS.length] };
}

// Nhánh (a): tra cứu / hành động xác định. Không khớp ý nào -> null.
function answerKnown(ctx) {
  const { f, name, mem, turns } = ctx;
  const has = (...words) => words.some((w) => f.includes(w));

  // Tạm biệt -> kết thúc phiên tử tế
  if (/\b(tam biet|bye|di day|ve day|di truoc day)\b/.test(f)) {
    return { text: 'Anh đi cẩn thận. Khi nào rảnh ghé quầy em.', end: true };
  }

  // Gọi món: xác nhận ĐỦ mọi món trong tin nhắn (kèm khẩu vị từng món) +
  // ghi nhớ. "1 bánh mỳ que với 1 latte đá" -> cả hai món đều được nhắc,
  // không nuốt món nào.
  const found = findItems(f);
  if (found.length) {
    const parts = found.map((x) => x.name + (x.taste ? ' ' + x.taste : ''));
    const list = parts.length === 1 ? parts[0]
      : parts.slice(0, -1).join(', ') + ' với ' + parts[parts.length - 1];
    const sameSingle = found.length === 1 && mem && mem.lastItem === found[0].name
      && (!found[0].taste || mem.lastTaste === found[0].taste);
    const text = sameSingle
      ? `${list} — vẫn như cũ. Để em làm liền.`
      : `${list}, có ngay. Anh ngồi đợi em một chút.`;
    return { text, items: found, serve: true };
  }

  // Hỏi món tủ / gợi ý
  if (has('goi y', 'mon nao ngon', 'ngon nhat', 'dac biet nhat')) {
    const h = new Date().getHours();
    if (h < 11) return { text: 'Buổi sáng anh thử cafe đen đá cho tỉnh táo. Khách quen của em hay gọi món đó nhất vào giờ này.' };
    if (h < 18) return { text: 'Giờ này bạc xỉu là hợp — nhẹ mà vẫn có vị cafe. Anh thử một ly xem.' };
    return { text: 'Tối rồi, anh thử cacao nóng cho nhẹ nhàng. Cafe giờ này uống vào khó ngủ.' };
  }

  // Xem menu
  if (has('menu', 'thuc don', 'co nhung mon nao', 'co mon gi', 'ban nhung gi')) {
    return { text: MENU_TEXT };
  }

  // Có động từ gọi món mà không khớp món nào -> ngoài menu / chưa rõ món
  if (/\b(cho|lay|goi|them|order)\b/.test(f) || /\b(mot|1|hai|2)\s+(ly|cai|phan|o)\b/.test(f)) {
    const rest = f.replace(/\b(cho|lay|goi|them|order|anh|em|minh|chi|mot|hai|ly|cai|phan|o|di|voi|nhe|nha)\b/g, ' ').trim();
    if (rest.length > 2) {
      return { text: 'Món đó quầy em không có. Anh xem menu rồi chọn món khác, em làm liền.' };
    }
    return { text: 'Anh muốn gọi món nào? Anh nói tên món trong menu, em làm ngay.' };
  }

  // Khách vừa thua lỗ -> an ủi chín chắn. Phrasing dưới đây là THAM CHIẾU từ
  // hồ sơ đã duyệt (không phải kịch bản phải bám từng chữ): khuyên nghỉ + một
  // câu thấu đáo, KHÔNG mời nước mặc định, KHÔNG tư vấn. 2 biến thể xoay vòng
  // theo lượt để đỡ lặp máy móc.
  if (/\b(thua|chay|am)\b/.test(f) || /\b(lo|mat) (qua|roi|nang|lam|het)\b/.test(f)
    || has('cat lo', 'toang roi', 'do het')) {
    const variants = [
      'Vậy thì nghỉ tí đi anh. Đừng cố quá mà không suy nghĩ thấu đáo.',
      'Ngày không suôn sẻ thì dừng sớm một chút cũng tốt. Anh ngồi nghỉ đi, đầu óc thoải mái rồi tính tiếp.',
    ];
    return { text: variants[Math.abs(turns) % variants.length] };
  }
  // Khách buồn / mệt / chán / xui (chưa hẳn chuyện thua lỗ)
  if (has('buon', 'ap luc', 'stress') || /\b(chan|met|duoi|xui) (qua|lam|moi)\b/.test(f) || /\bnan\b/.test(f)) {
    const variants = [
      'Em không theo dõi mấy cái đó nên không hiểu hết, mà thấy anh không vui là em biết rồi. Mình nghỉ một lúc đi anh.',
      'Mình nghỉ một lúc đi anh. Người đang mệt thì làm gì cũng khó suôn sẻ.',
    ];
    return { text: variants[Math.abs(turns) % variants.length] };
  }

  // Hỏi chuyện đầu tư / giá -> né đúng LIMITS
  if (has('hoc trade', 'day anh trade', 'hoc dau tu', 'ru anh dau tu')) {
    return { text: 'Em có nghe mọi người nói qua, mà thấy không hợp với mình nên thôi. Em hợp với cafe hơn.' };
  }
  if (has('gia vang', 'gia btc', 'gia eur', 'xau', 'btc', 'bitcoin', 'coin', 'chung khoan', 'stock',
    'chi bao', 'elliott', 'ichimoku', 'phan tich', 'du doan', 'vao lenh', 'long hay short',
    'mua hay ban', 'len hay xuong', 'dau tu', 'lenh')) {
    return { text: 'Mấy chuyện đó em không rành. Anh xem màn hình lớn ở sân khấu, hoặc hỏi mấy anh pro trong sảnh sẽ chắc hơn.' };
  }

  // Hỏi về đời tư của Mây — chỉ trong danh sách IDENTITY cho phép
  if (has('nha o dau', 'que o dau', 'que em', 'nha em o')) {
    return { text: 'Cái đó em xin giữ riêng. Mình nói chuyện cafe thì vui hơn.' };
  }
  if (has('nguoi yeu', 'ban trai', 'co chong', 'lay chong')) {
    return { text: 'Em có người yêu rồi, còn chuyện xa hơn thì chưa tính.' };
  }
  if (has('chi em', 'gia dinh', 'bo me', 'anh chi em')) {
    return { text: 'Nhà em có hai chị em, em là chị. Em gái em đang học năm nhất đại học. Bố mẹ em vẫn đi làm — một người kinh doanh, một người làm văn phòng.' };
  }
  if (has('hoc gi', 'tot nghiep', 'hoc truong', 'nganh gi', 'hoc nganh')) {
    return { text: 'Em tốt nghiệp Quản trị Kinh doanh. Ra trường em làm pha chế, thấy hợp nên theo tới giờ.' };
  }
  if (has('bao nhieu tuoi', 'may tuoi', 'tuoi')) {
    return { text: 'Em 26 tuổi.' };
  }
  if (has('ten gi', 'em ten', 'ten la gi')) {
    return { text: 'Em là Mây, pha chế ở quầy cafe này.' };
  }
  if (has('uoc mo', 'du dinh', 'sau nay', 'tuong lai')) {
    return { text: 'Em dành dụm để sau này mở một quán cafe nhỏ của riêng mình. Còn bây giờ em lo tốt cho quầy này đã.' };
  }
  if (has('thich gi', 'so thich')) {
    return { text: 'Em thích pha món mới, được khách khen đồ uống, với chăm chậu cây nhỏ ở quầy.' };
  }

  // Chủ sảnh / AI — trả lời thẳng, ngắn
  if (has('nomikk', 'chu sanh', 'ai tao ra sanh', 'ai lam ra sanh', 'admin la ai')) {
    return { text: 'Anh nomikk là chủ sảnh này.' };
  }
  if (/(co phai|phai khong).{0,12}\b(ai|robot)\b/.test(f) || /\b(em|may) la (ai|robot)\b/.test(f)
    || has('nguoi that hay la ai', 'la nguoi that khong', 'co phai robot')) {
    return { text: 'Em là AI của sảnh này. Nhưng cafe thì em pha đàng hoàng.' };
  }

  // Câu hỏi SỰ THẬT về sảnh -> trả lời bằng dữ kiện sống (hooks.live từ
  // hallRoom: số NGƯỜI CHƠI đang online + tên hiển thị), không bịa.
  if (has('dong nguoi', 'dong khong', 'co dong', 'sanh dong', 'sanh vang', 'vang khong',
    'bao nhieu nguoi', 'may nguoi', 'co ai trong sanh', 'ai dang o sanh', 'ai dang choi', 'co nhung ai')) {
    const live = ctx.live;
    if (live && live.count > 0) {
      const others = (live.names || []).filter((n) => n !== name);
      if (others.length === 0) {
        return { text: 'Giờ sảnh vắng, mới có mình anh ghé thôi. Anh ngồi chơi, cần gì cứ gọi em.' };
      }
      if (live.count <= 4) {
        return { text: `Sảnh đang có ${live.count} người chơi. Ngoài anh còn có ${others.join(', ')}. Chưa đông lắm đâu anh.` };
      }
      return { text: `Hôm nay sảnh đông, đang có ${live.count} người chơi trong sảnh. Anh cần gì cứ gọi em.` };
    }
    return { text: 'Em đứng ở quầy nên không đếm hết được. Anh nhìn quanh sảnh là thấy ngay.' };
  }
  if (has('may gio', 'gio la may', 'bay gio la may')) {
    const t = new Date().toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false });
    return { text: `Giờ là ${t} rồi anh.` };
  }

  // Chỉ đường trong sảnh (theo WORLD)
  if (has('ke sach', 'doc sach', 'sach o dau')) {
    return { text: 'Kệ sách ở khu lounge phía đông, cạnh mấy ghế sofa. Anh tới gần kệ rồi bấm E là mở xem được.' };
  }
  if (has('kho dung cu', 'kho o dau', 'dung cu')) {
    return { text: 'Kho dụng cụ áp tường phía tây, gần sân khấu. Đó là chỗ nhân viên lấy đồ làm việc, khách ít khi cần tới.' };
  }
  if (has('man hinh', 'san khau', 'bieu do', 'xem chart', 'xem gia o dau')) {
    return { text: 'Sân khấu ở phía trước sảnh, ba màn hình lớn treo ở đó: vàng, EURUSD với Bitcoin, đều là nến 15 phút. Anh ra khu ghế họp ngồi xem là rõ nhất.' };
  }
  if (has('lounge', 'sofa', 'nghi ngoi', 'thu gian', 'ngoi nghi')) {
    return { text: 'Khu lounge ở phía đông sảnh, có bàn dài với sofa. Ngồi nghỉ ở đó thoải mái, cạnh đó là kệ sách.' };
  }
  if (has('ghe ngoi', 'khu hop', 'ngoi o dau', 'cho ngoi')) {
    return { text: 'Khu họp ở giữa sảnh, ghế xếp hàng hướng về sân khấu. Anh tới gần ghế rồi bấm E là ngồi được.' };
  }
  if (has('quay cafe', 'quay o dau', 'ca phe o dau', 'cafe o dau')) {
    return { text: 'Quầy cafe ở ngay đây, phía tây sảnh. Em đứng trước quầy, anh cần gì cứ gọi.' };
  }
  if (has('o dau', 'cho nao', 'duong nao', 'chi duong', 'gioi thieu sanh', 'sanh co gi', 'lan dau toi sanh')) {
    return { text: 'Sảnh này dễ đi lắm: sân khấu với màn hình lớn ở phía trước, khu họp ở giữa, quầy cafe phía tây, lounge với kệ sách phía đông. Anh muốn tới chỗ nào, em chỉ kỹ hơn.' };
  }

  // Chào hỏi / cảm ơn / khen
  if (/^(xin chao|chao|hello|hi|alo|hey)\b/.test(f)) {
    if (mem && mem.lastItem) return { text: `Chào anh ${name}. Vẫn ${mem.lastItem} như cũ, hay hôm nay đổi món?` };
    return { text: `Chào anh ${name}. Hôm nay uống gì?` };
  }
  if (has('cam on', 'thanks', 'thank')) {
    return { text: 'Không có gì. Anh cần gì thêm cứ gọi em.' };
  }
  if (has('ngon', 'pha kheo', 'kheo tay')) {
    return { text: 'Anh khen là em vui rồi. Lần sau ghé, em pha y như vậy.' };
  }

  // Không khớp ý nào thuộc vùng tra cứu/hành động -> null, để reply() xử lý
  // bằng nhánh (b).
  return null;
}

/* ================= Quản lý phiên (tối đa MAX_SESSIONS phiên song song) =================
   Nâng cấp 08/12/2026 (Diego duyệt): Mây tiếp tối đa 3 khách CÙNG LÚC thay
   vì khóa 1-1 như trước. Mỗi phiên là một object độc lập trong Map theo
   sessionId (history, hẹn giờ, lượt, degrade API... đều theo phiên); luật
   từng phiên giữ nguyên 100%: idle 2 phút + nhắc 90s, tạm rời 60s, trần
   30 lượt/20 phút, vô nghĩa/cooldown theo NGƯỜI CHƠI. Một tài khoản chỉ
   giữ 1 phiên (mở lại = resume). Đầy 3 khe -> người mới nhận 'busy';
   admin mở khi đầy -> cắt phiên thường cũ nhất để lấy khe. Client rời
   phòng (disconnect) -> phiên kết thúc và nhả khe ngay. */
function createMay(hooks) {
  const sessions = new Map(); // sessionId -> phiên đang sống
  const byUsername = new Map(); // username -> phiên của tài khoản đó
  const cooldowns = new Map(); // username -> mốc hết cooldown (theo người chơi, không theo phiên)
  // Inbox chế độ não Muse: phong bì đang chờ Muse trả lời (chỉ dùng khi
  // BRAIN_CLAUDE). Mỗi phong bì: { id, kind: 'open'|'say', sessionId, username,
  // displayName, text, memory, live, history, ts } — sessionId trỏ đúng phiên
  // của nó, /npc/reply theo sessionId về đúng phiên dù nhiều phiên song song.
  const inbox = [];
  let envSeq = 0;

  const isLive = (s) => !!s && sessions.get(s.sessionId) === s;

  // busy = ĐÃ ĐẦY khe (active >= max); active/max cho client hiển thị
  // "đang tiếp x/3 khách" cho người đứng ngoài.
  const status = () => {
    const first = sessions.values().next().value;
    return {
      busy: sessions.size >= MAX_SESSIONS,
      active: sessions.size,
      max: MAX_SESSIONS,
      withName: first ? first.name : null,
    };
  };
  const broadcastStatus = () => hooks.broadcast('npc:status', status());

  // Hẹn giờ gắn với MỘT phiên: tự gỡ khỏi sổ khi chạy; endSession dọn toàn
  // bộ s.timers nên phiên đóng giữa chừng thì callback không chạy nữa —
  // không rò timer/bộ nhớ khi nhiều phiên mở/đóng liên tục.
  function later(s, ms, fn) {
    const t = setTimeout(() => { s.timers.delete(t); if (isLive(s)) fn(); }, ms);
    s.timers.add(t);
    return t;
  }

  function pushHistory(s, from, text) {
    s.history.push({ from, text, ts: Date.now() });
    if (s.history.length > 60) s.history.splice(0, s.history.length - 60);
  }

  // Đẩy một phong bì vào inbox cho Muse; mở đồng hồ chờ (giữ nhịp 4 phút)
  // nếu đây là phong bì đầu tiên đang chờ của phiên.
  function enqueue(s, env) {
    env.id = 'env_' + (++envSeq) + '_' + Date.now().toString(36);
    env.sessionId = s.sessionId;
    env.username = s.username;
    env.userKey = s.userKey;
    env.displayName = s.name;
    env.ts = Date.now();
    inbox.push(env);
    s.pendingEnvelopes += 1;
    if (s.pendingEnvelopes === 1) { s.brainSince = Date.now(); s.brainHoldSent = false; }
  }

  // Gỡ mọi phong bì của một phiên khỏi inbox (khi phiên đóng hoặc bị thay).
  function dropEnvelopes(sessionId) {
    for (let i = inbox.length - 1; i >= 0; i--) {
      if (inbox[i].sessionId === sessionId) inbox.splice(i, 1);
    }
  }

  function endSession(s, reason, opts = {}) {
    if (!isLive(s)) return;
    sessions.delete(s.sessionId);
    if (byUsername.get(s.username) === s) byUsername.delete(s.username);
    for (const t of s.timers) clearTimeout(t);
    s.timers.clear();
    dropEnvelopes(s.sessionId); // phiên đóng -> phong bì mồ côi phải rơi theo
    if (reason === 'nonsense') cooldowns.set(s.username, Date.now() + COOLDOWN_MS);
    if (!opts.silent) {
      try { hooks.send(s.sessionId, 'npc:closed', { reason, text: opts.text || '' }); } catch { /* client đã rời */ }
    }
    broadcastStatus();
  }

  function deliver(s, payload) {
    // Trễ 0.5–1.1s cho giống người đang trả lời; phiên đóng giữa chừng thì bỏ.
    s.pending = true;
    later(s, 500 + Math.random() * 600, () => {
      s.pending = false;
      pushHistory(s, 'may', payload.text);
      try { hooks.send(s.sessionId, 'npc:reply', payload); } catch { /* bỏ qua */ }
    });
  }

  // Một lượt trả lời bằng engine kịch bản — tách thành hàm riêng để nhánh
  // degrade của não MWAPI dùng chung đúng một đường với chế độ scripted.
  // Engine là hàm thuần theo ctx (không giữ state toàn cục) nên chạy song
  // song cho nhiều phiên không lẫn nhau.
  function scriptedSay(s, text, f) {
    const mem = memOf(s.userKey);
    const live = typeof hooks.live === 'function' ? hooks.live() : null;
    const r = reply({ text, f, name: s.name, mem, turns: s.turns, live });
    if (r.items && r.items.length) {
      const last = r.items[r.items.length - 1];
      mem.lastItem = last.name;
      mem.lastTaste = last.taste || '';
      mem.lastVisit = new Date().toISOString();
      saveMemory();
    }
    deliver(s, { text: r.text, serve: !!r.serve });
    if (r.end) later(s, 1300, () => endSession(s, 'bye'));
  }

  // Chuyển lịch sử phiên -> messages cho Anthropic Messages API: tối đa 10
  // tin gần nhất (tin mới của khách đã nằm cuối history), bỏ tin assistant ở
  // đầu, gộp các tin cùng vai liên tiếp — API yêu cầu bắt đầu bằng user và
  // các vai xen kẽ.
  function toApiMessages(s) {
    const raw = s.history.slice(-10).map((h) => ({
      role: h.from === 'player' ? 'user' : 'assistant',
      content: h.text,
    }));
    const out = [];
    for (const m of raw) {
      if (!out.length && m.role === 'assistant') continue;
      const last = out[out.length - 1];
      if (last && last.role === m.role) last.content += '\n' + m.content;
      else out.push({ role: m.role, content: m.content });
    }
    return out;
  }

  // Một lượt não MWAPI (bất đồng bộ): đóng gói system prompt (hồ sơ chưng
  // cất + ngữ cảnh sống) và lịch sử CỦA PHIÊN ĐÓ, gọi API (mỗi call độc lập,
  // brain không giữ state của request đang bay), đưa text về đúng phiên.
  // Trong lúc chờ, tick() cho idle đứng yên. Lỗi/timeout/trả rỗng -> câu dự
  // phòng cơ học trong vai + tăng fail streak CỦA PHIÊN ĐÓ; đủ 3 lần liên
  // tiếp -> riêng phiên đó degrade về scripted tới khi đóng (say() rẽ nhánh).
  function mwapiTurn(s, kind) {
    s.apiPending = true;
    s.apiSince = Date.now();
    const system = npcProfile.buildSystemPrompt({
      name: s.name,
      username: s.username,
      memory: memorySnapshot(s.userKey),
      live: typeof hooks.live === 'function' ? hooks.live() : null,
    });
    const messages = kind === 'open'
      ? [{ role: 'user', content: MWAPI_OPEN_MSG }]
      : toApiMessages(s);
    mwapiBrain.ask({ system, messages }).then((text) => {
      if (!isLive(s)) return; // phiên đã đóng/thay trong lúc chờ
      s.apiPending = false;
      s.apiFailStreak = 0;
      s.lastActiveAt = Date.now(); // từ đây là lượt của khách
      s.reminded = false;
      pushHistory(s, 'may', text);
      try { hooks.send(s.sessionId, 'npc:reply', { text }); } catch { /* client đã rời */ }
    }).catch((err) => {
      if (!isLive(s)) return;
      s.apiPending = false;
      s.apiFailStreak += 1;
      console.warn(`[npc-may] MWAPI lỗi (lượt lỗi thứ ${s.apiFailStreak} trong phiên của ${s.username}):`, err && err.message);
      if (s.apiFailStreak >= 3 && !s.apiDegraded) {
        s.apiDegraded = true;
        console.warn(`[npc-may] MWAPI lỗi 3 lượt liên tiếp — phiên của ${s.username} degrade về não kịch bản tới khi đóng phiên.`);
      }
      s.lastActiveAt = Date.now();
      s.reminded = false;
      const text = MWAPI_FALLBACKS[Math.abs(s.turns) % MWAPI_FALLBACKS.length];
      pushHistory(s, 'may', text);
      try { hooks.send(s.sessionId, 'npc:reply', { text }); } catch { /* client đã rời */ }
    });
  }

  function open({ sessionId, username, userKey, displayName, role }) {
    // userKey = khóa trí nhớ ổn định ('db:<id>' hoặc username); thiếu thì
    // rơi về username như hành vi cũ.
    userKey = userKey || username;
    const now = Date.now();
    if (cooldowns.get(username) > now) {
      hooks.send(sessionId, 'npc:error', { code: 'cooldown', msg: 'Mình vừa nói chuyện xong, anh cho em nghỉ một chút rồi quay lại sau.' });
      return false;
    }
    cooldowns.delete(username); // mốc cooldown đã hết hạn -> dọn khỏi Map
    // Resume: tài khoản ĐÃ có phiên (kể cả đang tạm rời) -> vào lại đúng
    // phiên cũ, KHÔNG chiếm thêm khe. Client reconnect mang sessionId mới
    // thì phiên (và phong bì inbox của nó) chuyển sang sessionId mới.
    const mine = byUsername.get(username);
    if (mine) {
      if (mine.sessionId !== sessionId) {
        sessions.delete(mine.sessionId);
        for (const e of inbox) if (e.sessionId === mine.sessionId) e.sessionId = sessionId;
        mine.sessionId = sessionId;
        sessions.set(sessionId, mine);
      }
      mine.awayUntil = 0;
      mine.lastActiveAt = now;
      hooks.send(sessionId, 'npc:opened', { resumed: true, greeting: '', history: mine.history });
      return true;
    }
    if (sessions.size >= MAX_SESSIONS) {
      if (role === 'admin') {
        // Admin cắt ngang khi đầy khe: đóng phiên KHÔNG phải của admin cũ
        // nhất (đúng quy trình kết thúc + báo cho người bị cắt) để lấy khe.
        let oldest = null;
        for (const cand of sessions.values()) {
          if (cand.username === username) continue;
          if (!oldest || cand.startedAt < oldest.startedAt) oldest = cand;
        }
        if (oldest) {
          try { hooks.send(oldest.sessionId, 'npc:reply', { text: 'Em xin phép ngắt một chút, anh nomikk đang cần gặp em. Anh ghé lại sau.', kind: 'system' }); } catch { /* bỏ qua */ }
          endSession(oldest, 'admin');
        }
      }
      if (sessions.size >= MAX_SESSIONS) {
        hooks.send(sessionId, 'npc:error', { code: 'busy', msg: 'Mây đang trò chuyện với người khác' });
        return false;
      }
    }
    const mem = memOf(userKey);
    mem.visits += 1;
    mem.lastVisit = new Date().toISOString();
    saveMemory();
    const s = {
      sessionId, username, userKey, name: displayName, role,
      turns: 0, startedAt: now, lastActiveAt: now, awayUntil: 0,
      nonsenseStreak: 0, lastFolded: '', reminded: false, jokedSpam: false, pending: false,
      history: [], pendingEnvelopes: 0, brainSince: 0, brainHoldSent: false,
      apiPending: false, apiSince: 0, apiFailStreak: 0, apiDegraded: false,
      timers: new Set(),
    };
    sessions.set(sessionId, s);
    byUsername.set(username, s);
    if (BRAIN_MWAPI) {
      // Chế độ não MWAPI: câu chào mở phiên do API soạn (kèm trí nhớ khách
      // trong system prompt) — client mở bảng trống, câu chào tới ngay sau
      // qua 'npc:reply' như các lượt khác.
      hooks.send(sessionId, 'npc:opened', { resumed: false, greeting: '', history: [], brain: true });
      mwapiTurn(s, 'open');
    } else if (BRAIN_CLAUDE) {
      // Chế độ não Muse: cả câu chào mở phiên cũng là một lượt của Muse.
      // Đóng gói phong bì 'open' (kèm trí nhớ khách + dữ kiện sống) — client
      // mở bảng trống, câu chào tới sau qua POST /npc/reply như tin của Mây.
      enqueue(s, {
        kind: 'open',
        text: '',
        note: 'Khách vừa tới quầy và mở phiên trò chuyện. Hãy chào khách trong vai Mây, dùng trí nhớ khách đính kèm nếu có.',
        memory: memorySnapshot(userKey),
        live: typeof hooks.live === 'function' ? hooks.live() : null,
        history: [],
      });
      hooks.send(sessionId, 'npc:opened', { resumed: false, greeting: '', history: [], brain: true });
    } else {
      const greet = greeting(mem, displayName);
      pushHistory(s, 'may', greet);
      hooks.send(sessionId, 'npc:opened', { resumed: false, greeting: greet, history: s.history });
    }
    broadcastStatus();
    return true;
  }

  function say(sessionId, rawText) {
    const s = sessions.get(sessionId);
    if (!s) {
      hooks.send(sessionId, 'npc:error', { code: 'no-session', msg: 'Chưa mở phiên nói chuyện với Mây' });
      return;
    }
    const text = String(rawText || '').trim().slice(0, 300);
    if (!text || s.pending || s.apiPending) return;
    s.awayUntil = 0;
    s.lastActiveAt = Date.now();
    s.reminded = false;
    s.turns += 1;
    pushHistory(s, 'player', text);

    if (s.turns > MAX_TURNS) {
      deliver(s, { text: 'Mình nói chuyện khá lâu rồi, em phải quay lại việc ở quầy. Khi khác anh ghé tiếp.', kind: 'system' });
      later(s, 1300, () => endSession(s, 'cap'));
      return;
    }

    const f = fold(text);
    if (isNonsense(text, s.lastFolded)) {
      s.nonsenseStreak += 1;
      if (s.nonsenseStreak >= NONSENSE_LIMIT) {
        deliver(s, { text: 'Em phải quay lại việc ở quầy rồi. Khi nào cần, anh ghé lại nói chuyện tiếp.', kind: 'system' });
        later(s, 1300, () => endSession(s, 'nonsense'));
        return;
      }
      if (!s.jokedSpam) {
        s.jokedSpam = true;
        deliver(s, { text: 'Mình nói ngắn gọn thôi anh — nói nhiều anh admin tốn tiền đó. Anh cần gì ở quầy, cứ nói thẳng với em.' });
      } else if (s.nonsenseStreak % 2 === 0) {
        deliver(s, { text: 'Em chưa hiểu ý anh. Mình quay lại chuyện quầy — anh gọi món hay cần em chỉ đường trong sảnh?' });
      } else {
        deliver(s, { text: 'Câu đó em chịu. Anh nói cách khác thử xem.' });
      }
      s.lastFolded = f;
      return;
    }
    s.nonsenseStreak = 0;
    s.lastFolded = f;

    if (BRAIN_MWAPI && !s.apiDegraded) {
      // Chế độ não MWAPI: câu trả lời do API soạn, nhưng GHI NHỚ món quen
      // vẫn chạy bằng matcher xác định của engine kịch bản (giống hệt
      // scripted): khách gọi món rõ ràng -> cập nhật món quen + khẩu vị.
      const found = findItems(f);
      if (found.length) {
        const mem = memOf(s.userKey);
        const last = found[found.length - 1];
        mem.lastItem = last.name;
        mem.lastTaste = last.taste || '';
        mem.lastVisit = new Date().toISOString();
        saveMemory();
      }
      mwapiTurn(s, 'say');
      return;
    }

    if (BRAIN_CLAUDE) {
      // Chế độ não Muse: MỌI nội dung trò chuyện chuyển về Muse — server
      // không tự trả lời. Đóng gói phong bì kèm ngữ cảnh sống (trí nhớ khách,
      // dữ kiện sảnh, lịch sử gần của phiên) rồi chờ POST /npc/reply.
      const openIdx = inbox.findIndex((e) => e.sessionId === s.sessionId && e.kind === 'open');
      if (openIdx >= 0) {
        // Phong bì chào còn treo mà khách đã nói trước: gỡ phong bì 'open' —
        // Muse thấy tin này kèm lịch sử sẽ chào và trả lời gộp trong một lượt.
        inbox.splice(openIdx, 1);
        s.pendingEnvelopes = Math.max(0, s.pendingEnvelopes - 1);
      }
      const sayEnv = inbox.find((e) => e.sessionId === s.sessionId && e.kind === 'say');
      if (sayEnv) {
        // Đang chờ trả lời mà khách gửi thêm (client thường đã khóa ô nhập):
        // gộp vào phong bì đang chờ, không mở lượt song song.
        sayEnv.text += '\n' + text;
        sayEnv.history = s.history.slice(-10);
        sayEnv.ts = Date.now();
      } else {
        enqueue(s, {
          kind: 'say',
          text,
          memory: memorySnapshot(s.userKey),
          live: typeof hooks.live === 'function' ? hooks.live() : null,
          history: s.history.slice(-10),
        });
      }
      return;
    }

    // Chế độ kịch bản (mặc định) — hoặc phiên MWAPI đã degrade sau 3 lượt
    // API lỗi liên tiếp: engine kịch bản trả lời như cũ.
    scriptedSay(s, text, f);
  }

  function away(sessionId) {
    const s = sessions.get(sessionId);
    if (s && !s.awayUntil) s.awayUntil = Date.now() + AWAY_MS;
  }

  function end(sessionId) {
    const s = sessions.get(sessionId);
    if (s) endSession(s, 'self');
  }

  // Client rời phòng (disconnect): kết thúc ngay và nhả khe — khác với
  // đóng bảng/đi xa (chỉ "tạm rời" 60s rồi quay lại đúng phiên cũ).
  function onLeave(sessionId) {
    const s = sessions.get(sessionId);
    if (s) endSession(s, 'leave', { silent: true });
  }

  // Gọi mỗi giây từ hallRoom: duyệt TỪNG phiên (chụp danh sách trước vì
  // endSession sửa Map ngay trong vòng lặp).
  function tick(now) {
    if (!sessions.size) return;
    for (const s of [...sessions.values()]) tickSession(s, now);
  }

  function tickSession(s, now) {
    if (!isLive(s)) return;
    if (s.awayUntil) {
      if (now > s.awayUntil) endSession(s, 'away');
      return;
    }
    if (now - s.startedAt > SESSION_MAX_MS) {
      try { hooks.send(s.sessionId, 'npc:reply', { text: 'Mình nói chuyện khá lâu rồi, em phải quay lại việc ở quầy. Khi khác anh ghé tiếp.', kind: 'system' }); } catch { /* bỏ qua */ }
      endSession(s, 'cap');
      return;
    }
    if (BRAIN_MWAPI && s.apiPending) {
      // Đang chờ API trả lời (timeout 20s ở tầng gọi): đồng hồ idle đứng yên
      // như chế độ chờ Muse. Quá 60s mà promise chưa settle (bất thường)
      // thì tự nhả cờ để phiên không treo vĩnh viễn.
      if (now - s.apiSince > 60 * 1000) s.apiPending = false;
      return;
    }
    if (BRAIN_CLAUDE && s.pendingEnvelopes > 0) {
      // Đang chờ Muse trả lời: đồng hồ idle KHÔNG chạy (nó chỉ chạy khi tới
      // lượt khách lên tiếng). Phong bì chờ quá 4 phút -> một câu giữ nhịp cơ
      // học (kind 'remind' để client không mở khóa ô nhập), phiên vẫn mở và
      // phong bì vẫn nằm trong inbox chờ Muse vào ca trả lời tiếp.
      if (!s.brainHoldSent && now - s.brainSince > BRAIN_HOLD_MS) {
        s.brainHoldSent = true;
        pushHistory(s, 'may', BRAIN_HOLD_TEXT);
        try { hooks.send(s.sessionId, 'npc:reply', { text: BRAIN_HOLD_TEXT, kind: 'remind' }); } catch { /* bỏ qua */ }
      }
      return;
    }
    const idle = now - s.lastActiveAt;
    if (idle > IDLE_END_MS) {
      try { hooks.send(s.sessionId, 'npc:reply', { text: 'Chắc anh đang bận. Em đóng phiên ở đây, khi nào rảnh mình nói chuyện tiếp.', kind: 'system' }); } catch { /* bỏ qua */ }
      endSession(s, 'idle');
    } else if (idle > IDLE_REMIND_MS && !s.reminded) {
      s.reminded = true;
      try { hooks.send(s.sessionId, 'npc:reply', { text: 'Anh còn đó không? Em vẫn ở quầy, cần gì cứ nói em.', kind: 'remind' }); } catch { /* bỏ qua */ }
    }
  }

  // --- Cầu nối cho Muse (qua npcBridge + endpoint admin trong index.js) ---
  // Danh sách phong bì đang chờ (bản sao để bên ngoài không sửa được inbox).
  function brainList() {
    return inbox.map((e) => ({ ...e, history: (e.history || []).slice() }));
  }

  // Muse trả lời một lượt: đưa text vào ĐÚNG phiên mang sessionId đó như
  // tin của Mây, gỡ phong bì lâu nhất của phiên khỏi inbox. Phiên đã đóng /
  // không có phong bì chờ -> { ok: false } để endpoint trả 410.
  function brainReply(sessionId, rawText) {
    const text = String(rawText || '').trim().slice(0, 1000);
    if (!text) return { ok: false, error: 'empty-text' };
    const s = sessions.get(sessionId);
    if (!s) return { ok: false, error: 'session-gone' };
    const idx = inbox.findIndex((e) => e.sessionId === sessionId);
    if (idx < 0) return { ok: false, error: 'no-pending' };
    inbox.splice(idx, 1);
    s.pendingEnvelopes = Math.max(0, s.pendingEnvelopes - 1);
    if (s.pendingEnvelopes === 0) { s.brainSince = 0; s.brainHoldSent = false; }
    s.lastActiveAt = Date.now(); // từ đây là lượt của khách: idle chạy lại từ mốc này
    s.reminded = false;
    pushHistory(s, 'may', text);
    try { hooks.send(sessionId, 'npc:reply', { text }); } catch { /* client đã rời */ }
    return { ok: true };
  }

  return {
    open, say, away, end, onLeave, tick, status, POS: MAY_POS,
    brainEnabled: BRAIN_CLAUDE, brainMode: BRAIN_MODE, brainList, brainReply,
    hydrate: hydrateMemory, flushMemory: flushMemoryWrites,
  };
}

module.exports = { createMay, reply, greeting, isNonsense, fold, MAY_POS, addMemoryNote, memorySnapshot, hydrateMemory, flushMemoryWrites, _resetMemoryCache, BRAIN_CLAUDE, BRAIN_MWAPI, BRAIN_MODE, MAX_SESSIONS };
