import http from 'node:http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { createApp } from './app.js';
import { connectDb } from './db.js';
import { config } from './config.js';
import { startReminders } from './services/reminders.js';
import { User } from './models/User.js';
import { seedDemo } from './seed.js';
import { parseCookies, SESSION_COOKIE } from './middleware/auth.js';
import { Session } from './models/Session.js';
import { APP_ORIGINS } from './middleware/security.js';

const app = createApp();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: APP_ORIGINS, credentials: true } });

io.use(async (socket, next) => {
  try {
    const cookies = parseCookies(socket.handshake.headers?.cookie || '');
    const token = cookies[SESSION_COOKIE] || socket.handshake.auth?.token;
    if (!token) return next(new Error('unauthorized'));
    const payload = jwt.verify(token, config.jwtSecret);
    if (payload.jti) {
      const alive = await Session.exists({ jti: payload.jti, revokedAt: null, expiresAt: { $gt: new Date() } });
      if (!alive) return next(new Error('unauthorized'));
    }
    socket.officeId = payload.officeId;
    return next();
  } catch {
    return next(new Error('unauthorized'));
  }
});

io.on('connection', (socket) => {
  socket.join(`office:${socket.officeId}`);
});

app.set('io', io);

process.on('unhandledRejection', (err) => console.error('[unhandledRejection]', err?.message || err));
process.on('uncaughtException', (err) => console.error('[uncaughtException]', err?.message || err));

async function main() {
  // وضع المعاينة فقط: قاعدة بيانات في الذاكرة لما مفيش MONGODB_URI (البيانات بتترجع لأصلها مع كل إعادة تشغيل)
  if (!process.env.MONGODB_URI && process.env.PREVIEW_DEMO === '1') {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const mem = await MongoMemoryServer.create({ instance: { dbName: 'mizan' } });
    process.env.MONGODB_URI = mem.getUri('mizan');
    console.log('[preview] in-memory demo database');
  }
  await connectDb();

  // Fresh database (first deploy): create the demo office so the link opens on a working app.
  if (process.env.SEED_DEMO !== 'false') {
    const users = await User.countDocuments();
    if (users === 0) await seedDemo();
  }

  startReminders(io);
  server.listen(config.port, () => console.log(`[mizan] listening on :${config.port}`));
}

main().catch((err) => {
  console.error('[fatal]', err);
  process.exit(1);
});
