import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

// الأصول المسموح لها تكلّم الـ API والـ socket: الموقع المنشور + التطوير المحلي
export const APP_ORIGINS = (process.env.APP_ORIGINS || 'https://mizan-9vjd.onrender.com,http://localhost:4000,http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

export function originCheck(origin, cb) {
  if (!origin || APP_ORIGINS.includes(origin)) return cb(null, true);
  return cb(null, false);
}

// رؤوس أمان: CSP مقفولة على نفس الدومين + خطوط جوجل، HSTS، منع التأطير، منع تخمين النوع
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      fontSrc: ["'self'", 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'", 'https://mizan-9vjd.onrender.com', 'wss://mizan-9vjd.onrender.com'],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: [],
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'same-origin' },
  referrerPolicy: { policy: 'no-referrer' },
  hsts: { maxAge: 15552000, includeSubDomains: true, preload: false },
  frameguard: { action: 'deny' },
  noSniff: true,
  hidePoweredBy: true,
});

const message = { error: 'محاولات كتير — استنى شوية وجرّب تاني' };

export const globalLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: 'draft-7', legacyHeaders: false, message });

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'محاولات دخول كتير — استنى ١٥ دقيقة وجرّب تاني' },
});

export const registerLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false, message });

export const uploadLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false, message });

export const chatLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 120, standardHeaders: 'draft-7', legacyHeaders: false, message });

export const aiLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'طلبات الوكيل كتير — استنى شوية' },
});
