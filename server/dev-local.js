// Local dev launcher: boots an in-memory MongoDB, seeds the demo office, then starts the API.
// Production uses MONGODB_URI (Atlas) and never touches this file.
import { MongoMemoryServer } from 'mongodb-memory-server';

const mongod = await MongoMemoryServer.create({ instance: { dbName: 'mizan' } });
process.env.MONGODB_URI = mongod.getUri('mizan');
console.log('[dev] in-memory mongo at', process.env.MONGODB_URI);

await import('./src/seed.js');
await import('./src/index.js');
