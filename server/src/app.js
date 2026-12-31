import fs from 'fs';
import path from 'path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import { env, ROOT_DIR, UPLOAD_DIR } from './config/env.js';
import { connectDB } from './config/db.js';
import { protect } from './middleware/auth.js';
import { ApiError, errorHandler, notFound } from './middleware/error.js';
import { ensureSeed } from './utils/seed.js';
import { applyPermissions, applyTeams } from './utils/teams.js';
import { clearLeaveTraces, clearRefusedLeaves, deleteArchivedLeaves, freshStart } from './utils/freshStart.js';

import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import departmentRoutes from './routes/departments.js';
import attendanceRoutes from './routes/attendance.js';
import leaveRoutes from './routes/leaves.js';
import taskRoutes from './routes/tasks.js';
import projectRoutes from './routes/projects.js';
import dailyReportRoutes from './routes/dailyReports.js';
import calendarRoutes from './routes/calendar.js';
import marketingRoutes from './routes/marketing.js';
import dashboardRoutes from './routes/dashboard.js';
import reportRoutes from './routes/reports.js';
import uploadRoutes from './routes/uploads.js';
import pushRoutes from './routes/push.js';
import { notifications, announcements, activity } from './routes/notifications.js';

/** Database commands start with "$"; nothing people type into this app does as a field name. */
function hasOperator(v, depth = 0) {
  if (!v || typeof v !== 'object') return false;
  if (depth > 20) return true;
  return Object.entries(v).some(([k, x]) => k.startsWith('$') || k === '__proto__' || hasOperator(x, depth + 1));
}

let ready = null;

/** Connect to the database and prepare it. Safe to call many times: the work runs once per process. */
export function init() {
  ready ??= (async () => {
    await connectDB();
    await ensureSeed();
    await applyTeams();
    await applyPermissions();
    await freshStart();
    await clearRefusedLeaves();
    await clearLeaveTraces();
    await deleteArchivedLeaves();
  })().catch((e) => {
    ready = null; // let the next request try again
    throw e;
  });
  return ready;
}

/**
 * Build the Express app. `beforeApi` runs on every /api request after the database is ready
 * (used on Vercel to run reminders, since there is no long-running process there).
 */
export function createApp({ serveClient = true, beforeApi } = {}) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }));
  app.use(cors({ origin: env.clientUrls, credentials: true }));
  // Far above normal use, also for a whole office behind one connection.
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 1500, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many requests. Wait a minute and try again.' } }));
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
  app.use(express.json({ limit: '2mb' }));
  app.use((req, _res, next) => next(hasOperator(req.body) || hasOperator(req.query) ? new ApiError(400, 'Invalid request') : undefined));
  if (!env.isProd) app.use(morgan('dev'));

  app.get('/api/health', (_req, res) => res.json({ ok: true, time: new Date() }));
  app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

  app.use('/api', async (req, _res, next) => {
    try {
      await init();
      beforeApi?.(req);
      next();
    } catch (e) {
      next(e);
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', protect, userRoutes);
  app.use('/api/departments', protect, departmentRoutes);
  app.use('/api/attendance', protect, attendanceRoutes);
  app.use('/api/leaves', protect, leaveRoutes);
  app.use('/api/tasks', protect, taskRoutes);
  app.use('/api/projects', protect, projectRoutes);
  app.use('/api/daily-reports', protect, dailyReportRoutes);
  app.use('/api/calendar', protect, calendarRoutes);
  app.use('/api/marketing', protect, marketingRoutes);
  app.use('/api/dashboard', protect, dashboardRoutes);
  app.use('/api/reports', protect, reportRoutes);
  app.use('/api/uploads', protect, uploadRoutes);
  app.use('/api/notifications', protect, notifications);
  app.use('/api/push', protect, pushRoutes);
  app.use('/api/announcements', protect, announcements);
  app.use('/api/activity', protect, activity);

  // Serve the built front-end in production (npm run build in /client).
  const clientDist = path.resolve(ROOT_DIR, '..', 'client', 'dist');
  if (serveClient && fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/api|\/uploads|\/socket\.io).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  app.use('/api', notFound);
  app.use(errorHandler);
  return { app, clientDist };
}
