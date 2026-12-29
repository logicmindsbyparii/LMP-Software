import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { AlertTriangle, Inbox, Loader2, Search, X } from 'lucide-react';
import { STATUS_LABEL, STATUS_TONE, TONES } from '../lib/constants';
import { initials } from '../lib/format';

export const cx = clsx;

/* --------------------------------- Button -------------------------------- */
const BTN = {
  primary: 'bg-navy-900 text-white hover:bg-navy-800 shadow-sm disabled:bg-navy-400',
  secondary: 'bg-white text-ink border border-line hover:bg-gray-50 hover:border-gray-300 shadow-sm',
  ghost: 'text-gray-600 hover:bg-gray-100 hover:text-ink',
  danger: 'bg-red-600 text-white hover:bg-red-700 shadow-sm',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm',
  soft: 'bg-navy-50 text-navy-800 hover:bg-navy-100',
};
const SIZES = { sm: 'h-8 px-3 text-[12.5px] gap-1.5', md: 'h-9 px-3.5 text-[13.5px] gap-2', lg: 'h-11 px-5 text-[14.5px] gap-2' };

export function Button({ variant = 'primary', size = 'md', icon: Icon, loading, className, children, ...props }) {
  return (
    <button
      className={cx('inline-flex items-center justify-center rounded-lg font-medium transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap', BTN[variant], SIZES[size], className)}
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
    <button aria-label={label} title={label} className={cx('inline-flex size-8 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-ink', className)} {...props}>
      <Icon className="size-4" />
    </button>
  );
}

/* ---------------------------------- Card --------------------------------- */
export function Card({ className, children, ...props }) {
  return (
    <div className={cx('card', className)} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, icon: Icon, className }) {
  return (
    <div className={cx('flex items-start justify-between gap-3 px-5 pt-4 pb-3', className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        {Icon && (
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-navy-50 text-navy-700">
            <Icon className="size-4" />
          </span>
        )}
        <div className="min-w-0">
          <h3 className="truncate text-[14.5px] font-semibold text-ink">{title}</h3>
          {subtitle && <p className="mt-0.5 truncate text-[12.5px] text-muted">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* --------------------------------- Badges -------------------------------- */
export function Badge({ tone = 'gray', children, className, dot }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-medium ring-1 ring-inset', TONES[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current opacity-80" />}
      {children}
    </span>
  );
}

export function StatusBadge({ status, className }) {
  if (!status) return null;
  return (
    <Badge tone={STATUS_TONE[status] || 'gray'} dot className={className}>
      {STATUS_LABEL[status] || status}
    </Badge>
  );
}

/* --------------------------------- Avatar -------------------------------- */
const AV_COLORS = ['bg-blue-100 text-blue-800', 'bg-orange-100 text-orange-800', 'bg-emerald-100 text-emerald-800', 'bg-amber-100 text-amber-900', 'bg-pink-100 text-pink-800', 'bg-violet-100 text-violet-800', 'bg-teal-100 text-teal-800', 'bg-red-100 text-red-800'];
const colorFor = (name = '') => AV_COLORS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AV_COLORS.length];

export function Avatar({ user, size = 32, className, ring }) {
  const name = user?.name || '?';
  const style = { width: size, height: size, fontSize: Math.max(10, size * 0.38) };
  if (user?.avatar) return <img src={user.avatar} alt={name} style={style} className={cx('shrink-0 rounded-full object-cover', ring && 'ring-2 ring-white', className)} />;
  return (
    <span style={style} title={name} className={cx('inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold', colorFor(name), ring && 'ring-2 ring-white', className)}>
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
        <span style={{ width: size, height: size }} className="inline-flex items-center justify-center rounded-full bg-gray-100 text-[10.5px] font-semibold text-gray-600 ring-2 ring-white">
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
        <div className="truncate font-medium text-ink">{user?.name || 'Unknown'}</div>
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
    <div className="inline-flex rounded-lg border border-line bg-gray-50 p-0.5">
      {options.map((o) => {
        const v = typeof o === 'object' ? o.value : o;
        const l = typeof o === 'object' ? o.label : o;
        const Icon = o.icon;
        return (
          <button
            key={v}
            type="button"
            onClick={() => onChange(v)}
            className={cx(
              'inline-flex items-center gap-1.5 rounded-md font-medium transition-all',
              size === 'sm' ? 'px-2.5 py-1 text-[12px]' : 'px-3 py-1.5 text-[12.5px]',
              value === v ? 'bg-white text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink'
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
    <div className="flex gap-1 overflow-x-auto border-b border-line scrollbar-thin">
      {tabs.map((t) => (
        <button
          key={t.value}
          onClick={() => onChange(t.value)}
          className={cx('-mb-px flex items-center gap-2 border-b-2 px-3 py-2.5 text-[13px] font-medium whitespace-nowrap transition-colors', value === t.value ? 'border-navy-800 text-navy-900' : 'border-transparent text-muted hover:text-ink')}
        >
          {t.label}
          {t.count !== undefined && <span className={cx('rounded-full px-1.5 py-px text-[11px]', value === t.value ? 'bg-navy-900 text-white' : 'bg-gray-100 text-gray-600')}>{t.count}</span>}
        </button>
      ))}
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
      <div className="absolute inset-0 animate-fade-in bg-navy-950/40 backdrop-blur-[2px]" onClick={onClose} />
      <div role="dialog" aria-modal="true" className={cx('relative flex max-h-[92vh] w-full animate-slide-up flex-col rounded-t-2xl bg-white shadow-pop sm:rounded-2xl', width)}>
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div>
            <h2 className="text-[16px] font-semibold text-ink">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[12.5px] text-muted">{subtitle}</p>}
          </div>
          <IconButton icon={X} label="Close" onClick={onClose} className="-mr-2" />
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 scrollbar-thin">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line bg-gray-50/60 px-6 py-3.5 rounded-b-2xl">{footer}</div>}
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
      <div className="absolute inset-0 animate-fade-in bg-navy-950/30" onClick={onClose} />
      <div className={cx('absolute inset-y-0 right-0 flex w-full animate-slide-in flex-col bg-white shadow-pop', width)}>
        <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4">
          <div className="min-w-0 flex-1 text-[16px] font-semibold text-ink">{title}</div>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </div>
        <div className="flex-1 overflow-y-auto scrollbar-thin">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-6 py-3.5">{footer}</div>}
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
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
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
  return <Loader2 className={cx('size-5 animate-spin text-navy-500', className)} />;
}

export function PageLoader() {
  return (
    <div className="flex h-64 items-center justify-center">
      <Spinner className="size-6" />
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title = 'Nothing here yet', message, action, compact }) {
  return (
    <div className={cx('flex flex-col items-center justify-center text-center', compact ? 'py-8' : 'py-14')}>
      <span className="mb-3 flex size-11 items-center justify-center rounded-xl bg-navy-50 text-navy-500">
        <Icon className="size-5" />
      </span>
      <p className="font-medium text-ink">{title}</p>
      {message && <p className="mt-1 max-w-sm text-[13px] text-muted">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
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

export function PageHeader({ title, subtitle, actions, children }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-[22px] font-semibold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-[13.5px] text-muted">{subtitle}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const STAT_ACCENT = {
  navy: 'bg-navy-50 text-navy-700',
  green: 'bg-emerald-50 text-emerald-700',
  red: 'bg-red-50 text-red-600',
  amber: 'bg-amber-50 text-amber-700',
  blue: 'bg-blue-50 text-blue-700',
  violet: 'bg-violet-50 text-violet-700',
  slate: 'bg-slate-100 text-slate-700',
  orange: 'bg-orange-50 text-orange-700',
};
export function StatCard({ label, value, icon: Icon, tone = 'navy', hint, onClick }) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp onClick={onClick} className={cx('card flex items-start gap-3.5 p-4 text-left', onClick && 'transition-all hover:-translate-y-px hover:border-navy-200 hover:shadow-pop')}>
      {Icon && (
        <span className={cx('flex size-10 shrink-0 items-center justify-center rounded-lg', STAT_ACCENT[tone])}>
          <Icon className="size-5" />
        </span>
      )}
      <div className="min-w-0">
        <p className="truncate text-[12.5px] font-medium text-muted">{label}</p>
        <p className="mt-0.5 text-[24px] leading-tight font-semibold tracking-tight text-ink">{value ?? '—'}</p>
        {hint && <p className="mt-0.5 truncate text-[11.5px] text-muted">{hint}</p>}
      </div>
    </Comp>
  );
}

export function Progress({ value = 0, className, tone = 'navy', showLabel }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const color = { navy: 'bg-navy-700', green: 'bg-emerald-500', blue: 'bg-[#257de0]', amber: 'bg-amber-500', red: 'bg-red-500' }[tone];
  return (
    <div className={cx('flex items-center gap-2', className)}>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
        <div className={cx('h-full rounded-full transition-all duration-500', color)} style={{ width: `${v}%` }} />
      </div>
      {showLabel && <span className="w-9 text-right text-[12px] font-medium text-gray-600 tabular">{v}%</span>}
    </div>
  );
}

export function KeyValue({ label, children }) {
  return (
    <div>
      <dt className="text-[11.5px] font-medium tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-1 text-[13.5px] text-ink">{children || '—'}</dd>
    </div>
  );
}
