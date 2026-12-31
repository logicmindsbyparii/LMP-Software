import crypto from 'crypto';
import { Department, User } from '../models/index.js';

const ADMIN_EMAIL = 'admin@company.local';

/** Random first password; shown once in the server log, never kept in the code. */
const newPassword = () => crypto.randomBytes(9).toString('base64url');

// Default team and office timings. Departments are an initial guess – change them in Employees.
const EMPLOYEES = [
  { name: 'Dax', start: '12:00', end: '18:00', dept: 'DEV', designation: 'Developer', adminAlerts: true },
  { name: 'Hemil', start: '11:30', end: '18:00', dept: 'DEV', designation: 'Developer', canAssign: true, canSetTimes: true, adminAlerts: true },
  { name: 'Maan', start: '11:30', end: '18:00', dept: 'DEV', designation: 'Developer' },
  { name: 'Harshni', start: '11:00', end: '18:00', dept: 'DEV', designation: 'Developer' },
  { name: 'Vrushti', start: '11:00', end: '18:00', dept: 'MKT', designation: 'Marketing Executive', canAssign: true },
  { name: 'Pratham', start: '13:00', end: '18:00', dept: 'MKT', designation: 'Marketing Executive' },
  { name: 'Yash', start: '11:00', end: '18:00', dept: 'MKT', designation: 'Marketing Executive' },
  { name: 'Harnish', start: '11:00', end: '18:00', dept: 'MKT', designation: 'Marketing Executive' },
];

/** Create departments, the admin account and the default employees on an empty database. */
export async function ensureSeed() {
  if (await User.exists({})) return;
  console.log('[seed] empty database – creating departments, admin and employees');
  const dev = await Department.create({ name: 'Development Team', code: 'DEV', description: 'Website & application development', color: '#257de0' });
  const mkt = await Department.create({ name: 'Marketing Team', code: 'MKT', description: 'Digital marketing, social media & SEO', color: '#f47230' });
  const byCode = { DEV: dev._id, MKT: mkt._id };

  const logins = [];
  const adminPassword = newPassword();
  logins.push(`${ADMIN_EMAIL} / ${adminPassword}`);
  await User.create({
    employeeId: 'ADM001', name: 'Super Admin', email: ADMIN_EMAIL, password: adminPassword, role: 'admin',
    designation: 'Administrator', schedule: { start: '10:00', end: '18:00' },
  });
  let n = 1;
  for (const e of EMPLOYEES) {
    const password = newPassword();
    const email = `${e.name.toLowerCase()}@company.local`;
    logins.push(`${email} / ${password}`);
    await User.create({
      employeeId: `EMP${String(n++).padStart(3, '0')}`,
      name: e.name,
      email,
      password,
      role: 'employee',
      department: byCode[e.dept],
      designation: e.designation,
      canAssign: !!e.canAssign,
      canSetTimes: !!e.canSetTimes,
      adminAlerts: !!e.adminAlerts,
      schedule: { start: e.start, end: e.end },
      weeklyOff: [0],
    });
  }
  console.log(`[seed] first logins (shown once, change them after signing in):\n  ${logins.join('\n  ')}`);
}
