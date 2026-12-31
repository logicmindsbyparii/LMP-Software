import { Router } from 'express';
import mongoose from 'mongoose';
import { Project, Task, MarketingClient, User } from '../models/index.js';
import { ApiError } from '../middleware/error.js';
import { allow } from '../middleware/auth.js';
import { logActivity, notify, notifyAdmins } from '../utils/activity.js';
import { emitChange } from '../utils/realtime.js';
import { deptId, isAdmin, isManager } from '../utils/access.js';

const router = Router();
const FIELDS = ['name', 'client', 'description', 'category', 'departments', 'members', 'lead', 'startDate', 'deadline', 'budget', 'status', 'autoProgress', 'progress', 'documents'];
// What employees and team leaders fill in for a project they add themselves.
const OWN_FIELDS = ['name', 'client', 'description', 'category', 'members', 'startDate', 'deadline', 'status', 'autoProgress', 'progress', 'documents'];

/** Members someone may pick: their own department, people already in the project, and always themselves. */
async function teamMembers(user, wanted = [], already = []) {
  const team = deptId(user) ? (await User.find({ department: deptId(user), role: { $ne: 'admin' }, status: { $ne: 'terminated' } }).distinct('_id')).map(String) : [];
  const ok = new Set([...team, ...already]);
  return [...new Set([String(user._id), ...[].concat(wanted).map(String).filter((id) => ok.has(id))])];
}

export function projectScope(user) {
  if (isAdmin(user)) return {};
  if (isManager(user) && deptId(user)) return { $or: [{ departments: deptId(user) }, { members: user._id }, { lead: user._id }] };
  return { $or: [{ members: user._id }, { lead: user._id }] };
}

const populate = (q) =>
  q.populate('members', 'name avatar designation employeeId').populate('lead', 'name avatar').populate('departments', 'name code color');

/** Attach task statistics and effective progress to project documents. */
export async function withStats(projects) {
  const ids = projects.map((p) => p._id);
  const stats = await Task.aggregate([
    { $match: { project: { $in: ids } } },
    {
      $group: {
        _id: '$project',
        total: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] } },
        inProgress: { $sum: { $cond: [{ $eq: ['$status', 'In Progress'] }, 1, 0] } },
        overdue: { $sum: { $cond: [{ $and: [{ $ne: ['$status', 'Completed'] }, { $lt: ['$deadline', new Date()] }, { $ne: ['$deadline', null] }] }, 1, 0] } },
        estimated: { $sum: '$estimatedHours' },
        actual: { $sum: '$actualHours' },
      },
    },
  ]);
  const map = Object.fromEntries(stats.map((s) => [String(s._id), s]));
  return projects.map((p) => {
    const obj = p.toJSON ? p.toJSON() : p;
    const s = map[String(p._id)] || { total: 0, completed: 0, inProgress: 0, overdue: 0, estimated: 0, actual: 0 };
    const progress = obj.status === 'Completed' ? 100 : obj.autoProgress ? (s.total ? Math.round((s.completed / s.total) * 100) : 0) : obj.progress;
    return { ...obj, taskStats: s, progress };
  });
}

router.get('/', async (req, res) => {
  const { status, category, q, department } = req.query;
  const and = [projectScope(req.user)];
  if (status) and.push({ status: { $in: String(status).split(',') } });
  if (category) and.push({ category });
  if (department) and.push({ departments: new mongoose.Types.ObjectId(String(department)) });
  if (q) {
    const rx = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    and.push({ $or: [{ name: rx }, { client: rx }] });
  }
  const projects = await populate(Project.find({ $and: and }).sort({ deadline: 1, createdAt: -1 }));
  res.json(await withStats(projects));
});

router.get('/:id', async (req, res) => {
  const project = await populate(Project.findOne({ _id: req.params.id, ...projectScope(req.user) }));
  if (!project) throw new ApiError(404, 'Project not found');
  const [withS] = await withStats([project]);
  const tasks = await Task.find({ project: project._id })
    .populate('assignee', 'name avatar')
    .sort({ status: 1, deadline: 1 })
    .select('title status priority type deadline assignee estimatedHours actualHours');
  res.json({ ...withS, tasks });
});

// Employees add projects for their own department and lead them.
router.post('/', async (req, res) => {
  const own = !isAdmin(req.user);
  const data = Object.fromEntries((own ? OWN_FIELDS : FIELDS).filter((k) => req.body[k] !== undefined && req.body[k] !== '').map((k) => [k, req.body[k]]));
  if (own) Object.assign(data, { members: await teamMembers(req.user, data.members), lead: req.user._id, departments: deptId(req.user) ? [deptId(req.user)] : [] });
  const project = await Project.create({ ...data, createdBy: req.user._id });
  logActivity(req, 'create', 'project', project._id, `Created project ${project.name}`);
  notifyAdmins({ by: [req.user._id, ...project.members], type: 'project', title: 'New project added', message: `${req.user.name} added "${project.name}"`, link: `/projects/${project._id}` });
  notify(project.members.filter((m) => String(m) !== String(req.user._id)), { type: 'project', title: 'Added to a project', message: `You were added to "${project.name}"${project.client ? ` (${project.client})` : ''}`, link: `/projects/${project._id}` });
  emitChange('projects', 'dashboard', 'calendar');
  const [out] = await withStats([await populate(Project.findById(project._id))]);
  res.status(201).json(out);
});

router.put('/:id', async (req, res) => {
  const project = await Project.findOne({ _id: req.params.id, ...projectScope(req.user) });
  if (!project) throw new ApiError(404, 'Project not found');
  const own = !isAdmin(req.user) && String(project.createdBy) === String(req.user._id);
  if (!own && !isAdmin(req.user) && !isManager(req.user)) throw new ApiError(403, 'You can only edit projects you added');
  // Team leaders may update progress, status and documents of their department's projects.
  const allowed = isAdmin(req.user) ? FIELDS : own ? OWN_FIELDS : ['status', 'autoProgress', 'progress', 'documents', 'members'];
  const beforeMembers = project.members.map(String);
  const beforeStatus = project.status;
  for (const k of allowed) if (req.body[k] !== undefined) project[k] = req.body[k] === '' ? undefined : req.body[k];
  if (own && req.body.members !== undefined) project.members = await teamMembers(req.user, req.body.members, beforeMembers);
  await project.save();
  logActivity(req, 'update', 'project', project._id, `Updated project ${project.name}${beforeStatus !== project.status ? `: status ${beforeStatus} → ${project.status}` : ''}`);
  const added = project.members.map(String).filter((m) => !beforeMembers.includes(m));
  if (added.length) notify(added, { type: 'project', title: 'Added to a project', message: `You were added to "${project.name}"`, link: `/projects/${project._id}` });
  if (beforeStatus !== project.status) {
    notify(project.members.filter((m) => String(m) !== String(req.user._id)), { by: req.user._id, type: 'project', title: 'Project update', team: true, message: `"${project.name}" is now ${project.status}`, link: `/projects/${project._id}` });
  }
  emitChange('projects', 'dashboard', 'calendar');
  const [out] = await withStats([await populate(Project.findById(project._id))]);
  res.json(out);
});

router.delete('/:id', allow('admin'), async (req, res) => {
  const project = await Project.findByIdAndDelete(req.params.id);
  if (!project) throw new ApiError(404, 'Project not found');
  await Task.updateMany({ project: project._id }, { $unset: { project: 1 } });
  await MarketingClient.updateMany({ project: project._id }, { $unset: { project: 1 } });
  logActivity(req, 'delete', 'project', project._id, `Deleted project ${project.name}`);
  emitChange('projects', 'tasks', 'dashboard', 'calendar');
  res.json({ message: 'Project deleted' });
});

export default router;
