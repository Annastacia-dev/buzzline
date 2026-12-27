'use client';
// Draw & Guess drawings, live. The drawer's phone (DrawPad) sends its strokes straight to the big screen (LiveSketch)
// over a Realtime broadcast channel; nothing goes through the server or the database. Only the big screen listens,
// so a round costs one message per batch of points, however many players there are.
//
// A stroke is { id, c, w, p }: a colour and width index, and points flattened as x,y,x,y… in a 1000 × 750 space,
// so every screen draws the same picture at its own size. Messages (all carry q, the round):
//   seg   { s: [{ id, c, w, from, p }] }  new points for strokes; `from` is how many points the screen should already have
//   undo  { id }                          the drawer took back their last stroke
//   clear {}                              the drawer cleared the canvas
//   need  {}                              the big screen (re)joined or missed something: send everything
//   sync  { strokes }                     everything, in answer to `need`
//   guess { name, avatar, text | got }    sent by the server (lib/draw.ts): a wrong guess for the feed, or someone got it
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { browserDb } from './supabase-browser';

export const W = 1000, H = 750;
export const COLORS = ['#1b1b1b', '#e5432d', '#f39a1e', '#f5d33f', '#3aa35b', '#2d6fe0', '#8b4fd6', '#8a5a36', '#ff8fb8', '#ffffff'];
export const COLOR_NAMES = ['Black', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Brown', 'Pink', 'Eraser'];
/** The three brush sizes, and a fourth that only the eraser reaches: it rubs out one size up from the brush. */
export const WIDTHS = [5, 12, 28, 60];
const ERASER = COLORS.length - 1;

export type Stroke = { id: number; c: number; w: number; p: number[] };
type Seg = { id: number; c: number; w: number; from: number; p: number[] };

const channelName = (pin: string) => `buzzline:draw:${pin}`;

/** Draws strokes onto a canvas, scaled to its size: dots for single taps, smoothed curves for the rest. */
function paint(cv: HTMLCanvasElement, strokes: Stroke[]) {
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  const k = cv.width / W;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of strokes) {
    const p = s.p, n = p.length / 2;
    if (!n) continue;
    ctx.strokeStyle = ctx.fillStyle = COLORS[s.c] ?? COLORS[0];
    ctx.lineWidth = WIDTHS[s.w] ?? WIDTHS[1];
    if (n === 1) { ctx.beginPath(); ctx.arc(p[0], p[1], ctx.lineWidth / 2, 0, Math.PI * 2); ctx.fill(); continue; }
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    for (let i = 1; i < n - 1; i++) {
      const x = p[i * 2], y = p[i * 2 + 1];
      ctx.quadraticCurveTo(x, y, (x + p[i * 2 + 2]) / 2, (y + p[i * 2 + 3]) / 2);
    }
    ctx.lineTo(p[n * 2 - 2], p[n * 2 - 1]);
    ctx.stroke();
  }
}

/** Keeps a canvas's pixel size matched to its box (and the screen's pixel ratio), repainting on resize. */
function useCanvas(draw: (cv: HTMLCanvasElement) => void) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const fit = () => {
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(r.width * dpr));
      if (cv.width !== w) { cv.width = w; cv.height = Math.round((w * H) / W); }
      drawRef.current(cv);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(cv);
    return () => ro.disconnect();
  }, []);
  return ref;
}

/** Joins the drawing channel for this game (none when `pin` is null: a drawing that isn't shown live); `on` gets every message. Returns a sender that works once joined. */
function useDrawChannel(pin: string | null, on: (event: string, payload: Record<string, unknown>) => void, onJoin?: () => void) {
  const onRef = useRef(on), joinRef = useRef(onJoin);
  onRef.current = on; joinRef.current = onJoin;
  const ch = useRef<RealtimeChannel | null>(null);
  const ready = useRef(false);
  useEffect(() => {
    if (!pin) return;
    const sb = browserDb();
    const c = sb.channel(channelName(pin), { config: { broadcast: { self: false } } });
    for (const e of ['seg', 'undo', 'clear', 'need', 'sync', 'guess'])
      c.on('broadcast', { event: e }, ({ payload }) => onRef.current(e, payload as Record<string, unknown>));
    c.subscribe(status => {
      ready.current = status === 'SUBSCRIBED';
      if (ready.current) joinRef.current?.();
    });
    ch.current = c;
    return () => { ready.current = false; sb.removeChannel(c); ch.current = null; };
  }, [pin]);
  return useCallback((event: string, payload: object) => {
    if (ready.current) void ch.current?.send({ type: 'broadcast', event, payload });
  }, []);
}

/* ---------- the big screen ---------- */

// Kept across remounts (the question screen hands over to the reveal), per game and round, and in sessionStorage
// across a reload of the big screen (by the reveal, the drawer's phone has stopped answering `need`).
const seen = new Map<string, Stroke[]>();
const viewKey = (key: string) => `bz.sketch.view.${key}`;
function restore(key: string): Stroke[] {
  try { return JSON.parse(sessionStorage.getItem(viewKey(key)) ?? '[]') as Stroke[]; } catch { return []; }
}

/** The live drawing on the big screen for round `q`. */
export type Guess = { name: string; avatar: number; text?: string; got?: boolean };

export function LiveSketch({ pin, q, className, onGuess }: { pin: string; q: number; className?: string; onGuess?: (g: Guess) => void }) {
  const key = `${pin}:${q}`;
  const strokes = useRef<Stroke[]>(seen.get(key) ?? []);
  const dirty = useRef(true);
  const [, bump] = useState(0);
  useEffect(() => {
    for (const k of seen.keys()) if (k !== key) { seen.delete(k); try { sessionStorage.removeItem(viewKey(k)); } catch { /* ignore */ } }
    strokes.current = seen.get(key) ?? restore(key);
    seen.set(key, strokes.current);
    dirty.current = true; bump(n => n + 1);
  }, [key]);

  const cv = useCanvas(c => paint(c, strokes.current));
  const send = useDrawChannel(pin, (e, m) => {
    if (m.q !== q) return;
    if (e === 'guess') { onGuess?.(m as unknown as Guess); return; }
    const list = strokes.current;
    if (e === 'seg') {
      let gap = false;
      for (const s of m.s as Seg[]) {
        let st = list.find(x => x.id === s.id);
        if (!st) { if (s.from !== 0) gap = true; st = { id: s.id, c: s.c, w: s.w, p: [] }; list.push(st); }
        if (st.p.length / 2 !== s.from) gap = true;
        else st.p.push(...s.p);
      }
      if (gap) send('need', { q });
    } else if (e === 'undo') {
      const i = list.findIndex(x => x.id === m.id);
      if (i >= 0) list.splice(i, 1);
    } else if (e === 'clear') {
      list.length = 0;
    } else if (e === 'sync') {
      list.length = 0;
      list.push(...(m.strokes as Stroke[]));
    } else return;
    dirty.current = true;
  }, () => send('need', { q }));

  // Paint at most once a frame, however fast points arrive.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (dirty.current && cv.current) { dirty.current = false; paint(cv.current, strokes.current); changed = true; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // Saved for a reload at most once a second.
    let changed = false;
    const store = () => {
      if (!changed) return;
      changed = false;
      try { sessionStorage.setItem(viewKey(key), JSON.stringify(strokes.current)); } catch { /* full: not needed */ }
    };
    const save = setInterval(store, 1000);
    return () => { cancelAnimationFrame(raf); clearInterval(save); store(); };
  }, [cv, key]);
  // Ask for the whole drawing when a new round starts.
  useEffect(() => { send('need', { q }); }, [q, send]);

  return <canvas ref={cv} className={`sketch ${className ?? ''}`} aria-label="The drawing" role="img" />;
}

/* ---------- a saved drawing ---------- */

/** How long a saved drawing takes to play back: quicker for a doodle, never over 14 seconds. */
const replayMs = (points: number) => Math.min(14_000, Math.max(5_000, points * 35));

/** A saved drawing, stroke by stroke from `startAt` (performance.now() time), or finished when that is left out. */
export function Replay({ strokes, startAt, label }: { strokes: Stroke[]; startAt?: number; label: string }) {
  const shown = useRef<Stroke[]>([]);
  const cv = useCanvas(c => paint(c, shown.current));
  useEffect(() => {
    const total = strokes.reduce((n, s) => n + s.p.length / 2, 0);
    let raf = 0, last = -1;
    const frame = () => {
      const part = startAt === undefined ? 1 : Math.min(1, Math.max(0, performance.now() - startAt) / replayMs(total));
      const points = Math.round(total * part);
      if (points !== last) {
        last = points;
        let left = points;
        shown.current = [];
        for (const s of strokes) {
          if (left <= 0) break;
          const n = s.p.length / 2;
          shown.current.push(left >= n ? s : { ...s, p: s.p.slice(0, left * 2) });
          left -= n;
        }
        if (cv.current) paint(cv.current, shown.current);
      }
      if (part < 1) raf = requestAnimationFrame(frame);
    };
    frame();
    return () => cancelAnimationFrame(raf);
  }, [strokes, startAt, cv]);
  return <canvas ref={cv} className="sketch" role="img" aria-label={label} />;
}

/* ---------- the drawer's phone ---------- */

/**
 * The canvas the drawer draws on, with colours, brush sizes, undo and clear. `disabled` once the round is over.
 * Live games give `pin` and `q`; solo ones give `name` (what to remember the drawing under) and get it back by `onStrokes`.
 */
export function DrawPad({ disabled, onGuess, onStrokes, ...at }: {
  disabled?: boolean; onGuess?: (g: Guess) => void; onStrokes?: (s: Stroke[]) => void;
} & ({ pin: string; q: number } | { name: string })) {
  const live = 'pin' in at, pin = live ? at.pin : null, q = live ? at.q : 0;
  const store = `bz.sketch.${live ? `${at.pin}.${at.q}` : at.name}`;
  const strokes = useRef<Stroke[]>([]);
  const strokesRef = useRef(onStrokes);
  strokesRef.current = onStrokes;
  const [color, setColor] = useState(0);
  const [width, setWidth] = useState(1);
  const [erasing, setErasing] = useState(false);
  const [count, setCount] = useState(0);
  const pending = useRef(new Map<number, Seg>());
  const active = useRef<{ s: Stroke; pointer: number } | null>(null);
  const nextId = useRef(1);

  // A reloaded phone picks up where it was.
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(store) ?? '[]') as Stroke[];
      strokes.current = saved;
      nextId.current = Math.max(0, ...saved.map(s => s.id)) + 1;
      setCount(saved.length);
      strokesRef.current?.(saved);
    } catch { strokes.current = []; }
    if (cv.current) paint(cv.current, strokes.current);
  }, [store]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = () => { strokesRef.current?.([...strokes.current]); try { sessionStorage.setItem(store, JSON.stringify(strokes.current)); } catch { /* full: not needed */ } };

  const cv = useCanvas(c => paint(c, strokes.current));
  const send = useDrawChannel(pin, (e, m) => {
    if (e === 'need' && m.q === q) send('sync', { q, strokes: strokes.current });
    if (e === 'guess' && m.q === q) onGuess?.(m as unknown as Guess);
  }, () => send('sync', { q, strokes: strokes.current }));

  // Send new points ~10 times a second.
  useEffect(() => {
    const t = setInterval(() => {
      if (!pending.current.size) return;
      if (!pin) { pending.current.clear(); return; }
      send('seg', { q, s: [...pending.current.values()] });
      pending.current.clear();
    }, 100);
    return () => clearInterval(t);
  }, [pin, q, send]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * W), Math.round(((e.clientY - r.top) / r.height) * H)];
  };
  const add = (s: Stroke, x: number, y: number) => {
    const p = s.p;
    if (p.length && Math.hypot(p[p.length - 2] - x, p[p.length - 1] - y) < 3) return false;
    const seg = pending.current.get(s.id) ?? { id: s.id, c: s.c, w: s.w, from: p.length / 2, p: [] };
    p.push(x, y); seg.p.push(x, y);
    pending.current.set(s.id, seg);
    return true;
  };

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled || active.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const s: Stroke = { id: nextId.current++, c: erasing ? ERASER : color, w: erasing ? width + 1 : width, p: [] };
    strokes.current.push(s);
    active.current = { s, pointer: e.pointerId };
    const [x, y] = point(e);
    add(s, x, y);
    paint(e.currentTarget, strokes.current);
  }
  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    const a = active.current;
    if (!a || a.pointer !== e.pointerId) return;
    let changed = false;
    const between = e.nativeEvent.getCoalescedEvents?.() ?? []; // the list can be empty
    for (const ev of between.length ? between : [e.nativeEvent]) {
      const r = e.currentTarget.getBoundingClientRect();
      changed = add(a.s, Math.round(((ev.clientX - r.left) / r.width) * W), Math.round(((ev.clientY - r.top) / r.height) * H)) || changed;
    }
    if (changed) paint(e.currentTarget, strokes.current);
  }
  function up(e: React.PointerEvent<HTMLCanvasElement>) {
    if (active.current?.pointer !== e.pointerId) return;
    active.current = null;
    setCount(strokes.current.length);
    save();
  }
  function undo() {
    const s = strokes.current.pop();
    if (!s) return;
    pending.current.delete(s.id);
    send('undo', { q, id: s.id });
    setCount(strokes.current.length); save();
    if (cv.current) paint(cv.current, strokes.current);
  }
  function clear() {
    strokes.current = []; pending.current.clear();
    send('clear', { q });
    setCount(0); save();
    if (cv.current) paint(cv.current, strokes.current);
  }

  return (
    <div className="drawpad">
      <canvas ref={cv} className="sketch" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        aria-label="Drawing area: draw with your finger" />
      <div className="drawpad-tools">
        <div className="drawpad-colors" role="radiogroup" aria-label="Colour">
          {COLORS.slice(0, ERASER).map((c, i) => (
            <button key={c} type="button" role="radio" aria-checked={!erasing && color === i} aria-label={COLOR_NAMES[i]} title={COLOR_NAMES[i]}
              className={!erasing && color === i ? 'on' : ''} style={{ background: c }} onClick={() => { setColor(i); setErasing(false); }} />
          ))}
          {/* Tapped again (or a colour picked), it goes back to drawing. */}
          <button type="button" role="radio" aria-checked={erasing} className={`eraser ${erasing ? 'on' : ''}`} onClick={() => setErasing(!erasing)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M8 20 3.6 15.6a2 2 0 0 1 0-2.8l8.9-8.9a2 2 0 0 1 2.8 0l5 5a2 2 0 0 1 0 2.8L12 20ZM8.2 8.2l7.7 7.7M8 20h13" />
            </svg>
            Eraser
          </button>
        </div>
        <div className="drawpad-row">
          <div className="drawpad-sizes" role="radiogroup" aria-label="Brush size">
            {WIDTHS.slice(0, 3).map((w, i) => (
              <button key={w} type="button" role="radio" aria-checked={width === i} aria-label={['Thin', 'Medium', 'Thick'][i]} className={width === i ? 'on' : ''} onClick={() => setWidth(i)}>
                <span style={{ width: 6 + i * 7, height: 6 + i * 7, background: erasing ? '#fff' : COLORS[color] }} />
              </button>
            ))}
          </div>
          <button type="button" className="drawpad-btn" onClick={undo} disabled={!count}>Undo</button>
          <button type="button" className="drawpad-btn" onClick={clear} disabled={!count}>Clear</button>
        </div>
      </div>
    </div>
  );
}
