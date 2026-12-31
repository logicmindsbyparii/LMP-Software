import { ActivityLog, Notification, User } from '../models/index.js';
import { pushToUser } from './push.js';
import { emitChange, emitToUser } from './realtime.js';

// Set on hosts that stop a server right after it answers (Vercel), so notifications still get saved.
let keepAlive = (promise) => promise;
export const setKeepAlive = (fn) => {
  keepAlive = (promise) => {
    fn(promise);
    return promise;
  };
};

/** Record an important modification in the activity log (fire-and-forget). */
export function logActivity(req, action, entity, entityId, description, meta) {
  return keepAlive(ActivityLog.create({
    user: req.user?._id,
    department: req.user?.department?._id || req.user?.department,
    action,
    entity,
    entityId,
    description,
    meta,
    ip: req.ip,
  })
    .then(() => emitChange('activity'))
    .catch((e) => console.error('[activity]', e.message)));
}

/**
 * Create notifications for one or more users. When `key` is given, a user who
 * already has a notification with that key is skipped (used for reminders).
 */
export function notify(userIds, options) {
  return keepAlive(saveNotifications(userIds, options).catch((e) => console.error('[notify]', e.message)));
}

async function saveNotifications(userIds, { type = 'info', title, message, link, key }) {
  const ids = [...new Set([].concat(userIds).filter(Boolean).map(String))];
  await Promise.all(ids.map(async (id) => {
    if (key && (await Notification.exists({ user: id, key }))) return;
    const n = await Notification.create({ user: id, type, title, message, link, key });
    emitToUser(id, 'notification', n);
    await pushToUser(id, { title, message, link, tag: String(n._id) });
  }));
}

export async function adminIds() {
  return (await User.find({ role: 'admin', status: 'active' }).select('_id').lean()).map((u) => u._id);
}
