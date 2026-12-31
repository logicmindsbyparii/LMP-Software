import { ActivityLog, Notification, Project, Task, User } from '../models/index.js';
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

/**
 * Tell the admins and everyone with `adminAlerts` about something in the team.
 * Use it next to a personal `notify`; put the people told personally in `by`.
 */
export function notifyAdmins(options) {
  return notify([], { ...options, team: true });
}

/** Where a copied notification leads: the task or project when that person may open it, otherwise their list. */
async function linkFor(user, link = '') {
  if (link === '/attendance') return link;
  const task = /^\/tasks\?open=([a-f0-9]{24})$/.exec(link)?.[1];
  if (task) {
    const t = await Task.findById(task).select('assignee assignedBy').populate('assignee', 'department').lean();
    const mine = t && [t.assignee?._id, t.assignedBy].some((id) => String(id) === String(user._id));
    if (mine || (t && user.canAssign && user.department && String(t.assignee?.department) === String(user.department))) return link;
  }
  const project = /^\/projects\/([a-f0-9]{24})$/.exec(link)?.[1];
  if (project && (await Project.exists({ _id: project, $or: [{ members: user._id }, { lead: user._id }] }))) return link;
  return '/notifications';
}

/**
 * `by`: who caused it (and anyone told separately), so they do not get a copy of it.
 * `team`: the admins and people with `adminAlerts` get it too. `personal`: only the named people get it.
 */
async function saveNotifications(userIds, { type = 'info', title, message, link, key, by, team, personal }) {
  const ids = [...new Set([].concat(userIds).filter(Boolean).map(String))];
  const not = [].concat(by || []).filter(Boolean).map(String);
  if (team) ids.push(...(await adminIds()).map(String).filter((id) => !ids.includes(id) && !not.includes(id)));
  if (!ids.length && !team) return;
  const links = {};
  // Employees with `adminAlerts` get whatever goes to an admin.
  if (team || (!personal && (await User.exists({ _id: { $in: ids }, role: 'admin' })))) {
    const skip = [...ids, ...not];
    const copies = await User.find({ adminAlerts: true, status: 'active', role: { $ne: 'admin' }, _id: { $nin: skip } }).select('canAssign department').lean();
    for (const u of copies) {
      ids.push(String(u._id));
      links[u._id] = await linkFor(u, link);
    }
  }
  await Promise.all(ids.map(async (id) => {
    if (key && (await Notification.exists({ user: id, key }))) return;
    const n = await Notification.create({ user: id, type, title, message, link: links[id] || link, key });
    emitToUser(id, 'notification', n);
    await pushToUser(id, { title, message, link: links[id] || link, tag: String(n._id) });
  }));
}

export async function adminIds() {
  return (await User.find({ role: 'admin', status: 'active' }).select('_id').lean()).map((u) => u._id);
}
