// مساعد المكتب: بيجاوب المحامي من بيانات مكتبه هو بس (قضايا/موكلين/جلسات/قرارات/أتعاب).
// Deterministic بالكامل: كل استعلام بيتفلتر بـ officeId، ومفيش أي معرفة عامة أو تخمين.
import { Case } from '../models/Case.js';
import { Client } from '../models/Client.js';
import { Hearing } from '../models/Hearing.js';
import { Fee } from '../models/Fee.js';
import { DecisionDraft } from '../models/DecisionDraft.js';
import { formatArabicDate } from './extract.js';

const norm = (s = '') =>
  String(s)
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const DAY = 24 * 3600 * 1000;

const CASE_NUM_RE = /(\d{2,5})\s*(?:لسنه|لسنة)\s*(\d{4})|(\d{4})\s*\/\s*(\d{2,5})/;

function caseNumberFrom(text) {
  const m = String(text).match(CASE_NUM_RE);
  if (!m) return null;
  return m[1] ? `${m[1]} لسنة ${m[2]}` : `${m[4]} لسنة ${m[3]}`;
}

const STATUS_AR = { active: 'نشطة', won: 'كسبناها', lost: 'خسرناها', closed: 'مقفولة' };

function plural(n, one, two, many) {
  if (n === 1) return one;
  if (n === 2) return two;
  return n >= 3 && n <= 10 ? many : one;
}

function lines(list) {
  return list.filter(Boolean).join('\n');
}

function caseLine(c, when) {
  const bits = [`• ${c.caseNumber} — ${c.title}`];
  if (c.court) bits.push(`(${c.court})`);
  if (when) bits.push(`— الجلسة القادمة: ${when}`);
  return bits.join(' ');
}

async function findClientByName(officeId, text) {
  const t = norm(text);
  const clients = await Client.find({ officeId }).select('name phone').lean();
  let best = null;
  for (const c of clients) {
    const n = norm(c.name);
    const tokens = n.split(' ').filter(Boolean);
    const hit = tokens.length >= 2 ? t.includes(n) : false;
    if (hit && (!best || n.length > norm(best.name).length)) best = c;
  }
  return best;
}

async function clientBrief({ officeId, client }) {
  const cases = await Case.find({ officeId, clientId: client._id }).sort({ nextHearingAt: 1 }).lean();
  const caseIds = cases.map((c) => c._id);
  const [hearings, drafts, fees] = await Promise.all([
    Hearing.find({ officeId, caseId: { $in: caseIds } }).sort({ date: -1 }).limit(5).lean(),
    DecisionDraft.find({ officeId, caseId: { $in: caseIds } }).sort({ createdAt: -1 }).limit(5).lean(),
    Fee.find({ officeId, clientId: client._id, status: { $ne: 'paid' } }).sort({ dueDate: 1 }).lean(),
  ]);

  if (!cases.length) {
    return { intent: 'client', answer: `مفيش قضايا مسجلة للموكل ${client.name} في ملفات المكتب.` };
  }

  const active = cases.filter((c) => c.status === 'active');
  const next = active.find((c) => c.nextHearingAt);
  const lastHearing = hearings[0];
  const pending = drafts.filter((d) => d.status === 'pending');

  const answer = lines([
    `الموكل: ${client.name}${client.phone ? ` — ${client.phone}` : ''}`,
    `قضاياه (${cases.length}):`,
    ...cases.map((c) => caseLine(c, c.nextHearingAt ? formatArabicDate(c.nextHearingAt) : null)),
    next ? `\nأقرب جلسة: ${formatArabicDate(next.nextHearingAt)} — ${next.caseNumber}.` : '',
    lastHearing?.result ? `آخر قرار مسجل: ${lastHearing.result}${lastHearing.nextDate ? ` (الجلسة اللي بعده: ${formatArabicDate(lastHearing.nextDate)})` : ''}.` : '',
    pending.length ? `فيه ${pending.length} قرار مستني الاعتماد في قضاياه.` : '',
    fees.length ? `عليه أتعاب مستحقة: ${fees.map((f) => `${f.amount} جنيه (${formatArabicDate(f.dueDate)})`).join('، ')}.` : 'مفيش أتعاب مستحقة عليه.',
  ]);

  return {
    intent: 'client',
    answer,
    items: cases.map((c) => ({ type: 'case', id: String(c._id), label: `${c.caseNumber} — ${c.title}` })),
  };
}

async function caseBrief({ officeId, caseNumber }) {
  const target = norm(caseNumber);
  const cases = await Case.find({ officeId }).populate('clientId', 'name phone').lean();
  const found = cases.find((c) => norm(c.caseNumber) === target) || cases.find((c) => norm(c.caseNumber).includes(target.split(' ')[0]));
  if (!found) return { intent: 'case', answer: `مفيش قضية بالرقم ${caseNumber} في ملفات المكتب.` };

  const [hearings, drafts] = await Promise.all([
    Hearing.find({ officeId, caseId: found._id }).sort({ date: -1 }).limit(3).lean(),
    DecisionDraft.find({ officeId, caseId: found._id }).sort({ createdAt: -1 }).limit(3).lean(),
  ]);
  const pending = drafts.filter((d) => d.status === 'pending');
  const last = hearings[0];

  const answer = lines([
    `قضية ${found.caseNumber} — ${found.title}`,
    `الموكل: ${found.clientId?.name || '—'}${found.clientId?.phone ? ` (${found.clientId.phone})` : ''}`,
    `المحكمة: ${found.court || '—'} • النوع: ${found.type || '—'} • الحالة: ${STATUS_AR[found.status] || found.status}`,
    found.opposingParty ? `الخصم: ${found.opposingParty}` : '',
    `الجلسة القادمة: ${found.nextHearingAt ? formatArabicDate(found.nextHearingAt) : 'لسه محددة'}`,
    last?.result ? `آخر قرار: ${last.result}` : '',
    pending.length ? `فيه قرار مستني الاعتماد.` : '',
  ]);

  return {
    intent: 'case',
    answer,
    items: [{ type: 'case', id: String(found._id), label: `${found.caseNumber} — ${found.title}` }],
  };
}

function rangeFrom(text) {
  const t = norm(text);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (t.includes('النهارده') || t.includes('اليوم')) return { from: startOfToday, to: new Date(startOfToday.getTime() + DAY), label: 'النهارده' };
  if (t.includes('بكره') || t.includes('غدا')) return { from: new Date(startOfToday.getTime() + DAY), to: new Date(startOfToday.getTime() + 2 * DAY), label: 'بكره' };
  if (t.includes('الشهر')) return { from: startOfToday, to: new Date(startOfToday.getTime() + 30 * DAY), label: 'الشهر الجاي' };
  return { from: startOfToday, to: new Date(startOfToday.getTime() + 7 * DAY), label: 'الأسبوع الجاي' };
}

async function upcomingHearings({ officeId, text }) {
  const { from, to, label } = rangeFrom(text);
  const cases = await Case.find({ officeId, status: 'active', nextHearingAt: { $gte: from, $lt: to } })
    .populate('clientId', 'name')
    .sort({ nextHearingAt: 1 })
    .lean();

  if (!cases.length) return { intent: 'hearings', answer: `مفيش جلسات مسجلة ${label} في المكتب.` };

  const answer = lines([
    `جلسات ${label} (${cases.length}):`,
    ...cases.map((c) => `${caseLine(c, formatArabicDate(c.nextHearingAt))} — الموكل: ${c.clientId?.name || '—'}`),
  ]);
  return {
    intent: 'hearings',
    answer,
    items: cases.map((c) => ({ type: 'case', id: String(c._id), label: `${c.caseNumber} — ${c.title}` })),
  };
}

async function feesBrief({ officeId }) {
  const fees = await Fee.find({ officeId, status: { $ne: 'paid' } }).populate('clientId', 'name').populate('caseId', 'caseNumber').sort({ dueDate: 1 }).lean();
  if (!fees.length) return { intent: 'fees', answer: 'مفيش أتعاب مستحقة على أي موكل دلوقتي.' };
  const total = fees.reduce((s, f) => s + (Number(f.amount) || 0), 0);
  const answer = lines([
    `أتعاب مستحقة (${fees.length} بند — إجمالي ${total} جنيه):`,
    ...fees.map((f) => `• ${f.clientId?.name || 'موكل'} — ${f.amount} جنيه، مستحقة ${formatArabicDate(f.dueDate)}${f.caseId?.caseNumber ? ` (${f.caseId.caseNumber})` : ''}`),
  ]);
  return { intent: 'fees', answer, items: fees.map((f) => ({ type: 'fee', id: String(f._id), label: `${f.clientId?.name || ''} — ${f.amount}` })) };
}

async function approvalsBrief({ officeId }) {
  const drafts = await DecisionDraft.find({ officeId, status: 'pending' }).populate('caseId', 'caseNumber title').sort({ createdAt: -1 }).limit(20).lean();
  if (!drafts.length) return { intent: 'approvals', answer: 'مفيش قرارات مستنية الاعتماد دلوقتي.' };
  const answer = lines([
    `قرارات مستنية الاعتماد (${drafts.length}):`,
    ...drafts.map((d) => `• ${d.caseId?.caseNumber || 'قضية'} — ${d.extracted?.decisionType || 'قرار'}${d.extracted?.nextDate ? ` — ${formatArabicDate(d.extracted.nextDate)}` : ''}`),
  ]);
  return { intent: 'approvals', answer, items: drafts.map((d) => ({ type: 'draft', id: String(d._id), label: d.caseId?.caseNumber || 'قرار' })) };
}

async function countsBrief({ officeId }) {
  const [cases, active, clients, pending, dueFees] = await Promise.all([
    Case.countDocuments({ officeId }),
    Case.countDocuments({ officeId, status: 'active' }),
    Client.countDocuments({ officeId }),
    DecisionDraft.countDocuments({ officeId, status: 'pending' }),
    Fee.countDocuments({ officeId, status: { $ne: 'paid' } }),
  ]);
  return {
    intent: 'counts',
    answer: lines([
      `المكتب فيه ${cases} ${plural(cases, 'قضية', 'قضيتين', 'قضايا')} (${active} نشطة) و${clients} ${plural(clients, 'موكل', 'موكلين', 'موكلين')}.`,
      pending ? `${pending} قرار مستني الاعتماد.` : 'مفيش قرارات مستنية الاعتماد.',
      dueFees ? `${dueFees} بند أتعاب مستحق.` : 'مفيش أتعاب مستحقة.',
    ]),
  };
}

const SUGGESTIONS = [
  'مين عنده جلسة الأسبوع الجاي؟',
  'في قرارات مستنية اعتماد؟',
  'في أتعاب متأخرة؟',
  'كام قضية وموكل في المكتب؟',
  'ملخص قضية 1234 لسنة 2026',
];

export async function answerOfficeQuestion({ officeId, question }) {
  if (!officeId) throw new Error('officeId مطلوب');
  const q = String(question || '').trim();
  if (!q) return { intent: 'empty', answer: 'اسألني عن قضايا المكتب أو موكلينه أو جلساته.' };
  const t = norm(q);

  const client = await findClientByName(officeId, q);
  const wantsClient = client && (t.includes('قض') || t.includes('جلس') || t.includes('ملخص') || t.includes('موكل') || t.includes('اخر') || t.includes('اخبار') || q.split(' ').length <= 4);
  if (wantsClient) return clientBrief({ officeId, client });

  const num = caseNumberFrom(q);
  if (num) return caseBrief({ officeId, caseNumber: num });

  if (t.includes('اعتماد') || t.includes('مسوده') || t.includes('مسودات') || t.includes('مستنيه') || t.includes('مستنيه')) return approvalsBrief({ officeId });
  if (t.includes('اتعاب') || t.includes('مستحق') || t.includes('مديون') || t.includes('فلوس')) return feesBrief({ officeId });
  if (t.includes('جلس') || t.includes('مواعيد') || t.includes('الاسبوع') || t.includes('بكره') || t.includes('النهارده')) return upcomingHearings({ officeId, text: q });
  if (t.includes('كام') || t.includes('عدد') || t.includes('احصائ')) return countsBrief({ officeId });

  return {
    intent: 'unknown',
    answer: lines([
      'أنا مساعد بيانات المكتب، وبجاوب على ٦ أنواع من الأسئلة بس:',
      '• موكل بالاسم — قضاياه وآخر جلسة وأتعابه',
      '• قضية برقمها — ملخصها الكامل',
      '• الجلسات — النهارده / بكره / الأسبوع / الشهر',
      '• الأتعاب المستحقة',
      '• القرارات المستنية اعتماد',
      '• أعداد المكتب — كام قضية وموكل',
      '',
      'سؤالك برّه الأنواع دي، ومش هخمّن فيه. اسأل المحامي مباشرة أو جرّب واحد من دول:',
      ...SUGGESTIONS.map((s) => `• ${s}`),
    ]),
    suggestions: SUGGESTIONS,
  };
}

export { SUGGESTIONS };
