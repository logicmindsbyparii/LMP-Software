import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { CornerDownLeft, FolderKanban, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useDirectory, useProjectList } from '../hooks/useLookups';
import { Avatar, cx } from './ui';

/** Jump to any page, project or person the signed-in role can open. */
export default function CommandPalette({ open, onClose, pages }) {
  return open ? createPortal(<Palette onClose={onClose} pages={pages} />, document.body) : null;
}

function Palette({ onClose, pages }) {
  const { isStaff } = useAuth();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const { data: users } = useDirectory();
  const { data: projects } = useProjectList();
  const list = useRef(null);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    const hit = (...v) => !s || v.some((x) => x?.toLowerCase().includes(s));
    return [
      ...pages.filter((p) => hit(p.label)).map((p) => ({ id: p.to, group: 'Pages', label: p.label, to: p.to, icon: p.icon })),
      ...(s ? projects.filter((p) => hit(p.name, p.client)).slice(0, 6).map((p) => ({ id: p._id, group: 'Projects', label: p.name, sub: p.client, to: `/projects/${p._id}`, icon: FolderKanban })) : []),
      ...(s && isStaff ? users.filter((u) => u.role !== 'admin' && hit(u.name, u.designation)).slice(0, 6).map((u) => ({ id: u._id, group: 'People', label: u.name, sub: u.designation, to: `/employees/${u._id}`, user: u })) : []),
    ];
  }, [q, pages, projects, users, isStaff]);

  useEffect(() => setAt(0), [q]);
  useEffect(() => { list.current?.querySelector('[data-at="true"]')?.scrollIntoView({ block: 'nearest' }); }, [at]);

  const go = (r) => {
    if (!r) return;
    navigate(r.to);
    onClose();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') { e.preventDefault(); setAt((i) => Math.min(results.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); go(results[at]); }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center p-4 pt-[12vh]" onKeyDown={onKey}>
      <div className="absolute inset-0 animate-fade-in bg-brand-950/45 backdrop-blur-md" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Search" className="relative w-full max-w-xl animate-modal overflow-hidden rounded-xl bg-surface shadow-pop">
        <div className="flex items-center gap-3 border-b border-line px-5">
          <Search className="size-5 shrink-0 text-brand-500" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={isStaff ? 'Find a page, project or person' : 'Find a page or project'} aria-label="Search" className="h-16 w-full bg-transparent text-[17px] font-semibold outline-none placeholder:font-medium placeholder:text-gray-400" />
        </div>
        <div ref={list} className="max-h-[46vh] overflow-y-auto p-2 scrollbar-thin">
          {results.length === 0 && <p className="py-10 text-center text-[13.5px] text-muted">Nothing matches "{q}".</p>}
          {results.map((r, i) => (
            <div key={r.id}>
              {(i === 0 || results[i - 1].group !== r.group) && <p className="px-3 pt-3 pb-1.5 text-[12px] font-bold text-muted">{r.group}</p>}
              <button data-at={i === at} onMouseMove={() => setAt(i)} onClick={() => go(r)} className={cx('flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-[14px] font-semibold', i === at ? 'bg-brand-600 text-white' : 'text-ink')}>
                {r.user ? <Avatar user={r.user} size={24} /> : <r.icon className={cx('size-[18px]', i === at ? 'text-white' : 'text-brand-500')} />}
                <span className="truncate">{r.label}</span>
                {r.sub && <span className={cx('truncate text-[12.5px] font-medium', i === at ? 'text-brand-100' : 'text-muted')}>{r.sub}</span>}
                {i === at && <CornerDownLeft className="ml-auto size-4 shrink-0" />}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
