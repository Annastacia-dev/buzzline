'use client';
// Full screen for the host's big screen: one button in the top bar, and the F key. The whole page goes full screen
// (not just the stage), so dialogs such as "End this game?" still show on top. Browsers without the Fullscreen API
// (Safari on iPhone) get no button.
import { useEffect, useState, useSyncExternalStore } from 'react';

type Doc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> };
type El = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };

const isFull = () => !!(document.fullscreenElement ?? (document as Doc).webkitFullscreenElement);

export function toggleFullscreen() {
  const d = document as Doc, el = document.documentElement as El;
  if (isFull()) (d.exitFullscreen ?? d.webkitExitFullscreen)?.call(d)?.catch?.(() => {});
  else (el.requestFullscreen ?? el.webkitRequestFullscreen)?.call(el)?.catch?.(() => {});
}

function useFullscreen() {
  return useSyncExternalStore(
    l => {
      document.addEventListener('fullscreenchange', l);
      document.addEventListener('webkitfullscreenchange', l);
      return () => { document.removeEventListener('fullscreenchange', l); document.removeEventListener('webkitfullscreenchange', l); };
    },
    isFull,
    () => false,
  );
}

/** F toggles full screen, unless someone is typing in a field. */
export function useFullscreenKey() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'f' && e.key !== 'F') return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target;
      if (t instanceof Element && t.closest('input, textarea, select, [contenteditable=true]')) return;
      e.preventDefault();
      toggleFullscreen();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export function FullscreenToggle({ className = 'pill' }: { className?: string }) {
  const full = useFullscreen();
  // Only offered where the browser can do it (checked after mounting, so the server render matches).
  const [can, setCan] = useState(false);
  useEffect(() => {
    const el = document.documentElement as El;
    setCan(!!(document.fullscreenEnabled || el.webkitRequestFullscreen));
  }, []);
  if (!can) return null;
  return (
    <button type="button" className={`${className} sound-toggle fullscreen-toggle`} onClick={toggleFullscreen} aria-pressed={full}
      aria-label={full ? 'Exit full screen' : 'Full screen'} title={full ? 'Exit full screen (F)' : 'Full screen (F)'}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {full
          ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
          : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
      </svg>
    </button>
  );
}
