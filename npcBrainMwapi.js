// Não MWAPI cho NPC Mây (NPC_BRAIN=mwapi): server gọi TRỰC TIẾP trạm trung
// chuyển MWAPI (api.mwapi.dev, Anthropic Messages API) để soạn câu trả lời,
// thay cho engine kịch bản và thay cho cầu nối Muse (NPC_BRAIN=claude).
// - POST {baseUrl}/v1/messages, Authorization: Bearer <MWAPI_KEY>,
//   anthropic-version: 2023-06-01, body { model, max_tokens, system, messages }.
// - Timeout mặc định 20s (AbortController); lỗi HTTP / trả rỗng / timeout
//   đều ném Error để npcMay.js xử lý bằng câu dự phòng + degrade an toàn.
// - MWAPI_BASE_URL cho phép trỏ vào mock server khi test (không dùng key thật).
// Đặc tính đã kiểm chứng (07/12/2026): trạm đội ~4.100 input token cố định
// mỗi lượt vào usage — chấp nhận, không xử lý ở đây.

const DEFAULT_BASE_URL = 'https://api.mwapi.dev';
const DEFAULT_MODEL = 'claude-haiku-4-5-20251001';
const DEFAULT_TIMEOUT_MS = 20 * 1000;

function configFromEnv(env = process.env) {
  return {
    apiKey: typeof env.MWAPI_KEY === 'string' ? env.MWAPI_KEY.trim() : '',
    model: (env.MWAPI_MODEL || DEFAULT_MODEL).trim(),
    baseUrl: (env.MWAPI_BASE_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, ''),
    timeoutMs: DEFAULT_TIMEOUT_MS,
  };
}

function createMwapiBrain(config) {
  const { apiKey, model, baseUrl, timeoutMs } = config;

  // ask({ system, messages, maxTokens }) -> Promise<string>
  // messages: [{ role: 'user'|'assistant', content }] đã chuẩn hóa bởi npcMay.
  async function ask({ system, messages, maxTokens = 300 }) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(baseUrl + '/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({ model, max_tokens: maxTokens, system, messages }),
        signal: ctrl.signal,
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error('MWAPI HTTP ' + res.status + (body ? ': ' + body.slice(0, 200) : ''));
      }
      const data = await res.json();
      const text = (Array.isArray(data && data.content) ? data.content : [])
        .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
        .map((b) => b.text)
        .join('')
        .trim()
        .slice(0, 1000);
      if (!text) throw new Error('MWAPI trả về nội dung rỗng');
      return text;
    } catch (e) {
      if (e && e.name === 'AbortError') throw new Error('MWAPI timeout sau ' + timeoutMs + 'ms');
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  return { ask, model, baseUrl };
}

module.exports = { createMwapiBrain, configFromEnv, DEFAULT_MODEL, DEFAULT_BASE_URL };
