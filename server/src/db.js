import mongoose from 'mongoose';
import { config } from './config.js';

export async function connectDb(uri = process.env.MONGODB_URI || config.mongoUri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  console.log('[db] connected');
  return mongoose.connection;
}
