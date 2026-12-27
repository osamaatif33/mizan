import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireAuth } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/security.js';
import { runAgent, officeCap, officeSpend, monthKey } from '../ai/agent.js';
import { AiUsage } from '../models/AiUsage.js';
import { toolSchemas } from '../ai/tools.js';
import { config } from '../config.js';
import { getProvider } from '../ai/provider.js';

export const aiRouter = express.Router();
aiRouter.use(requireAuth);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RESULTS_DIR = path.resolve(__dirname, '../../eval/results');

// تشغيل الوكيل: الموديل بينادي أدوات، والرد النهائي JSON متحقق منه
aiRouter.post('/agent', aiLimiter, async (req, res) => {
  const message = String(req.body?.message || '').trim();
  const provider = req.body?.provider ? String(req.body.provider) : undefined;
  if (provider && !['mock', 'openai', 'gemini'].includes(provider)) return res.status(400).json({ error: 'مزوّد غير معروف' });
  try {
    const result = await runAgent({
      officeId: req.user.officeId,
      userId: req.user.id,
      message,
      io: req.app.get('io'),
      providerName: provider,
    });
    if (!result.ok) {
      const status = result.code === 'monthly_cap_reached' ? 402 : result.code === 'missing_api_key' ? 503 : 400;
      return res.status(status).json(result);
    }
    res.json(result);
  } catch (err) {
    console.error('[ai] agent failed', err.message);
    res.status(500).json({ error: 'حصل خطأ في الوكيل، جرّب تاني' });
  }
});

// لوحة التكلفة: استهلاك الشهر الحالي للمكتب + آخر الطلبات
aiRouter.get('/usage', async (req, res) => {
  try {
    const [cap, spend, recent, byDay] = await Promise.all([
      officeCap(req.user.officeId),
      officeSpend(req.user.officeId),
      AiUsage.find({ officeId: req.user.officeId }).sort({ createdAt: -1 }).limit(20)
        .select('requestId provider model intent promptTokens completionTokens costUsd steps toolCalls ok blocked errorCode createdAt').lean(),
      AiUsage.aggregate([
        { $match: { officeId: req.user.officeId, month: monthKey() } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Africa/Cairo' } }, costUsd: { $sum: '$costUsd' }, tokens: { $sum: { $add: ['$promptTokens', '$completionTokens'] } }, requests: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
    ]);
    res.json({
      month: monthKey(),
      capUsd: cap,
      spendUsd: spend.costUsd,
      remainingUsd: Math.max(0, Math.round((cap - spend.costUsd) * 1e6) / 1e6),
      promptTokens: spend.promptTokens,
      completionTokens: spend.completionTokens,
      requests: spend.requests,
      provider: config.ai.provider,
      model: getProvider(config.ai.provider).model,
      recent,
      byDay: byDay.map((d) => ({ day: d._id, costUsd: Math.round(d.costUsd * 1e6) / 1e6, tokens: d.tokens, requests: d.requests })),
    });
  } catch (err) {
    console.error('[ai] usage failed', err.message);
    res.status(500).json({ error: 'مش قادر أجيب بيانات الاستخدام' });
  }
});

// الأدوات المتاحة (للعرض في الواجهة)
aiRouter.get('/tools', (req, res) => {
  res.json({
    tools: toolSchemas().map((t) => ({ name: t.function.name, description: t.function.description, parameters: t.function.parameters })),
    providers: ['mock', 'openai', 'gemini'],
    activeProvider: config.ai.provider,
  });
});

// آخر نتيجة تقييم محفوظة (بتتحدث مع كل تشغيل)
aiRouter.get('/eval/latest', async (req, res) => {
  try {
    const files = (await fs.readdir(RESULTS_DIR).catch(() => [])).filter((f) => f.endsWith('.json')).sort();
    if (!files.length) return res.json({ available: false });
    const latest = JSON.parse(await fs.readFile(path.join(RESULTS_DIR, files[files.length - 1]), 'utf8'));
    res.json({ available: true, file: files[files.length - 1], ...latest });
  } catch (err) {
    res.status(500).json({ error: 'مش قادر أقرأ نتائج التقييم' });
  }
});
