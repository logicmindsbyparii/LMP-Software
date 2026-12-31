import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import cx from 'clsx';
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { dateKey, fmtDate, fmtHHMM, pad } from '../lib/format';

/**
 * The app's own dropdown, calendar and clock. They stand in for the browser's versions:
 * same `value`, and `onChange` gets `{ target: { value } }` with the same text formats.
 */

/** Panel attached to a field. It sits outside the page flow, so windows and tables never cut it off. */
function Popover({ anchor, onClose, children, minWidth, className, ...props }) {
  const box = useRef(null);
  const [pos, setPos] = useState(null);
  const close = useRef(onClose);
  close.current = onClose;

  const place = useCallback(() => {
    if (!anchor.current || !box.current) return;
    const a = anchor.current.getBoundingClientRect();
    if (a.bottom < 0 || a.top > innerHeight) return close.current();
    const width = Math.min(Math.max(a.width, minWidth || 0), innerWidth - 16);
    const need = box.current.scrollHeight + 2;
    const below = innerHeight - a.bottom - 14;
    const above = a.top - 14;
    const up = need > below && above > below;
    const height = Math.min(need, up ? above : below);
    setPos({
      width,
      left: Math.max(8, Math.min(a.left, innerWidth - width - 8)),
      maxHeight: Math.max(140, up ? above : below),
      top: up ? a.top - 6 - height : a.bottom + 6,
    });
  }, [anchor, minWidth]);

  useLayoutEffect(place, [place, children]);

  useEffect(() => {
    const outside = (e) => { if (!box.current?.contains(e.target) && !anchor.current?.contains(e.target)) close.current(); };
    const onScroll = (e) => { if (!box.current?.contains(e.target)) place(); };
    // Before the window behind it hears the key, so Escape closes only this panel.
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      close.current();
      anchor.current?.focus();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', place);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [anchor, place]);

  return createPortal(
    <div
      ref={box}
      style={pos ? { ...pos } : { opacity: 0, left: 0, top: 0, width: minWidth }}
      onClick={(e) => e.stopPropagation()}
      className={cx('fixed z-[70] animate-slide-up overflow-y-auto rounded-md border border-line bg-[#f1f6fa] shadow-[0_18px_44px_-12px_rgb(6_35_56/.38)] scrollbar-thin', className)}
      {...props}
    >
      {children}
    </div>,
    document.body
  );
}

/** Lets the browser say "Please fill out this field" (or `problem`), which it only does for real form fields. */
function Required({ value, anchor, required = true, problem = '' }) {
  const field = useRef(null);
  useEffect(() => field.current.setCustomValidity(problem), [problem]);
  return <input ref={field} required={required} value={value || ''} onChange={() => {}} onFocus={() => anchor.current?.focus()} tabIndex={-1} aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px w-full opacity-0" />;
}

const emit = (onChange, value) => onChange?.({ target: { value } });

/* -------------------------------- Dropdown -------------------------------- */
export function Select({ className, options = [], placeholder, value, onChange, required, disabled, ...props }) {
  const button = useRef(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const typed = useRef({ text: '', at: 0 });

  const items = options.map((o) => (typeof o === 'object' ? { value: String(o.value), label: String(o.label) } : { value: String(o), label: String(o) }));
  if (placeholder !== undefined && !required) items.unshift({ value: '', label: placeholder, empty: true });
  const current = String(value ?? '');
  const index = items.findIndex((o) => o.value === current);
  const chosen = items[index];

  const show = (i = Math.max(0, index)) => {
    if (disabled) return;
    setActive(i);
    setOpen(true);
  };
  const choose = (item) => {
    setOpen(false);
    button.current?.focus();
    if (item && item.value !== current) emit(onChange, item.value);
  };

  useEffect(() => {
    if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active, listId]);

  const onKeyDown = (e) => {
    const last = items.length - 1;
    if (e.key === 'Tab') return setOpen(false);
    const go = { ArrowDown: Math.min(last, active + 1), ArrowUp: Math.max(0, active - 1), Home: 0, End: last }[e.key];
    if (go !== undefined) {
      e.preventDefault();
      return open ? setActive(go) : show();
    }
    if (e.key === 'Enter' || (e.key === ' ' && !typed.current.text)) {
      e.preventDefault();
      return open ? choose(items[active]) : show();
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // Typing jumps to the option that starts with those letters.
      e.preventDefault();
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 800 ? typed.current.text : '') + e.key.toLowerCase(), at: now };
      setTimeout(() => { if (Date.now() - typed.current.at >= 800) typed.current.text = ''; }, 820);
      const hit = items.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (hit >= 0) show(hit);
    }
  };

  return (
    <span className={cx('picker', className)}>
      <button
        {...props}
        ref={button}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        data-value={current}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        className="input picker-raised"
      >
        <span className={cx('min-w-0 flex-1 truncate', !chosen && 'text-gray-500')}>{chosen?.label || current || placeholder || 'Select'}</span>
        <ChevronDown aria-hidden="true" className={cx('size-4 shrink-0 text-gray-500 transition-transform', open && 'rotate-180')} />
      </button>
      {required && <Required value={current} anchor={button} />}
      {open && (
        <Popover anchor={button} onClose={() => setOpen(false)} minWidth={Math.min(330, Math.max(150, 66 + 7.7 * Math.max(0, ...items.map((o) => o.label.length))))} id={listId} role="listbox" className="p-1.5" onMouseDown={(e) => e.preventDefault()}>
          {items.map((o, i) => (
            <div
              key={o.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === index}
              data-value={o.value}
              onMouseMove={() => active !== i && setActive(i)}
              onClick={() => choose(o)}
              className={cx('flex min-h-10 cursor-pointer items-center gap-2 rounded-[9px] px-3 py-2 text-[13.5px] leading-snug max-sm:min-h-12 max-sm:text-[15px]', i === index ? 'font-bold text-brand-700' : o.empty ? 'text-gray-600' : 'text-ink', i === active && 'bg-brand-100')}
            >
              <span className="min-w-0 flex-1 break-words">{o.label}</span>
              {i === index && <Check aria-hidden="true" className="size-4 shrink-0" />}
            </div>
          ))}
          {!items.length && <p className="px-3 py-3 text-[13px] text-muted">Nothing to choose</p>}
        </Popover>
      )}
    </span>
  );
}

/* ----------------------------- Date and time ------------------------------ */
const MONTHS = Array.from({ length: 12 }, (_, i) => fmtDate(`2026-${pad(i + 1)}-01`, 'MMM'));
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const shift = (key, days) => { const d = new Date(`${key}T12:00:00`); d.setDate(d.getDate() + days); return dateKey(d); };
const shiftMonth = (key, n) => {
  const [y, m, day] = key.split('-').map(Number);
  const last = new Date(y, m + n, 0).getDate();
  return dateKey(new Date(y, m - 1 + n, Math.min(day, last), 12));
};
const NAV = 'inline-flex size-9 shrink-0 items-center justify-center rounded-[9px] text-gray-600 hover:bg-brand-100 hover:text-brand-700 disabled:opacity-30 disabled:hover:bg-transparent';
const FOOT = 'min-h-9 rounded-[9px] px-3 text-[13px] font-bold text-brand-700 hover:bg-brand-100';

function MonthGrid({ year, setYear, chosen, onPick, min, max }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" className={NAV} aria-label="Previous year" disabled={!!min && `${year - 1}-12` < min} onClick={() => setYear(year - 1)}><ChevronLeft className="size-4" /></button>
        <span className="font-display text-[14.5px] font-bold">{year}</span>
        <button type="button" className={NAV} aria-label="Next year" disabled={!!max && `${year + 1}-01` > max} onClick={() => setYear(year + 1)}><ChevronRight className="size-4" /></button>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {MONTHS.map((m, i) => {
          const key = `${year}-${pad(i + 1)}`;
          return <button key={m} type="button" data-month={key} disabled={(!!min && key < min) || (!!max && key > max)} aria-pressed={key === chosen} onClick={() => onPick(key)} className={cx('min-h-11 rounded-[9px] text-[13.5px] font-semibold disabled:opacity-30', key === chosen ? 'bg-brand-600 text-white' : 'text-ink enabled:hover:bg-brand-100')}>{m}</button>;
        })}
      </div>
    </div>
  );
}

function DayGrid({ value, onPick, min, max }) {
  const today = dateKey();
  const within = (k) => (!min || k >= min) && (!max || k <= max);
  const [cursor, setCursor] = useState(() => value || (within(today) ? today : max && today > max ? max : min));
  const [months, setMonths] = useState(false);
  const grid = useRef(null);
  const move = useRef(true); // put the keyboard focus on the day when the calendar opens and after arrow keys

  useEffect(() => {
    if (!move.current || months) return;
    move.current = false;
    grid.current?.querySelector(`[data-day="${cursor}"]`)?.focus({ preventScroll: true });
  }, [cursor, months]);

  const month = cursor.slice(0, 7);
  const first = `${month}-01`;
  const start = shift(first, -new Date(`${first}T12:00:00`).getDay());
  const weeks = Math.ceil((new Date(`${first}T12:00:00`).getDay() + new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()) / 7);

  const onKeyDown = (e) => {
    const next = { ArrowLeft: () => shift(cursor, -1), ArrowRight: () => shift(cursor, 1), ArrowUp: () => shift(cursor, -7), ArrowDown: () => shift(cursor, 7), PageUp: () => shiftMonth(cursor, -1), PageDown: () => shiftMonth(cursor, 1) }[e.key]?.();
    if (!next) return;
    e.preventDefault();
    move.current = true;
    setCursor(next);
  };

  if (months) return <MonthGrid year={Number(month.slice(0, 4))} setYear={(y) => setCursor(`${y}-${month.slice(5)}-01`)} chosen={month} min={min?.slice(0, 7)} max={max?.slice(0, 7)} onPick={(m) => { setCursor(`${m}-01`); setMonths(false); }} />;

  return (
    <div>
      <div className="mb-1.5 flex items-center gap-1">
        <button type="button" onClick={() => setMonths(true)} className="mr-auto inline-flex min-h-9 items-center gap-1.5 rounded-[9px] px-2.5 font-display text-[14.5px] font-bold tracking-[-0.02em] hover:bg-brand-100">
          <span aria-live="polite">{fmtDate(first, 'MMMM yyyy')}</span> <ChevronDown aria-hidden="true" className="size-4 text-gray-500" />
        </button>
        <button type="button" className={NAV} aria-label="Previous month" disabled={!!min && shift(first, -1) < min} onClick={() => setCursor(shiftMonth(first, -1))}><ChevronLeft className="size-4.5" /></button>
        <button type="button" className={NAV} aria-label="Next month" disabled={!!max && shiftMonth(first, 1) > max} onClick={() => setCursor(shiftMonth(first, 1))}><ChevronRight className="size-4.5" /></button>
      </div>
      <div className="grid grid-cols-7 text-center text-[11.5px] font-bold text-muted">{DAYS.map((d) => <span key={d} className="py-1.5">{d}</span>)}</div>
      <div ref={grid} className="grid grid-cols-7 gap-y-0.5" onKeyDown={onKeyDown}>
        {Array.from({ length: weeks * 7 }, (_, i) => shift(start, i)).map((k) => {
          const on = k === value;
          return (
            <button
              key={k}
              type="button"
              data-day={k}
              tabIndex={k === cursor ? 0 : -1}
              disabled={!within(k)}
              aria-label={fmtDate(k, 'EEEE, d MMMM yyyy')}
              aria-pressed={on}
              onClick={() => { setCursor(k); onPick(k); }}
              className={cx(
                'mx-auto flex size-9 items-center justify-center rounded-[10px] text-[13px] font-semibold tabular disabled:opacity-30 max-sm:size-10 max-sm:text-[15px]',
                on ? 'bg-brand-600 text-white' : cx('enabled:hover:bg-brand-100', k.slice(0, 7) === month ? 'text-ink' : 'text-gray-400', k === today && 'text-brand-700 ring-[1.5px] ring-brand-500 ring-inset')
              )}
            >
              {Number(k.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Column({ label, items, chosen, onPick }) {
  const box = useRef(null);
  useLayoutEffect(() => {
    const el = box.current?.querySelector('[aria-pressed="true"]');
    if (el) box.current.scrollTop = el.offsetTop - box.current.clientHeight / 2 + el.clientHeight / 2;
    // Only when it opens: later the list stays where the person scrolled it.
  }, []);
  return (
    <div className="min-w-0 flex-1">
      <p className="pb-1 text-center text-[11.5px] font-bold text-muted">{label}</p>
      <div ref={box} role="group" aria-label={label} className="relative h-44 overflow-y-auto overscroll-contain rounded-[10px] bg-surface p-1 scrollbar-thin">
        {items.map((i) => (
          <button key={i.value} type="button" aria-pressed={i.value === chosen} data-pick={`${label}-${i.value}`} onClick={() => onPick(i.value)} className={cx('flex min-h-9 w-full items-center justify-center rounded-[8px] text-[13.5px] font-semibold tabular max-sm:min-h-11 max-sm:text-[15px]', i.value === chosen ? 'bg-brand-600 text-white' : 'text-ink hover:bg-brand-100')}>{i.label}</button>
        ))}
      </div>
    </div>
  );
}

const HOURS = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: String(i + 1) }));
const MINUTES = Array.from({ length: 60 }, (_, i) => ({ value: i, label: pad(i) }));
const HALVES = [{ value: 'AM', label: 'AM' }, { value: 'PM', label: 'PM' }];

function TimeColumns({ value, onChange }) {
  const h24 = value ? Number(value.slice(0, 2)) : null;
  const hour = h24 === null ? null : ((h24 + 11) % 12) + 1;
  const minute = value ? Number(value.slice(3, 5)) : null;
  const half = h24 === null ? null : h24 >= 12 ? 'PM' : 'AM';
  const set = (h, m, p) => {
    const hh = h ?? 11;
    const part = p ?? (hh >= 9 && hh <= 11 ? 'AM' : 'PM'); // office hours are the likely meaning
    onChange(`${pad((hh % 12) + (part === 'PM' ? 12 : 0))}:${pad(m ?? 0)}`);
  };
  return (
    <div className="flex gap-1.5">
      <Column label="Hour" items={HOURS} chosen={hour} onPick={(h) => set(h, minute, half)} />
      <Column label="Minute" items={MINUTES} chosen={minute} onPick={(m) => set(hour, m, half)} />
      <Column label="AM/PM" items={HALVES} chosen={half} onPick={(p) => set(hour, minute, p)} />
    </div>
  );
}

const SHOW = {
  date: (v) => fmtDate(v.slice(0, 10), 'd MMM yyyy'),
  month: (v) => fmtDate(`${v}-01`, 'MMMM yyyy'),
  time: (v) => fmtHHMM(v),
  'datetime-local': (v) => `${fmtDate(v.slice(0, 10), 'd MMM yyyy')}${v.length > 10 ? `, ${fmtHHMM(v.slice(11, 16))}` : ''}`,
};
const EMPTY = { date: 'Select date', month: 'Select month', time: 'Select time', 'datetime-local': 'Select date and time' };
export const PICKER_TYPES = Object.keys(SHOW);

export function DateTimeInput({ type, className, value, onChange, min, max, required, disabled, placeholder, ...props }) {
  const button = useRef(null);
  const [open, setOpen] = useState(false);
  const v = value || '';
  const day = v.slice(0, 10);
  const time = type === 'time' ? v : v.slice(11, 16);
  const [year, setYear] = useState(0);
  const Icon = type === 'time' ? Clock : CalendarDays;

  const done = () => {
    setOpen(false);
    button.current?.focus();
  };
  const set = (next, close) => {
    emit(onChange, next);
    if (close) done();
  };
  const openPicker = () => {
    setYear(Number((v || dateKey()).slice(0, 4)));
    setOpen((o) => !o);
  };
  const today = type === 'month' ? dateKey().slice(0, 7) : dateKey();
  const canToday = type !== 'time' && (!min || today >= min.slice(0, today.length)) && (!max || today <= max.slice(0, today.length));
  // For example a deadline that was fine until the start date was moved.
  const problem = v && min && v < min.slice(0, v.length) ? `Choose ${SHOW[type](min)} or later` : v && max && v > max.slice(0, v.length) ? `Choose ${SHOW[type](max)} or earlier` : '';
  const full = (d) => (type === 'datetime-local' ? `${d}T${time || '10:00'}` : d);

  return (
    <span className={cx('picker', className)}>
      <button {...props} ref={button} type="button" aria-haspopup="dialog" aria-expanded={open} data-picker={type} data-value={v} disabled={disabled} onClick={openPicker} className="input picker-field">
        <span className={cx('min-w-0 flex-1 truncate', !v && 'font-normal text-gray-500')}>{v ? SHOW[type](v) : placeholder || EMPTY[type]}</span>
        <Icon aria-hidden="true" className="size-4 shrink-0 text-gray-500" />
      </button>
      {(required || problem) && <Required value={v} anchor={button} required={!!required} problem={problem} />}
      {open && (
        <Popover anchor={button} onClose={() => setOpen(false)} minWidth={type === 'time' ? 250 : 300} aria-label={EMPTY[type]} className="p-3">
          {type === 'month' && <MonthGrid year={year} setYear={setYear} chosen={v} min={min} max={max} onPick={(m) => set(m, true)} />}
          {(type === 'date' || type === 'datetime-local') && <DayGrid value={day} min={min?.slice(0, 10)} max={max?.slice(0, 10)} onPick={(d) => set(full(d), type === 'date')} />}
          {type === 'datetime-local' && <div className="mt-3 border-t border-line pt-3"><TimeColumns value={time} onChange={(t) => set(`${day || dateKey()}T${t}`)} /></div>}
          {type === 'time' && <TimeColumns value={time} onChange={(t) => set(t)} />}
          <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
            {!required && v ? <button type="button" className={FOOT} onClick={() => set('', true)}>Clear</button> : <span />}
            <span className="flex gap-1">
              {canToday && <button type="button" className={FOOT} onClick={() => set(full(today), type !== 'datetime-local')}>{type === 'month' ? 'This month' : 'Today'}</button>}
              {(type === 'time' || type === 'datetime-local') && <button type="button" className={FOOT} onClick={done}>Done</button>}
            </span>
          </div>
        </Popover>
      )}
    </span>
  );
}
