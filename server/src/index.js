import fs from 'fs';
import path from 'path';
import http from 'http';
import os from 'os';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env, ROOT_DIR, UPLOAD_DIR } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { protect } from './middleware/auth.js';
import { errorHandler, notFound } from './middleware/error.js';
import { initRealtime } from './utils/realtime.js';
import { startScheduler } from './utils/scheduler.js';
import { ensureSeed } from './utils/seed.js';
import { applyTeams } from './utils/teams.js';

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
import { notifications, announcements, activity } from './routes/notifications.js';

const app = express();
app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }));
app.use(cors({ origin: env.clientUrls, credentials: true }));
app.use(express.json({ limit: '2mb' }));
if (!env.isProd) app.use(morgan('dev'));

app.get('/api/health', (_req, res) => res.json({ ok: true, time: new Date() }));
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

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
app.use('/api/announcements', protect, announcements);
app.use('/api/activity', protect, activity);

// Serve the built front-end in production (npm run build in /client).
const clientDist = path.resolve(ROOT_DIR, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^(?!\/api|\/uploads|\/socket\.io).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.use('/api', notFound);
app.use(errorHandler);

const server = http.createServer(app);
initRealtime(server);

await connectDB();
await ensureSeed();
await applyTeams();
startScheduler();
server.listen(env.port, () => {
  console.log(`[api] listening on http://localhost:${env.port}`);
  if (!fs.existsSync(clientDist)) return;
  const lan = Object.entries(os.networkInterfaces()).flatMap(([name, list]) => list.map((n) => ({ ...n, name }))).filter((n) => n.family === 'IPv4' && !n.internal && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(n.address));
  console.log(`\n  This computer:            http://localhost:${env.port}`);
  lan.forEach((n) => console.log(`  Phones on the same Wi-Fi: http://${n.address}:${env.port}   (${n.name})`));
  console.log('');
});

const shutdown = async () => {
  server.close();
  await disconnectDB().catch(() => {});
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
