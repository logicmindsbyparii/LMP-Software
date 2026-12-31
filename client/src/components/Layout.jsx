import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell, BarChart3, CalendarDays, CheckCheck, ChevronDown, ClipboardList, Clock, Code2, FileText, FolderKanban, History, LayoutDashboard,
  FileCheck2, FolderOpen, LogOut, Megaphone, Menu, Network, PanelLeftClose, PanelLeftOpen, Plane, Search, Settings, Sparkles, TriangleAlert, Users, X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { api } from '../api/client';
import { Avatar, cx, EmptyState, Spinner } from './ui';
import { Logo, LogoMark, LogoTile } from './Brand';
import { PushBanner } from './PushSettings';
import CommandPalette from './CommandPalette';
import { ago, readable } from '../lib/format';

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

function Sidebar({ onNavigate, collapsed }) {
  const auth = useAuth();
  const items = navFor(auth);
  const role = auth.user?.role === 'admin' ? 'Super Admin' : auth.user?.role === 'manager' ? 'Team Leader' : auth.user?.designation || 'Employee';
  return (
    <div className="deck flex h-full flex-col overflow-hidden lg:rounded-xl">
      <Link to="/" onClick={onNavigate} className={cx('flex shrink-0 items-center focus-visible:outline-white', 'justify-center', collapsed ? 'h-[88px]' : 'h-[124px]')}>
        <span className={cx('flex items-center justify-center rounded-lg bg-brand-500 shadow-[6px_6px_14px_rgb(3_45_74/.5),-5px_-5px_12px_rgb(80_178_235/.35)]', collapsed ? 'size-12' : 'px-6 py-3')}>{collapsed ? <LogoMark className="w-8" /> : <Logo className="w-[140px]" />}</span>
      </Link>
      <nav className={cx('flex-1 overflow-y-auto pb-4 [scrollbar-color:rgb(255_255_255/.3)_transparent] [scrollbar-width:thin]', collapsed ? 'px-3' : 'px-4')}>
        {items.map((it, i) =>
          it.section ? (
            collapsed ? (
              i > 0 && <div key={i} className="mx-2 my-3 h-px bg-white/20" />
            ) : (
              <div key={i} className={cx('px-3 pb-1.5 text-[12px] font-bold text-brand-100', i > 0 && 'pt-4')}>{it.section}</div>
            )
          ) : (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.end}
              title={collapsed ? it.label : undefined}
              aria-label={collapsed ? it.label : undefined}
              onClick={onNavigate}
              className={({ isActive }) =>
                cx(
                  'group relative mb-px flex h-[38px] items-center gap-3 rounded-md text-[13.5px] font-bold transition-colors duration-200 focus-visible:outline-white',
                  collapsed ? 'justify-center' : 'px-3',
                  isActive ? 'nm-inset-blue text-white' : 'text-white hover:bg-white/10'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <it.icon className={cx('size-[18px] shrink-0 transition-transform duration-300 ease-out-expo', isActive ? 'text-white' : 'text-brand-100 group-hover:scale-110')} strokeWidth={2.2} />
                  {!collapsed && it.label}
                  {!collapsed && isActive && <span className="diamond ml-auto size-[7px] bg-white" />}
                </>
              )}
            </NavLink>
          )
        )}
      </nav>
      <div className="p-3">
        <NavLink to="/settings" aria-label={collapsed ? 'Profile and settings' : undefined} onClick={onNavigate} className={cx('flex items-center gap-3 nm-raised-blue rounded-md p-2.5 transition-[filter] hover:brightness-110 focus-visible:outline-white', collapsed && 'justify-center')}>
          <Avatar user={auth.user} size={34} />
          {!collapsed && (
            <>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-bold">{auth.user?.name}</div>
                <div className="truncate text-[12px] text-brand-100">{role}</div>
              </div>
              <Settings className="size-4 text-brand-100" />
            </>
          )}
        </NavLink>
      </div>
    </div>
  );
}

const NOTIF_ICON = {
  'task-assigned': ClipboardList, 'task-due': Clock, 'task-overdue': TriangleAlert, 'task-completed': FileCheck2, 'task-review': ClipboardList, project: FolderOpen,
  attendance: Clock, report: FileText, announcement: Megaphone, leave: Plane, event: CalendarDays,
};
export function NotifIcon({ type, read }) {
  const Icon = NOTIF_ICON[type] || Bell;
  return (
    <span className={cx('flex size-9 shrink-0 items-center justify-center rounded-md', type === 'task-overdue' ? 'bg-red-50 text-red-600' : read ? 'bg-gray-100 text-gray-500' : 'bg-brand-600 text-white')}>
      <Icon className="size-[17px]" strokeWidth={2.2} />
    </span>
  );
}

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
      <button onClick={() => setOpen((o) => !o)} aria-label="Notifications" aria-expanded={open} className="nm-raised relative flex size-11 items-center justify-center rounded-full text-gray-700 transition-colors hover:text-brand-700">
        <Bell className="size-[19px]" strokeWidth={2.1} />
        {unread > 0 && <span className="absolute top-0.5 right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] bg-red-600 px-1 text-[10.5px] font-bold text-white ring-2 ring-surface">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-3 w-[390px] max-w-[calc(100vw-2rem)] origin-top-right animate-slide-up overflow-hidden rounded-xl bg-surface shadow-pop ring-1 ring-line max-sm:-right-12">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <span className="font-display text-[16px] font-bold tracking-[-0.02em]">Notifications</span>
            <button onClick={readAll} className="link flex items-center gap-1">
              <CheckCheck className="size-3.5" /> Mark all read
            </button>
          </div>
          <div className="max-h-[420px] overflow-y-auto scrollbar-thin">
            {!items ? (
              <div className="flex justify-center py-8"><Spinner /></div>
            ) : items.length === 0 ? (
              <EmptyState compact icon={Bell} title="You're all caught up" />
            ) : (
              items.map((n) => (
                <button key={n._id} onClick={() => openItem(n)} className={cx('flex w-full gap-3 border-b border-line/60 px-5 py-3.5 text-left transition-colors hover:bg-brand-50', !n.read && 'bg-brand-50/60')}>
                  <NotifIcon type={n.type} read={n.read} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[13.5px] font-bold text-ink">{n.title}</span>
                      {!n.read && <span className="diamond size-1.5 bg-brand-500" />}
                    </div>
                    {n.message && <p className="mt-0.5 line-clamp-2 text-[12.5px] text-muted">{readable(n.message)}</p>}
                    <p className="mt-1 text-[12px] text-muted">{ago(n.createdAt)}</p>
                  </div>
                </button>
              ))
            )}
          </div>
          <Link to="/notifications" onClick={() => setOpen(false)} className="block py-3.5 text-center text-[13px] font-bold text-brand-600 hover:bg-brand-50">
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
      <button onClick={() => setOpen((o) => !o)} aria-label="Account menu" aria-expanded={open} className="flex items-center gap-2 rounded-md p-1 pr-1.5 transition-colors hover:bg-brand-50">
        <Avatar user={user} size={34} />
        <ChevronDown className="hidden size-3.5 text-gray-500 sm:block" />
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-3 w-64 origin-top-right animate-slide-up rounded-xl bg-surface p-2 shadow-pop ring-1 ring-line">
          <div className="px-3 py-2">
            <div className="truncate font-display text-[15px] font-bold tracking-[-0.02em]">{user?.name}</div>
            <div className="truncate text-[12px] text-muted">{user?.email}</div>
          </div>
          <div className="my-1 h-px bg-line" />
          <Link to="/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-md px-3 py-2.5 text-[13.5px] font-semibold hover:bg-brand-50">
            <Settings className="size-4 text-gray-500" /> Profile & settings
          </Link>
          <button onClick={logout} className="flex w-full items-center gap-2 rounded-md px-3 py-2.5 text-[13.5px] font-semibold text-red-600 hover:bg-red-50">
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

/** Thumb-reach navigation for phones and tablets. */
function MobileDock({ items, onMore }) {
  const main = ['/', '/attendance', '/tasks', '/daily-reports'].map((to) => items.find((i) => i.to === to));
  const cell = 'flex h-14 flex-col items-center justify-center gap-1 rounded-md text-[11.5px] font-bold transition-colors';
  return (
    <nav aria-label="Main" className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 mx-auto grid max-w-lg grid-cols-5 gap-1 rounded-lg bg-surface p-1.5 shadow-[0_12px_30px_-6px_rgb(6_35_56/.35),inset_1px_1px_1px_#fff] lg:hidden">
      {main.map((it) => (
        <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => cx(cell, isActive ? 'nm-inset text-brand-700' : 'text-gray-600')}>
          <it.icon className="size-5" strokeWidth={2.2} />
          {it.to === '/' ? 'Home' : it.to === '/daily-reports' ? 'Reports' : it.label}
        </NavLink>
      ))}
      <button onClick={onMore} className={cx(cell, 'text-gray-600')}><Menu className="size-5" strokeWidth={2.2} />More</button>
    </nav>
  );
}

function LiveClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000 * 15);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="hidden items-baseline gap-2.5 whitespace-nowrap xl:flex">
      <span className="figure text-[17px] text-ink">{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
      <span className="text-[13px] font-semibold text-muted">{now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
    </div>
  );
}

const RAIL_KEY = 'lm_sidebar';
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

export default function Layout() {
  const auth = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(RAIL_KEY) === 'rail');
  const [search, setSearch] = useState(false);
  const { connected } = useRealtime();
  const location = useLocation();
  const pages = useMemo(() => [...navFor(auth).filter((i) => i.to), { to: '/notifications', label: 'Notifications', icon: Bell }, { to: '/settings', label: 'Profile and settings', icon: Settings }], [auth]);

  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearch((s) => !s);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  const toggleRail = () => setCollapsed((c) => {
    localStorage.setItem(RAIL_KEY, c ? 'full' : 'rail');
    return !c;
  });

  return (
    <div className="app-canvas min-h-screen">
      <aside className={cx('fixed top-4 bottom-4 left-4 z-30 hidden transition-[width] duration-400 ease-out-expo lg:block', collapsed ? 'w-[80px]' : 'w-[248px]')}>
        <Sidebar collapsed={collapsed} />
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-brand-950/55 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[272px] animate-slide-left">
            <Sidebar onNavigate={() => setMobileOpen(false)} />
            <button onClick={() => setMobileOpen(false)} className="absolute top-4 -right-12 flex size-10 items-center justify-center rounded-md bg-white/20 text-white" aria-label="Close menu">
              <X className="size-5" />
            </button>
          </div>
        </div>
      )}
      <div className={cx('transition-[padding] duration-400 ease-out-expo', collapsed ? 'lg:pl-[96px]' : 'lg:pl-[264px]')}>
        <header className="topbar sticky top-0 z-20 flex h-[76px] items-center gap-3 px-4 max-sm:h-[68px] sm:px-6 lg:px-8">
          <button className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <span className="flex items-center gap-2"><LogoTile size={40} /><Menu className="size-5" /></span>
          </button>
          <button onClick={toggleRail} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className="nm-raised hidden size-11 items-center justify-center rounded-full text-gray-600 transition-colors hover:text-brand-700 lg:flex">
            {collapsed ? <PanelLeftOpen className="size-[19px]" /> : <PanelLeftClose className="size-[19px]" />}
          </button>
          <button onClick={() => setSearch(true)} aria-label="Search" className="flex items-center gap-2.5 nm-inset justify-center rounded-full px-4 text-[13.5px] font-semibold text-muted transition-colors hover:text-brand-700 max-md:size-11 max-md:px-0 md:h-11 md:justify-start md:w-[320px]">
            <Search className="size-[17px]" />
            <span className="hidden md:inline">Search</span>
            <kbd className="ml-auto hidden rounded-[5px] bg-gray-100 px-1.5 py-0.5 font-sans text-[11.5px] font-bold text-gray-600 md:inline">{isMac ? '⌘ K' : 'Ctrl K'}</kbd>
          </button>
          <div className="ml-auto flex items-center gap-2.5">
            <LiveClock />
            <span title={connected ? 'Live updates on' : 'Reconnecting…'} className="mx-3 hidden items-center gap-2 text-[12.5px] font-bold text-gray-700 sm:flex">
              <span className={cx('size-2 rounded-full', connected ? 'pulse-live bg-emerald-500' : 'bg-gray-400')} />
              {connected ? 'Live' : 'Offline'}
            </span>
            <NotificationBell />
            <UserMenu />
          </div>
        </header>
        <PushBanner />
        <main key={location.pathname} className="mx-auto max-w-[1560px] animate-page px-4 pt-4 pb-32 sm:px-6 lg:px-8 lg:pt-6 lg:pb-10">
          <Outlet />
        </main>
      </div>
      <MobileDock items={pages} onMore={() => setMobileOpen(true)} />
      <CommandPalette open={search} onClose={() => setSearch(false)} pages={pages} />
    </div>
  );
}
