import { Department, User } from '../models/index.js';

export const DEFAULT_PASSWORD = 'Welcome@123';
export const ADMIN_EMAIL = 'admin@company.local';
export const ADMIN_PASSWORD = 'Admin@123';

// Default team and office timings. Departments are an initial guess – change them in Employees.
const EMPLOYEES = [
  { name: 'Dax', start: '12:00', end: '18:00', dept: 'DEV', designation: 'Developer' },
  { name: 'Hemil', start: '11:30', end: '18:00', dept: 'DEV', designation: 'Developer' },
  { name: 'Maan', start: '11:30', end: '18:00', dept: 'DEV', designation: 'Developer' },
  { name: 'Harshni', start: '11:00', end: '18:00', dept: 'DEV', designation: 'Developer' },
  { name: 'Vrushti', start: '11:00', end: '18:00', dept: 'MKT', designation: 'Marketing Executive' },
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

  await User.create({
    employeeId: 'ADM001', name: 'Super Admin', email: ADMIN_EMAIL, password: ADMIN_PASSWORD, role: 'admin',
    designation: 'Administrator', schedule: { start: '10:00', end: '18:00' },
  });
  let n = 1;
  for (const e of EMPLOYEES) {
    await User.create({
      employeeId: `EMP${String(n++).padStart(3, '0')}`,
      name: e.name,
      email: `${e.name.toLowerCase()}@company.local`,
      password: DEFAULT_PASSWORD,
      role: 'employee',
      department: byCode[e.dept],
      designation: e.designation,
      schedule: { start: e.start, end: e.end },
      weeklyOff: [0],
    });
  }
  console.log(`[seed] admin: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}   employees: <name>@company.local / ${DEFAULT_PASSWORD}`);
}
