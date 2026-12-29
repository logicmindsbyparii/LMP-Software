git clone https://github.com/logicmindsbyparii/LMP-Software.git
cd LMP-Software
npm run install:all
copy server\.env.example server\.env
npm run dev

# Compy · Work OS

Employee, attendance, task, project and reporting system for an IT company.
React + Vite + Tailwind front end, Node.js + Express + MongoDB back end, live updates over Socket.IO.

## Quick start

Requires Node.js 20+.

```bash
npm run install:all      # installs root, server and client dependencies
npm run dev              # API on :5000 + web app on :5173
```

Open http://localhost:5173.

**Database:** if `MONGO_URI` in `server/.env` is empty, the server starts an embedded MongoDB that
saves to `server/data/db` (the first start downloads the MongoDB binary, about 1 minute).
For production, set `MONGO_URI` to a real MongoDB / MongoDB Atlas connection string.

### First login

On an empty database the server creates:

| Account | Login | Password |
|---|---|---|
| Super Admin | `admin@company.local` (or `ADM001`) | `Admin@123` |
| Dax, Hemil, Maan, Harshni, Vrushti, Pratham, Yash, Harnish | `<name>@company.local` (or `EMP001`…`EMP008`) | `Welcome@123` |

The office timings from the brief are already set for each person.
Departments are a first guess: Dax, Hemil, Maan, Pratham and Yash are in Development; Harshni, Vrushti and Harnish are in Marketing.
**Change passwords, departments and roles from Employees after the first login.**

### Optional demo data

```bash
npm run seed:demo
```

Adds sample projects, tasks, 20 days of attendance, daily reports, a marketing client and events so every
screen has something to show. It does nothing if projects already exist. Don't run it on your real database.

## Production

```bash
npm run build            # builds client/dist
NODE_ENV=production npm start
```

The API serves the built app on port 5000. Set a long random `JWT_SECRET`, `MONGO_URI` and `CLIENT_URL` in `server/.env`.
Back up the database with `mongodump`. Uploaded files are in `server/uploads`.

## What's inside

| Module | Highlights |
|---|---|
| Dashboard | Admin view: 12 live KPI cards, live attendance, working status, today's task updates, department workload, project progress, pending work, deadlines, recent activity. Employee view: check-in card, my tasks, announcements, events |
| Attendance | Check-in, break and check-out using the server clock. Late, early, overtime, half-day and absent are calculated automatically. Admins see a live board and can correct records; every correction needs a reason and is kept in an audit trail. Colour-coded monthly calendar |
| Tasks | Kanban board with drag-and-drop, plus a list view. Seven statuses, priorities, types, attachments, comments and hours. Employees submit work for review; team leaders approve it |
| Projects | Active, upcoming, pending, on-hold and completed tabs. Members, departments, documents, budget, and progress calculated from tasks |
| Daily reports | Form with time per task and attachments; employees can edit until the end of the day. Team view shows who has submitted. Per-employee activity timeline. Reviews lock the report |
| Development | Who is working on what, modules, bug fixing, progress per project, deadlines, today's activity |
| Marketing | Per-client monthly content calendar. Posts, reels and stories against targets, captions, approvals, SEO work and campaigns |
| Calendar | Day, week and month views. Meetings, client meetings, holidays, leaves, task and project deadlines, and attendance |
| Leaves | Request, approve or reject. Approved leave feeds attendance and the calendar |
| Reports | 9 reports with filters and charts, exported server-side to Excel and PDF |
| Notifications | Real-time in-app notifications for assignments, approaching deadlines, overdue tasks, completions, project changes, attendance and report reminders, and announcements |
| Activity log | Every important change, with who made it, when, and from which IP |

### Roles

* **Super Admin** – everything.
* **Team Leader / Manager** – their own department: assign tasks, review work, approve leave, department reports.
* **Employee** – their own attendance, tasks, reports and leave. Cannot edit attendance or see other people's private records.

These rules are enforced in the API (`server/src/utils/access.js`). The UI only hides what a user can't use.

### Project layout

```
server/src
  models/index.js     Mongoose schemas (User, Department, Attendance, Leave, Task, Project,
                      DailyReport, Event, Notification, Announcement, ActivityLog, MarketingClient)
  routes/*.js         REST API (all under /api)
  utils/attendance.js attendance rules (late/overtime/half-day, month builder)
  utils/scheduler.js  deadline / attendance / report reminders (every 5 min)
  utils/realtime.js   Socket.IO - clients are told what changed and re-fetch through the API
client/src
  pages/              one file per screen
  components/         UI kit, charts, task views, check-in panel, calendar
```

Attendance rules: an arrival more than `LATE_GRACE_MINUTES` (default 10) after shift start counts as **late**.
Working less than half the shift counts as a **half day**. Time beyond the shift counts as **overtime**.
A scheduled working day with no check-in counts as **absent**; weekly offs, approved leave and holidays are excluded.
