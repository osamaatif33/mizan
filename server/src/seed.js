import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { connectDb } from './db.js';
import { Office } from './models/Office.js';
import { User } from './models/User.js';
import { Client } from './models/Client.js';
import { Case } from './models/Case.js';
import { Hearing } from './models/Hearing.js';
import { Fee } from './models/Fee.js';
import { DecisionDraft } from './models/DecisionDraft.js';
import { buildClientMessage, extractDecision } from './services/extract.js';

const DEMO_EMAIL = process.env.SEED_EMAIL || 'demo@mizan.app';
const DEMO_PASSWORD = process.env.SEED_PASSWORD || 'demo1234';

export async function seedDemo() {

  await Promise.all([
    Office.deleteMany({ name: /مكتب النور/ }),
  ]).catch(() => {});

  let office = await Office.findOne({ name: 'مكتب النور للمحاماة' });
  if (office) {
    await Promise.all([
      User.deleteMany({ officeId: office._id }),
      Client.deleteMany({ officeId: office._id }),
      Case.deleteMany({ officeId: office._id }),
      Hearing.deleteMany({ officeId: office._id }),
      Fee.deleteMany({ officeId: office._id }),
      DecisionDraft.deleteMany({ officeId: office._id }),
    ]);
    await Office.deleteOne({ _id: office._id });
  }

  office = await Office.create({
    name: 'مكتب النور للمحاماة',
    city: 'الزقازيق',
    phone: '01000000000',
    whatsapp: { provider: 'mock', displayNumber: 'رقم تجريبي (mock)' },
  });

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const lawyer = await User.create({
    officeId: office._id, name: 'أ. محمود النور', email: DEMO_EMAIL, passwordHash, role: 'owner', phone: '201000000001',
  });

  const clients = await Client.insertMany([
    { officeId: office._id, name: 'أحمد سعيد', phone: '201111111111' },
    { officeId: office._id, name: 'منى عبد الرحمن', phone: '201222222222' },
    { officeId: office._id, name: 'شركة الدلتا للتجارة', phone: '201333333333' },
  ]);

  const now = new Date();
  const day = 24 * 3600 * 1000;

  const cases = await Case.insertMany([
    { officeId: office._id, caseNumber: '1234 لسنة 2026', title: 'نزاع ملكية أرض زراعية', court: 'محكمة الزقازيق الابتدائية', type: 'مدني', clientId: clients[0]._id, lawyerId: lawyer._id, opposingParty: 'ورثة المرحوم سالم', nextHearingAt: new Date(now.getTime() + 2 * day) },
    { officeId: office._id, caseNumber: '567 لسنة 2025', title: 'قضية جنائية - تبديد', court: 'محكمة جنايات الزقازيق', type: 'جنائي', clientId: clients[1]._id, lawyerId: lawyer._id, opposingParty: 'النيابة العامة', nextHearingAt: new Date(now.getTime() + 6 * day) },
    { officeId: office._id, caseNumber: '89 لسنة 2026', title: 'مطالبة بمستحقات توريد', court: 'محكمة شمال القاهرة', type: 'تجاري', clientId: clients[2]._id, lawyerId: lawyer._id, opposingParty: 'مؤسسة النصر', nextHearingAt: new Date(now.getTime() + 12 * day) },
  ]);

  await Hearing.insertMany([
    { officeId: office._id, caseId: cases[0]._id, date: new Date(now.getTime() - 30 * day), court: cases[0].court, result: 'تأجيل للمرافعة', source: 'text' },
    { officeId: office._id, caseId: cases[1]._id, date: new Date(now.getTime() - 10 * day), court: cases[1].court, result: 'ندب خبير', source: 'voice' },
  ]);

  await Fee.insertMany([
    { officeId: office._id, caseId: cases[0]._id, clientId: clients[0]._id, amount: 7500, dueDate: new Date(now.getTime() + 3 * day) },
    { officeId: office._id, caseId: cases[1]._id, clientId: clients[1]._id, amount: 12000, dueDate: new Date(now.getTime() - 2 * day), status: 'overdue' },
  ]);

  const sampleText = 'النهاردة في محكمة الزقازيق الابتدائية، القضية رقم 1234 لسنة 2026 اتأجلت لجلسة 28/12/2026 للمرافعة';
  const extracted = extractDecision(sampleText);
  await DecisionDraft.create({
    officeId: office._id,
    caseId: cases[0]._id,
    clientId: clients[0]._id,
    sourceType: 'voice',
    rawText: sampleText,
    transcript: sampleText,
    extracted,
    clientMessage: buildClientMessage({
      clientName: clients[0].name, caseNumber: cases[0].caseNumber,
      decisionType: extracted.decisionType, result: extracted.result,
      nextDate: extracted.nextDate, officeName: office.name,
    }),
    status: 'pending',
    createdBy: lawyer._id,
  });

  console.log('seeded:', { email: DEMO_EMAIL, password: DEMO_PASSWORD, office: office.name });
  return { email: DEMO_EMAIL, password: DEMO_PASSWORD };
}

// CLI: `node src/seed.js` reseeds a database you point MONGODB_URI at.
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  connectDb()
    .then(seedDemo)
    .then(() => mongoose.disconnect())
    .catch((e) => { console.error(e); process.exit(1); });
}
