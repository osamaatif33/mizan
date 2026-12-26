import { DecisionDraft } from '../models/DecisionDraft.js';
import { Client } from '../models/Client.js';
import { Case } from '../models/Case.js';
import { extractDecision, buildClientMessage } from './extract.js';


const digitsOf = (v = '') => String(v).replace(/\D+/g, '');

// اقتراحات أقرب القضايا لما الرقم المستخرج مش موجود (مش ربط تلقائي — المحامي يختار)
export function suggestCases(extractedNumber, cases) {
  const num = digitsOf(extractedNumber);
  const year = (String(extractedNumber || '').match(/(\d{4})/) || [])[1] || '';
  const scored = cases
    .map((c) => {
      const cd = digitsOf(c.caseNumber);
      let score = 0;
      if (num && cd.includes(num)) score += 4;
      if (year && cd.includes(year)) score += 2;
      if (num && cd && num[0] === cd[0]) score += 1;
      const shared = num && cd ? [...new Set(num)].filter((d) => cd.includes(d)).length : 0;
      if (shared >= 2) score += 1;
      return { c, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.c);

  if (scored.length) return scored.slice(0, 3);

  // مفيش تشابه خالص — بنعرض أقرب قضايا في المكتب (الأقرب جلسة) عشان يختار منها
  return cases
    .slice()
    .sort((a, b) => {
      const ta = a.nextHearingAt ? new Date(a.nextHearingAt).getTime() : Infinity;
      const tb = b.nextHearingAt ? new Date(b.nextHearingAt).getTime() : Infinity;
      return ta - tb;
    })
    .slice(0, 3);
}

// Shared intake path: raw text (from voice transcript, OCR, or typing) -> reviewable draft.
export async function createDraftFromText({ office, caseDoc, text, sourceType = 'text', transcript, mediaUrl, createdBy, io }) {
  const extracted = extractDecision(text);

  let matchedCase = caseDoc;
  let caseNote = null;

  if (!matchedCase && extracted.caseNumber) {
    matchedCase = await Case.findOne({ officeId: office._id, caseNumber: extracted.caseNumber });
    if (matchedCase) caseNote = 'اتربطت بالقضية من رقم القضية المستخرج';
  }

  // رقم قضية مستخرج ومش موجود في مكتبه: مفيش ربط ومفيش مسودة وهمية — بنعرض له الاقتراحات
  if (!matchedCase && extracted.caseNumber) {
    const officeCases = await Case.find({ officeId: office._id })
      .select('caseNumber title court clientId nextHearingAt')
      .populate('clientId', 'name')
      .lean();
    return {
      unmatched: true,
      extracted,
      transcript: text,
      mediaUrl,
      message: `القضية رقم ${extracted.caseNumber} مش مسجلة عندك في المكتب.`,
      suggestions: suggestCases(extracted.caseNumber, officeCases),
    };
  }

  const client = matchedCase ? await Client.findById(matchedCase.clientId) : null;
  const clientMessage = buildClientMessage({
    clientName: client?.name,
    caseNumber: extracted.caseNumber || matchedCase?.caseNumber,
    decisionType: extracted.decisionType,
    result: extracted.result,
    nextDate: extracted.nextDate,
    officeName: office.name,
  });

  const draft = await DecisionDraft.create({
    officeId: office._id,
    caseId: matchedCase?._id,
    clientId: client?._id,
    sourceType,
    rawText: text,
    transcript: transcript || (sourceType === 'voice' ? text : undefined),
    mediaUrl,
    extracted,
    clientMessage,
    status: 'pending',
    createdBy,
  });

  const payload = {
    draft: draft.toObject(),
    caseNote,
    caseTitle: matchedCase?.title || null,
    clientName: client?.name || null,
  };
  io?.to(`office:${office._id}`).emit('draft:new', payload);
  return payload;
}
