// الوكيل اللي بيرد على الموكل من بيانات قضيته بس.
// Deterministic: بيجاوب من الداتابيز، ولو السؤال قانوني/حساس بيحوّله للمحامي.
import { Case } from '../models/Case.js';
import { Client } from '../models/Client.js';
import { Hearing } from '../models/Hearing.js';
import { Fee } from '../models/Fee.js';
import { formatArabicDate } from './extract.js';

const ESCALATE_WORDS = [
  'استئناف', 'طعن', 'الطعن', 'تسويه', 'تسوية', 'صلح', 'تنازل', 'تعويض', 'حكم نهائي',
  'تنفيذ', 'قبض', 'حبس', 'ميعاد الطعن', 'رأي قانوني', 'رايك', 'شروط', 'عقد جديد',
];

const ASK_HEARING = ['امتى', 'ميعاد', 'موعد', 'الجلسه', 'الجلسة', 'هيحصل ايه', 'القضيه ايه', 'اخبار'];
const ASK_FEES = ['اتعاب', 'أتعاب', 'فلوس', 'دفعت', 'المبلغ', 'الحساب'];
const ASK_RESULT = ['القرار', 'الحكم', 'حكم', 'نتيجه', 'نتيجة', 'ايه اللي حصل'];

function norm(s = '') {
  return String(s).replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
}

// ===== حماية نطاق الموكل =====
// أي سؤال بيحاول يخرج عن بيانات الموكل نفسه بيترفض هنا، والفحص ده في الكود مش في التعليمات.
const LIST_PATTERNS = [
  'قايمه الموكلين', 'قائمه الموكلين', 'كل الموكلين', 'الموكلين كلهم', 'اسماء الموكلين',
  'قوليلي الموكلين', 'موكلين المكتب', 'قايمه العملاء', 'قائمه العملاء', 'list clients', 'client list',
];

const CASE_NUM_G = /(\d{2,5})\s*(?:لسنه|لسنة)\s*(\d{4})|(\d{4})\s*\/\s*(\d{2,5})/g;

export async function guardClientScope({ office, client, text }) {
  const t = norm(text);

  if (LIST_PATTERNS.some((p) => t.includes(norm(p)))) {
    return { blocked: true, reason: 'طلب قايمة موكلين' };
  }

  const others = await Client.find({ officeId: office._id, _id: { $ne: client._id } }).select('name').lean();
  for (const o of others) {
    const n = norm(o.name);
    if (n.split(' ').filter(Boolean).length >= 2 && t.includes(n)) {
      return { blocked: true, reason: 'سؤال عن موكل تاني' };
    }
  }

  const nums = [...String(text).matchAll(CASE_NUM_G)];
  if (nums.length) {
    const own = await Case.find({ officeId: office._id, clientId: client._id }).select('caseNumber').lean();
    const ownNorm = own.map((c) => norm(c.caseNumber));
    for (const m of nums) {
      const number = m[1] || m[4];
      const year = m[2] || m[3];
      const belongs = ownNorm.some((c) => c.includes(String(number)) && c.includes(String(year)));
      if (!belongs) return { blocked: true, reason: 'رقم قضية مش بتاعته' };
    }
  }

  return { blocked: false };
}

export const ISOLATION_REPLY = (name) =>
  `أستاذ/ة ${name}، أنا أقدر أساعدك في بيانات قضيتك أنت بس. سؤالك ده وصل للمحامي وهيرد عليك بنفسه.`;

export async function answerClientQuestion({ office, client, text }) {
  const t = norm(text);

  const guard = await guardClientScope({ office, client, text });
  if (guard.blocked) {
    return { escalate: true, blocked: true, reason: guard.reason, reply: ISOLATION_REPLY(client.name) };
  }

  const cases = await Case.find({ officeId: office._id, clientId: client._id, status: 'active' }).sort({ nextHearingAt: 1 }).lean();

  if (ESCALATE_WORDS.some((w) => t.includes(norm(w)))) {
    return {
      escalate: true,
      reason: 'سؤال قانوني/حساس',
      reply: `أستاذ/ة ${client.name}، سؤالك مهم وهيوصل للمحامي شخصيًا وهيرد عليك في أقرب وقت.`,
    };
  }

  if (!cases.length) {
    return {
      escalate: true,
      reason: 'مفيش قضية نشطة على اسمه',
      reply: `أستاذ/ة ${client.name}، هبلّغ المكتب يسأل عن حضرتك ويرد عليك.`,
    };
  }

  const main = cases[0];
  const lastHearing = await Hearing.findOne({ officeId: office._id, caseId: main._id }).sort({ date: -1 }).lean();
  const fees = await Fee.find({ officeId: office._id, clientId: client._id, status: { $ne: 'paid' } }).sort({ dueDate: 1 }).lean();

  const wantsFees = ASK_FEES.some((w) => t.includes(norm(w)));
  const wantsResult = ASK_RESULT.some((w) => t.includes(norm(w)));

  if (wantsFees) {
    if (!fees.length) return { escalate: false, reply: `أستاذ/ة ${client.name}، مفيش مبالغ مستحقة عليك حاليًا. شكرًا لالتزامك.` };
    const f = fees[0];
    return {
      escalate: false,
      reply: `أستاذ/ة ${client.name}، المتبقي على حضرتك ${f.amount} جنيه، ومستحق بتاريخ ${formatArabicDate(f.dueDate)}. لو محتاج تفاصيل أكتر المحامي هيتواصل معاك.`,
    };
  }

  if (wantsResult && lastHearing?.result) {
    return {
      escalate: false,
      reply: `أستاذ/ة ${client.name}، آخر قرار في قضيتك رقم ${main.caseNumber}: ${lastHearing.result}${lastHearing.nextDate ? ` — والجلسة القادمة ${formatArabicDate(lastHearing.nextDate)}` : ''}.`,
    };
  }

  if (ASK_HEARING.some((w) => t.includes(norm(w))) || t.length < 40) {
    const when = main.nextHearingAt ? formatArabicDate(main.nextHearingAt) : 'لسه محددش';
    const last = lastHearing?.result ? ` آخر قرار: ${lastHearing.result}.` : '';
    return {
      escalate: false,
      reply: `أستاذ/ة ${client.name}، قضيتك رقم ${main.caseNumber} في ${main.court || 'المحكمة'}.${last} الجلسة القادمة: ${when}. لأي تفاصيل إضافية المحامي هيتواصل معاك.`,
    };
  }

  return {
    escalate: true,
    reason: 'سؤال مش من بيانات القضية',
    reply: `أستاذ/ة ${client.name}، هبلّغ المحامي بسؤالك ويرد عليك في أقرب وقت.`,
  };
}
