/**
 * OPTIONAL: fills the database with sample projects, tasks, attendance history,
 * daily reports, a marketing client and calendar events so every screen has data
 * to show. Run with `npm run seed:demo` (works while the server is running).
 * Do not run this on your real production database.
 */
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { ensureSeed } from '../utils/seed.js';
import { User, Department, Project, Task, Attendance, DailyReport, MarketingClient, Event, Announcement } from '../models/index.js';
import { computeAttendance } from '../utils/attendance.js';
import { addDays, dateKey, dayOfWeek, pad } from '../utils/time.js';

async function connect() {
  const uri = env.mongoUri || 'mongodb://127.0.0.1:27027/compy'; // embedded DB of a running server
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 2500 });
    console.log('[demo] connected to', env.mongoUri ? 'MONGO_URI' : 'running embedded database');
    return false;
  } catch {
    await connectDB();
    return true;
  }
}

const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const at = (key, mins) => new Date(`${key}T${pad(Math.floor(mins / 60))}:${pad(mins % 60)}:00`);

const ownsEmbedded = await connect();
await ensureSeed();

if (await Project.exists({})) {
  console.log('[demo] projects already exist – skipping so real data is not mixed with samples.');
} else {
  const admin = await User.findOne({ role: 'admin' });
  const dev = await Department.findOne({ code: 'DEV' });
  const mkt = await Department.findOne({ code: 'MKT' });
  const devs = await User.find({ department: dev._id });
  const mkts = await User.find({ department: mkt._id });
  const today = dateKey();
  const day = (n) => new Date(`${addDays(today, n)}T18:00:00`);

  const projects = await Project.insertMany([
    { name: 'Sunrise Realty Website', client: 'Sunrise Realty', category: 'Website Development', departments: [dev._id], members: devs.slice(0, 3).map((u) => u._id), lead: devs[0]._id, startDate: day(-30), deadline: day(12), status: 'Active', budget: 180000, description: 'Corporate website with property listings, enquiry forms and CMS.' },
    { name: 'FitTrack Mobile App', client: 'FitTrack', category: 'Application Development', departments: [dev._id], members: devs.slice(2).map((u) => u._id), lead: devs[2]._id, startDate: day(-20), deadline: day(30), status: 'Active', budget: 420000, description: 'Android & iOS fitness tracking app with subscription payments.' },
    { name: 'Aroma Café Social Media', client: 'Aroma Café', category: 'Social Media Management', departments: [mkt._id], members: mkts.map((u) => u._id), lead: mkts[0]._id, startDate: day(-45), deadline: day(45), status: 'Active', description: 'Monthly content, reels and paid campaigns.' },
    { name: 'GreenLeaf SEO', client: 'GreenLeaf Organics', category: 'SEO', departments: [mkt._id], members: mkts.slice(1).map((u) => u._id), startDate: day(7), deadline: day(60), status: 'Upcoming' },
    { name: 'Nova Brand Identity', client: 'Nova Labs', category: 'UI/UX Design', departments: [dev._id, mkt._id], members: [devs[1]._id, mkts[0]._id], startDate: day(-60), deadline: day(-10), status: 'Completed' },
  ]);
  const [site, app, cafe] = projects;

  const T = (title, assignee, project, type, status, deadlineOffset, est, extra = {}) => ({
    title, assignee: assignee._id, assignedBy: admin._id, department: assignee.department, project: project?._id, type, status,
    priority: ['Low', 'Medium', 'High', 'Urgent'][rnd(0, 3)], assignedDate: day(-rnd(3, 15)), startDate: day(-rnd(1, 3)), deadline: day(deadlineOffset),
    estimatedHours: est, actualHours: status === 'Completed' ? est + rnd(-2, 3) : rnd(0, est), completedAt: status === 'Completed' ? day(-rnd(1, 5)) : undefined, ...extra,
  });
  await Task.insertMany([
    T('Home page UI', devs[0], site, 'Module', 'Completed', -4, 10),
    T('Property listing module', devs[1], site, 'Module', 'In Progress', 3, 16),
    T('Enquiry form + email', devs[2], site, 'Module', 'Under Review', 1, 6),
    T('Fix mobile menu overlap', devs[0], site, 'Bug', 'In Progress', 0, 2),
    T('Admin CMS integration', devs[1], site, 'Module', 'Assigned', 8, 20),
    T('Login & signup screens', devs[2], app, 'Module', 'Completed', -6, 12),
    T('Workout tracking API', devs[3] || devs[0], app, 'Feature', 'In Progress', 6, 18),
    T('Payment gateway', devs[4] || devs[1], app, 'Module', 'Not Started', 15, 14),
    T('Crash on Android 12', devs[3] || devs[0], app, 'Bug', 'Delayed', -2, 4),
    T('Push notifications', devs[4] || devs[1], app, 'Feature', 'On Hold', 20, 8),
    T('December content calendar', mkts[0], cafe, 'Content', 'Completed', -8, 6),
    T('Christmas reel edit', mkts[1] || mkts[0], cafe, 'Content', 'In Progress', 1, 5),
    T('Meta ads campaign setup', mkts[2] || mkts[0], cafe, 'Content', 'Assigned', 4, 4),
    T('Keyword research', mkts[1] || mkts[0], null, 'SEO', 'In Progress', 5, 6),
  ]);

  // Attendance for the last 20 days.
  const people = [...devs, ...mkts];
  for (let i = 20; i >= 1; i--) {
    const d = addDays(today, -i);
    for (const u of people) {
      if ((u.weeklyOff || []).includes(dayOfWeek(d)) || Math.random() < 0.06) continue;
      const [sh, sm] = u.schedule.start.split(':').map(Number);
      const [eh, em] = u.schedule.end.split(':').map(Number);
      const inMin = sh * 60 + sm + rnd(-10, 25);
      const outMin = eh * 60 + em + rnd(-20, 50);
      const rec = new Attendance({ user: u._id, department: u.department, date: d, checkIn: at(d, inMin), checkOut: at(d, outMin), breaks: [{ start: at(d, inMin + 150), end: at(d, inMin + 150 + rnd(15, 40)) }] });
      computeAttendance(rec, u.schedule);
      await rec.save();
    }
  }

  // A few daily reports.
  for (const u of people) {
    for (let i = 1; i <= 3; i++) {
      const d = addDays(today, -i);
      if (!(await Attendance.exists({ user: u._id, date: d }))) continue;
      await DailyReport.create({ user: u._id, department: u.department, date: d, completed: 'Finished the planned items for the day and shared updates with the team.', inProgress: 'Continuing current module.', pending: 'Waiting for client feedback.', tomorrow: 'Pick up next task from the board.', timeEntries: [{ title: 'Assigned work', hours: rnd(3, 5) }, { title: 'Meetings & reviews', hours: 1 }] });
    }
  }

  const month = today.slice(0, 7);
  await MarketingClient.create({
    clientName: 'Aroma Café', project: cafe._id, executive: mkts[0]._id, team: mkts.map((u) => u._id),
    socialAccounts: [{ platform: 'Instagram', handle: '@aromacafe' }, { platform: 'Facebook', handle: 'Aroma Café' }],
    monthlyTargets: { posts: 12, reels: 6, stories: 20 },
    content: [
      { date: `${month}-03`, type: 'Post', platform: 'Instagram', title: 'New winter menu', caption: 'Warm up with our winter specials ☕', status: 'Posted', approval: 'Approved', assignee: mkts[0]._id },
      { date: `${month}-06`, type: 'Reel', platform: 'Instagram', title: 'Latte art reel', caption: 'Watch the magic ✨', status: 'Posted', approval: 'Approved', assignee: mkts[1]?._id || mkts[0]._id },
      { date: `${month}-10`, type: 'Story', platform: 'Instagram', title: 'Poll: favourite drink', status: 'Posted', approval: 'Approved' },
      { date: `${month}-18`, type: 'Carousel', platform: 'Instagram', title: 'Behind the counter', caption: 'Meet our baristas', status: 'Sent for Approval', approval: 'Pending' },
      { date: `${month}-24`, type: 'Reel', platform: 'Instagram', title: 'Christmas special', status: 'In Design', approval: 'Not Sent', assignee: mkts[1]?._id || mkts[0]._id },
      { date: `${month}-28`, type: 'Post', platform: 'Facebook', title: 'Year-end offer', status: 'Planned', approval: 'Not Sent' },
    ],
    seo: [{ title: 'Google Business profile update', status: 'Done' }, { title: 'Local keyword blog', status: 'In Progress' }],
    campaigns: [{ name: 'Winter footfall', platform: 'Meta Ads', status: 'Running', budget: 15000 }],
    approvalStatus: 'Pending',
  });

  await Event.insertMany([
    { title: 'Weekly team sync', type: 'meeting', start: new Date(`${addDays(today, 1)}T12:30:00`), end: new Date(`${addDays(today, 1)}T13:00:00`), audience: 'all', createdBy: admin._id },
    { title: 'Sunrise Realty review call', type: 'client-meeting', start: new Date(`${addDays(today, 3)}T15:00:00`), end: new Date(`${addDays(today, 3)}T16:00:00`), audience: 'department', departments: [dev._id], createdBy: admin._id, location: 'Google Meet' },
  ]);
  await Announcement.create({ title: 'Welcome to the new work management system', body: 'Please check in when you arrive, keep your tasks updated, and submit a daily report before leaving.', pinned: true, createdBy: admin._id });
  console.log('[demo] sample data created.');
}

if (ownsEmbedded) await disconnectDB();
else await mongoose.disconnect();
process.exit(0);
