'use client';
// Calm mode: turns off animation, falling effects and confetti on this device. On by default when the
// system asks for reduced motion; the toggle overrides that either way and is remembered.
import { useEffect, useSyncExternalStore } from 'react';

const KEY = 'bz.calm';
const listeners = new Set<() => void>();

function read(): boolean {
  if (typeof window === 'undefined') return false;
  const v = localStorage.getItem(KEY);
  return v ? v === '1' : matchMedia('(prefers-reduced-motion: reduce)').matches;
}

let calm = read();

function apply() {
  if (typeof document !== 'undefined') document.documentElement.toggleAttribute('data-calm', calm);
}

export function setCalm(c: boolean) {
  calm = c;
  localStorage.setItem(KEY, c ? '1' : '0');
  apply();
  listeners.forEach(l => l());
}

/** True when motion should be kept to a minimum. Safe to call outside React (e.g. in an effect). */
export const reducedMotion = () => calm;

export function useCalm() {
  const c = useSyncExternalStore(
    l => { listeners.add(l); return () => listeners.delete(l); },
    () => calm,
    () => false,
  );
  useEffect(apply, [c]);
  return c;
}

export function CalmToggle({ className = 'pill' }: { className?: string }) {
  const c = useCalm();
  return (
    <button type="button" className={`${className} sound-toggle calm-toggle`} onClick={() => setCalm(!c)} aria-pressed={c}
      aria-label={c ? 'Turn animations back on' : 'Reduce motion'} title={c ? 'Calm mode: animations off' : 'Reduce motion'}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {c
          ? <><path d="M3 12h18" /><path d="M3 7h18" opacity=".45" /><path d="M3 17h18" opacity=".45" /></>
          : <><path d="M3 12c3-4 6 4 9 0s6 4 9 0" /><path d="M3 7c3-4 6 4 9 0s6 4 9 0" opacity=".45" /><path d="M3 17c3-4 6 4 9 0s6 4 9 0" opacity=".45" /></>}
      </svg>
    </button>
  );
}
