import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const ROOT_DIR = path.resolve(__dirname, '..', '..');
export const UPLOAD_DIR = path.join(ROOT_DIR, 'uploads');
export const DATA_DIR = path.join(ROOT_DIR, 'data');

export const env = {
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI || '',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret',
  jwtExpires: process.env.JWT_EXPIRES || '7d',
  clientUrls: (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((s) => s.trim()),
  lateGraceMinutes: Number(process.env.LATE_GRACE_MINUTES ?? 10),
  isProd: process.env.NODE_ENV === 'production',
};

if (env.isProd && (!process.env.JWT_SECRET || env.jwtSecret.length < 24)) {
  throw new Error('JWT_SECRET must be set to a long random value in production');
}
