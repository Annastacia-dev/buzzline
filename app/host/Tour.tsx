'use client';
// A short, skippable tour of the studio, shown the first time someone opens it (and again from "Take the tour").
// Each step spotlights part of the page and explains it in a small card. Steps whose part isn't on screen (no quiz
// open yet, say) are left out. Escape or "Skip tour" ends it at any point.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/** Set once the tour has been finished or skipped, so it doesn't come back on its own. */
export const TOUR_KEY = 'bz.tour';

interface Step { title: string; body: string; target?: string }

const STEPS: Step[] = [
  { title: 'Welcome to your studio', body: 'This is where you make quizzes and start games. Here’s a quick look around: it takes about 30 seconds, and you can skip it any time.' },
  { target: '[data-tour=create]', title: 'Start a quiz', body: 'Begin from scratch, have AI write one from a topic, or import a spreadsheet or a PowerPoint deck.' },
  { target: '.qlist-head, .qlist', title: 'Your quizzes', body: 'Everything you make is listed here. Click one to open it. Folders keep them tidy: drag a quiz into one.' },
  { target: '.editor .tabs', title: 'Preview or edit', body: 'Preview shows each question the way it looks on the big screen. Edit quiz is where you change questions, answers and time limits.' },
  { target: '.qrail', title: 'Your questions', body: 'Click a question to jump to it, or drag it to change the order.' },
  { target: '.style-pick', title: 'Make it yours', body: 'Pick a theme for the big screen and every phone, and add decorations or falling snow, leaves or confetti.' },
  { target: '.team-switch', title: 'Solo or teams', body: 'Everyone plays for themselves, or players are split into teams as they join.' },
  { target: '.bar-actions, .more-menu', title: 'Share it', body: 'Share sends someone a copy to host themselves (on a phone, it’s in the ⋯ menu). A challenge link lets people play on their own, any time, with a shared leaderboard.' },
  { target: '[data-tour=host]', title: 'Host the game', body: 'When you’re ready, press Host this quiz. You’ll get a PIN and a QR code, and players join on their phones: no app or account needed.' },
  { target: '[data-tour=save]', title: 'Keep your quizzes safe', body: 'Quizzes are saved in this browser. Back up to a file, or sync to use them on your other devices.' },
];

type Box = { top: number; left: number; width: number; height: number };
const PAD = 8;

/** The visible parts of the page a step points at, as one box around all of them. */
function targetsOf(step: Step): HTMLElement[] {
  if (!step.target) return [];
  return [...document.querySelectorAll<HTMLElement>(step.target)].filter(el => el.getClientRects().length > 0 && el.offsetWidth > 0);
}
function boxOf(els: HTMLElement[]): Box | null {
  if (!els.length) return null;
  const rs = els.map(el => el.getBoundingClientRect());
  const top = Math.min(...rs.map(r => r.top)), left = Math.min(...rs.map(r => r.left));
  const bottom = Math.max(...rs.map(r => r.bottom)), right = Math.max(...rs.map(r => r.right));
  return { top: top - PAD, left: left - PAD, width: right - left + PAD * 2, height: bottom - top + PAD * 2 };
}

export function Tour({ onClose }: { onClose: () => void }) {
  // Only the steps whose part of the page is there right now.
  const [steps] = useState(() => STEPS.filter(s => !s.target || targetsOf(s).length));
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number; docked: boolean } | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const step = steps[i];
  const last = i === steps.length - 1;

  const finish = useCallback(() => {
    try { localStorage.setItem(TOUR_KEY, 'done'); } catch {}
    onClose();
  }, [onClose]);

  // Bring the step's part of the page into view, then measure it (again on scroll and resize).
  useLayoutEffect(() => {
    const els = targetsOf(step);
    if (els[0]) {
      const narrow = window.innerWidth <= 560;
      els[0].scrollIntoView({ block: narrow ? 'start' : 'center', inline: 'nearest' });
      if (narrow) window.scrollBy(0, -72);
    }
    const measure = () => setBox(boxOf(targetsOf(step)));
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [step]);

  // Place the card next to the spotlight: below it if it fits, else above, else beside; docked at the bottom on phones.
  useLayoutEffect(() => {
    const c = card.current;
    if (!c) return;
    const vw = window.innerWidth, vh = window.innerHeight, w = c.offsetWidth, h = c.offsetHeight, gap = 14;
    if (!box) { setPos({ top: (vh - h) / 2, left: (vw - w) / 2, docked: false }); return; }
    if (vw <= 560) { setPos({ top: vh - h - 12, left: 12, docked: true }); return; }
    const clampX = (x: number) => Math.max(12, Math.min(vw - w - 12, x));
    const clampY = (y: number) => Math.max(12, Math.min(vh - h - 12, y));
    const centerX = clampX(box.left + box.width / 2 - w / 2);
    if (box.top + box.height + gap + h <= vh - 12) setPos({ top: box.top + box.height + gap, left: centerX, docked: false });
    else if (box.top - gap - h >= 12) setPos({ top: box.top - gap - h, left: centerX, docked: false });
    else if (box.left + box.width + gap + w <= vw - 12) setPos({ top: clampY(box.top), left: box.left + box.width + gap, docked: false });
    else if (box.left - gap - w >= 12) setPos({ top: clampY(box.top), left: box.left - gap - w, docked: false });
    else setPos({ top: vh - h - 12, left: clampX(vw / 2 - w / 2), docked: false });
  }, [box, i]);

  // Escape skips the tour wherever focus is.
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); finish(); } };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [finish]);

  // Focus the main button once the card is placed (a hidden card can't take focus).
  const placed = pos !== null;
  useEffect(() => { if (placed) next.current?.focus({ preventScroll: true }); }, [i, placed]);

  function onKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowRight' && !last) { e.preventDefault(); setI(i + 1); return; }
    if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); setI(i - 1); return; }
    // Keep Tab inside the card while the tour is open.
    if (e.key === 'Tab') {
      const items = [...(card.current?.querySelectorAll<HTMLElement>('button') ?? [])];
      const at = items.indexOf(document.activeElement as HTMLElement);
      const to = e.shiftKey ? (at <= 0 ? items.length - 1 : at - 1) : (at === items.length - 1 ? 0 : at + 1);
      e.preventDefault(); items[to]?.focus();
    }
  }

  if (!step) return null;
  return (
    <div className="tour" onKeyDown={onKey}>
      {/* Catches clicks on the page underneath, so the tour isn't left behind by accident. */}
      <div className={`tour-shade ${box ? '' : 'dim'}`} aria-hidden />
      {box && <div className="tour-spot" style={box} aria-hidden />}
      <div ref={card} className={`tour-card ${pos?.docked ? 'docked' : ''}`} role="dialog" aria-modal="true"
        aria-labelledby="tour-title" aria-describedby="tour-body"
        style={pos ? { top: pos.top, left: pos.left } : { visibility: 'hidden' }}>
        <span className="tour-count">{i === 0 ? 'Quick tour' : `${i} of ${steps.length - 1}`}</span>
        <h2 id="tour-title">{step.title}</h2>
        <p id="tour-body">{step.body}</p>
        <div className="tour-actions">
          {!last && <button type="button" className="linkbtn" onClick={finish}>Skip tour</button>}
          <span className="spacer" />
          {i > 0 && <button type="button" className="btn ghost small" onClick={() => setI(i - 1)}>Back</button>}
          <button ref={next} type="button" className="btn small" onClick={() => (last ? finish() : setI(i + 1))}>
            {i === 0 ? 'Show me around' : last ? 'Let’s go' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
