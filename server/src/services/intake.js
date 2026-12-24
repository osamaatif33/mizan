import { DecisionDraft } from '../models/DecisionDraft.js';
import { Client } from '../models/Client.js';
import { Case } from '../models/Case.js';
import { extractDecision, buildClientMessage } from './extract.js';

// Shared intake path: raw text (from voice transcript, OCR, or typing) -> reviewable draft.
export async function createDraftFromText({ office, caseDoc, text, sourceType = 'text', transcript, mediaUrl, createdBy, io }) {
  const extracted = extractDecision(text);

  let matchedCase = caseDoc;
  let caseNote = null;
  if (!matchedCase && extracted.caseNumber) {
    matchedCase = await Case.findOne({ officeId: office._id, caseNumber: extracted.caseNumber });
    if (matchedCase) caseNote = 'اتربطت بالقضية من رقم القضية المستخرج';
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
