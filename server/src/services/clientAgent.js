// الوكيل اللي بيرد على الموكل من بيانات قضيته بس.
// Deterministic: بيجاوب من الداتابيز، ولو السؤال قانوني/حساس بيحوّله للمحامي.
import { Case } from '../models/Case.js';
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

export async function answerClientQuestion({ office, client, text }) {
  const t = norm(text);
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
