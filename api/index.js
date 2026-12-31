// Vercel entry point: the whole API runs as one serverless function.
// Locally the app still runs as a normal server (npm start), with live updates and a timer for reminders.
import { waitUntil } from '@vercel/functions';
import { createApp } from '../server/src/app.js';
import { setKeepAlive } from '../server/src/utils/activity.js';
import { runReminders } from '../server/src/utils/scheduler.js';

setKeepAlive(waitUntil);

// No long-running process on Vercel: run the reminder checks at most every 5 minutes, triggered by API traffic.
let lastRun = 0;
const { app } = createApp({
  serveClient: false,
  beforeApi: () => {
    if (Date.now() - lastRun < 5 * 60 * 1000) return;
    lastRun = Date.now();
    waitUntil(runReminders());
  },
});

export default app;
