import { dayText } from '../utils/text.js';
import { Router } from 'express';
import { Task, User, Project, TASK_STATUSES } from '../models/index.js';
import { ApiError } from '../middleware/error.js';
import { allow } from '../middleware/auth.js';
import { adminIds, logActivity, notify, notifyAdmins } from '../utils/activity.js';
import { emitChange } from '../utils/realtime.js';
import { deptId, isAdmin, isManager } from '../utils/access.js';
import { projectScope } from './projects.js';

const router = Router();
const EMPLOYEE_STATUSES = ['Not Started', 'In Progress', 'Under Review', 'On Hold', 'Completed']; // for the person doing the task
const FIELDS = ['title', 'description', 'assignee', 'department', 'project', 'type', 'priority', 'status', 'startDate', 'deadline', 'estimatedHours', 'actualHours', 'attachments'];

// What an employee fills in for a task they add.
const OWN_FIELDS = ['title', 'description', 'assignee', 'project', 'type', 'priority', 'startDate', 'deadline', 'estimatedHours'];

const populate = (q) =>
  q
    .populate('assignee', 'name avatar employeeId designation department')
    .populate('assignedBy', 'name avatar')
    .populate('department', 'name code color')
    .populate('project', 'name client status')
    .populate('comments.user', 'name avatar');

/** Base filter for what the viewer may see. */
export async function taskScope(user) {
  if (isAdmin(user)) return {};
  if (isManager(user) && deptId(user)) {
    const team = await User.find({ department: deptId(user) }).distinct('_id');
    return { $or: [{ department: deptId(user) }, { assignee: { $in: team } }, { assignedBy: user._id }] };
  }
  const mine = [{ assignee: user._id }, { assignedBy: user._id }];
  // Employees who assign tasks also follow their team's work.
  if (user.canAssign && deptId(user)) mine.push({ assignee: { $in: await User.find({ department: deptId(user), role: { $ne: 'admin' } }).distinct('_id') } });
  return { $or: mine };
}

async function loadVisible(req, id) {
  const task = await Task.findOne({ _id: id, ...(await taskScope(req.user)) });
  if (!task) throw new ApiError(404, 'Task not found');
  return task;
}

async function assertAssignable(req, assigneeId) {
  const assignee = await User.findById(assigneeId);
  if (!assignee || assignee.status === 'terminated') throw new ApiError(400, 'Choose a valid employee to assign the task to');
  if (isManager(req.user) && deptId(assignee) !== deptId(req.user)) throw new ApiError(403, 'Team leaders can only assign tasks to their own department');
  const employee = !isAdmin(req.user) && !isManager(req.user);
  if (employee && String(assignee._id) !== String(req.user._id) && !req.user.canAssign) throw new ApiError(403, 'You can add tasks only for yourself');
  if (employee && String(assignee._id) !== String(req.user._id) && (isAdmin(assignee) || !deptId(req.user) || deptId(assignee) !== deptId(req.user))) throw new ApiError(403, 'You can give tasks only to people in your own team');
  return assignee;
}

/** Admins, team leaders and employees who assign tasks in someone's department: the people who can approve work. */
async function leadersOf(user) {
  const leaders = deptId(user) ? await User.find({ $or: [{ role: 'manager' }, { canAssign: true }], status: 'active', department: deptId(user), _id: { $ne: user._id } }).distinct('_id') : [];
  return [...(await adminIds()), ...leaders];
}

router.get('/', async (req, res) => {
  const { status, assignee, project, department, priority, type, q, overdue, from, to } = req.query;
  const and = [await taskScope(req.user)];
  if (status) and.push({ status: { $in: String(status).split(',') } });
  if (assignee) and.push({ assignee });
  if (project) and.push({ project });
  if (department) and.push({ department });
  if (priority) and.push({ priority });
  if (type) and.push({ type });
  if (overdue === 'true') and.push({ deadline: { $lt: new Date() }, status: { $ne: 'Completed' } });
  if (from || to) and.push({ deadline: { ...(from && { $gte: new Date(from) }), ...(to && { $lte: new Date(`${to}T23:59:59`) }) } });
  if (q) {
    const rx = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    and.push({ $or: [{ title: rx }, { description: rx }] });
  }
  const tasks = await populate(Task.find({ $and: and }).sort({ updatedAt: -1 }).limit(1000));
  res.json(tasks);
});

router.get('/:id', async (req, res) => {
  const task = await loadVisible(req, req.params.id);
  res.json(await populate(Task.findById(task._id)));
});

/** An employee can link a task only to a project they are part of. */
async function assertProject(req, project) {
  if (project && !(await Project.exists({ _id: project, ...projectScope(req.user) }))) throw new ApiError(400, 'Project not found, or you are not part of it');
}

/** "Dax, Hemil and Yash" */
const nameList = (people) => people.map((p) => p.name).join(', ').replace(/, ([^,]*)$/, ' and $1');

// `assignees` gives the same task to several people: each gets their own copy, with its own status and hours.
// Admins and team leaders assign tasks. Employees add tasks for themselves; those with `canAssign` also give them to their team.
router.post('/', async (req, res) => {
  const own = !isAdmin(req.user) && !isManager(req.user);
  const data = Object.fromEntries(FIELDS.filter((k) => req.body[k] !== undefined && req.body[k] !== '').map((k) => [k, req.body[k]]));
  if (own) {
    if (data.status === 'Completed') throw new ApiError(400, 'Add the task first, then mark it completed');
    if (data.status && ![...EMPLOYEE_STATUSES, 'Assigned'].includes(data.status)) throw new ApiError(400, 'Invalid status');
    Object.assign(data, { department: deptId(req.user) || undefined });
    await assertProject(req, data.project);
  }
  const chosen = Array.isArray(req.body.assignees) ? req.body.assignees : [data.assignee];
  const ids = [...new Set(chosen.filter(Boolean).map(String))];
  if (!ids.length && own) ids.push(String(req.user._id));
  if (!ids.length) throw new ApiError(400, 'Every task must have an assigned employee');
  if (ids.length > 50) throw new ApiError(400, 'Choose at most 50 people at a time');
  // Everyone is checked before anything is saved.
  const people = await Promise.all(ids.map((id) => assertAssignable(req, id)));
  if (data.project && !(await Project.exists({ _id: data.project }))) throw new ApiError(400, 'Project not found');
  const tasks = await Promise.all(people.map((assignee) => Task.create({
    ...data,
    assignee: assignee._id,
    status: data.status || 'Assigned',
    department: data.department || assignee.department,
    assignedBy: req.user._id,
    assignedDate: new Date(),
  })));
  const [task] = tasks;
  const link = `/tasks?open=${task._id}`;
  const forSelf = people.length === 1 && String(people[0]._id) === String(req.user._id);
  logActivity(req, 'create', 'task', task._id, own && forSelf ? `${req.user.name} added own task "${task.title}"` : `Assigned "${task.title}" to ${nameList(people)}`);
  if (own) {
    notify(await leadersOf(req.user), { by: [req.user._id, ...people.map((p) => p._id)], type: 'task-update', title: 'New task added', message: forSelf ? `${req.user.name} added "${task.title}" to their own tasks` : `${req.user.name} gave "${task.title}" to ${nameList(people)}`, link });
  }
  else notifyAdmins({ by: [req.user._id, ...people.map((p) => p._id)], type: 'task-update', title: 'New task added', message: `${req.user.name} gave "${task.title}" to ${nameList(people)}`, link });
  for (const t of tasks) {
    if (String(t.assignee) === String(req.user._id)) continue;
    notify(t.assignee, { type: 'task-assigned', title: 'New task assigned', message: `${req.user.name} assigned you "${t.title}"${t.deadline ? ` · due ${dayText(t.deadline)}` : ''}`, link: `/tasks?open=${t._id}` });
  }
  emitChange('tasks', 'projects', 'dashboard');
  res.status(201).json(await populate(Task.findById(task._id)));
});

router.put('/:id', async (req, res) => {
  const task = await loadVisible(req, req.params.id);
  const before = { status: task.status, assignee: String(task.assignee), deadline: task.deadline, priority: task.priority };
  const manager = isAdmin(req.user) || isManager(req.user);

  // Several people ticked: the task stays with whoever has it (or moves to the first one), the others get their own copy.
  let extra = [];
  if (Array.isArray(req.body.assignees)) {
    if (!manager && (String(task.assignedBy) !== String(req.user._id) || task.status === 'Completed')) throw new ApiError(403, 'You can give out only tasks you added');
    const ids = [...new Set(req.body.assignees.filter(Boolean).map(String))];
    if (!ids.length) throw new ApiError(400, 'Every task must have an assigned employee');
    if (ids.length > 50) throw new ApiError(400, 'Choose at most 50 people at a time');
    const keep = ids.includes(before.assignee) ? before.assignee : ids[0];
    req.body.assignee = keep;
    extra = await Promise.all(ids.filter((id) => id !== keep).map((id) => assertAssignable(req, id)));
    if (extra.length) {
      const have = await Task.find({ title: String(req.body.title || task.title).trim(), assignee: { $in: extra.map((p) => p._id) }, status: { $ne: 'Completed' } }).distinct('assignee');
      const already = extra.filter((p) => have.some((id) => String(id) === String(p._id)));
      if (already.length) throw new ApiError(400, `${nameList(already)} already ${already.length > 1 ? 'have' : 'has'} this task`);
    }
  }

  if (manager) {
    for (const k of FIELDS) if (req.body[k] !== undefined) task[k] = req.body[k] === '' ? undefined : req.body[k];
    if (req.body.assignee && String(req.body.assignee) !== before.assignee) await assertAssignable(req, req.body.assignee);
    if (!task.assignee) throw new ApiError(400, 'Every task must have an assigned employee');
  } else {
    // The person doing the task moves it through the work states and logs hours.
    const doing = before.assignee === String(req.user._id);
    // Someone who assigns tasks approves their team's work, but not their own.
    const approves = !doing && req.user.canAssign && deptId(req.user) && deptId((await User.findById(task.assignee)) || {}) === deptId(req.user);
    if (!doing && ((!approves && req.body.status !== undefined && req.body.status !== task.status) || (req.body.actualHours !== undefined && req.body.actualHours !== task.actualHours))) {
      throw new ApiError(403, 'Only the person doing this task can change its status or hours');
    }
    if (approves && req.body.status !== undefined) task.status = req.body.status;
    else if (req.body.status !== undefined && req.body.status !== task.status) {
      if (!EMPLOYEE_STATUSES.includes(req.body.status)) throw new ApiError(400, 'Invalid status');
      task.status = req.body.status;
    }
    // Details can be changed on tasks they added, until completed.
    if (String(task.assignedBy) === String(req.user._id) && task.status !== 'Completed') {
      if (req.body.project && String(req.body.project) !== String(task.project || '')) await assertProject(req, req.body.project);
      if (req.body.assignee && String(req.body.assignee) !== before.assignee) await assertAssignable(req, req.body.assignee);
      else delete req.body.assignee;
      for (const k of OWN_FIELDS) if (req.body[k] !== undefined) task[k] = req.body[k] === '' ? undefined : req.body[k];
    }
    if (req.body.actualHours !== undefined) task.actualHours = req.body.actualHours;
    if (Array.isArray(req.body.attachments) && (doing || String(task.assignedBy) === String(req.user._id))) task.attachments = req.body.attachments;
  }
  if (!TASK_STATUSES.includes(task.status)) throw new ApiError(400, 'Invalid status');
  if (task.status === 'Completed' && before.status !== 'Completed') task.completedAt = new Date();
  if (task.status !== 'Completed') task.completedAt = undefined;
  if (task.isModified('deadline')) task.reminders = {};
  await task.save();
  const copies = await Promise.all(extra.map((person) => Task.create({
    ...Object.fromEntries(['title', 'description', 'project', 'type', 'priority', 'startDate', 'deadline', 'estimatedHours'].map((k) => [k, task[k]])),
    attachments: (task.attachments || []).map((a) => (a.toObject ? a.toObject() : a)),
    assignee: person._id,
    department: person.department,
    status: 'Assigned',
    assignedBy: req.user._id,
    assignedDate: new Date(),
  })));

  const changes = [];
  if (before.status !== task.status) changes.push(`status ${before.status} → ${task.status}`);
  if (before.assignee !== String(task.assignee)) changes.push(`given to ${(await User.findById(task.assignee))?.name || 'someone else'}`);
  if (String(before.deadline) !== String(task.deadline)) changes.push('deadline changed');
  if (extra.length) changes.push(`also given to ${nameList(extra)}`);
  logActivity(req, 'update', 'task', task._id, `Updated "${task.title}"${changes.length ? `: ${changes.join(', ')}` : ''}`, { before });

  const link = `/tasks?open=${task._id}`;
  for (const t of copies) {
    if (String(t.assignee) !== String(req.user._id)) notify(t.assignee, { type: 'task-assigned', title: 'New task assigned', message: `${req.user.name} assigned you "${t.title}"${t.deadline ? ` · due ${dayText(t.deadline)}` : ''}`, link: `/tasks?open=${t._id}` });
  }
  if (extra.length) {
    notify(manager ? [] : await leadersOf(req.user), { team: true, by: [req.user._id, ...extra.map((p) => p._id)], type: 'task-update', title: 'New task added', message: `${req.user.name} gave "${task.title}" to ${nameList(extra)}`, link: `/tasks?open=${copies[0]._id}` });
  }
  if (before.assignee !== String(task.assignee)) {
    notify(task.assignee, { type: 'task-assigned', title: 'Task assigned to you', message: `"${task.title}" was assigned to you by ${req.user.name}`, link });
    notifyAdmins({ by: [req.user._id, task.assignee], type: 'task-update', title: 'Task given to someone else', message: `${req.user.name} gave "${task.title}" to ${(await User.findById(task.assignee))?.name || 'someone else'}`, link });
  }
  if (before.status !== task.status) {
    if (task.status === 'Completed') {
      // Whoever leads the team hears it too when the person doing the task finishes it.
      const leaders = String(req.user._id) === String(task.assignee) && !manager ? await leadersOf(req.user) : [];
      notify([task.assignee, task.assignedBy, ...leaders].filter((id) => id && String(id) !== String(req.user._id)), { team: true, by: req.user._id, type: 'task-completed', title: 'Task completed', message: `"${task.title}" was marked completed by ${req.user.name}`, link });
    } else if (String(req.user._id) === String(task.assignee)) {
      // Only admins and team leaders can approve, so they hear about reviews even when an employee added the task.
      const reviewers = task.status === 'Under Review' && !isAdmin(req.user) && !isManager(req.user) ? await leadersOf(req.user) : [];
      notify([task.assignedBy, ...reviewers].filter((id) => String(id) !== String(req.user._id)), { team: true, by: req.user._id, type: task.status === 'Under Review' ? 'task-review' : 'task-update', title: task.status === 'Under Review' ? 'Task submitted for review' : 'Task status updated', message: `${req.user.name}: "${task.title}" → ${task.status}`, link });
    } else if (String(req.user._id) !== String(task.assignee)) {
      notify(task.assignee, { team: true, by: req.user._id, type: 'task-update', title: 'Task status updated', message: `"${task.title}" → ${task.status} (by ${req.user.name})`, link });
    }
  }
  emitChange('tasks', 'projects', 'dashboard');
  res.json(await populate(Task.findById(task._id)));
});

router.post('/:id/comments', async (req, res) => {
  const task = await loadVisible(req, req.params.id);
  const text = String(req.body.text || '').trim();
  if (!text) throw new ApiError(400, 'Comment cannot be empty');
  task.comments.push({ user: req.user._id, text });
  await task.save();
  const others = [task.assignee, task.assignedBy].filter((id) => id && String(id) !== String(req.user._id));
  notify(others, { team: true, by: req.user._id, type: 'task-comment', title: 'New comment on task', message: `${req.user.name} on "${task.title}": ${text.slice(0, 120)}`, link: `/tasks?open=${task._id}` });
  emitChange('tasks');
  res.status(201).json(await populate(Task.findById(task._id)));
});

router.delete('/:id', allow('admin', 'manager'), async (req, res) => {
  const task = await loadVisible(req, req.params.id);
  await task.deleteOne();
  logActivity(req, 'delete', 'task', task._id, `Deleted task "${task.title}"`);
  emitChange('tasks', 'projects', 'dashboard');
  res.json({ message: 'Task deleted' });
});

export default router;
