// Shared enums (mirror the server models) and the colour language of the app.

export const TASK_STATUSES = ['Not Started', 'Assigned', 'In Progress', 'Under Review', 'Completed', 'On Hold', 'Delayed'];
export const EMPLOYEE_TASK_STATUSES = ['Not Started', 'In Progress', 'Under Review', 'On Hold', 'Completed'];
export const TASK_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
export const TASK_TYPES = ['Feature', 'Module', 'Bug', 'Design', 'Content', 'SEO', 'Meeting', 'Other'];
export const PROJECT_CATEGORIES = ['Website Development', 'Application Development', 'UI/UX Design', 'Digital Marketing', 'Social Media Management', 'SEO', 'Graphic Design', 'Other'];
export const PROJECT_STATUSES = ['Active', 'Upcoming', 'Pending', 'On Hold', 'Completed'];
export const EVENT_TYPES = [
  { value: 'meeting', label: 'Meeting' },
  { value: 'client-meeting', label: 'Client meeting' },
  { value: 'holiday', label: 'Holiday' },
  { value: 'event', label: 'Company event' },
  { value: 'deadline', label: 'Deadline' },
  { value: 'other', label: 'Other' },
];
export const LEAVE_TYPES = ['casual', 'sick', 'paid', 'unpaid', 'work-from-home', 'other'];
export const CONTENT_TYPES = ['Post', 'Reel', 'Story', 'Carousel', 'Blog', 'Ad Creative'];
export const CONTENT_STATUSES = ['Planned', 'In Design', 'Ready', 'Sent for Approval', 'Approved', 'Posted'];
export const APPROVALS = ['Not Sent', 'Pending', 'Approved', 'Changes Requested'];

// Badge tones → tailwind classes (always paired with a text label).
export const TONES = {
  gray: 'bg-gray-100 text-gray-700',
  slate: 'bg-slate-100 text-slate-700',
  blue: 'bg-brand-50 text-brand-600',
  navy: 'bg-brand-100 text-brand-800',
  violet: 'bg-violet-50 text-violet-700',
  green: 'bg-emerald-50 text-emerald-800',
  amber: 'bg-amber-50 text-amber-800',
  orange: 'bg-orange-50 text-orange-800',
  red: 'bg-red-50 text-red-700',
  sky: 'bg-sky-50 text-sky-700',
};

export const STATUS_TONE = {
  // tasks
  'Not Started': 'gray', Assigned: 'navy', 'In Progress': 'blue', 'Under Review': 'violet', Completed: 'green', 'On Hold': 'amber', Delayed: 'red',
  // priorities
  Low: 'gray', Medium: 'sky', High: 'orange', Urgent: 'red',
  // projects
  Active: 'blue', Upcoming: 'violet', Pending: 'amber',
  // attendance
  present: 'green', late: 'amber', 'half-day': 'orange', absent: 'red', leave: 'violet', holiday: 'sky', 'weekly-off': 'gray', pending: 'gray',
  // live states
  working: 'green', 'on-break': 'amber', 'checked-out': 'slate', 'not-checked-in': 'gray', 'not-started': 'gray', 'on-leave': 'violet',
  // leave / review
  approved: 'green', rejected: 'red', cancelled: 'gray', submitted: 'blue', reviewed: 'green',
  // marketing
  Planned: 'gray', 'In Design': 'blue', Ready: 'sky', 'Sent for Approval': 'violet', Approved: 'green', Posted: 'green', 'Not Sent': 'gray', 'Changes Requested': 'orange',
  Running: 'blue', Paused: 'amber', Done: 'green', 'Not Required': 'gray',
};

export const STATUS_LABEL = {
  present: 'Present', late: 'Late', 'half-day': 'Half day', absent: 'Absent', leave: 'Leave', holiday: 'Holiday', 'weekly-off': 'Weekly off', pending: 'Not checked in',
  working: 'Working', 'on-break': 'On break', 'checked-out': 'Checked out', 'not-checked-in': 'Yet to check in', 'not-started': 'Not started yet', 'on-leave': 'On leave',
};

// Calendar dot / fill colours for attendance days (light fills, readable text).
export const ATT_DAY_STYLE = {
  present: 'bg-brand-500 text-white',
  late: 'bg-amber-300 text-amber-950',
  'half-day': 'bg-orange-200 text-orange-950',
  absent: 'bg-red-600 text-white',
  leave: 'bg-violet-200 text-violet-950',
  holiday: 'bg-brand-100 text-brand-800',
  'weekly-off': 'bg-gray-100 text-gray-500',
  pending: 'bg-surface text-gray-600 ring-1 ring-inset ring-gray-300',
};

// Validated categorical palette (fixed order – colour follows the entity, never its rank).
export const SERIES = ['#0380cb', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];

// Calendar item colours by type.
export const CAL_COLORS = {
  meeting: { bg: 'bg-brand-100', text: 'text-brand-800', dot: 'bg-brand-500', label: 'Meeting' },
  'client-meeting': { bg: 'bg-violet-50', text: 'text-violet-800', dot: 'bg-violet-500', label: 'Client meeting' },
  holiday: { bg: 'bg-teal-50', text: 'text-teal-900', dot: 'bg-teal-500', label: 'Holiday' },
  event: { bg: 'bg-pink-50', text: 'text-pink-800', dot: 'bg-pink-500', label: 'Company event' },
  deadline: { bg: 'bg-red-50', text: 'text-red-800', dot: 'bg-red-500', label: 'Deadline' },
  other: { bg: 'bg-gray-100', text: 'text-gray-700', dot: 'bg-gray-500', label: 'Other' },
  'task-deadline': { bg: 'bg-orange-50', text: 'text-orange-800', dot: 'bg-orange-500', label: 'Task deadline' },
  'project-deadline': { bg: 'bg-red-50', text: 'text-red-800', dot: 'bg-red-600', label: 'Project deadline' },
  leave: { bg: 'bg-purple-50', text: 'text-purple-800', dot: 'bg-purple-500', label: 'Leave' },
  attendance: { bg: 'bg-emerald-50', text: 'text-emerald-800', dot: 'bg-emerald-500', label: 'Attendance' },
};
