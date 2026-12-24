import http from 'node:http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { createApp } from './app.js';
import { connectDb } from './db.js';
import { config } from './config.js';
import { startReminders } from './services/reminders.js';
import { User } from './models/User.js';
import { seedDemo } from './seed.js';

const app = createApp();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('unauthorized'));
    const payload = jwt.verify(token, config.jwtSecret);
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
