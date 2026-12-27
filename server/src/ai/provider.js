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

// ---------- OpenAI: tool calling حقيقي + structured output ----------
const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';

const SYSTEM_PROMPT = `انت وكيل مكتب محاماة مصري اسمه «ميزان». بتكلّم المحامي بالعربي المصري.
قواعد صارمة:
- متخترعش أرقام قضايا أو تواريخ. لو رقم القضية مش موجود في كلام المحامي، متعملش أي أداة ورد إنك محتاج الرقم.
- استخدم الأدوات المتاحة بدل ما تفترض بيانات.
- ردودك مختصرة ومهنية، من غير حشو.`;

async function openaiChat({ messages, tools, responseFormat, model }) {
  if (!config.ai.openaiKey) throw new ProviderError('missing_api_key', 'OPENAI_API_KEY مش متظبط');
  const body = { model, messages, temperature: 0 };
  if (tools) body.tools = tools;
  if (responseFormat) body.response_format = responseFormat;
  const res = await fetch(OPENAI_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${config.ai.openaiKey}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new ProviderError('provider_http_error', `OpenAI ${res.status}: ${text.slice(0, 200)}`);
  }
  const data = await res.json();
  return data;
}

const openaiProvider = {
  name: 'openai',
  get model() { return config.ai.model; },
  async plan({ message, tools }) {
    const data = await openaiChat({
      model: config.ai.model,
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
  async respond({ message, intent, results, rawMessage }) {
    const toolMessages = results.map((r) => ({
      role: 'tool',
      tool_call_id: (rawMessage?.tool_calls || []).find((c) => c.function?.name === r.tool)?.id || `call_${r.tool}`,
      content: JSON.stringify(r.result),
    }));
    const data = await openaiChat({
      model: config.ai.model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: message },
        ...(rawMessage ? [rawMessage] : []),
        ...toolMessages,
        { role: 'user', content: 'لخّص اللي حصل في JSON بالمخطط المطلوب: intent، reply (عربي مصري مختصر)، toolsUsed، caseNumber لو موجود.' },
      ],
      responseFormat: { type: 'json_schema', json_schema: { name: 'mizan_reply', strict: true, schema: RESPONSE_SCHEMA } },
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

function intentFromTools(calls) {
  const names = calls.map((c) => c.tool);
  if (names.includes('send_client_update')) return 'client_update';
  if (names.includes('schedule_reminder')) return 'reminder_schedule';
  if (names.includes('update_case_status')) return 'case_status_update';
  if (names.includes('get_case')) return 'case_lookup';
  return 'refuse';
}

export function getProvider(name) {
  const which = name || config.ai.provider;
  if (which === 'openai') return openaiProvider;
  return mockProvider;
}

export const PROVIDERS = ['mock', 'openai'];
