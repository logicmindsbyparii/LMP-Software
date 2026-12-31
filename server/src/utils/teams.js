import mongoose from 'mongoose';
import { Department, User } from '../models/index.js';

/** Who sits in which team (December 2026). After this has run once, Employees is where teams are changed. */
export const TEAM = {
  DEV: ['Dax', 'Hemil', 'Maan', 'Harshni'],
  MKT: ['Vrushti', 'Pratham', 'Yash', 'Harnish'],
};
const DEFAULT_TITLE = { DEV: 'Developer', MKT: 'Marketing Executive' };
const KEY = 'teams-2026-12';

/**
 * One-time update for databases created before the teams were rearranged.
 * Changes only the department, and the job title when it is still the other team's default.
 */
export async function applyTeams() {
  const done = mongoose.connection.db.collection('app_updates');
  if (await done.findOne({ _id: KEY })) return;
  const depts = Object.fromEntries((await Department.find({ code: { $in: Object.keys(TEAM) } })).map((d) => [d.code, d]));
  const moved = [];
  for (const [code, names] of Object.entries(TEAM)) {
    if (!depts[code]) continue;
    const other = code === 'DEV' ? 'MKT' : 'DEV';
    for (const name of names) {
      const found = await User.find({ role: { $ne: 'admin' }, name: new RegExp(`^${name}(\\s|$)`, 'i') });
      if (found.length !== 1) continue; // missing, or two people share the name: leave it to the admin
      const [u] = found;
      const set = {};
      if (String(u.department) !== String(depts[code]._id)) set.department = depts[code]._id;
      if (u.designation === DEFAULT_TITLE[other]) set.designation = DEFAULT_TITLE[code];
      if (!Object.keys(set).length) continue;
      await User.updateOne({ _id: u._id }, { $set: set });
      moved.push(`${u.name} → ${depts[code].name}`);
    }
  }
  await done.insertOne({ _id: KEY, at: new Date(), moved });
  if (moved.length) console.log(`[teams] updated: ${moved.join(', ')}`);
}

/** One-time: switch on a permission for the people named. After this, it is changed in Employees. */
async function grantOnce(key, field, names) {
  const done = mongoose.connection.db.collection('app_updates');
  if (await done.findOne({ _id: key })) return;
  const given = [];
  for (const name of names) {
    const found = await User.find({ role: { $ne: 'admin' }, name: new RegExp(`^${name}(\\s|$)`, 'i') });
    if (found.length !== 1) continue; // missing, or two people share the name: leave it to the admin
    await User.updateOne({ _id: found[0]._id }, { $set: { [field]: true } });
    given.push(found[0].name);
  }
  await done.updateOne({ _id: key }, { $setOnInsert: { at: new Date(), given } }, { upsert: true });
  console.log(`[teams] ${field}: ${given.join(', ') || 'nobody'}`);
}

/** Who may give tasks to their team, and who hears about check-ins, besides admins. */
export async function applyPermissions() {
  await grantOnce('task-assigners-2026-12', 'canAssign', ['Hemil', 'Vrushti']);
  await grantOnce('check-in-alerts-2026-12', 'checkInAlerts', ['Hemil', 'Dax']);
}
