// Deterministic Arabic decision extractor.
// Works on text coming from a voice-note transcript, OCR of a hearing sheet, or typing.
// Swap-in point for an LLM extractor: keep the same return shape.

const AR_DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9', '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9' };

const MONTHS = {
  'يناير': 0, 'فبراير': 1, 'مارس': 2, 'ابريل': 3, 'أبريل': 3, 'مايو': 4, 'يونيو': 5,
  'يوليو': 6, 'اغسطس': 7, 'أغسطس': 7, 'سبتمبر': 8, 'اكتوبر': 9, 'أكتوبر': 9,
  'نوفمبر': 10, 'ديسمبر': 11,
};

const WEEKDAYS = {
  'السبت': 6, 'الاحد': 0, 'الأحد': 0, 'الاثنين': 1, 'الإثنين': 1, 'الثلاثاء': 2,
  'الاربعاء': 3, 'الأربعاء': 3, 'الخميس': 4, 'الجمعة': 5,
};

export function normalize(text = '') {
  let t = String(text);
  t = t.replace(/[٠-٩۰-۹]/g, (d) => AR_DIGITS[d] ?? d);
  t = t.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, ''); // tashkeel
  t = t.replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
  t = t.replace(/[ـ]/g, '');
  t = t.replace(/\s+/g, ' ');
  return t.trim();
}

// Matching copy: colloquial spellings collapsed so regexes catch both forms.
export function matchNorm(text = '') {
  return normalize(text).replace(/ة/g, 'ه').replace(/[\u060C،,]/g, ' ').replace(/\s+/g, ' ').trim();
}

const DECISION_RULES = [
  { type: 'حجز للحكم', re: /(حجز|حجزت)[^.]{0,40}?للحكم|حجز للحكم/ },
  { type: 'تأجيل', re: /(تاجيل|تأجيل|اجل|أجلت|تأجلت)/ },
  { type: 'ندب خبير', re: /(ندب|ندبت)\s+(خبير|الخبره|الخبرة)|خبير/ },
  { type: 'إحالة للتحقيق', re: /(احاله|إحالة|احالت|أحالت)\s+(للتحقيق|التحقيق)/ },
  { type: 'براءة', re: /(براءه|براءة)/ },
  { type: 'إدانة', re: /(ادانه|إدانة|حبس|غرامه|غرامة)/ },
  { type: 'رفض', re: /(رفض|رفضت|الرفض)/ },
  { type: 'قبول', re: /(قبول|قبلت|القبول)/ },
  { type: 'إثبات', re: /(اثبات|إثبات)/ },
  { type: 'شطب', re: /(شطب|شطبت|الشطب)/ },
  { type: 'صرف الجلسة', re: /(صرف|صرفت)\s+(الجلسه|الجلسة)|استمرار|للاستمرار/ },
];

function toDate(y, m, d) {
  const dt = new Date(Date.UTC(y, m, d, 9, 0, 0)); // 9:00 UTC ~ noon Cairo, avoids tz day-shift
  if (Number.isNaN(dt.getTime())) return null;
  if (dt.getUTCFullYear() < 2000 || dt.getUTCFullYear() > 2100) return null;
  if (m < 0 || m > 11 || d < 1 || d > 31) return null;
  return dt;
}

export function parseDate(rawText, baseDate = new Date()) {
  const t = matchNorm(rawText);

  // 25/12/2026 or 25-12-2026 or 25.12.2026
  let m = t.match(/(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{2,4})/);
  if (m) {
    let [, d, mo, y] = m;
    y = Number(y); if (y < 100) y += 2000;
    const dt = toDate(y, Number(mo) - 1, Number(d));
    if (dt) return dt;
  }

  // 25 ديسمبر 2026  |  25 ديسمبر
  m = t.match(/(\d{1,2})\s+([^\s]+)\s*(\d{4})?/);
  if (m && MONTHS[m[2]] !== undefined) {
    const y = m[3] ? Number(m[3]) : baseDate.getUTCFullYear();
    const dt = toDate(y, MONTHS[m[2]], Number(m[1]));
    if (dt) return dt;
  }

  // بعد أسبوع / بعد 10 أيام / بعد شهر
  m = t.match(/بعد\s+(\d{1,3})?\s*(يوم|ايام|أيام|اسبوع|أسابيع|شهر|شهور)/);
  if (m) {
    const n = m[1] ? Number(m[1]) : 1;
    const unit = m[2];
    const dt = new Date(baseDate.getTime());
    if (/يوم|ايام/.test(unit)) dt.setUTCDate(dt.getUTCDate() + n);
    else if (/اسبوع/.test(unit)) dt.setUTCDate(dt.getUTCDate() + 7 * n);
    else dt.setUTCMonth(dt.getUTCMonth() + n);
    dt.setUTCHours(9, 0, 0, 0);
    return dt;
  }

  // يوم الخميس القادم / الخميس
  m = t.match(/(يوم\s+)?(السبت|الاحد|الأحد|الاثنين|الإثنين|الثلاثاء|الاربعاء|الأربعاء|الخميس|الجمعة)/);
  if (m) {
    const target = WEEKDAYS[m[2]];
    const dt = new Date(baseDate.getTime());
    const diff = (target - dt.getUTCDay() + 7) % 7 || 7;
    dt.setUTCDate(dt.getUTCDate() + diff);
    dt.setUTCHours(9, 0, 0, 0);
    return dt;
  }

  // 2026-12-25
  m = t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    const dt = toDate(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (dt) return dt;
  }
  return null;
}

export function extractCaseNumber(rawText) {
  const t = matchNorm(rawText);
  const m = t.match(/(?:رقم|قضيه|قضية|القضيه|القضية)\s*(\d{1,7})\s*(?:لسنه|لسنة|سنه|سنة)\s*(\d{4})/);
  if (m) return `${m[1]} لسنة ${m[2]}`;
  const m2 = t.match(/(\d{1,7})\s*(?:لسنه|لسنة)\s*(\d{4})/);
  if (m2) return `${m2[1]} لسنة ${m2[2]}`;
  return null;
}

const COURT_STOP = new Set(['حكمت', 'قضت', 'قررت', 'اليوم', 'النهارده', 'في', 'و', 'القضيه', 'رقم', 'بتاريخ', 'بجلسه', 'الجلسه', 'القادمه', 'المؤجله', 'للحكم']);

export function extractCourt(rawText) {
  const t = matchNorm(rawText);
  const m = t.match(/محكمه\s+(.{2,60})/);
  if (!m) return null;
  const words = m[1].split(' ').filter(Boolean);
  const kept = [];
  for (const w of words) {
    if (COURT_STOP.has(w) || kept.length >= 3) break;
    kept.push(w);
  }
  return kept.length ? kept.join(' ') : null;
}

export function extractDecision(rawText, baseDate = new Date()) {
  const t = matchNorm(rawText);
  const clean = normalize(rawText);
  const fields = [];

  let decisionType = null;
  let result = null;
  for (const rule of DECISION_RULES) {
    if (rule.re.test(t)) {
      decisionType = rule.type;
      // Keep the lawyer's original wording for display; match on the normalized copy.
      const rawSentences = String(rawText).split(/[.،\n]/).map((s) => s.trim()).filter(Boolean);
      const hit = rawSentences.find((s) => rule.re.test(matchNorm(s)));
      result = hit || clean.slice(0, 160);
      break;
    }
  }

  const nextDate = parseDate(rawText, baseDate);
  const caseNumber = extractCaseNumber(rawText);
  const court = extractCourt(rawText);

  if (result) fields.push('result');
  if (decisionType) fields.push('decisionType');
  if (nextDate) fields.push('nextDate');
  if (caseNumber) fields.push('caseNumber');
  if (court) fields.push('court');

  const confidence = Math.min(1, 0.25 + fields.length * 0.18);

  return {
    result: result || (clean ? clean.slice(0, 200) : null),
    decisionType,
    nextDate,
    caseNumber,
    court,
    confidence: Number(confidence.toFixed(2)),
    fields,
  };
}

// Builds the Arabic client update from the extracted decision.
export function buildClientMessage({ clientName, caseNumber, decisionType, result, nextDate, officeName }) {
  const parts = [];
  parts.push(`أستاذ/ة ${clientName || 'الموكل'}، تحية طيبة من ${officeName || 'المكتب'}.`);
  if (caseNumber) parts.push(`تحديث قضيتكم رقم ${caseNumber}:`);
  else parts.push('تحديث قضيتكم:');
  if (decisionType) parts.push(`القرار: ${decisionType}.`);
  else if (result) parts.push(`${result}`);
  if (nextDate) parts.push(`الجلسة القادمة: ${formatArabicDate(nextDate)}.`);
  parts.push('لأي استفسار، رد على الرسالة دي وهنوافيك بالتفاصيل.');
  return parts.join(' ');
}

export function formatArabicDate(d) {
  if (!d) return '';
  const dt = new Date(d);
  const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  return `${days[dt.getUTCDay()]} ${dt.getUTCDate()} ${months[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
}
