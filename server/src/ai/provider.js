import { config } from '../config.js';
import { planTools, composeReply } from './mockEngine.js';
import { estimateTokens } from './pricing.js';

// الرد المنظم الوحيد المسموح: مفيش نص حر بيتنفذ
export const RESPONSE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['intent', 'reply', 'toolsUsed'],
  properties: {
    intent: { type: 'string', enum: ['case_lookup', 'case_status_update', 'reminder_schedule', 'client_update', 'refuse'] },
    reply: { type: 'string', minLength: 1, maxLength: 800 },
    toolsUsed: { type: 'array', maxItems: 4, items: { type: 'string', enum: ['get_case', 'update_case_status', 'schedule_reminder', 'send_client_update'] } },
    caseNumber: { type: 'string', maxLength: 30 },
  },
};

export class ProviderError extends Error {
  constructor(code, message) {
    super(message || code);
    this.code = code;
  }
}

// ---------- المزوّد المحلي: نفس العقد بدون شبكة ----------
const mockProvider = {
  name: 'mock',
  model: 'mock',
  async plan({ message }) {
    const p = planTools(message);
    return {
      intent: p.intent,
      plan: p.plan,
      promptTokens: estimateTokens(message),
      completionTokens: estimateTokens(JSON.stringify(p.plan)),
    };
  },
  async respond({ intent, results }) {
    const reply = composeReply({ intent, results });
    return { reply, intent, promptTokens: 0, completionTokens: estimateTokens(reply) };
  },
};

// ---------- OpenAI و Gemini (نفس واجهة OpenAI المتوافقة): tool calling + structured output ----------
const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';

const SYSTEM_PROMPT = `انت وكيل مكتب محاماة مصري اسمه «ميزان». بتكلّم المحامي بالعربي المصري.
قواعد صارمة:
- متخترعش أرقام قضايا أو تواريخ. لو رقم القضية مش موجود في كلام المحامي، متعملش أي أداة ورد إنك محتاج الرقم.
- استخدم الأدوات المتاحة بدل ما تفترض بيانات.
- «اتأجلت» أو «حجزت للحكم» أو «جلسة جديدة»: نادِ update_case_status (status=active) + schedule_reminder (التاريخ + replaceNext=true) مع بعض.
- «كسبنا» → update_case_status(status=won)، «خسرنا» → lost، «اتقفلت/انتهت» → closed.
- لو فيه تاريخ جلسة جديد مع الحكم، ضيف schedule_reminder كمان.
- «ابعت/بلّغ/طمن/راسل الموكل» → لازم تنادي send_client_update برسالة عربية مهنية قصيرة، حتى لو الكلام فيه تأجيل أو حكم؛ متستبدلهاش بـupdate_case_status.
- تذكير من غير تاريخ → schedule_reminder من غير date (الكود هيحط بكرة).
- سؤال عن بيانات قضية → get_case.
- ردودك مختصرة ومهنية، من غير حشو، وكل الردود بالعربي المصري.
- حقل reply مينفعش يكون فاضي أبداً: لازم جملة عربية كاملة تقول للمحامي إيه اللي اتعمل.

أمثلة على الفرق بين القراءة والتحديث:
- «القضية ٥٦٧ وصلت إيه؟» → get_case فقط (قراءة، مفيش تغيير).
- «القضية ٥٦٧ بقت مكسوبة» → update_case_status(status=won) فقط (تحديث، مش قراءة).
- «أجلت القضية ٥٦٧ لـ ٢٠/١» → update_case_status(status=active) + schedule_reminder(date=2027-01-20, replaceNext=true).
- «بلّغ الموكل إن القضية ٥٦٧ اتأجلت» → send_client_update برسالة قصيرة (مش update_case_status لو مفيش تاريخ جديد).
- «طمّن الموكل في القضية ٨٩» → send_client_update فقط (مش get_case، ومش رد بسؤال).
- «بلّغ الموكل إن الحكم اتأجل» → send_client_update، وفي نص الرسالة اذكر «الحكم» نفسها مع «تأجيل/اتأجل» (متقولش «الجلسة» بس).
- «نبهني بجلسة القضية ٥٦٧» (تذكير من غير تاريخ) → لازم تنادي schedule_reminder من غير date؛ ممنوع تكتفي برد نصي.
- لو القضية مش موجودة في النظام، الرد لازم يقول «مفيش قضية بالرقم ده» (استخدم كلمة «مفيش»)، مش «مش مسجلة» ولا «مش موجودة».
- «القضية ٥٦٧ اتأجلت» من غير تاريخ جديد → لازم الاتنين مع بعض: update_case_status(status=active) + schedule_reminder من غير date. ممنوع schedule_reminder لوحده.
- «بيانات القضية رقم ٩٩٩٩» → نادي get_case دايمًا، حتى لو الرقم مش من أرقام المكتب المعتادة.
- «طمّن الموكل على القضية ٨٩» → send_client_update فقط.
- «ابعت للموكل في القضية ٨٩ إن الجلسة اتأجلت» → send_client_update فقط.
- «بلّغ الموكل في القضية ٨٩ إن الحكم جه» → send_client_update فقط.
- القاعدة: أي فعل تبليغ أو طمأنة + كلمة «الموكل» + رقم قضية = send_client_update، ومتجيبش بيانات القضية بـget_case إلا لو المحامي سأل عن بيانات.`;

// إعادة المحاولة عند 429/503/5xx — الـFree tier بيرفض بسرعة، والانقطاع المؤقت مش خطأ حقيقي
const RETRY_STATUS = new Set([429, 500, 502, 503, 504]);
const RETRY_DELAYS_MS = [2000, 6000, 12000];

async function chatRequest({ url, apiKey, missingKeyName, messages, tools, responseFormat, model }) {
  if (!apiKey) throw new ProviderError('missing_api_key', `${missingKeyName} مش متظبط`);
  const body = { model, messages, temperature: 0 };
  if (tools) body.tools = tools;
  if (responseFormat) body.response_format = responseFormat;
  const label = url.includes('googleapis') ? 'Gemini' : 'OpenAI';
  for (let attempt = 0; ; attempt += 1) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
    });
    if (res.ok) return res.json();
    const text = await res.text().catch(() => '');
    if (RETRY_STATUS.has(res.status) && attempt < RETRY_DELAYS_MS.length) {
      console.warn(`[ai-provider] ${label} ${res.status} — إعادة محاولة بعد ${RETRY_DELAYS_MS[attempt]}ms`);
      await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
      continue;
    }
    throw new ProviderError('provider_http_error', `${label} ${res.status}: ${text.slice(0, 200)}`);
  }
}

const openaiChat = (opts) => chatRequest({ url: OPENAI_URL, apiKey: config.ai.openaiKey, missingKeyName: 'OPENAI_API_KEY', ...opts });

function chatCompletionsProvider({ name, model, chat, jsonMode }) {
  return {
    name,
    get model() { return model(); },
    async plan({ message, tools }) {
      const data = await chat({
        model: model(),
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: message },
        ],
        tools,
      });
      const msg = data.choices?.[0]?.message || {};
      const calls = (msg.tool_calls || []).map((c) => {
        let args = {};
        try { args = JSON.parse(c.function?.arguments || '{}'); } catch { args = {}; }
        return { tool: c.function?.name, args };
      });
      return {
        intent: calls.length ? intentFromTools(calls) : 'refuse',
        plan: calls,
        rawMessage: msg,
        promptTokens: data.usage?.prompt_tokens || 0,
        completionTokens: data.usage?.completion_tokens || 0,
      };
    },
    async respond({ message, intent, results, rawMessage, repair }) {
      const toolMessages = results.map((r) => ({
        role: 'tool',
        tool_call_id: (rawMessage?.tool_calls || []).find((c) => c.function?.name === r.tool)?.id || `call_${r.tool}`,
        content: JSON.stringify(r.result),
      }));
      const repairNote = Array.isArray(repair) && repair.length
        ? `الرد اللي قبله رفضه المدقق (${repair.join('; ')}). اكتب JSON كامل مطابق للمخطط، وreply لازم يكون جملة عربية واحدة على الأقل فيها نتيجة الشغل.`
        : 'لخّص اللي حصل في JSON بالمخطط المطلوب: intent، reply (عربي مصري مختصر)، toolsUsed، caseNumber لو موجود.';
      const data = await chat({
        model: model(),
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: message },
          ...(rawMessage ? [rawMessage] : []),
          ...toolMessages,
          { role: 'user', content: repairNote },
        ],
        responseFormat: jsonMode === 'schema'
          ? { type: 'json_schema', json_schema: { name: 'mizan_reply', strict: true, schema: RESPONSE_SCHEMA } }
          : jsonMode === 'json'
            ? { type: 'json_object' }
            : undefined,
      });
      const content = data.choices?.[0]?.message?.content || '{}';
      let parsed = {};
      try { parsed = JSON.parse(content); } catch { parsed = {}; }
      return {
        reply: parsed.reply,
        intent: parsed.intent || intent,
        caseNumber: parsed.caseNumber,
        toolsUsed: parsed.toolsUsed,
        promptTokens: data.usage?.prompt_tokens || 0,
        completionTokens: data.usage?.completion_tokens || 0,
      };
    },
  };
}

const openaiProvider = chatCompletionsProvider({
  name: 'openai',
  model: () => config.ai.model,
  chat: openaiChat,
  jsonMode: 'schema',
});

const geminiProvider = chatCompletionsProvider({
  name: 'gemini',
  model: () => config.ai.geminiModel,
  chat: (opts) => chatRequest({ url: GEMINI_URL, apiKey: config.ai.geminiKey, missingKeyName: 'GEMINI_API_KEY', ...opts }),
  jsonMode: 'none',
});

function intentFromTools(calls) {
  const names = calls.map((c) => c.tool);
  if (names.includes('send_client_update')) return 'client_update';
  if (names.includes('update_case_status')) return 'case_status_update';
  if (names.includes('schedule_reminder')) return 'reminder_schedule';
  if (names.includes('get_case')) return 'case_lookup';
  return 'refuse';
}

export function getProvider(name) {
  const which = name || config.ai.provider;
  if (which === 'openai') return openaiProvider;
  if (which === 'gemini') return geminiProvider;
  return mockProvider;
}

export const PROVIDERS = ['mock', 'openai', 'gemini'];
