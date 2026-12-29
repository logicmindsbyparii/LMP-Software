import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell, BarChart3, CalendarDays, CheckCheck, ChevronDown, ClipboardList, Clock, Code2, FileText, FolderKanban, History, LayoutDashboard,
  LogOut, Megaphone, Menu, Network, Plane, Settings, Sparkles, Users, X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { api } from '../api/client';
import { Avatar, cx, Spinner } from './ui';
import { ago } from '../lib/format';

function navFor({ isAdmin, isStaff, deptCode }) {
  return [
    { section: 'Workspace' },
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/attendance', label: 'Attendance', icon: Clock },
    { to: '/tasks', label: 'Tasks', icon: ClipboardList },
    { to: '/projects', label: 'Projects', icon: FolderKanban },
    { to: '/daily-reports', label: 'Daily Reports', icon: FileText },
    { to: '/calendar', label: 'Calendar', icon: CalendarDays },
    { to: '/leaves', label: 'Leaves', icon: Plane },
    { section: 'Teams' },
    (isAdmin || deptCode === 'DEV') && { to: '/development', label: 'Development', icon: Code2 },
    (isAdmin || deptCode === 'MKT') && { to: '/marketing', label: 'Marketing', icon: Sparkles },
    isStaff && { to: '/employees', label: 'Employees', icon: Users },
    isAdmin && { to: '/departments', label: 'Departments', icon: Network },
    { section: 'Insights' },
    isStaff && { to: '/analytics', label: 'Reports & Analytics', icon: BarChart3 },
    isStaff && { to: '/activity', label: 'Activity Log', icon: History },
    { to: '/announcements', label: 'Announcements', icon: Megaphone },
  ].filter(Boolean);
}

function Sidebar({ onNavigate }) {
  const auth = useAuth();
  const items = navFor(auth);
  return (
    <div className="flex h-full flex-col bg-navy-950 text-navy-100">
      <Link to="/" onClick={onNavigate} className="flex h-16 items-center gap-2.5 px-5">
        <span className="flex size-8 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">
          <svg viewBox="0 0 32 32" className="size-5">
            <path d="M21 11.5a7 7 0 1 0 0 9" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" />
            <circle cx="22" cy="16" r="2" fill="#5aa2f0" />
          </svg>
        </span>
        <div className="leading-tight">
          <div className="text-[15px] font-semibold tracking-tight text-white">Compy</div>
          <div className="text-[11px] text-navy-300">Work OS</div>
        </div>
      </Link>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4 scrollbar-thin">
        {items.map((it, i) =>
          it.section ? (
            <div key={i} className="px-2.5 pt-5 pb-1.5 text-[10.5px] font-semibold tracking-wider text-navy-400 uppercase">
              {it.section}
            </div>
          ) : (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.end}
              onClick={onNavigate}
              className={({ isActive }) =>
                cx('group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors', isActive ? 'bg-white/10 text-white' : 'text-navy-200 hover:bg-white/5 hover:text-white')
              }
            >
              {({ isActive }) => (
                <>
                  <it.icon className={cx('size-4.5', isActive ? 'text-[#7cb4f5]' : 'text-navy-400 group-hover:text-navy-200')} />
                  {it.label}
                </>
              )}
            </NavLink>
          )
        )}
      </nav>
      <div className="border-t border-white/10 p-3">
        <NavLink to="/settings" onClick={onNavigate} className="flex items-center gap-2.5 rounded-lg p-2 hover:bg-white/5">
          <Avatar user={auth.user} size={32} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-medium text-white">{auth.user?.name}</div>
            <div className="truncate text-[11.5px] text-navy-300 capitalize">
              {auth.user?.role === 'admin' ? 'Super Admin' : auth.user?.role === 'manager' ? 'Team Leader' : auth.user?.designation || 'Employee'}
            </div>
          </div>
          <Settings className="size-4 text-navy-400" />
        </NavLink>
      </div>
    </div>
  );
}

const NOTIF_ICON = { 'task-assigned': '📌', 'task-due': '⏰', 'task-overdue': '⚠️', 'task-completed': '✅', 'task-review': '👀', project: '📁', attendance: '🕘', report: '📝', announcement: '📣', leave: '🌴', event: '📅' };

function NotificationBell() {
  const { unread, setUnread, notifVersion } = useRealtime();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const ref = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    api.get('/notifications', { params: { limit: 30 } }).then((r) => {
      setItems(r.data.items);
      setUnread(r.data.unread);
    });
  }, [open, notifVersion, setUnread]);

  useEffect(() => {
    const onClick = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const openItem = async (n) => {
    if (!n.read) {
      api.put(`/notifications/${n._id}/read`);
      setUnread((u) => Math.max(0, u - 1));
      setItems((list) => list.map((x) => (x._id === n._id ? { ...x, read: true } : x)));
    }
    setOpen(false);
    if (n.link) navigate(n.link);
  };
  const readAll = async () => {
    await api.put('/notifications/read-all');
    setUnread(0);
    setItems((list) => list?.map((x) => ({ ...x, read: true })));
  };

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} aria-label="Notifications" className="relative flex size-9 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100">
        <Bell className="size-[18px]" />
        {unread > 0 && <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white ring-2 ring-white">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[360px] max-w-[calc(100vw-2rem)] animate-slide-up overflow-hidden rounded-xl border border-line bg-white shadow-pop">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="font-semibold">Notifications</span>
            <button onClick={readAll} className="flex items-center gap-1 text-[12px] font-medium text-navy-700 hover:underline">
              <CheckCheck className="size-3.5" /> Mark all read
            </button>
          </div>
          <div className="max-h-[420px] overflow-y-auto scrollbar-thin">
            {!items ? (
              <div className="flex justify-center py-8"><Spinner /></div>
            ) : items.length === 0 ? (
              <p className="py-10 text-center text-[13px] text-muted">You're all caught up 🎉</p>
            ) : (
              items.map((n) => (
                <button key={n._id} onClick={() => openItem(n)} className={cx('flex w-full gap-3 border-b border-line/60 px-4 py-3 text-left hover:bg-gray-50', !n.read && 'bg-navy-50/50')}>
                  <span className="mt-0.5 text-[15px]">{NOTIF_ICON[n.type] || '🔔'}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[13px] font-medium text-ink">{n.title}</span>
                      {!n.read && <span className="size-1.5 shrink-0 rounded-full bg-[#257de0]" />}
                    </div>
                    {n.message && <p className="mt-0.5 line-clamp-2 text-[12.5px] text-muted">{n.message}</p>}
                    <p className="mt-1 text-[11px] text-gray-400">{ago(n.createdAt)}</p>
                  </div>
                </button>
              ))
            )}
          </div>
          <Link to="/notifications" onClick={() => setOpen(false)} className="block border-t border-line py-2.5 text-center text-[12.5px] font-medium text-navy-700 hover:bg-gray-50">
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const onClick = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-lg py-1 pr-1.5 pl-1 hover:bg-gray-100">
        <Avatar user={user} size={30} />
        <ChevronDown className="hidden size-3.5 text-gray-500 sm:block" />
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-56 animate-slide-up rounded-xl border border-line bg-white p-1.5 shadow-pop">
          <div className="px-3 py-2">
            <div className="truncate font-medium">{user?.name}</div>
            <div className="truncate text-[12px] text-muted">{user?.email}</div>
          </div>
          <div className="my-1 h-px bg-line" />
          <Link to="/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] hover:bg-gray-50">
            <Settings className="size-4 text-gray-500" /> Profile & settings
          </Link>
          <button onClick={logout} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-[13px] text-red-600 hover:bg-red-50">
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function LiveClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000 * 15);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="hidden items-center gap-2 text-[12.5px] text-muted md:flex">
      <span>{now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
      <span className="text-gray-300">·</span>
      <span className="font-medium text-ink tabular">{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
    </div>
  );
}

export default function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { connected } = useRealtime();
  const location = useLocation();
  useEffect(() => setMobileOpen(false), [location.pathname]);

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] lg:block">
        <Sidebar />
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-navy-950/50" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[264px] animate-slide-up">
            <Sidebar onNavigate={() => setMobileOpen(false)} />
            <button onClick={() => setMobileOpen(false)} className="absolute top-4 -right-11 flex size-9 items-center justify-center rounded-lg bg-white/10 text-white" aria-label="Close menu">
              <X className="size-5" />
            </button>
          </div>
        </div>
      )}
      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white/85 px-4 backdrop-blur-md sm:px-6">
          <button className="flex size-9 items-center justify-center rounded-lg hover:bg-gray-100 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <LiveClock />
          <div className="ml-auto flex items-center gap-1.5">
            <span title={connected ? 'Live updates on' : 'Reconnecting…'} className="mr-2 hidden items-center gap-1.5 text-[11.5px] text-muted sm:flex">
              <span className={cx('size-2 rounded-full', connected ? 'bg-emerald-500' : 'bg-gray-300')} />
              {connected ? 'Live' : 'Offline'}
            </span>
            <NotificationBell />
            <UserMenu />
          </div>
        </header>
        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
