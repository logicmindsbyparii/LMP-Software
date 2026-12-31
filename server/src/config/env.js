import 'dotenv/config';
import path from 'path';

// Hosts like Vercel run in UTC and reserve TZ, so APP_TZ (e.g. Asia/Kolkata) sets the zone used for attendance times.
if (process.env.APP_TZ) process.env.TZ = process.env.APP_TZ;
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const ROOT_DIR = path.resolve(__dirname, '..', '..');
export const UPLOAD_DIR = path.join(ROOT_DIR, 'uploads');
export const DATA_DIR = path.join(ROOT_DIR, 'data');

export const env = {
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI || process.env.MONGODB_URI || '', // MONGODB_URI is what the Vercel MongoDB Atlas integration sets
  onVercel: Boolean(process.env.VERCEL),
  // Uploads go to Vercel Blob when its token is present (needed on Vercel, whose disk is read-only)
  blobToken: process.env.BLOB_READ_WRITE_TOKEN || '',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret',
  jwtExpires: process.env.JWT_EXPIRES || '7d',
  // Other websites that may call the API. On Vercel the app and the API share one address, so there are none.
  clientUrls: (process.env.CLIENT_URL || (process.env.VERCEL ? '' : 'http://localhost:5173')).split(',').map((s) => s.trim()).filter(Boolean),
  lateGraceMinutes: Number(process.env.LATE_GRACE_MINUTES ?? 10),
  // First day attendance counts (YYYY-MM-DD). Earlier days are never marked absent.
  attendanceStart: process.env.ATTENDANCE_START || '2026-12-31',
  isProd: process.env.NODE_ENV === 'production',
};

if ((env.isProd || env.onVercel) && (!process.env.JWT_SECRET || env.jwtSecret.length < 24)) {
  throw new Error('JWT_SECRET must be set to a long random value in production');
}
