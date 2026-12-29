import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { AlertTriangle, Inbox, Loader2, Search, X } from 'lucide-react';
import { STATUS_LABEL, STATUS_TONE, TONES } from '../lib/constants';
import { initials } from '../lib/format';
import { useCountUp } from '../lib/motion';
import { SoftIcon, SoftLoader } from './Dial';

export const cx = clsx;

/* --------------------------------- Button -------------------------------- */
const RAISED = 'shadow-[5px_5px_11px_var(--nm-dark),-5px_-5px_11px_var(--nm-light)]';
const BTN = {
  primary: `bg-[linear-gradient(145deg,#0673b5,#025e97)] text-white ${RAISED} hover:brightness-110`,
  secondary: `bg-surface text-ink ${RAISED} hover:text-brand-700 active:shadow-(--shadow-well)`,
  ghost: 'text-gray-600 hover:bg-gray-100 hover:text-ink',
  danger: `bg-[linear-gradient(145deg,#d92d20,#b42318)] text-white ${RAISED} hover:brightness-110`,
  success: `bg-[linear-gradient(145deg,#0b7a56,#066344)] text-white ${RAISED} hover:brightness-110`,
  soft: 'bg-brand-50 text-brand-700 hover:bg-brand-100',
  light: 'bg-[linear-gradient(145deg,#ffffff,#dfe9f2)] text-brand-700 shadow-[5px_5px_12px_rgb(3_50_82/.45),-4px_-4px_10px_rgb(80_178_235/.3)] hover:text-brand-800',
  glass: 'nm-raised-blue text-white hover:brightness-110',
};
const SIZES = { sm: 'h-9 px-3.5 text-[12.5px] gap-1.5', md: 'h-11 px-4.5 text-[13.5px] gap-2', lg: 'h-12 px-5 text-[14.5px] gap-2' };

export function Button({ variant = 'primary', size = 'md', icon: Icon, loading, className, children, ...props }) {
  return (
    <button
      className={cx('inline-flex items-center justify-center rounded-md font-bold transition-[background-color,box-shadow,color,filter] duration-200 disabled:cursor-not-allowed disabled:opacity-55 whitespace-nowrap', BTN[variant], SIZES[size], className)}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : Icon && <Icon className="size-4 shrink-0" />}
      {children}
    </button>
  );
}

export function IconButton({ icon: Icon, label, className, ...props }) {
  return (
    <button aria-label={label} title={label} className={cx('inline-flex size-9 items-center justify-center rounded-full max-sm:size-11 text-gray-500 transition-colors hover:bg-brand-50 hover:text-brand-700', className)} {...props}>
      <Icon className="size-4" />
    </button>
  );
}

/* ---------------------------------- Card --------------------------------- */
export function Card({ className, children, ...props }) {
  return (
    <div className={cx('card min-w-0', className)} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, icon: Icon, className }) {
  return (
    <div className={cx('flex items-start justify-between gap-3 px-5 pt-5 pb-4', className)}>
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon && <Icon className="mt-px size-[18px] shrink-0 text-brand-500" strokeWidth={2.2} />}
        <div className="min-w-0">
          <h3 className="text-[15px] leading-tight font-bold tracking-[-0.02em] text-ink">{title}</h3>
          {subtitle && <p className="mt-1 text-[12.5px] text-muted">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* --------------------------------- Badges -------------------------------- */
export function Badge({ tone = 'gray', children, className, dot }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-[5px] px-2 py-[3px] text-[11.5px] leading-none font-bold', TONES[tone], className)}>
      {dot && <span className="diamond size-1.5 bg-current" />}
      {children}
    </span>
  );
}

export function StatusBadge({ status, className }) {
  if (!status) return null;
  return (
    <Badge tone={STATUS_TONE[status] || 'gray'} dot className={className}>
      {STATUS_LABEL[status] || (/^[a-z]/.test(status) ? status[0].toUpperCase() + status.slice(1).replace(/-/g, ' ') : status)}
    </Badge>
  );
}

/* --------------------------------- Avatar -------------------------------- */
const AV_COLORS = ['bg-brand-600 text-white', 'bg-orange-200 text-orange-950', 'bg-emerald-200 text-emerald-950', 'bg-amber-200 text-amber-950', 'bg-pink-200 text-pink-950', 'bg-violet-200 text-violet-950', 'bg-brand-900 text-white', 'bg-brand-200 text-brand-950'];
const mix = (h) => (h ^ (h >>> 5) ^ (h >>> 11)) >>> 0;
const colorFor = (name = '') => AV_COLORS[mix([...name].reduce((a, c) => (a * 33 + c.charCodeAt(0)) >>> 0, 7)) % AV_COLORS.length];

export function Avatar({ user, size = 32, className, ring }) {
  const name = user?.name || '?';
  const style = { width: size, height: size, fontSize: Math.max(10, size * 0.38) };
  if (user?.avatar) return <img src={user.avatar} alt={name} style={style} className={cx('shrink-0 rounded-full object-cover', ring && 'ring-2 ring-white', className)} />;
  return (
    <span style={style} title={name} className={cx('inline-flex shrink-0 select-none items-center justify-center rounded-full font-display font-bold tracking-tight', colorFor(name), ring && 'ring-2 ring-white', className)}>
      {initials(name)}
    </span>
  );
}

export function AvatarStack({ users = [], max = 4, size = 26 }) {
  const shown = users.filter(Boolean).slice(0, max);
  const rest = users.length - shown.length;
  return (
    <div className="flex -space-x-2">
      {shown.map((u) => (
        <Avatar key={u._id || u.name} user={u} size={size} ring />
      ))}
      {rest > 0 && (
        <span style={{ width: size, height: size }} className="inline-flex items-center justify-center rounded-full bg-gray-200 text-[10.5px] font-bold text-gray-600 ring-2 ring-white">
          +{rest}
        </span>
      )}
    </div>
  );
}

export function UserCell({ user, sub }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Avatar user={user} size={30} />
      <div className="min-w-0">
        <div className="truncate font-bold text-ink">{user?.name || 'Unknown'}</div>
        <div className="truncate text-[12px] text-muted">{sub ?? user?.designation ?? ''}</div>
      </div>
    </div>
  );
}

/* --------------------------------- Forms --------------------------------- */
export function Field({ label, hint, error, required, children, className }) {
  return (
    <label className={cx('block', className)}>
      {label && (
        <span className="label">
          {label} {required && <span className="text-red-500">*</span>}
        </span>
      )}
      {children}
      {hint && !error && <span className="mt-1 block text-[11.5px] text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-[11.5px] text-red-600">{error}</span>}
    </label>
  );
}

export const Input = ({ className, ...p }) => <input className={cx('input', className)} {...p} />;
export const Textarea = ({ className, rows = 3, ...p }) => <textarea rows={rows} className={cx('input resize-y', className)} {...p} />;
export function Select({ className, options = [], placeholder, ...p }) {
  return (
    <select className={cx('input pr-8', className)} {...p}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => {
        const v = typeof o === 'object' ? o.value : o;
        const l = typeof o === 'object' ? o.label : o;
        return (
          <option key={v} value={v}>
            {l}
          </option>
        );
      })}
    </select>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className }) {
  return (
    <div className={cx('relative', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
      <input className="input pl-9" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  );
}

export function Segmented({ value, onChange, options, size = 'md' }) {
  return (
    <div className="well inline-flex p-1.5">
      {options.map((o) => {
        const v = typeof o === 'object' ? o.value : o;
        const l = typeof o === 'object' ? o.label : o;
        const Icon = o.icon;
        return (
          <button
            key={v}
            type="button"
            aria-pressed={value === v}
            onClick={() => onChange(v)}
            className={cx(
              'inline-flex items-center gap-1.5 rounded-[9px] font-bold transition-[box-shadow,color] duration-200',
              size === 'sm' ? 'h-7 px-2.5 text-[12px]' : 'h-[34px] px-3.5 text-[12.5px]',
              value === v ? 'bg-surface text-brand-700 shadow-[3px_3px_7px_var(--nm-dark),-2px_-2px_5px_var(--nm-light)]' : 'text-gray-600 hover:text-ink'
            )}
          >
            {Icon && <Icon className="size-3.5" />}
            {l}
          </button>
        );
      })}
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="well inline-flex max-w-full min-w-0 gap-1.5 overflow-x-auto p-1.5 [scrollbar-width:none]">
      {tabs.map((t) => {
        const on = value === t.value;
        return (
          <button
            key={t.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(t.value)}
            className={cx('relative flex min-h-10 items-center gap-2 rounded-[9px] px-4 text-[13.5px] font-bold whitespace-nowrap transition-[box-shadow,color] duration-200', on ? 'bg-surface text-brand-700 shadow-[3px_3px_7px_var(--nm-dark),-2px_-2px_5px_var(--nm-light)]' : 'text-muted hover:text-ink')}
          >
            {t.label}
            {t.count !== undefined && <span className={cx('rounded-[5px] px-1.5 py-0.5 text-[11px] leading-none tabular transition-colors', on ? 'bg-brand-600 text-white' : 'bg-gray-200 text-gray-600')}>{t.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/* --------------------------------- Modal --------------------------------- */
export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);
  if (!open) return null;
  const width = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }[size];
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 animate-fade-in bg-brand-950/45 backdrop-blur-md" onClick={onClose} />
      <div role="dialog" aria-modal="true" className={cx('relative flex max-h-[92vh] w-full animate-modal flex-col overflow-hidden rounded-t-xl bg-surface shadow-pop sm:rounded-xl', width)}>
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4">
          <div>
            <h2 className="text-[20px] leading-tight font-bold tracking-[-0.03em] text-ink">{title}</h2>
            {subtitle && <p className="mt-1 text-[13px] text-muted">{subtitle}</p>}
          </div>
          <IconButton icon={X} label="Close" onClick={onClose} className="-mr-2" />
        </div>
        <div className="flex-1 overflow-y-auto px-6 pt-1 pb-6 scrollbar-thin">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function Drawer({ open, onClose, title, children, footer, width = 'max-w-2xl' }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 animate-fade-in bg-brand-950/40 backdrop-blur-sm" onClick={onClose} />
      <div className={cx('absolute inset-y-0 right-0 flex w-full animate-slide-in flex-col bg-surface shadow-pop', width)}>
        <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4">
          <div className="min-w-0 flex-1 font-display text-[17px] font-bold tracking-[-0.02em] text-ink">{title}</div>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </div>
        <div className="flex-1 overflow-y-auto scrollbar-thin">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

/* ----------------------------- Confirm dialog ---------------------------- */
const ConfirmCtx = createContext(null);
export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null);
  const confirm = useCallback((opts) => new Promise((resolve) => setState({ ...opts, resolve })), []);
  const close = (v) => {
    state?.resolve(v);
    setState(null);
  };
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      <Modal
        open={!!state}
        onClose={() => close(false)}
        title={state?.title || 'Are you sure?'}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button variant={state?.danger === false ? 'primary' : 'danger'} onClick={() => close(true)}>
              {state?.confirmText || 'Confirm'}
            </Button>
          </>
        }
      >
        <div className="flex gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-red-50 text-red-600">
            <AlertTriangle className="size-4.5" />
          </span>
          <p className="pt-1.5 text-[13.5px] text-gray-700">{state?.message}</p>
        </div>
      </Modal>
    </ConfirmCtx.Provider>
  );
}
export const useConfirm = () => useContext(ConfirmCtx);

/* ------------------------------ States etc. ------------------------------ */
export function Spinner({ className }) {
  return <Loader2 className={cx('size-5 animate-spin text-brand-500', className)} />;
}

export function PageLoader() {
  return (
    <div className="flex h-72 flex-col items-center justify-center gap-4" role="status">
      <SoftLoader />
      <span className="text-[13px] font-semibold text-muted">Loading</span>
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title = 'Nothing here yet', message, action, compact }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 text-center', compact ? 'py-8' : 'py-16')}>
      <SoftIcon icon={Icon} size={compact ? 72 : 104} />
      <p className={cx('mt-5 font-display font-bold tracking-[-0.02em] text-ink', compact ? 'text-[14px]' : 'text-[17px]')}>{title}</p>
      {message && <p className="mt-1.5 max-w-sm text-[13px] text-muted">{message}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="flex flex-col items-center py-12 text-center">
      <AlertTriangle className="mb-2 size-6 text-red-500" />
      <p className="text-[13.5px] text-gray-700">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-3" onClick={() => onRetry()}>
          Try again
        </Button>
      )}
    </div>
  );
}

/** Data table that becomes one card per row on phones, using the header text as labels. */
export function Table({ className, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const heads = [...ref.current.querySelectorAll('thead th')].map((h) => h.textContent.trim());
    ref.current.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => {
      if (i && td.dataset.label !== heads[i]) td.dataset.label = heads[i] || '';
    }));
  });
  return <table ref={ref} className={cx('table table-stack', className)}>{children}</table>;
}

export function PageHeader({ title, subtitle, actions, children }) {
  return (
    <div className="mb-7 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <h1 className="display text-[28px] leading-[1.08] text-ink sm:text-[34px]">{title}</h1>
        {subtitle && <p className="mt-2 max-w-[62ch] text-[14.5px] text-muted">{subtitle}</p>}
        {children}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const STAT_ICON = {
  navy: 'text-brand-600', green: 'text-emerald-600', red: 'text-red-600', amber: 'text-amber-600', blue: 'text-brand-500',
  violet: 'text-violet-600', slate: 'text-slate-500', orange: 'text-orange-600',
};

/** Raised tiles of figures. Pass StatCard children; `className` sets the columns. */
export function StatGrid({ className, children }) {
  return <div className={cx('grid gap-4 sm:gap-5', className)}>{children}</div>;
}

export function StatCard({ label, value, icon: Icon, tone = 'navy', hint, onClick }) {
  const Comp = onClick ? 'button' : 'div';
  const shown = useCountUp(value);
  const alarm = tone === 'red' && typeof value === 'number' && value > 0;
  return (
    <Comp onClick={onClick} className={cx('group relative flex min-w-0 flex-col justify-between card gap-3 p-4 text-left', onClick && 'transition-shadow duration-300 hover:shadow-lift active:shadow-(--shadow-well)')}>
      <span className="flex items-start justify-between gap-2">
        <span className="text-[12.5px] leading-snug font-bold text-muted">{label}</span>
        {Icon && <span className={cx('nm-raised flex size-9 shrink-0 items-center justify-center rounded-full', STAT_ICON[tone])}><Icon className="size-[17px]" strokeWidth={2.2} /></span>}
      </span>
      <span className="block">
        <span className={cx('figure block leading-none', String(value ?? '').length > 6 ? 'text-[22px]' : 'text-[30px]', alarm ? 'text-red-600' : 'text-ink')}>{shown ?? '—'}</span>
        <span className="mt-1.5 block min-h-[16px] truncate text-[12px] text-muted">{hint}</span>
      </span>
    </Comp>
  );
}

export function Progress({ value = 0, className, tone = 'navy', showLabel }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const color = {
    navy: 'bg-brand-500', blue: 'bg-brand-500', green: 'bg-emerald-600', amber: 'bg-amber-500', red: 'bg-red-500',
  }[tone];
  return (
    <div className={cx('flex items-center gap-2.5', className)}>
      <div className={cx('nm-inset h-2.5 flex-1 overflow-hidden rounded-full p-[2px]')} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
        <div className={cx('h-full rounded-full transition-[width] duration-700 ease-out-expo', color)} style={{ width: `${v}%` }} />
      </div>
      {showLabel && <span className="w-9 text-right text-[12px] font-bold text-ink tabular">{v}%</span>}
    </div>
  );
}

export function KeyValue({ label, children }) {
  return (
    <div>
      <dt className="text-[12px] font-semibold text-muted">{label}</dt>
      <dd className="mt-1 text-[13.5px] font-bold text-ink">{children || children === 0 ? children : '—'}</dd>
    </div>
  );
}
