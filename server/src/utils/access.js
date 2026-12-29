import { User } from '../models/index.js';
import { ApiError } from '../middleware/error.js';

export const isAdmin = (u) => u.role === 'admin';
export const isManager = (u) => u.role === 'manager';
export const deptId = (u) => String(u.department?._id || u.department || '');

/**
 * Which users can `viewer` see private records for?
 * admin → null (everyone), manager → own department, employee → self only.
 */
export async function visibleUserIds(viewer) {
  if (isAdmin(viewer)) return null;
  if (isManager(viewer) && deptId(viewer)) {
    const ids = await User.find({ department: deptId(viewer) }).distinct('_id');
    return ids.map(String).concat(String(viewer._id));
  }
  return [String(viewer._id)];
}

/** Mongo filter on a `user`-like field restricted to what the viewer can see. */
export async function userScope(viewer, field = 'user') {
  const ids = await visibleUserIds(viewer);
  return ids ? { [field]: { $in: ids } } : {};
}

export async function assertCanSeeUser(viewer, userId) {
  const ids = await visibleUserIds(viewer);
  if (ids && !ids.includes(String(userId))) throw new ApiError(403, "You cannot view this employee's records");
}

/** Users the viewer can see (for reports / live boards). */
export async function scopedUsers(viewer, { department, user, includeInactive = false, includeAdmins = false } = {}) {
  const q = includeInactive ? {} : { status: { $in: ['active', 'on-leave'] } };
  if (!includeAdmins && !user) q.role = { $ne: 'admin' };
  if (isManager(viewer) && deptId(viewer)) q.department = deptId(viewer);
  else if (!isAdmin(viewer)) q._id = viewer._id;
  if (department && isAdmin(viewer)) q.department = department;
  if (user) q._id = user;
  const users = await User.find(q).populate('department', 'name code color').sort({ name: 1 }).lean();
  if (user && !isAdmin(viewer)) await assertCanSeeUser(viewer, user);
  return users;
}
