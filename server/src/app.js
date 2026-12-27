import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { authRouter } from './routes/auth.js';
import { clientsRouter } from './routes/clients.js';
import { casesRouter } from './routes/cases.js';
import { draftsRouter } from './routes/drafts.js';
import { feesRouter } from './routes/fees.js';
import { statsRouter } from './routes/stats.js';
import { webhookRouter } from './routes/webhook.js';
import { chatRouter } from './routes/chat.js';
import { mediaRouter } from './routes/media.js';
import { assistantRouter } from './routes/assistant.js';
import { securityHeaders, globalLimiter, originCheck } from './middleware/security.js';
import { aiRouter } from './routes/ai.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(cors({ origin: originCheck, credentials: true }));
  app.use('/api', globalLimiter);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true, service: 'mizan', ts: new Date().toISOString() }));

  app.use('/api/auth', authRouter);
  app.use('/api/clients', clientsRouter);
  app.use('/api/cases', casesRouter);
  app.use('/api/drafts', draftsRouter);
  app.use('/api/fees', feesRouter);
  app.use('/api/stats', statsRouter);
  app.use('/api/chat', chatRouter);
  app.use('/api/media', mediaRouter);
  app.use('/api/assistant', assistantRouter);
  app.use('/api/ai', aiRouter);
  app.use('/webhook', webhookRouter);

  app.get('/robots.txt', (req, res) => {
    res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: https://mizan-9vjd.onrender.com/sitemap.xml\n');
  });
  app.get('/sitemap.xml', (req, res) => {
    res.type('application/xml').send(
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://mizan-9vjd.onrender.com/</loc><changefreq>weekly</changefreq></url>\n</urlset>\n'
    );
  });

  const dist = path.resolve(__dirname, '../../web/dist');
  app.use(express.static(dist));
  app.get(/^(?!\/api|\/webhook).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));

  app.use((err, req, res, next) => {
    console.error('[error]', err.message);
    res.status(500).json({ error: 'حصل خطأ في السيرفر' });
  });

  return app;
}
