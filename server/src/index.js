import fs from 'fs';
import http from 'http';
import os from 'os';
import { env } from './config/env.js';
import { disconnectDB } from './config/db.js';
import { createApp, init } from './app.js';
import { initRealtime } from './utils/realtime.js';
import { startScheduler } from './utils/scheduler.js';

const { app, clientDist } = createApp();
const server = http.createServer(app);
initRealtime(server);

await init();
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
