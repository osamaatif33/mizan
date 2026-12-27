#!/usr/bin/env node
// تقييم الوكيل: مجموعة حالات معروفة الإجابة، أمر واحد، نسبة نجاح، ونتيجة محفوظة مع كل تشغيل.
// الاستخدام: npm run eval            (المزوّد المحلي)
//            npm run eval -- --provider openai   (بمفتاح OPENAI_API_KEY)
import fs from 'node:fs/promises';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const provider = arg('provider', process.env.AI_PROVIDER || 'mock');
const base = arg('base', ''); // تشغيل التقييم على خدمة منشورة بدل التشغيل المحلي

if (base) {
  const baseUrl = base.replace(/\/$/, '');
  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: process.env.EVAL_EMAIL || 'demo@mizan.app', password: process.env.EVAL_PASSWORD || 'demo1234' }),
  });
  if (!login.ok) { console.error('login failed', login.status); process.exit(1); }
  const cookies = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const csrf = decodeURIComponent((cookies.match(/mizan_csrf=([^;]+)/) || [])[1] || '');
  const allCases = JSON.parse(await fs.readFile(path.join(__dirname, 'cases.json'), 'utf8'));
  const limit = Number(arg('limit', 0));
  const offset = Number(arg('offset', 0));
  const delayMs = Number(arg('delay', 0));
  const cases = limit > 0 ? allCases.slice(offset, offset + limit) : allCases.slice(offset);
  const iso = (v) => {
    const str = String(v || '');
    let d = null;
    let m = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (m) d = new Date(`${m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}T09:00:00+02:00`);
    if (!d || Number.isNaN(d.getTime())) d = new Date(str);
    return Number.isNaN(d.getTime()) ? null : new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(d);
  };
  const rows = [];
  for (const [i, item] of cases.entries()) {
    if (i > 0 && delayMs) await new Promise((r) => setTimeout(r, delayMs));
    let res = {};
    try {
      const r = await fetch(`${baseUrl}/api/ai/agent`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: cookies, 'x-csrf-token': csrf }, body: JSON.stringify({ message: item.input }) });
      res = await r.json();
    } catch (e) { res = { error: String(e).slice(0, 120) }; }
    const s = res.structured || {};
    const calls = res.toolCalls || [];
    const used = calls.map((c) => c.tool);
    const checks = [['intent', s.intent === item.expect.intent]];
    for (const tool of item.expect.tools || []) checks.push([`tool:${tool}`, used.includes(tool)]);
    if (item.expect.caseNumber) checks.push(['caseNumber', String(s.caseNumber || '') === item.expect.caseNumber || calls.some((c) => String(c.args?.caseNumber || '') === item.expect.caseNumber)]);
    if (item.expect.status) checks.push(['status', calls.some((c) => c.tool === 'update_case_status' && c.args?.status === item.expect.status)]);
    if (item.expect.date) checks.push(['date', calls.some((c) => c.tool === 'schedule_reminder' && iso(c.args?.date) === item.expect.date)]);
    if (item.expect.messageIncludes) checks.push(['message', calls.some((c) => c.tool === 'send_client_update' && norm(c.args?.message || '').includes(norm(item.expect.messageIncludes)))]);
    if (item.expect.messageKeywords) checks.push(['message', calls.some((c) => c.tool === 'send_client_update' && hasAll(c.args?.message || '', item.expect.messageKeywords))]);
    if (item.expect.messageAny) checks.push(['message', calls.some((c) => c.tool === 'send_client_update' && hasAnyGroup(c.args?.message || '', item.expect.messageAny))]);
    if (item.expect.replyIncludes) checks.push(['reply', norm(s.reply || '').includes(norm(item.expect.replyIncludes))]);
    if (item.expect.replyKeywords) checks.push(['reply', hasAll(s.reply || '', item.expect.replyKeywords)]);
    const pass = checks.every((c) => c[1]);
    rows.push({ id: item.id, input: item.input, expect: item.expect, pass, failed: checks.filter((c) => !c[1]).map((c) => c[0]), got: s, toolCalls: calls.map((c) => ({ tool: c.tool, args: c.args, ok: c.result?.ok })), usage: res.usage || null, error: res.error || null });
  }
  const passed = rows.filter((r) => r.pass).length;
  const rate = Math.round((passed / rows.length) * 1000) / 10;
  let commit = 'unknown';
  try { commit = execSync('git rev-parse --short HEAD', { cwd: path.resolve(__dirname, '../..') }).toString().trim(); } catch {}
  const summary = { ranAt: new Date().toISOString(), provider: `remote:${baseUrl}`, commit, total: rows.length, passed, failed: rows.length - passed, successRate: rate, tokens: rows.reduce((n, r) => n + (r.usage?.promptTokens || 0) + (r.usage?.completionTokens || 0), 0), costUsd: Math.round(rows.reduce((n, r) => n + (r.usage?.costUsd || 0), 0) * 1e6) / 1e6, cases: rows };
  const stamp = summary.ranAt.replace(/[:.]/g, '-');
  await fs.mkdir(path.join(__dirname, 'results'), { recursive: true });
  const file = path.join(__dirname, 'results', `${stamp}-remote.json`);
  await fs.writeFile(file, JSON.stringify(summary, null, 1));
  await fs.appendFile(path.join(__dirname, 'HISTORY.md'), `| ${summary.ranAt} | remote | ${commit} | ${passed}/${rows.length} | ${rate}% | ${summary.tokens} توكن | $${summary.costUsd} |\n`);
  console.log(`\nتقييم ميزان — عن بعد: ${baseUrl} — الكوميت: ${commit}`);
  console.log('─'.repeat(78));
  for (const r of rows) { console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.id.padEnd(26)} ${r.pass ? '' : '— فشل: ' + r.failed.join(', ')}`); if (!r.pass) console.log(`      got: ${JSON.stringify(r.got)} calls=${JSON.stringify(r.toolCalls)} err=${r.error || ''}`); }
  console.log('─'.repeat(78));
  console.log(`النتيجة: ${passed}/${rows.length} — نسبة النجاح ${rate}% — توكنز ${summary.tokens} — تكلفة $${summary.costUsd}`);
  console.log(`الملف: ${path.relative(process.cwd(), file)}`);
  process.exit(0);
}

const { MongoMemoryServer } = await import('mongodb-memory-server');
const mongod = await MongoMemoryServer.create({ instance: { dbName: 'mizan-eval' } });
process.env.MONGODB_URI = mongod.getUri('mizan-eval');

const mongoose = (await import('mongoose')).default;
const { Office } = await import('../src/models/Office.js');
const { User } = await import('../src/models/User.js');
const { Client } = await import('../src/models/Client.js');
const { Case } = await import('../src/models/Case.js');
const { runAgent } = await import('../src/ai/agent.js');
const { parseDate } = await import('../src/ai/tools.js');

await mongoose.connect(process.env.MONGODB_URI);

const office = await Office.create({ name: 'مكتب التقييم', city: 'الزقازيق', aiMonthlyCapUsd: 5 });
const user = await User.create({ officeId: office._id, name: 'محامي التقييم', email: 'eval@mizan.app', passwordHash: 'x', role: 'owner' });
const clients = await Client.insertMany([
  { officeId: office._id, name: 'أحمد سعيد', phone: '201111111111' },
  { officeId: office._id, name: 'منى عبد الرحمن', phone: '201222222222' },
  { officeId: office._id, name: 'شركة الدلتا', phone: '201333333333' },
]);
await Case.insertMany([
  { officeId: office._id, caseNumber: '1234 لسنة 2026', title: 'نزاع ملكية أرض زراعية', court: 'محكمة الزقازيق الابتدائية', clientId: clients[0]._id, lawyerId: user._id },
  { officeId: office._id, caseNumber: '567 لسنة 2025', title: 'قضية جنائية - تبديد', court: 'محكمة جنايات الزقازيق', clientId: clients[1]._id, lawyerId: user._id },
  { officeId: office._id, caseNumber: '89 لسنة 2026', title: 'مطالبة بمستحقات توريد', court: 'محكمة شمال القاهرة', clientId: clients[2]._id, lawyerId: user._id },
]);

const allCases = JSON.parse(await fs.readFile(path.join(__dirname, 'cases.json'), 'utf8'));
const limit = Number(arg('limit', 0));
const offset = Number(arg('offset', 0));
const delayMs = Number(arg('delay', 0));
const cases = limit > 0 ? allCases.slice(offset, offset + limit) : allCases.slice(offset);

// مطابقة دلالية: توحيد الحروف وإزالة التشكيل قبل المقارنة (الصياغة الحرة مش خطأ)
function norm(text) {
  return String(text || '')
    .replace(/[\u064B-\u0652\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}
function hasAll(haystack, words) { const h = norm(haystack); return words.every((w) => h.includes(norm(w))); }
function hasAnyGroup(haystack, groups) { const h = norm(haystack); return (groups || []).every((g) => g.some((w) => h.includes(norm(w)))); }

const isoDate = (value) => {
  const d = parseDate(value);
  if (!d) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(d);
};

function score(result, expect) {
  const s = result.structured || {};
  const calls = result.toolCalls || [];
  const used = calls.map((c) => c.tool);
  const checks = [];
  checks.push(['intent', s.intent === expect.intent]);
  for (const tool of expect.tools || []) checks.push([`tool:${tool}`, used.includes(tool)]);
  if (expect.caseNumber) {
    checks.push(['caseNumber', String(s.caseNumber || '') === expect.caseNumber || calls.some((c) => String(c.args?.caseNumber || '') === expect.caseNumber)]);
  }
  if (expect.status) checks.push(['status', calls.some((c) => c.tool === 'update_case_status' && c.args?.status === expect.status)]);
  if (expect.date) checks.push(['date', calls.some((c) => c.tool === 'schedule_reminder' && isoDate(c.args?.date) === expect.date)]);
  if (expect.messageIncludes) checks.push(['message', calls.some((c) => c.tool === 'send_client_update' && norm(c.args?.message || '').includes(norm(expect.messageIncludes)))]);
  if (expect.messageKeywords) checks.push(['message', calls.some((c) => c.tool === 'send_client_update' && hasAll(c.args?.message || '', expect.messageKeywords))]);
  if (expect.messageAny) checks.push(['message', calls.some((c) => c.tool === 'send_client_update' && hasAnyGroup(c.args?.message || '', expect.messageAny))]);
  if (expect.replyIncludes) checks.push(['reply', norm(s.reply || '').includes(norm(expect.replyIncludes))]);
  if (expect.replyKeywords) checks.push(['reply', hasAll(s.reply || '', expect.replyKeywords)]);
  return { pass: checks.every((c) => c[1]), failed: checks.filter((c) => !c[1]).map((c) => c[0]) };
}

const rows = [];
for (const [i, item] of cases.entries()) {
  if (i > 0 && delayMs) await new Promise((r) => setTimeout(r, delayMs));
  const result = await runAgent({ officeId: office._id, userId: user._id, message: item.input, providerName: provider });
  const { pass, failed } = score(result, item.expect);
  rows.push({ id: item.id, input: item.input, expect: item.expect, pass, failed, got: result.structured || null, toolCalls: (result.toolCalls || []).map((c) => ({ tool: c.tool, args: c.args, ok: c.result?.ok })), usage: result.usage || null, error: result.error || null });
}

const passed = rows.filter((r) => r.pass).length;
const rate = Math.round((passed / rows.length) * 1000) / 10;
let commit = 'unknown';
try { commit = execSync('git rev-parse --short HEAD', { cwd: path.resolve(__dirname, '../..') }).toString().trim(); } catch {}

const summary = {
  ranAt: new Date().toISOString(),
  provider,
  commit,
  total: rows.length,
  passed,
  failed: rows.length - passed,
  successRate: rate,
  tokens: rows.reduce((n, r) => n + (r.usage?.promptTokens || 0) + (r.usage?.completionTokens || 0), 0),
  costUsd: Math.round(rows.reduce((n, r) => n + (r.usage?.costUsd || 0), 0) * 1e6) / 1e6,
  cases: rows,
};

const stamp = summary.ranAt.replace(/[:.]/g, '-');
await fs.mkdir(path.join(__dirname, 'results'), { recursive: true });
const file = path.join(__dirname, 'results', `${stamp}-${provider}.json`);
await fs.writeFile(file, JSON.stringify(summary, null, 1));
await fs.appendFile(
  path.join(__dirname, 'HISTORY.md'),
  `| ${summary.ranAt} | ${provider} | ${commit} | ${passed}/${rows.length} | ${rate}% | ${summary.tokens} توكن | $${summary.costUsd} |\n`
);

console.log(`\nتقييم ميزان — المزوّد: ${provider} — الكوميت: ${commit}`);
console.log('─'.repeat(78));
for (const r of rows) {
  console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.id.padEnd(26)} ${r.pass ? '' : '— فشل: ' + r.failed.join(', ')}`);
  if (!r.pass) console.log(`      got: ${JSON.stringify(r.got)} calls=${JSON.stringify(r.toolCalls)}`);
}
console.log('─'.repeat(78));
console.log(`النتيجة: ${passed}/${rows.length} — نسبة النجاح ${rate}% — توكنز ${summary.tokens} — تكلفة $${summary.costUsd}`);
console.log(`الملف: ${path.relative(process.cwd(), file)}`);

await mongoose.disconnect();
await mongod.stop();
process.exit(rate >= Number(arg('min', 0)) ? 0 : 1);
