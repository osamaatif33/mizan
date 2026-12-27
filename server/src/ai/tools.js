import { Case } from '../models/Case.js';
import { Client } from '../models/Client.js';
import { Hearing } from '../models/Hearing.js';
import { MessageLog } from '../models/MessageLog.js';
import { validate } from './schema.js';

// كل أداة بتشتغل بمكتب الجلسة فقط: officeId جاي من التوكن، مش من الموديل
const caseLookup = async (ctx, caseNumber) => {
  const num = String(caseNumber || '').trim();
  if (!num) return null;
  const exact = await Case.findOne({ officeId: ctx.officeId, caseNumber: num });
  if (exact) return exact;
  // أرقام القضايا متخزنة زي «1234 لسنة 2026» — نطابق البداية كمان
  const safe = num.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return Case.findOne({ officeId: ctx.officeId, caseNumber: new RegExp('^' + safe + '(\\s|$)') });
};

export const TOOLS = {
  get_case: {
    description: 'يقرأ بيانات قضية من مكتب المحامي: الحالة، المحكمة، الموكل، الجلسة القادمة',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['caseNumber'],
      properties: { caseNumber: { type: 'string', minLength: 1, maxLength: 30 } },
    },
    async run(ctx, args) {
      const found = await caseLookup(ctx, args.caseNumber);
      if (!found) return { ok: false, error: 'case_not_found', caseNumber: args.caseNumber };
      const client = await Client.findOne({ _id: found.clientId, officeId: ctx.officeId });
      return {
        ok: true,
        case: {
          caseNumber: found.caseNumber,
          title: found.title,
          status: found.status,
          court: found.court || null,
          type: found.type || null,
          clientName: client?.name || null,
          nextHearingAt: found.nextHearingAt || null,
          notes: found.notes || null,
        },
      };
    },
  },

  update_case_status: {
    description: 'يحدّث حالة قضية (active/won/lost/closed) ويسجّل ملاحظة',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['caseNumber', 'status'],
      properties: {
        caseNumber: { type: 'string', minLength: 1, maxLength: 30 },
        status: { type: 'string', enum: ['active', 'won', 'lost', 'closed'] },
        note: { type: 'string', maxLength: 500 },
      },
    },
    async run(ctx, args) {
      const found = await caseLookup(ctx, args.caseNumber);
      if (!found) return { ok: false, error: 'case_not_found', caseNumber: args.caseNumber };
      found.status = args.status;
      if (args.note) found.notes = args.note;
      await found.save();
      return { ok: true, caseNumber: found.caseNumber, status: found.status };
    },
  },

  schedule_reminder: {
    description: 'يجدول تذكير/جلسة لقضية بتاريخ معيّن',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['caseNumber'],
      properties: {
        caseNumber: { type: 'string', minLength: 1, maxLength: 30 },
        date: { type: 'string', minLength: 8, maxLength: 30 },
        note: { type: 'string', maxLength: 300 },
        replaceNext: { type: 'boolean' },
      },
    },
    async run(ctx, args) {
      const found = await caseLookup(ctx, args.caseNumber);
      if (!found) return { ok: false, error: 'case_not_found', caseNumber: args.caseNumber };
      const date = parseDate(args.date) || parseDate(tomorrowDmy());
      if (!date) return { ok: false, error: 'bad_date', date: args.date };
      const hearing = await Hearing.create({
        officeId: ctx.officeId,
        caseId: found._id,
        date,
        court: found.court,
        purpose: args.note || 'تذكير جلسة',
        source: 'text',
      });
      if (args.replaceNext || !found.nextHearingAt || date < found.nextHearingAt) {
        found.nextHearingAt = date;
        await found.save();
      }
      return { ok: true, caseNumber: found.caseNumber, date: date.toISOString(), hearingId: String(hearing._id) };
    },
  },

  send_client_update: {
    description: 'يبعت تحديث للموكل عن قضيته (واتساب) ويسجّله في سجل الرسائل',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['caseNumber', 'message'],
      properties: {
        caseNumber: { type: 'string', minLength: 1, maxLength: 30 },
        message: { type: 'string', minLength: 5, maxLength: 600 },
      },
    },
    async run(ctx, args) {
      const found = await caseLookup(ctx, args.caseNumber);
      if (!found) return { ok: false, error: 'case_not_found', caseNumber: args.caseNumber };
      const client = await Client.findOne({ _id: found.clientId, officeId: ctx.officeId });
      if (!client) return { ok: false, error: 'client_not_found', caseNumber: found.caseNumber };
      const log = await MessageLog.create({
        officeId: ctx.officeId,
        clientId: client._id,
        caseId: found._id,
        direction: 'out',
        to: client.phone,
        body: args.message,
        provider: 'mock',
        status: 'sent',
      });
      ctx.io?.to(`office:${ctx.officeId}`).emit('client:message', { clientName: client.name, text: args.message });
      return { ok: true, caseNumber: found.caseNumber, to: client.name, messageLogId: String(log._id) };
    },
  },
};

export const TOOL_NAMES = Object.keys(TOOLS);

// مخطط الموديل للـ tool calling
export function toolSchemas() {
  return TOOL_NAMES.map((name) => ({
    type: 'function',
    function: { name, description: TOOLS[name].description, parameters: TOOLS[name].parameters },
  }));
}

// تنفيذ آمن: التحقق من المخطط قبل التشغيل، وأي خطأ يتحول لنتيجة مفهومة
export async function runTool(ctx, name, args) {
  const tool = TOOLS[name];
  if (!tool) return { ok: false, error: 'unknown_tool', name };
  const check = validate(args || {}, tool.parameters);
  if (!check.valid) return { ok: false, error: 'invalid_arguments', name, details: check.errors };
  try {
    return await tool.run(ctx, args);
  } catch (err) {
    console.error('[ai-tool]', name, err.message);
    return { ok: false, error: 'tool_failed', name };
  }
}

function tomorrowDmy() {
  const d = new Date(Date.now() + 24 * 3600 * 1000);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export function parseDate(input) {
  const s = String(input || '').trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(`${m[1]}-${m[2]}-${m[3]}T09:00:00+02:00`);
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) {
    const d = String(m[1]).padStart(2, '0');
    const mo = String(m[2]).padStart(2, '0');
    return new Date(`${m[3]}-${mo}-${d}T09:00:00+02:00`);
  }
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
