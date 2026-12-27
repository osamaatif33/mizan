// اختبارات وحدة للـ AI: السقف الشهري، عزل المكاتب، وتحقق المخطط
import { MongoMemoryServer } from 'mongodb-memory-server';
const mongod = await MongoMemoryServer.create({ instance: { dbName: 'mizan-ai-unit' } });
process.env.MONGODB_URI = mongod.getUri('mizan-ai-unit');
const mongoose = (await import('mongoose')).default;
const { Office } = await import('../src/models/Office.js');
const { User } = await import('../src/models/User.js');
const { Client } = await import('../src/models/Client.js');
const { Case } = await import('../src/models/Case.js');
const { AiUsage } = await import('../src/models/AiUsage.js');
const { runAgent, officeSpend, monthKey } = await import('../src/ai/agent.js');
const { validate } = await import('../src/ai/schema.js');
const { RESPONSE_SCHEMA } = await import('../src/ai/provider.js');

await mongoose.connect(process.env.MONGODB_URI);
let pass = 0, fail = 0;
const ok = (m) => { console.log('   PASS:', m); pass++; };
const no = (m) => { console.log('   FAIL:', m); fail++; };

const mkOffice = async (name, cap) => {
  const office = await Office.create({ name, aiMonthlyCapUsd: cap });
  const user = await User.create({ officeId: office._id, name, email: `${name.replace(/\s/g,'')}@mizan.app`, passwordHash: 'x', role: 'owner' });
  const client = await Client.create({ officeId: office._id, name: 'موكل ' + name, phone: '201000000000' });
  await Case.create({ officeId: office._id, caseNumber: '4321 لسنة 2026', title: 'قضية ' + name, court: 'محكمة الزقازيق', clientId: client._id, lawyerId: user._id });
  return { office, user };
};

console.log('== ١) عزل المكاتب في الأدوات');
const A = await mkOffice('مكتب أ', 5);
const B = await mkOffice('مكتب ب', 5);
await Case.create({ officeId: B.office._id, caseNumber: '9001 لسنة 2026', title: 'قضية سرية لمكتب ب', clientId: (await Client.findOne({ officeId: B.office._id }))._id, lawyerId: B.user._id });
const leak = await runAgent({ officeId: A.office._id, userId: A.user._id, message: 'بيانات القضية رقم 9001' });
leak.structured?.reply?.includes('مفيش قضية') ? ok('مكتب أ مش شايف قضية مكتب ب (get_case رجع case_not_found)') : no('تسريب بيانات بين المكاتب: ' + JSON.stringify(leak.structured));
leak.toolCalls?.[0]?.result?.ok === false ? ok('الأداة نفسها رجعت ok:false') : no('الأداة رجعت نجاح بالغلط');

console.log('== ٢) السقف الشهري');
const capOffice = await mkOffice('مكتب السقف', 0.000001);
await AiUsage.create({ officeId: capOffice.office._id, requestId: 'seed-1', month: monthKey(), costUsd: 0.000002, promptTokens: 10, completionTokens: 10, provider: 'mock', model: 'mock' });
const blocked = await runAgent({ officeId: capOffice.office._id, userId: capOffice.user._id, message: 'بيانات القضية رقم 4321' });
blocked.code === 'monthly_cap_reached' ? ok('الطلب اتوقف عند السقف (monthly_cap_reached)') : no('السقف مش شغال: ' + JSON.stringify(blocked).slice(0, 200));
const spend = await officeSpend(capOffice.office._id);
spend.costUsd >= 0.000002 ? ok('الاستهلاك بيتحسب لكل مكتب على حدة') : no('الاستهلاك مش متسجل');

console.log('== ٣) تحقق المخطط (مفيش نص حر)');
validate({ intent: 'case_lookup', reply: 'تمام', toolsUsed: ['get_case'] }, RESPONSE_SCHEMA).valid ? ok('رد مطابق للمخطط عدّى') : no('رد سليم اترفض');
!validate({ intent: 'hack', reply: 'x', toolsUsed: [] }, RESPONSE_SCHEMA).valid ? ok('نية غير مسموحة اترفضت') : no('نية غير مسموحة عدّت');
!validate({ intent: 'case_lookup', reply: 'x', toolsUsed: ['delete_everything'] }, RESPONSE_SCHEMA).valid ? ok('أداة غير مسموحة في الرد اترفضت') : no('أداة غير مسموحة عدّت');
!validate({ intent: 'case_lookup', reply: 'x', toolsUsed: [], extra: 1 }, RESPONSE_SCHEMA).valid ? ok('حقل زيادة اترفض') : no('حقل زيادة عدّى');
!validate({ intent: 'case_lookup', reply: 'x'.repeat(900), toolsUsed: [] }, RESPONSE_SCHEMA).valid ? ok('رد أطول من الحد اترفض') : no('رد طويل عدّى');

console.log('== ٤) أدوات المكتب بتعدّل البيانات فعلاً');
const upd = await runAgent({ officeId: A.office._id, userId: A.user._id, message: 'كسبنا القضية رقم 4321' });
const after = await Case.findOne({ officeId: A.office._id, caseNumber: '4321 لسنة 2026' });
after.status === 'won' ? ok('حالة القضية اتغيرت في قاعدة البيانات (won)') : no('الحالة ما اتغيرتش: ' + after.status);
upd.usage?.costUsd === 0 ? ok('الوضع المحلي تكلفته صفر') : no('تكلفة غريبة في الوضع المحلي');

console.log(`\nالنتيجة: ${pass} ناجح / ${fail} فاشل`);
await mongoose.disconnect();
await mongod.stop();
process.exit(fail ? 1 : 0);
