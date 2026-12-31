import { readable } from '../utils/text.js';
import { Router } from 'express';
import { MarketingClient } from '../models/index.js';
import { ApiError } from '../middleware/error.js';
import { allow } from '../middleware/auth.js';
import { logActivity, notify, notifyAdmins } from '../utils/activity.js';
import { emitChange } from '../utils/realtime.js';
import { isAdmin, isManager } from '../utils/access.js';
import { currentMonth, isMonth } from '../utils/time.js';

const router = Router();
const populate = (q) =>
  q.populate('executive', 'name avatar designation').populate('team', 'name avatar').populate('project', 'name status').populate('content.assignee', 'name avatar');

const canManage = (u) => isAdmin(u) || isManager(u);
const scope = (u) => (canManage(u) ? {} : { $or: [{ executive: u._id }, { team: u._id }] });

export function clientStats(c, month) {
  const items = (c.content || []).filter((i) => i.date.startsWith(month));
  const count = (types) => items.filter((i) => types.includes(i.type) && i.status === 'Posted').length;
  const t = c.monthlyTargets || {};
  return {
    month,
    posts: { done: count(['Post', 'Carousel']), target: t.posts || 0 },
    reels: { done: count(['Reel']), target: t.reels || 0 },
    stories: { done: count(['Story']), target: t.stories || 0 },
    planned: items.length,
    posted: items.filter((i) => i.status === 'Posted').length,
    pendingCreatives: items.filter((i) => ['Planned', 'In Design'].includes(i.status)).length,
    captions: { done: items.filter((i) => i.caption?.trim()).length, total: items.length },
    approvalsPending: items.filter((i) => i.approval === 'Pending' || i.status === 'Sent for Approval').length,
    changesRequested: items.filter((i) => i.approval === 'Changes Requested').length,
    seo: { done: (c.seo || []).filter((s) => s.status === 'Done').length, total: (c.seo || []).length },
    campaigns: { running: (c.campaigns || []).filter((x) => x.status === 'Running').length, total: (c.campaigns || []).length },
  };
}

router.get('/clients', async (req, res) => {
  const month = isMonth(req.query.month) ? req.query.month : currentMonth();
  const q = { ...scope(req.user) };
  if (req.query.active !== 'all') q.active = true;
  const clients = await populate(MarketingClient.find(q).sort({ clientName: 1 }));
  res.json(clients.map((c) => ({ ...c.toJSON(), stats: clientStats(c, month) })));
});

async function load(req) {
  const c = await MarketingClient.findOne({ _id: req.params.id, ...scope(req.user) });
  if (!c) throw new ApiError(404, 'Client not found');
  return c;
}
const respond = async (res, c, month, status = 200) => {
  const full = await populate(MarketingClient.findById(c._id));
  res.status(status).json({ ...full.toJSON(), stats: clientStats(full, month || currentMonth()) });
};

router.get('/clients/:id', async (req, res) => respond(res, await load(req), req.query.month));

const MANAGER_FIELDS = ['clientName', 'project', 'executive', 'team', 'socialAccounts', 'monthlyTargets', 'seo', 'campaigns', 'approvalStatus', 'notes', 'active'];
const EXEC_FIELDS = ['seo', 'campaigns', 'approvalStatus', 'notes', 'socialAccounts'];
const pick = (b, keys) => Object.fromEntries(keys.filter((k) => b[k] !== undefined).map((k) => [k, b[k] === '' ? undefined : b[k]]));

router.post('/clients', allow('admin', 'manager'), async (req, res) => {
  const c = await MarketingClient.create(pick(req.body, MANAGER_FIELDS));
  logActivity(req, 'create', 'marketing-client', c._id, `Added marketing client ${c.clientName}`);
  if (c.executive) notify(c.executive, { type: 'project', title: 'New marketing client', message: `You are the executive for ${c.clientName}`, link: '/marketing' });
  notifyAdmins({ by: [req.user._id, c.executive], type: 'project', title: 'New marketing client', message: `${req.user.name} added ${c.clientName}`, link: '/marketing' });
  emitChange('marketing');
  respond(res, c, req.query.month, 201);
});

router.put('/clients/:id', async (req, res) => {
  const c = await load(req);
  Object.assign(c, pick(req.body, canManage(req.user) ? MANAGER_FIELDS : EXEC_FIELDS));
  await c.save();
  logActivity(req, 'update', 'marketing-client', c._id, `Updated marketing client ${c.clientName}`);
  emitChange('marketing');
  respond(res, c, req.query.month);
});

router.delete('/clients/:id', allow('admin', 'manager'), async (req, res) => {
  const c = await load(req);
  await c.deleteOne();
  logActivity(req, 'delete', 'marketing-client', c._id, `Deleted marketing client ${c.clientName}`);
  emitChange('marketing');
  res.json({ message: 'Client deleted' });
});

/* --------------------------- Content calendar items ---------------------- */
const ITEM_FIELDS = ['date', 'type', 'platform', 'title', 'caption', 'status', 'approval', 'assignee', 'link'];

router.post('/clients/:id/content', async (req, res) => {
  const c = await load(req);
  c.content.push(pick(req.body, ITEM_FIELDS));
  await c.save();
  const item = c.content[c.content.length - 1];
  logActivity(req, 'create', 'marketing-content', c._id, `Planned ${item.type} "${item.title}" for ${c.clientName} on ${readable(item.date)}`);
  if (item.assignee && String(item.assignee) !== String(req.user._id)) notify(item.assignee, { type: 'task-assigned', title: 'New creative assigned', message: `${item.type} "${item.title}" for ${c.clientName} · ${readable(item.date)}`, link: '/marketing' });
  notifyAdmins({ by: [req.user._id, item.assignee], type: 'task-update', title: 'New creative planned', message: `${req.user.name} planned ${item.type} "${item.title}" for ${c.clientName} · ${readable(item.date)}`, link: '/marketing' });
  emitChange('marketing');
  respond(res, c, req.query.month, 201);
});

router.put('/clients/:id/content/:itemId', async (req, res) => {
  const c = await load(req);
  const item = c.content.id(req.params.itemId);
  if (!item) throw new ApiError(404, 'Content item not found');
  const before = item.status;
  Object.assign(item, pick(req.body, ITEM_FIELDS));
  await c.save();
  logActivity(req, 'update', 'marketing-content', c._id, `${c.clientName}: "${item.title}" ${before !== item.status ? `${before} → ${item.status}` : 'updated'}`);
  emitChange('marketing');
  respond(res, c, req.query.month);
});

router.delete('/clients/:id/content/:itemId', async (req, res) => {
  const c = await load(req);
  const item = c.content.id(req.params.itemId);
  if (!item) throw new ApiError(404, 'Content item not found');
  item.deleteOne();
  await c.save();
  logActivity(req, 'delete', 'marketing-content', c._id, `${c.clientName}: removed "${item.title}"`);
  emitChange('marketing');
  respond(res, c, req.query.month);
});

export default router;
