import { dayText, durationText, readable, timeText } from '../utils/text.js';
import { env } from '../config/env.js';
import { Router } from 'express';
import { Task, Project, DailyReport, Department } from '../models/index.js';
import { ApiError } from '../middleware/error.js';
import { allow } from '../middleware/auth.js';
import { scopedUsers, isManager, deptId } from '../utils/access.js';
import { buildAttendance } from '../utils/attendance.js';
import { currentMonth, dateKey, hhmm, hours, isDateKey, isMonth, monthRange, round1, addDays, toMinutes } from '../utils/time.js';
import { projectScope, withStats } from './projects.js';
import { logActivity } from '../utils/activity.js';

const router = Router();
router.use(allow('admin', 'manager'));

const deptName = (u) => u.department?.name || '—';
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const STATUS_LABEL = { present: 'Present', late: 'Late', 'half-day': 'Half day', absent: 'Absent', leave: 'Leave', holiday: 'Holiday', 'weekly-off': 'Weekly off', pending: 'Not checked in' };

function range(q) {
  const to = isDateKey(q.to) ? q.to : dateKey();
  const from = isDateKey(q.from) ? q.from : addDays(to, -29);
  if (from > to) throw new ApiError(400, '"From" date must be before "To" date');
  return { from, to };
}
const capToday = (to) => (to > dateKey() ? dateKey() : to);

/** Task statistics per employee in a date window (by assigned date or completion). */
async function taskStats(userIds, from, to) {
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T23:59:59`);
  const now = new Date();
  const tasks = await Task.find({
    assignee: { $in: userIds },
    $or: [{ assignedDate: { $gte: start, $lte: end } }, { completedAt: { $gte: start, $lte: end } }, { deadline: { $gte: start, $lte: end } }],
  }).lean();
  const map = {};
  for (const t of tasks) {
    const k = String(t.assignee);
    map[k] ||= { total: 0, completed: 0, onTime: 0, inProgress: 0, review: 0, pending: 0, overdue: 0, est: 0, actual: 0 };
    const m = map[k];
    m.total++;
    m.est += t.estimatedHours || 0;
    m.actual += t.actualHours || 0;
    if (t.status === 'Completed') {
      m.completed++;
      if (!t.deadline || (t.completedAt && t.completedAt <= t.deadline)) m.onTime++;
    } else {
      if (t.status === 'In Progress') m.inProgress++;
      else if (t.status === 'Under Review') m.review++;
      else m.pending++;
      if (t.deadline && t.deadline < now) m.overdue++;
    }
  }
  return map;
}

const REPORTS = {
  'attendance-daily': {
    title: 'Daily Attendance Report',
    params: ['date'],
    async run(req, users) {
      const date = isDateKey(req.query.date) ? req.query.date : dateKey();
      const map = await buildAttendance(users, date, date);
      const rows = users.map((u) => {
        const d = map.get(String(u._id)).days[0];
        const r = d.record;
        return {
          employee: u.name, employeeId: u.employeeId, department: deptName(u),
          expectedIn: r?.expectedIn || u.schedule?.start, actualIn: r?.checkIn ? hhmm(new Date(r.checkIn)) : '—',
          expectedOut: r?.expectedOut || u.schedule?.end, actualOut: r?.checkOut ? hhmm(new Date(r.checkOut)) : r?.checkIn ? 'Working' : '—',
          late: r?.lateMinutes || 0, early: r?.earlyMinutes || 0, breaks: r?.breakMinutes || 0,
          worked: hours(r?.workedMinutes), overtime: hours(r?.overtimeMinutes), status: STATUS_LABEL[d.status] || '—',
        };
      });
      return {
        subtitle: date,
        columns: [
          ['employee', 'Employee'], ['employeeId', 'ID'], ['department', 'Department'], ['expectedIn', 'Exp. In'], ['actualIn', 'Actual In'],
          ['expectedOut', 'Exp. Out'], ['actualOut', 'Actual Out'], ['late', 'Late (min)'], ['early', 'Early (min)'], ['breaks', 'Break (min)'],
          ['worked', 'Worked (h)'], ['overtime', 'Overtime (h)'], ['status', 'Status'],
        ],
        rows,
        summary: {
          Present: rows.filter((r) => ['Present', 'Late', 'Half day'].includes(r.status)).length,
          Late: rows.filter((r) => r.status === 'Late').length,
          Absent: rows.filter((r) => r.status === 'Absent').length,
          'On leave': rows.filter((r) => r.status === 'Leave').length,
        },
      };
    },
  },

  'attendance-monthly': {
    title: 'Monthly Attendance Report',
    params: ['month'],
    async run(req, users) {
      const month = isMonth(req.query.month) ? req.query.month : currentMonth();
      const { from, to } = monthRange(month);
      const map = await buildAttendance(users, from, capToday(to));
      const rows = users.map((u) => {
        const s = map.get(String(u._id)).summary;
        return {
          employee: u.name, department: deptName(u), workingDays: s.workingDays, present: s.present, late: s.late, halfDay: s.halfDay,
          absent: s.absent, leave: s.leave, holiday: s.holiday, hours: hours(s.workedMinutes), overtime: hours(s.overtimeMinutes), rate: s.attendanceRate,
        };
      });
      return {
        subtitle: month,
        columns: [
          ['employee', 'Employee'], ['department', 'Department'], ['workingDays', 'Working days'], ['present', 'Present'], ['late', 'Late'],
          ['halfDay', 'Half day'], ['absent', 'Absent'], ['leave', 'Leave'], ['holiday', 'Holidays'], ['hours', 'Hours'], ['overtime', 'Overtime (h)'], ['rate', 'Attendance %'],
        ],
        rows,
        chart: { x: 'employee', series: [['present', 'Present'], ['late', 'Late'], ['absent', 'Absent'], ['leave', 'Leave']] },
      };
    },
  },

  productivity: {
    title: 'Employee Productivity Report',
    params: ['from', 'to'],
    note: 'Score = 50% task completion rate + 30% on-time rate + 20% daily-report submission rate.',
    async run(req, users) {
      const { from, to } = range(req.query);
      const ids = users.map((u) => u._id);
      const [stats, att, reports] = await Promise.all([
        taskStats(ids, from, to),
        buildAttendance(users, from, capToday(to)),
        DailyReport.aggregate([{ $match: { user: { $in: ids }, date: { $gte: from, $lte: to } } }, { $group: { _id: '$user', count: { $sum: 1 } } }]),
      ]);
      const rmap = Object.fromEntries(reports.map((r) => [String(r._id), r.count]));
      const rows = users.map((u) => {
        const s = stats[String(u._id)] || { total: 0, completed: 0, onTime: 0, overdue: 0, est: 0, actual: 0 };
        const a = att.get(String(u._id)).summary;
        const daysWorked = a.present + a.halfDay;
        const completion = pct(s.completed, s.total);
        const onTime = pct(s.onTime, s.completed);
        const reportRate = pct(rmap[String(u._id)] || 0, daysWorked);
        return {
          employee: u.name, department: deptName(u), assigned: s.total, completed: s.completed, completion, onTime, overdue: s.overdue,
          est: round1(s.est), actual: round1(s.actual), reports: rmap[String(u._id)] || 0, worked: hours(a.workedMinutes),
          score: s.total || daysWorked ? Math.round(completion * 0.5 + onTime * 0.3 + Math.min(reportRate, 100) * 0.2) : 0,
        };
      });
      return {
        subtitle: `${from} → ${to}`,
        columns: [
          ['employee', 'Employee'], ['department', 'Department'], ['assigned', 'Tasks'], ['completed', 'Completed'], ['completion', 'Completion %'],
          ['onTime', 'On-time %'], ['overdue', 'Overdue'], ['est', 'Est. hours'], ['actual', 'Actual hours'], ['reports', 'Reports'], ['worked', 'Worked (h)'], ['score', 'Score'],
        ],
        rows: rows.sort((a, b) => b.score - a.score),
        chart: { x: 'employee', series: [['score', 'Score']] },
      };
    },
  },

  'working-hours': {
    title: 'Employee Working Hours Report',
    params: ['from', 'to'],
    async run(req, users) {
      const { from, to } = range(req.query);
      const att = await buildAttendance(users, from, capToday(to));
      const rows = users.map((u) => {
        const s = att.get(String(u._id)).summary;
        const days = s.present + s.halfDay;
        const expected = round1(((toMinutes(u.schedule?.end) - toMinutes(u.schedule?.start)) * s.workingDays) / 60);
        const worked = hours(s.workedMinutes);
        return { employee: u.name, department: deptName(u), shift: `${u.schedule?.start}–${u.schedule?.end}`, days, worked, avg: days ? round1(worked / days) : 0, expected, diff: round1(worked - expected), overtime: hours(s.overtimeMinutes), missing: s.missingCheckout };
      });
      return {
        subtitle: `${from} → ${to}`,
        columns: [['employee', 'Employee'], ['department', 'Department'], ['shift', 'Shift'], ['days', 'Days worked'], ['worked', 'Worked (h)'], ['avg', 'Avg / day (h)'], ['expected', 'Expected (h)'], ['diff', 'Difference (h)'], ['overtime', 'Overtime (h)'], ['missing', 'Missing check-outs']],
        rows,
        chart: { x: 'employee', series: [['worked', 'Worked'], ['expected', 'Expected']] },
      };
    },
  },

  'task-completion': {
    title: 'Task Completion Report',
    params: ['from', 'to'],
    async run(req, users) {
      const { from, to } = range(req.query);
      const stats = await taskStats(users.map((u) => u._id), from, to);
      const rows = users.map((u) => {
        const s = stats[String(u._id)] || { total: 0, completed: 0, inProgress: 0, review: 0, pending: 0, overdue: 0, onTime: 0 };
        return { employee: u.name, department: deptName(u), total: s.total, completed: s.completed, inProgress: s.inProgress, review: s.review, pending: s.pending, overdue: s.overdue, onTime: s.onTime, rate: pct(s.completed, s.total) };
      });
      return {
        subtitle: `${from} → ${to}`,
        columns: [['employee', 'Employee'], ['department', 'Department'], ['total', 'Total'], ['completed', 'Completed'], ['inProgress', 'In progress'], ['review', 'Under review'], ['pending', 'Pending'], ['overdue', 'Overdue'], ['onTime', 'On time'], ['rate', 'Completion %']],
        rows,
        chart: { x: 'employee', series: [['completed', 'Completed'], ['inProgress', 'In progress'], ['pending', 'Pending'], ['overdue', 'Overdue']] },
      };
    },
  },

  'department-performance': {
    title: 'Department Performance Report',
    params: ['from', 'to'],
    async run(req, users) {
      const { from, to } = range(req.query);
      const depts = await Department.find(isManager(req.user) ? { _id: deptId(req.user) } : {}).lean();
      const [stats, att, projects] = await Promise.all([
        taskStats(users.map((u) => u._id), from, to),
        buildAttendance(users, from, capToday(to)),
        Project.find({ status: 'Active' }).select('departments').lean(),
      ]);
      const rows = depts.map((d) => {
        const members = users.filter((u) => String(u.department?._id) === String(d._id));
        const agg = members.reduce((a, u) => {
          const s = stats[String(u._id)];
          const at = att.get(String(u._id)).summary;
          if (s) { a.total += s.total; a.completed += s.completed; a.overdue += s.overdue; a.onTime += s.onTime; }
          a.rate += at.attendanceRate; a.minutes += at.workedMinutes;
          return a;
        }, { total: 0, completed: 0, overdue: 0, onTime: 0, rate: 0, minutes: 0 });
        return {
          department: d.name, employees: members.length, projects: projects.filter((p) => p.departments?.some((x) => String(x) === String(d._id))).length,
          tasks: agg.total, completed: agg.completed, overdue: agg.overdue, completion: pct(agg.completed, agg.total), onTime: pct(agg.onTime, agg.completed),
          attendance: members.length ? Math.round(agg.rate / members.length) : 0, hours: hours(agg.minutes),
        };
      });
      return {
        subtitle: `${from} → ${to}`,
        columns: [['department', 'Department'], ['employees', 'Employees'], ['projects', 'Active projects'], ['tasks', 'Tasks'], ['completed', 'Completed'], ['overdue', 'Overdue'], ['completion', 'Completion %'], ['onTime', 'On-time %'], ['attendance', 'Avg attendance %'], ['hours', 'Hours worked']],
        rows,
        chart: { x: 'department', series: [['completion', 'Completion %'], ['attendance', 'Attendance %']] },
      };
    },
  },

  'project-progress': {
    title: 'Project Progress Report',
    params: ['status'],
    async run(req) {
      const q = { ...projectScope(req.user) };
      if (req.query.status) q.status = req.query.status;
      const projects = await withStats(await Project.find(q).populate('departments', 'name').sort({ deadline: 1 }));
      const today = new Date(`${dateKey()}T00:00:00`);
      const rows = projects.map((p) => ({
        project: p.name, client: p.client || '—', category: p.category, departments: (p.departments || []).map((d) => d.name).join(', ') || '—',
        status: p.status, start: p.startDate ? dateKey(new Date(p.startDate)) : '—', deadline: p.deadline ? dateKey(new Date(p.deadline)) : '—',
        members: p.members?.length || 0, tasks: `${p.taskStats.completed}/${p.taskStats.total}`, overdue: p.taskStats.overdue, progress: p.progress,
        daysLeft: p.deadline && p.status !== 'Completed' ? Math.round((new Date(p.deadline) - today) / 864e5) : '—',
      }));
      return {
        subtitle: req.query.status || 'All projects',
        columns: [['project', 'Project'], ['client', 'Client'], ['category', 'Category'], ['departments', 'Departments'], ['status', 'Status'], ['start', 'Start'], ['deadline', 'Deadline'], ['members', 'Members'], ['tasks', 'Tasks done'], ['overdue', 'Overdue tasks'], ['progress', 'Progress %'], ['daysLeft', 'Days left']],
        rows,
        chart: { x: 'project', series: [['progress', 'Progress %']] },
      };
    },
  },

  'late-arrivals': {
    title: 'Late Arrival Report',
    params: ['from', 'to'],
    async run(req, users) {
      const { from, to } = range(req.query);
      const att = await buildAttendance(users, from, capToday(to));
      const rows = [];
      for (const u of users) {
        for (const d of att.get(String(u._id)).days) {
          const r = d.record;
          if (r?.checkIn && r.lateMinutes > env.lateGraceMinutes) {
            rows.push({ date: d.date, employee: u.name, department: deptName(u), expected: r.expectedIn, actual: hhmm(new Date(r.checkIn)), late: r.lateMinutes });
          }
        }
      }
      rows.sort((a, b) => (a.date < b.date ? 1 : -1));
      const byEmp = {};
      rows.forEach((r) => { byEmp[r.employee] = (byEmp[r.employee] || 0) + 1; });
      return {
        subtitle: `${from} → ${to}`,
        columns: [['date', 'Date'], ['employee', 'Employee'], ['department', 'Department'], ['expected', 'Expected'], ['actual', 'Checked in'], ['late', 'Late by (min)']],
        rows,
        summary: { 'Late arrivals': rows.length, 'Average late by': durationText(rows.length ? rows.reduce((s, r) => s + r.late, 0) / rows.length : 0), 'Most frequent': Object.entries(byEmp).sort((a, b) => b[1] - a[1])[0]?.[0] || '—' },
      };
    },
  },

  overtime: {
    title: 'Overtime Report',
    params: ['from', 'to'],
    async run(req, users) {
      const { from, to } = range(req.query);
      const att = await buildAttendance(users, from, capToday(to));
      const rows = [];
      for (const u of users) {
        for (const d of att.get(String(u._id)).days) {
          const r = d.record;
          if (r?.overtimeMinutes > 0) rows.push({ date: d.date, employee: u.name, department: deptName(u), shift: `${r.expectedIn}–${r.expectedOut}`, worked: hours(r.workedMinutes), overtime: hours(r.overtimeMinutes) });
        }
      }
      rows.sort((a, b) => (a.date < b.date ? 1 : -1));
      return {
        subtitle: `${from} → ${to}`,
        columns: [['date', 'Date'], ['employee', 'Employee'], ['department', 'Department'], ['shift', 'Shift'], ['worked', 'Worked (h)'], ['overtime', 'Overtime (h)']],
        rows,
        summary: { 'Overtime entries': rows.length, 'Total overtime (h)': round1(rows.reduce((s, r) => s + r.overtime, 0)) },
      };
    },
  },
};

async function runReport(req) {
  const def = REPORTS[req.params.type];
  if (!def) throw new ApiError(404, 'Unknown report');
  const users = await scopedUsers(req.user, { department: req.query.department, user: req.query.user || undefined });
  const out = await def.run(req, users);
  return { type: req.params.type, title: def.title, note: def.note, generatedAt: new Date(), ...out, columns: out.columns.map(([key, label]) => ({ key, label })) };
}

router.get('/', (_req, res) => res.json(Object.entries(REPORTS).map(([key, r]) => ({ key, title: r.title, params: r.params }))));

router.get('/:type', async (req, res) => res.json(await runReport(req)));

router.get('/:type/export', async (req, res) => {
  const report = await runReport(req);
  report.period = readable(report.subtitle || '');
  report.rows = report.rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, readable(v)])));
  const format = req.query.format === 'pdf' ? 'pdf' : 'xlsx';
  const filename = `${report.type}-${(report.subtitle || dateKey()).replace(/[^\w-]+/g, '_')}.${format}`;
  logActivity(req, 'export', 'report', null, `Exported ${report.title} (${format.toUpperCase()})`);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  if (format === 'xlsx') {
    const { default: ExcelJS } = await import('exceljs'); // loaded only for exports, so the server starts faster
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Logic Minds by Parii';
    const ws = wb.addWorksheet(report.title.slice(0, 31));
    ws.addRow([report.title]).font = { bold: true, size: 14 };
    ws.addRow([`${report.period}  ·  Generated ${dayText(new Date())}, ${timeText(new Date())}`]).font = { color: { argb: 'FF666666' } };
    ws.addRow([]);
    const header = ws.addRow(report.columns.map((c) => c.label));
    header.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E2A4A' } };
      cell.alignment = { vertical: 'middle' };
    });
    report.rows.forEach((r) => ws.addRow(report.columns.map((c) => r[c.key])));
    ws.columns.forEach((col, i) => {
      const len = Math.max(report.columns[i]?.label.length || 8, ...report.rows.map((r) => String(r[report.columns[i]?.key] ?? '').length));
      col.width = Math.min(Math.max(len + 2, 10), 40);
    });
    if (report.summary) {
      ws.addRow([]);
      Object.entries(report.summary).forEach(([k, v]) => { ws.addRow([k, v]).getCell(1).font = { bold: true }; });
    }
    if (report.note) ws.addRow([report.note]).font = { italic: true, color: { argb: 'FF666666' } };
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    await wb.xlsx.write(res);
    return res.end();
  }

  // PDF
  const { default: PDFDocument } = await import('pdfkit');
  res.setHeader('Content-Type', 'application/pdf');
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 });
  doc.pipe(res);
  const pageW = doc.page.width - 72;
  doc.fontSize(16).fillColor('#1e2a4a').text(report.title, { continued: false });
  doc.fontSize(9).fillColor('#666666').text(`${report.period}  ·  Generated ${dayText(new Date())}, ${timeText(new Date())}`);
  doc.moveDown(0.6);
  if (report.summary) {
    doc.fontSize(9).fillColor('#191919').text(Object.entries(report.summary).map(([k, v]) => `${k}: ${v}`).join('     '));
    doc.moveDown(0.6);
  }
  const cols = report.columns;
  const weights = cols.map((c) => Math.min(Math.max(c.label.length, ...report.rows.slice(0, 200).map((r) => String(r[c.key] ?? '').length)), 28) + 2);
  const totalW = weights.reduce((a, b) => a + b, 0);
  const widths = weights.map((w) => (w / totalW) * pageW);
  const rowH = 18;
  const drawHeader = () => {
    const y = doc.y;
    doc.rect(36, y, pageW, rowH).fill('#1e2a4a');
    let x = 36;
    doc.fontSize(8).fillColor('#ffffff');
    cols.forEach((c, i) => { doc.text(c.label, x + 4, y + 5, { width: widths[i] - 8, ellipsis: true, lineBreak: false }); x += widths[i]; });
    doc.y = y + rowH;
  };
  drawHeader();
  report.rows.forEach((r, idx) => {
    if (doc.y + rowH > doc.page.height - 48) {
      doc.addPage();
      drawHeader();
    }
    const y = doc.y;
    if (idx % 2 === 1) doc.rect(36, y, pageW, rowH).fill('#f4f6fa');
    let x = 36;
    doc.fontSize(8).fillColor('#191919');
    cols.forEach((c, i) => { doc.text(String(r[c.key] ?? ''), x + 4, y + 5, { width: widths[i] - 8, ellipsis: true, lineBreak: false }); x += widths[i]; });
    doc.y = y + rowH;
  });
  if (!report.rows.length) doc.moveDown().fontSize(10).fillColor('#666666').text('No data for the selected filters.', 36);
  if (report.note) doc.moveDown().fontSize(8).fillColor('#666666').text(report.note, 36);
  doc.end();
});

export default router;
