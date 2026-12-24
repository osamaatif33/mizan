import express from 'express';
import mongoose from 'mongoose';
import { Case } from '../models/Case.js';
import { Client } from '../models/Client.js';
import { DecisionDraft } from '../models/DecisionDraft.js';
import { Fee } from '../models/Fee.js';
import { Hearing } from '../models/Hearing.js';
import { MessageLog } from '../models/MessageLog.js';
import { requireAuth } from '../middleware/auth.js';

export const statsRouter = express.Router();
statsRouter.use(requireAuth);

statsRouter.get('/', async (req, res) => {
  const officeId = new mongoose.Types.ObjectId(req.user.officeId);
  const now = new Date();
  const in7 = new Date(now.getTime() + 7 * 24 * 3600 * 1000);

  const [cases, clients, pendingDrafts, upcoming, dueFees, sentMessages, lastDrafts] = await Promise.all([
    Case.countDocuments({ officeId, status: 'active' }),
    Client.countDocuments({ officeId }),
    DecisionDraft.countDocuments({ officeId, status: 'pending' }),
    Hearing.find({ officeId, date: { $gte: new Date(now.getTime() - 3600 * 1000), $lte: in7 } })
      .populate('caseId', 'caseNumber title court')
      .sort({ date: 1 })
      .lean(),
    Fee.find({ officeId, status: 'due', dueDate: { $lte: in7 } }).populate('clientId', 'name').sort({ dueDate: 1 }).lean(),
    MessageLog.countDocuments({ officeId, direction: 'out', createdAt: { $gte: new Date(now.getTime() - 30 * 24 * 3600 * 1000) } }),
    DecisionDraft.find({ officeId }).sort({ createdAt: -1 }).limit(5).populate('caseId', 'caseNumber title').lean(),
  ]);

  const upcomingFromCases = await Case.find({ officeId, nextHearingAt: { $gte: now, $lte: in7 } })
    .populate('clientId', 'name phone')
    .sort({ nextHearingAt: 1 })
    .lean();

  res.json({
    counts: { cases, clients, pendingDrafts, sentMessages },
    upcomingHearings: upcomingFromCases,
    recentHearings: upcoming,
    dueFees,
    lastDrafts,
  });
});
