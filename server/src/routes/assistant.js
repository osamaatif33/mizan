import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import { answerOfficeQuestion, SUGGESTIONS } from '../services/officeAssistant.js';

export const assistantRouter = express.Router();
assistantRouter.use(requireAuth);

// اقتراحات جاهزة للشات
assistantRouter.get('/suggestions', (req, res) => res.json({ suggestions: SUGGESTIONS }));

// سؤال بالعربي الطبيعي — الإجابة من بيانات مكتب المحامي اللي داخل بحسابه بس
assistantRouter.post('/ask', async (req, res) => {
  const question = String(req.body?.question || '').trim();
  if (!question) return res.status(400).json({ error: 'اكتب سؤالك الأول' });
  if (question.length > 500) return res.status(400).json({ error: 'السؤال طويل أوي' });
  try {
    const result = await answerOfficeQuestion({ officeId: req.user.officeId, question });
    res.json({ ...result, question });
  } catch (err) {
    console.error('[assistant] failed', err.message);
    res.status(500).json({ error: 'حصل خطأ في المساعد، جرّب تاني' });
  }
});
