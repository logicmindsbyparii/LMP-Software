import mongoose from 'mongoose';
import { env } from '../config/env.js';

const KEY = 'fresh-start-2026-12-31';
const BEFORE = new Date('2026-12-31T00:00:00+05:30');
const COLLECTIONS = ['attendances', 'leaves', 'dailyreports', 'activitylogs', 'notifications'];

/**
 * One-time clean-up before real use begins: test entries made before 31 December 2026 move to
 * `archive_…` collections, so they can still be brought back. Employees and departments stay.
 */
export const freshStart = () => archiveOnce(KEY, COLLECTIONS, { createdAt: { $lt: BEFORE } });

/** One-time, asked for by the admin on 31 December 2026 at 2:07 PM: refused leave requests leave the list. */
export const clearRefusedLeaves = () =>
  archiveOnce('leaves-cleared-2026-12-31', ['leaves'], { createdAt: { $lt: new Date('2026-12-31T14:08:00+05:30') }, status: { $in: ['rejected', 'cancelled'] } });

/** The notifications and activity entries about those requests go with them (asked for at 2:12 PM). */
export async function clearLeaveTraces() {
  const before = { createdAt: { $lt: new Date('2026-12-31T14:13:00+05:30') } };
  await archiveOnce('leave-notifications-cleared-2026-12-31', ['notifications'], { ...before, type: 'leave' });
  await archiveOnce('leave-activity-cleared-2026-12-31', ['activitylogs'], { ...before, entity: 'leave' });
}

/** Those archived copies are deleted for good; the admin confirmed it on 31 December 2026 at 2:15 PM. Older archive entries stay. */
export async function deleteArchivedLeaves() {
  if (!env.onVercel) return;
  const { db } = mongoose.connection;
  const done = db.collection('app_updates');
  const _id = 'archived-leaves-deleted-2026-12-31';
  if (await done.findOne({ _id })) return;
  const that = { createdAt: { $gte: BEFORE, $lt: new Date('2026-12-31T14:13:00+05:30') } };
  const deleted = {
    leaves: (await db.collection('archive_leaves').deleteMany({ ...that, status: { $in: ['rejected', 'cancelled'] } })).deletedCount,
    notifications: (await db.collection('archive_notifications').deleteMany({ ...that, type: 'leave' })).deletedCount,
    activity: (await db.collection('archive_activitylogs').deleteMany({ ...that, entity: 'leave' })).deletedCount,
  };
  await done.updateOne({ _id }, { $setOnInsert: { at: new Date(), deleted } }, { upsert: true });
  console.log(`[${_id}] ${JSON.stringify(deleted)}`);
}

async function archiveOnce(key, collections, filter) {
  if (!env.onVercel) return;
  const { db } = mongoose.connection;
  const done = db.collection('app_updates');
  if (await done.findOne({ _id: key })) return;
  try {
    await done.insertOne({ _id: key, at: new Date() }); // only one server gets past this line
  } catch (e) {
    if (e.code === 11000) return;
    throw e;
  }
  try {
    const moved = {};
    for (const name of collections) {
      const docs = await db.collection(name).find(filter).toArray();
      if (!docs.length) continue;
      const ids = docs.map((d) => d._id);
      const archive = db.collection(`archive_${name}`);
      await archive.bulkWrite(docs.map((d) => ({ replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true } })));
      if ((await archive.countDocuments({ _id: { $in: ids } })) !== ids.length) throw new Error(`${name}: archive copy is incomplete`);
      moved[name] = (await db.collection(name).deleteMany({ _id: { $in: ids } })).deletedCount;
    }
    await done.updateOne({ _id: key }, { $set: { moved } });
    console.log(`[${key}] archived ${JSON.stringify(moved)}`);
  } catch (e) {
    await done.deleteOne({ _id: key }); // try again on the next start
    throw e;
  }
}
