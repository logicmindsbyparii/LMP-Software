import { cx } from './ui';

const INK = { brand: '#037dc6', green: '#0f8a62', amber: '#d98a00', red: '#d92d20', light: '#ffffff', sun: '#ffd166' };

/** Soft raised dial with a progress ring. `onDark` is for the blue panels. */
export function Dial({ value = 0, size = 96, tone = 'brand', onDark, label, children, className }) {
  const v = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  const w = Math.max(4, size * 0.085);
  const r = (size - w) / 2 - size * 0.055;
  const len = 2 * Math.PI * r;
  return (
    <span className={cx('relative inline-flex shrink-0 items-center justify-center rounded-full', onDark ? 'nm-raised-blue' : 'nm-raised', className)} style={{ width: size, height: size }} role="img" aria-label={label || `${v}%`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={onDark ? 'rgba(4,54,87,.45)' : '#cfdbe6'} strokeWidth={w} />
        {v > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={INK[tone]} strokeWidth={w} strokeLinecap="round" strokeDasharray={`${(len * v) / 100} ${len}`} style={{ transition: 'stroke-dasharray .8s cubic-bezier(.16,1,.3,1)' }} />}
      </svg>
      <span className="relative flex flex-col items-center text-center leading-none">{children ?? <span className="figure" style={{ fontSize: size * 0.24 }}>{v}%</span>}</span>
    </span>
  );
}

export function SoftLoader() {
  return (
    <span className="nm-raised relative flex size-16 items-center justify-center rounded-full" aria-hidden>
      <span className="size-9 animate-spin rounded-full border-4 border-[#cfdbe6] border-t-brand-500" />
    </span>
  );
}

export function SoftIcon({ icon: Icon, size = 84 }) {
  return (
    <span className="nm-raised flex items-center justify-center rounded-full" style={{ width: size, height: size }}>
      <span className="nm-inset flex items-center justify-center rounded-full text-brand-600" style={{ width: size * 0.68, height: size * 0.68 }}><Icon style={{ width: size * 0.3, height: size * 0.3 }} strokeWidth={2} /></span>
    </span>
  );
}
