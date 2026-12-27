// محرّك محلي حتمي (بدون مفتاح): بيحوّل العربي المصري لخطة أدوات + رد منظم.
// ده مش موديل لغوي — دوره إنه يخلّي المسار والتقييم شغالين، والـ adapter بتاع OpenAI جاهز جنبه.

const CASE_NUM = /(?:قضية|قضيه|القضية|دعوى|دعوي)\s*(?:رقم)?\s*([0-9]{2,6})/;
const CASE_NUM_ALT = /رقم\s*([0-9]{2,6})\s*ل\s*سنة/;
const DATE_DMY = /(\d{1,2})\s*[/-]\s*(\d{1,2})\s*[/-]\s*(\d{4})/;
const DATE_ISO = /(\d{4})-(\d{2})-(\d{2})/;

export function extractCaseNumber(text) {
  const m = String(text).match(CASE_NUM) || String(text).match(CASE_NUM_ALT);
  return m ? m[1] : null;
}

export function extractDate(text) {
  const iso = String(text).match(DATE_ISO);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = String(text).match(DATE_DMY);
  if (dmy) return `${String(dmy[1]).padStart(2, '0')}/${String(dmy[2]).padStart(2, '0')}/${dmy[3]}`;
  return null;
}

export function extractStatus(text) {
  const t = String(text);
  if (/(كسبنا|حكم\s*لصالحنا|كسبت|اتحكم\s*لصالح)/.test(t)) return 'won';
  if (/(خسرنا|حكم\s*ضدنا|خسرت|اتحكم\s*ضد)/.test(t)) return 'lost';
  if (/(اتقفلت|انتهت|خلصت|قفلناها|قفلنا|مقفولة|مقفوله)/.test(t)) return 'closed';
  if (/(اتأجلت|اتاجلت|تأجلت|حجزت\s*للحكم|حجز\s*للحكم|أجلت)/.test(t)) return 'active';
  return null;
}

export function detectIntent(text) {
  const t = String(text);
  if (/(ابعت\s*(للموكل|للموكّل)|بلّغ\s*الموكل|طمن\s*الموكل|كلم\s*الموكل|راسل\s*الموكل)/.test(t)) return 'client_update';
  if (/(فكرني|تذكير|فاكرني|نبهني|حدد\s*جلسة|جلسة\s*يوم)/.test(t)) return 'reminder_schedule';
  if (extractStatus(t)) return 'case_status_update';
  if (/(بيانات\s*القضية|كشف|آخر\s*حاجة|اخر\s*حاجة|ايه\s*حالة|إيه\s*حالة|قولي\s*عن\s*القضية|اقرا|اقرأ|ملخص)/.test(t)) return 'case_lookup';
  if (/(قضية|قضيه|موكل|محكمة|جلسة)/.test(t)) return 'case_lookup';
  return 'refuse';
}

// خطة الأدوات: مين يتنفذ وبأي وسائط
export function planTools(text) {
  const intent = detectIntent(text);
  const caseNumber = extractCaseNumber(text);
  const date = extractDate(text);
  const status = extractStatus(text);
  const plan = [];
  if (!caseNumber) return { intent, plan, missing: ['caseNumber'] };
  if (intent === 'client_update') {
    plan.push({ tool: 'send_client_update', args: { caseNumber, message: buildClientMessage(text) } });
  } else if (intent === 'reminder_schedule') {
    plan.push({ tool: 'schedule_reminder', args: { caseNumber, date: date || tomorrowDmy(), note: 'تذكير جلسة' } });
  } else if (intent === 'case_status_update') {
    if (status) plan.push({ tool: 'update_case_status', args: { caseNumber, status, note: text.slice(0, 200) } });
    if (date) plan.push({ tool: 'schedule_reminder', args: { caseNumber, date, note: 'جلسة قادمة', replaceNext: true } });
  } else if (intent === 'case_lookup') {
    plan.push({ tool: 'get_case', args: { caseNumber } });
  }
  return { intent, plan, missing: [] };
}

export function buildClientMessage(text) {
  const raw = String(text);
  const m = raw.match(/(?:ابعت|بلّغ|طمن|راسل)[^:：]*[:：]\s*(.+)$/);
  if (m) return m[1].trim().slice(0, 400);
  const cleaned = raw
    .replace(/^.*?(?:ابعت|بلّغ|طمن|راسل)\s*(?:للموكل|للموكّل)?\s*/, '')
    .replace(/^في\s*القضية\s*(?:رقم)?\s*\d+\s*(?:لسنة\s*\d{4})?\s*/, '')
    .replace(/^إن\s*/, '')
    .trim();
  const body = cleaned.length > 10 ? cleaned : 'حضرتك، فيه تحديث في قضيتك وهنوافيك بالتفاصيل في أقرب وقت.';
  return body.slice(0, 400);
}

function tomorrowDmy() {
  const d = new Date(Date.now() + 24 * 3600 * 1000);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

// الرد النهائي في الوضع المحلي: من نتائج الأدوات نفسها (مفيش كلام حر)
export function composeReply({ intent, results }) {
  const okResults = results.filter((r) => r.result?.ok);
  const failed = results.find((r) => r.result && r.result.ok === false);
  if (failed) {
    if (failed.result.error === 'case_not_found') return `مفيش قضية بالرقم ${failed.result.caseNumber} في مكتبك. راجع الرقم وجرب تاني.`;
    if (failed.result.error === 'invalid_arguments') return 'الطلب ناقص بيانات، اكتب رقم القضية والتاريخ بالشكل الصحيح.';
    return 'حصلت مشكلة وأنا بنفّذ الطلب، مفيش تغيير اتعمل.';
  }
  if (!results.length && intent !== 'refuse') return 'محتاج رقم القضية عشان أنفّذ الطلب. اكتبه كده: «القضية رقم 1234 …».';
  if (intent === 'refuse') return 'مش فاهم الطلب ده كويس. اكتب مثلًا: «القضية رقم 1234 اتأجلت لجلسة 30/12/2026» أو «ابعت للموكل في القضية 1234: ...».';
  const parts = [];
  for (const r of okResults) {
    if (r.tool === 'get_case') parts.push(`القضية ${r.result.case.caseNumber} — ${r.result.case.title}: الحالة ${r.result.case.status}${r.result.case.court ? '، محكمة ' + r.result.case.court : ''}${r.result.case.clientName ? '، الموكل ' + r.result.case.clientName : ''}.`);
    if (r.tool === 'update_case_status') parts.push(`حدّثت حالة القضية ${r.result.caseNumber} لـ ${r.result.status}.`);
    if (r.tool === 'schedule_reminder') parts.push(`جدولت تذكير للقضية ${r.result.caseNumber} يوم ${new Date(r.result.date).toLocaleDateString('ar-EG')}.`);
    if (r.tool === 'send_client_update') parts.push(`بعتها للموكل ${r.result.to} في القضية ${r.result.caseNumber}.`);
  }
  return parts.join(' ') || 'تم.';
}
