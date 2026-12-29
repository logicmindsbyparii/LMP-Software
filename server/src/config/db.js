import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { env, DATA_DIR } from './env.js';

let embedded = null;

export async function connectDB() {
  let uri = env.mongoUri;
  if (!uri && env.onVercel) throw new Error('MONGODB_URI is not set: connect a MongoDB Atlas database to this Vercel project');
  if (!uri) {
    // No external database configured: run an embedded MongoDB that persists to disk.
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const dbPath = path.join(DATA_DIR, 'db');
    fs.mkdirSync(dbPath, { recursive: true });
    console.log('[db] MONGO_URI not set - starting embedded MongoDB (first start downloads the binary)…');
    embedded = await MongoMemoryServer.create({
      instance: { dbPath, storageEngine: 'wiredTiger', port: 27027, launchTimeout: 120000 },
    });
    uri = embedded.getUri('compy');
  }
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  console.log(`[db] connected${embedded ? ' (embedded, data in server/data/db)' : ''}`);
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (embedded) await embedded.stop({ doCleanup: false });
}
