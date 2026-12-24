import cron from 'node-cron';
import { Case } from '../models/Case.js';
import { Fee } from '../models/Fee.js';
import { formatArabicDate } from './extract.js';

// Runs every 10 minutes: hearing alerts (24h before) and fee overdue flags.
export function startReminders(io) {
  const tick = async () => {
    const now = new Date();
    const in24 = new Date(now.getTime() + 24 * 3600 * 1000);

    const soon = await Case.find({ nextHearingAt: { $gte: now, $lte: in24 }, status: 'active' })
      .populate('clientId', 'name phone')
      .lean();

    for (const c of soon) {
      io?.to(`office:${c.officeId}`).emit('reminder:hearing', {
        caseId: c._id,
        title: c.title,
        caseNumber: c.caseNumber,
        when: formatArabicDate(c.nextHearingAt),
        client: c.clientId?.name,
      });
    }

    const overdue = await Fee.updateMany(
      { status: 'due', dueDate: { $lt: now } },
      { $set: { status: 'overdue' } }
    );
    if (overdue.modifiedCount) console.log(`[reminders] ${overdue.modifiedCount} fee(s) marked overdue`);
  };

  cron.schedule('*/10 * * * *', () => tick().catch((e) => console.error('[reminders]', e.message)));
  console.log('[reminders] started (every 10 minutes)');
  return tick;
}
