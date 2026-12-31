import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const { Schema, model } = mongoose;
const ObjectId = Schema.Types.ObjectId;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

// Links to files: only our own uploads or https, never script links.
const FILE_URL = [/^(https:\/\/|\/uploads\/)/i, 'This file link is not allowed'];

const attachmentSchema = new Schema(
  { name: String, url: { type: String, required: true, match: FILE_URL }, size: Number, mime: String, uploadedBy: { type: ObjectId, ref: 'User' } },
  { _id: true, timestamps: { createdAt: true, updatedAt: false } }
);

/* ------------------------------ Department ------------------------------ */
const departmentSchema = new Schema(
  {
    name: { type: String, required: [true, 'Department name is required'], unique: true, trim: true, maxlength: 60 },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 8 },
    description: { type: String, trim: true, maxlength: 500 },
    head: { type: ObjectId, ref: 'User' },
    color: { type: String, default: '#257de0' },
  },
  { timestamps: true }
);
export const Department = model('Department', departmentSchema);

/* --------------------------------- User --------------------------------- */
export const ROLES = ['admin', 'manager', 'employee'];
const userSchema = new Schema(
  {
    employeeId: { type: String, required: [true, 'Employee ID is required'], unique: true, uppercase: true, trim: true },
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 80 },
    email: { type: String, required: [true, 'Email is required'], unique: true, lowercase: true, trim: true, match: [/^\S+@\S+\.\S+$/, 'Email is invalid'] },
    password: { type: String, required: true, minlength: [6, 'Password must be at least 6 characters'], select: false },
    role: { type: String, enum: ROLES, default: 'employee' },
    canAssign: { type: Boolean, default: false }, // employee who may give tasks to their own team
    canSetTimes: { type: Boolean, default: false }, // employee who may set half days and check out people who forgot
    adminAlerts: { type: Boolean, default: false }, // also gets every notification that goes to an admin
    department: { type: ObjectId, ref: 'Department' },
    designation: { type: String, trim: true, maxlength: 80 },
    phone: { type: String, trim: true, maxlength: 20 },
    avatar: { type: String, match: FILE_URL },
    joiningDate: { type: Date, default: Date.now },
    schedule: {
      start: { type: String, default: '11:00', match: [TIME, 'Start time must be HH:mm'] },
      end: { type: String, default: '18:00', match: [TIME, 'End time must be HH:mm'] },
    },
    weeklyOff: { type: [Number], default: [0] }, // 0 = Sunday … 6 = Saturday
    status: { type: String, enum: ['active', 'inactive', 'on-leave', 'terminated'], default: 'active' },
    lastLogin: Date,
    passwordChangedAt: Date,
  },
  { timestamps: true }
);
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 12);
  if (!this.isNew) this.passwordChangedAt = new Date();
});
userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};
userSchema.set('toJSON', {
  transform: (_d, ret) => {
    delete ret.password;
    delete ret.passwordChangedAt;
    delete ret.__v;
    return ret;
  },
});
userSchema.path('schedule.end').validate(function (end) {
  const start = this.schedule?.start ?? this.get?.('schedule.start');
  return !start || !end || start < end;
}, 'Shift end must be after shift start');
export const User = model('User', userSchema);

/* ------------------------------ Attendance ------------------------------ */
export const ATTENDANCE_STATUSES = ['present', 'late', 'half-day', 'absent', 'leave', 'holiday'];
const attendanceSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    department: { type: ObjectId, ref: 'Department' },
    date: { type: String, required: true, match: DATE_KEY }, // YYYY-MM-DD (local)
    checkIn: Date,
    checkOut: Date,
    breaks: [{ start: { type: Date, required: true }, end: Date }],
    expectedIn: String,
    expectedOut: String,
    halfDay: { type: Boolean, default: false }, // an admin planned this day as a half day
    status: { type: String, enum: ATTENDANCE_STATUSES, default: 'present' },
    statusLocked: { type: Boolean, default: false }, // set when an admin overrides the status
    lateMinutes: { type: Number, default: 0 },
    earlyMinutes: { type: Number, default: 0 },
    breakMinutes: { type: Number, default: 0 },
    workedMinutes: { type: Number, default: 0 },
    overtimeMinutes: { type: Number, default: 0 },
    note: String,
    checkInIp: String,
    corrections: [
      {
        by: { type: ObjectId, ref: 'User' },
        at: { type: Date, default: Date.now },
        reason: { type: String, required: true },
        before: Schema.Types.Mixed,
        after: Schema.Types.Mixed,
      },
    ],
  },
  { timestamps: true }
);
attendanceSchema.index({ user: 1, date: 1 }, { unique: true });
attendanceSchema.index({ date: 1 });
export const Attendance = model('Attendance', attendanceSchema);

// Shift times for one person on one day. The regular shift applies again on every other day.
const dayShiftSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    date: { type: String, required: true, match: DATE_KEY },
    start: { type: String, required: true, match: [TIME, 'Start time must be HH:mm'] },
    end: { type: String, required: true, match: [TIME, 'End time must be HH:mm'] },
    halfDay: { type: Boolean, default: true },
    everyone: { type: Boolean, default: false }, // set for the whole office at once
    before: { type: new Schema({ end: String, halfDay: Boolean, note: String }, { _id: false }) }, // this person's own change, back again when the one for everyone is removed
    note: { type: String, trim: true, maxlength: 200 },
    by: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true }
);
dayShiftSchema.index({ user: 1, date: 1 }, { unique: true });
export const DayShift = model('DayShift', dayShiftSchema);

/* --------------------------------- Leave -------------------------------- */
const leaveSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    department: { type: ObjectId, ref: 'Department' },
    type: { type: String, enum: ['casual', 'sick', 'paid', 'unpaid', 'work-from-home', 'other'], default: 'casual' },
    from: { type: String, required: true, match: DATE_KEY },
    to: { type: String, required: true, match: DATE_KEY },
    reason: { type: String, required: [true, 'Reason is required'], trim: true, maxlength: 1000 },
    status: { type: String, enum: ['pending', 'approved', 'rejected', 'cancelled'], default: 'pending' },
    reviewedBy: { type: ObjectId, ref: 'User' },
    reviewNote: String,
    reviewedAt: Date,
  },
  { timestamps: true }
);
leaveSchema.path('to').validate(function (v) {
  return !this.from || v >= this.from;
}, 'Leave end date must be on or after the start date');
export const Leave = model('Leave', leaveSchema);

/* -------------------------------- Project ------------------------------- */
const PROJECT_CATEGORIES = [
  'Website Development', 'Application Development', 'UI/UX Design', 'Digital Marketing',
  'Social Media Management', 'SEO', 'Graphic Design', 'Other',
];
const PROJECT_STATUSES = ['Active', 'Upcoming', 'Pending', 'On Hold', 'Completed'];
const projectSchema = new Schema(
  {
    name: { type: String, required: [true, 'Project name is required'], trim: true, maxlength: 120 },
    client: { type: String, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 5000 },
    category: { type: String, enum: PROJECT_CATEGORIES, default: 'Other' },
    departments: [{ type: ObjectId, ref: 'Department' }],
    members: [{ type: ObjectId, ref: 'User' }],
    lead: { type: ObjectId, ref: 'User' },
    startDate: Date,
    deadline: Date,
    budget: { type: Number, min: 0 },
    status: { type: String, enum: PROJECT_STATUSES, default: 'Active' },
    autoProgress: { type: Boolean, default: true }, // progress = completed tasks / all tasks
    progress: { type: Number, min: 0, max: 100, default: 0 },
    documents: [attachmentSchema],
    createdBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true }
);
export const Project = model('Project', projectSchema);

/* --------------------------------- Task --------------------------------- */
export const TASK_STATUSES = ['Not Started', 'Assigned', 'In Progress', 'Under Review', 'Completed', 'On Hold', 'Delayed'];
const TASK_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
const TASK_TYPES = ['Feature', 'Module', 'Bug', 'Design', 'Content', 'SEO', 'Meeting', 'Other'];
const taskSchema = new Schema(
  {
    title: { type: String, required: [true, 'Task title is required'], trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 10000 },
    assignee: { type: ObjectId, ref: 'User', required: [true, 'Every task must have an assigned employee'] },
    assignedBy: { type: ObjectId, ref: 'User' },
    department: { type: ObjectId, ref: 'Department' },
    project: { type: ObjectId, ref: 'Project' },
    type: { type: String, enum: TASK_TYPES, default: 'Feature' },
    priority: { type: String, enum: TASK_PRIORITIES, default: 'Medium' },
    status: { type: String, enum: TASK_STATUSES, required: true, default: 'Assigned' },
    assignedDate: { type: Date, default: Date.now },
    startDate: Date,
    deadline: Date,
    estimatedHours: { type: Number, min: 0, default: 0 },
    actualHours: { type: Number, min: 0, default: 0 },
    attachments: [attachmentSchema],
    comments: [{ user: { type: ObjectId, ref: 'User' }, text: { type: String, required: true, maxlength: 2000 }, at: { type: Date, default: Date.now } }],
    completedAt: Date,
    reminders: { dueSoon: Boolean, overdue: Boolean },
  },
  { timestamps: true }
);
taskSchema.index({ assignee: 1, status: 1 });
taskSchema.index({ project: 1 });
taskSchema.index({ deadline: 1 });
export const Task = model('Task', taskSchema);

/* ----------------------------- Daily Report ----------------------------- */
const dailyReportSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    department: { type: ObjectId, ref: 'Department' },
    date: { type: String, required: true, match: DATE_KEY },
    completed: { type: String, required: [true, "Today's completed work is required"], trim: true, maxlength: 5000 },
    inProgress: { type: String, trim: true, maxlength: 5000 },
    pending: { type: String, trim: true, maxlength: 5000 },
    issues: { type: String, trim: true, maxlength: 5000 },
    tomorrow: { type: String, trim: true, maxlength: 5000 },
    timeEntries: [
      {
        task: { type: ObjectId, ref: 'Task' },
        title: { type: String, required: true, trim: true, maxlength: 200 },
        hours: { type: Number, required: true, min: 0, max: 24 },
      },
    ],
    attachments: [attachmentSchema],
    status: { type: String, enum: ['submitted', 'reviewed'], default: 'submitted' },
    reviewedBy: { type: ObjectId, ref: 'User' },
    reviewComment: String,
    reviewedAt: Date,
  },
  { timestamps: true }
);
dailyReportSchema.index({ user: 1, date: 1 }, { unique: true });
export const DailyReport = model('DailyReport', dailyReportSchema);

/* ----------------------------- Calendar Event --------------------------- */
const EVENT_TYPES = ['meeting', 'client-meeting', 'holiday', 'event', 'deadline', 'other'];
const eventSchema = new Schema(
  {
    title: { type: String, required: [true, 'Event title is required'], trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 3000 },
    type: { type: String, enum: EVENT_TYPES, default: 'meeting' },
    start: { type: Date, required: true },
    end: { type: Date, required: true },
    allDay: { type: Boolean, default: false },
    location: { type: String, trim: true, maxlength: 200 },
    audience: { type: String, enum: ['all', 'department', 'users'], default: 'all' },
    departments: [{ type: ObjectId, ref: 'Department' }],
    attendees: [{ type: ObjectId, ref: 'User' }],
    createdBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true }
);
eventSchema.path('end').validate(function (v) {
  return !this.start || v >= this.start;
}, 'Event end must be after its start');
eventSchema.index({ start: 1, end: 1 });
export const Event = model('Event', eventSchema);

/* ------------------------------ Notification ---------------------------- */
const notificationSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    type: { type: String, default: 'info' }, // task-assigned, task-due, task-overdue, task-completed, project, attendance, report, announcement, leave, info
    title: { type: String, required: true },
    message: String,
    link: String,
    read: { type: Boolean, default: false },
    key: String, // de-duplication key for automatic reminders
  },
  { timestamps: true }
);
notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ user: 1, key: 1 });
export const Notification = model('Notification', notificationSchema);

/** A browser or phone where someone turned notifications on. */
const pushDeviceSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true, index: true },
    endpoint: { type: String, required: true, unique: true },
    keys: { p256dh: { type: String, required: true }, auth: { type: String, required: true } },
  },
  { timestamps: true }
);
export const PushDevice = model('PushDevice', pushDeviceSchema);

/* ------------------------------ Announcement ---------------------------- */
const announcementSchema = new Schema(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true, maxlength: 160 },
    body: { type: String, trim: true, maxlength: 5000 },
    pinned: { type: Boolean, default: false },
    createdBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true }
);
export const Announcement = model('Announcement', announcementSchema);

/* ------------------------------ Activity Log ---------------------------- */
const activitySchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User' },
    department: { type: ObjectId, ref: 'Department' },
    action: { type: String, required: true }, // e.g. create, update, delete, check-in
    entity: { type: String, required: true }, // e.g. task, project, attendance
    entityId: ObjectId,
    description: String,
    meta: Schema.Types.Mixed,
    ip: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
activitySchema.index({ createdAt: -1 });
export const ActivityLog = model('ActivityLog', activitySchema);

/* ---------------------------- Marketing Client -------------------------- */
const CONTENT_TYPES = ['Post', 'Reel', 'Story', 'Carousel', 'Blog', 'Ad Creative'];
const CONTENT_STATUSES = ['Planned', 'In Design', 'Ready', 'Sent for Approval', 'Approved', 'Posted'];
const marketingClientSchema = new Schema(
  {
    clientName: { type: String, required: [true, 'Client name is required'], trim: true, maxlength: 120 },
    project: { type: ObjectId, ref: 'Project' },
    executive: { type: ObjectId, ref: 'User' },
    team: [{ type: ObjectId, ref: 'User' }],
    socialAccounts: [{ platform: { type: String, required: true }, handle: String, url: String }],
    monthlyTargets: { posts: { type: Number, default: 0, min: 0 }, reels: { type: Number, default: 0, min: 0 }, stories: { type: Number, default: 0, min: 0 } },
    content: [
      {
        date: { type: String, required: true, match: DATE_KEY },
        type: { type: String, enum: CONTENT_TYPES, default: 'Post' },
        platform: String,
        title: { type: String, required: true, trim: true, maxlength: 200 },
        caption: { type: String, maxlength: 3000 },
        status: { type: String, enum: CONTENT_STATUSES, default: 'Planned' },
        approval: { type: String, enum: ['Not Sent', 'Pending', 'Approved', 'Changes Requested'], default: 'Not Sent' },
        assignee: { type: ObjectId, ref: 'User' },
        link: String,
      },
    ],
    seo: [{ title: { type: String, required: true }, status: { type: String, enum: ['Pending', 'In Progress', 'Done'], default: 'Pending' }, due: String }],
    campaigns: [
      {
        name: { type: String, required: true },
        platform: String,
        status: { type: String, enum: ['Planned', 'Running', 'Paused', 'Completed'], default: 'Planned' },
        budget: Number,
        start: String,
        end: String,
      },
    ],
    approvalStatus: { type: String, enum: ['Pending', 'Approved', 'Changes Requested', 'Not Required'], default: 'Pending' },
    notes: String,
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);
export const MarketingClient = model('MarketingClient', marketingClientSchema);
