import mongoose from 'mongoose';
import { config } from '../config.js';
import { AiUsage } from '../models/AiUsage.js';
import { Office } from '../models/Office.js';
import { getProvider, RESPONSE_SCHEMA } from './provider.js';
import { runTool, toolSchemas, TOOL_NAMES } from './tools.js';
import { costUsd } from './pricing.js';
import { validate } from './schema.js';
import { composeReply, extractCaseNumber, detectIntent } from './mockEngine.js';

const MAX_STEPS = 4;

export function monthKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit' }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year').value;
  const m = parts.find((p) => p.type === 'month').value;
  return `${y}-${m}`;
}

export async function officeSpend(officeId, month = monthKey()) {
  const rows = await AiUsage.aggregate([
    { $match: { officeId: new mongoose.Types.ObjectId(String(officeId)), month, blocked: false } },
    { $group: { _id: null, costUsd: { $sum: '$costUsd' }, promptTokens: { $sum: '$promptTokens' }, completionTokens: { $sum: '$completionTokens' }, requests: { $sum: 1 } } },
  ]);
  const r = rows[0] || { costUsd: 0, promptTokens: 0, completionTokens: 0, requests: 0 };
  return { costUsd: round6(r.costUsd), promptTokens: r.promptTokens, completionTokens: r.completionTokens, requests: r.requests };
}

export async function officeCap(officeId) {
  const office = await Office.findById(officeId).select('aiMonthlyCapUsd').lean();
  const cap = Number(office?.aiMonthlyCapUsd ?? config.ai.monthlyCapUsd);
  return Number.isFinite(cap) && cap > 0 ? cap : config.ai.monthlyCapUsd;
}

const round6 = (n) => Math.round((n || 0) * 1e6) / 1e6;

async function record(entry) {
  try {
    await AiUsage.create({ month: monthKey(), ...entry });
  } catch (err) {
    console.error('[ai-usage]', err.message);
  }
}

// التشغيل الكامل: فحص السقف → خطة الأدوات → تنفيذ → رد منظم متحقق منه → تسجيل الاستهلاك
export async function runAgent({ officeId, userId, message, io, providerName }) {
  const requestId = `aireq_${new mongoose.Types.ObjectId().toString()}`;
  const provider = getProvider(providerName);
  const text = String(message || '').trim();
  const base = { officeId, userId, requestId, provider: provider.name, model: provider.model };

  if (!text) {
    await record({ ...base, ok: false, errorCode: 'empty_message' });
    return { ok: false, code: 'empty_message', error: 'اكتب طلبك الأول', requestId };
  }
  if (text.length > 800) {
    await record({ ...base, ok: false, errorCode: 'message_too_long' });
    return { ok: false, code: 'message_too_long', error: 'الطلب طويل أوي (٨٠٠ حرف كحد أقصى)', requestId };
  }

  const [cap, spend] = await Promise.all([officeCap(officeId), officeSpend(officeId)]);
  if (spend.costUsd >= cap) {
    await record({ ...base, ok: false, blocked: true, errorCode: 'monthly_cap_reached' });
    return {
      ok: false,
      code: 'monthly_cap_reached',
      error: `وصلت سقف الاستخدام الشهري للمكتب (${cap}$). كلّم الأدمن لو محتاج تزويد السقف.`,
      requestId,
      usage: { monthSpendUsd: spend.costUsd, capUsd: cap },
    };
  }

  let promptTokens = 0;
  let completionTokens = 0;
  let steps = 0;
  let intent = 'refuse';
  let results = [];
  let rawMessage = null;
  let schemaErrors = [];
  let reply = '';
  let ok = true;
  let errorCode = null;

  try {
    const planned = await provider.plan({ message: text, tools: toolSchemas() });
    steps += 1;
    promptTokens += planned.promptTokens || 0;
    completionTokens += planned.completionTokens || 0;
    intent = planned.intent || 'refuse';
    rawMessage = planned.rawMessage || null;

    const plan = (planned.plan || []).slice(0, MAX_STEPS).filter((s) => TOOL_NAMES.includes(s.tool));
    for (const step of plan) {
      const result = await runTool({ officeId, userId, io }, step.tool, step.args || {});
      results.push({ tool: step.tool, args: step.args || {}, result });
    }

    const answered = await provider.respond({ message: text, intent, plan, results, rawMessage });
    steps += 1;
    promptTokens += answered.promptTokens || 0;
    completionTokens += answered.completionTokens || 0;
    intent = answered.intent || intent;
    reply = answered.reply || '';
  } catch (err) {
    ok = false;
    errorCode = err.code || 'agent_failed';
    console.error('[ai-agent]', errorCode, err.message);
    if (errorCode === 'missing_api_key') {
      await record({ ...base, ok: false, errorCode, steps, promptTokens, completionTokens });
      return { ok: false, code: 'missing_api_key', error: 'المزوّد الذكي مش متظبط على السيرفر (مفتاح المزوّد ناقص). المسار المحلي شغال.', requestId };
    }
    reply = 'حصلت مشكلة في المعالجة، مفيش تغيير اتعمل. جرّب تاني.';
    // منسيبش الـintent يبقى refuse لو الأدوات اتنفذت فعلاً — ده يخلي الشغل الصحيح يتحسب فاشل
    if (!results.length) intent = 'refuse';
  }

  const structured = {
    intent,
    reply: String(reply || '').slice(0, 800),
    toolsUsed: results.map((r) => r.tool),
    caseNumber: extractCaseNumber(text) || undefined,
  };
  let check = validate(structured, RESPONSE_SCHEMA);
  if (!check.valid) {
    // محاولة إصلاح واحدة: نرجع للموديل بأخطاء المدقق بدل ما نرمي رد احتياطي فوراً
    schemaErrors = check.errors;
    try {
      const repaired = await provider.respond({ message: text, intent, results, rawMessage, repair: check.errors });
      steps += 1;
      promptTokens += repaired.promptTokens || 0;
      completionTokens += repaired.completionTokens || 0;
      intent = repaired.intent || intent;
      structured.intent = intent;
      structured.reply = String(repaired.reply || '').slice(0, 800);
      check = validate(structured, RESPONSE_SCHEMA);
    } catch (err) {
      console.error('[ai-repair]', err.message);
    }
  }
  if (!check.valid) {
    schemaErrors = check.errors;
    ok = false;
    errorCode = errorCode || 'schema_invalid';
    structured.reply = composeReply({ intent, results }).slice(0, 800);
    const recheck = validate({ ...structured, intent: detectIntent(text) }, RESPONSE_SCHEMA);
    if (recheck.valid) {
      structured.intent = detectIntent(text);
      ok = true;
    }
  }

  const cost = costUsd({ model: provider.model, promptTokens, completionTokens });
  await record({
    ...base,
    intent: structured.intent,
    promptTokens,
    completionTokens,
    costUsd: cost,
    steps,
    toolCalls: results.length,
    ok,
    errorCode: errorCode || undefined,
  });

  return {
    ok,
    requestId,
    structured,
    toolCalls: results,
    schemaErrors,
    usage: {
      provider: provider.name,
      model: provider.model,
      promptTokens,
      completionTokens,
      costUsd: cost,
      steps,
      monthSpendUsd: round6(spend.costUsd + cost),
      capUsd: cap,
      month: monthKey(),
    },
  };
}
