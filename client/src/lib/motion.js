import { useEffect, useRef, useState } from 'react';

export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Pointer handlers that give a `.tilt` element a few degrees of real depth. */
export const tiltHandlers = {
  onPointerMove(e) {
    if (e.pointerType !== 'mouse' || reducedMotion()) return;
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--ry', `${(x - 0.5) * 7}deg`);
    el.style.setProperty('--rx', `${(0.5 - y) * 7}deg`);
    el.style.setProperty('--mx', `${x * 100}%`);
    el.style.setProperty('--my', `${y * 100}%`);
  },
  onPointerLeave(e) {
    e.currentTarget.style.setProperty('--rx', '0deg');
    e.currentTarget.style.setProperty('--ry', '0deg');
  },
};

/** Counts from the previous value to the next one when a live figure changes. */
export function useCountUp(value, ms = 700) {
  const [shown, setShown] = useState(value);
  const from = useRef(0);
  useEffect(() => {
    if (typeof value !== 'number' || reducedMotion() || document.hidden) {
      setShown(value);
      from.current = value;
      return;
    }
    const start = performance.now();
    const a = typeof from.current === 'number' ? from.current : 0;
    let raf;
    const step = (t) => {
      const p = Math.min(1, (t - start) / ms);
      setShown(p === 1 ? value : Math.round(a + (value - a) * (1 - (1 - p) ** 4)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    // If frames are throttled, still land on the real number.
    const done = setTimeout(() => setShown(value), ms + 150);
    from.current = value;
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(done);
    };
  }, [value, ms]);
  return shown;
}
