import 'dotenv/config';

export const config = {
  port: process.env.PORT || 4000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/mizan',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  jwtExpires: '7d',
  whatsapp: {
    provider: process.env.WHATSAPP_PROVIDER || 'mock', // mock | cloud
    apiVersion: process.env.WHATSAPP_API_VERSION || 'v21.0',
    verifyToken: process.env.WHATSAPP_VERIFY_TOKEN || 'mizan-verify',
    // fallback credentials used when an office has not connected its own WABA
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
    wabaId: process.env.WHATSAPP_WABA_ID || '',
    token: process.env.WHATSAPP_TOKEN || '',
    templateLang: process.env.WHATSAPP_TEMPLATE_LANG || 'ar',
  },
  // AI providers: 'rule' (deterministic Arabic parser, free) or 'openai' (paid)
  ai: {
    extractor: process.env.AI_EXTRACTOR || 'rule',
    transcriber: process.env.AI_TRANSCRIBER || 'mock', // mock | openai
    ocr: process.env.AI_OCR || 'mock', // mock | openai
    openaiKey: process.env.OPENAI_API_KEY || '',
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    provider: process.env.AI_PROVIDER || 'mock', // mock | openai
    monthlyCapUsd: Number(process.env.AI_MONTHLY_CAP_USD || 5),
    geminiKey: process.env.GEMINI_API_KEY || '',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  },
};
