import mongoose from 'mongoose';
import { env } from '../config/env.js';

const KEY = 'fresh-start-2026-12-31';
const BEFORE = new Date('2026-12-31T00:00:00+05:30');
const COLLECTIONS = ['attendances', 'leaves', 'dailyreports', 'activitylogs', 'notifications'];

/**
 * One-time clean-up before real use begins: test entries made before 31 December 2026 move to
 * `archive_…` collections, so they can still be brought back. Employees and departments stay.
 */
export async function freshStart() {
  if (!env.onVercel) return;
  const { db } = mongoose.connection;
  const done = db.collection('app_updates');
  if (await done.findOne({ _id: KEY })) return;
  try {
    await done.insertOne({ _id: KEY, at: new Date() }); // only one server gets past this line
  } catch (e) {
    if (e.code === 11000) return;
    throw e;
  }
  try {
    const moved = {};
    for (const name of COLLECTIONS) {
      const docs = await db.collection(name).find({ createdAt: { $lt: BEFORE } }).toArray();
      if (!docs.length) continue;
      const ids = docs.map((d) => d._id);
      const archive = db.collection(`archive_${name}`);
      await archive.bulkWrite(docs.map((d) => ({ replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true } })));
      if ((await archive.countDocuments({ _id: { $in: ids } })) !== ids.length) throw new Error(`${name}: archive copy is incomplete`);
      moved[name] = (await db.collection(name).deleteMany({ _id: { $in: ids } })).deletedCount;
    }
    await done.updateOne({ _id: KEY }, { $set: { moved } });
    console.log(`[fresh-start] archived ${JSON.stringify(moved)}`);
  } catch (e) {
    await done.deleteOne({ _id: KEY }); // try again on the next start
    throw e;
  }
}
