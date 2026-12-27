'use client';
import { useEffect, useRef, useState } from 'react';
import { browserDb } from './supabase-browser';
import { SHAPE_PATHS as PATHS } from './shapes';

export function Shape({ i }: { i: number }) {
  return <svg className="shape" viewBox="0 0 24 24" aria-hidden><path d={PATHS[i]} /></svg>;
}

export async function api<T = { ok: true }>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data as T;
}

const REFRESH = 'buzzline:refresh';
/** "200 behind Maya", or "level with Maya": the player just ahead. */
export const gapTo = (b: { name: string; by: number }) => (b.by ? `${b.by.toLocaleString()} behind ${b.name}` : `level with ${b.name}`);
/** Refetch this screen's view now, e.g. right after its own action, instead of waiting for the realtime ping. */
export const refreshGame = () => window.dispatchEvent(new Event(REFRESH));

/** A pushed view plus the local time it arrived, so countdowns ignore clock skew between devices. */
export type Stamped<T> = T & { at: number };

/**
 * Live view of a game for one screen. Listens on the game's Supabase Realtime channel for "something changed"
 * pings and refetches its own view from /api/view (which holds the secrets, e.g. the correct answer).
 * Also refetches when a question's timer should have run out, when the tab becomes visible, and every 15s as a safety net.
 */
export function useGameStream<T extends { state: string }>(params: Record<string, string> | null) {
  const [view, setView] = useState<Stamped<T> | null>(null);
  const key = params ? new URLSearchParams(params).toString() : null;

  useEffect(() => {
    setView(null); // never a view of the game before
    if (!key) return;
    const p = new URLSearchParams(key);
    const isHost = p.get('role') === 'host';
    let alive = true, inflight = false, again = false;
    let timer: ReturnType<typeof setTimeout> | undefined, soon: ReturnType<typeof setTimeout> | undefined;
    let poll: ReturnType<typeof setTimeout> | undefined, live = false, stamp = '';
    // Phones spread their fetches over a moment, so 500 of them don't hit the server in the same millisecond.
    const spread = (ms: number) => { if (isHost) return load(); clearTimeout(soon); soon = setTimeout(load, Math.random() * ms); };

    const schedule = (v: { state: string; remaining?: number; paused?: boolean }) => {
      clearTimeout(timer);
      if (v.state === 'closed' || v.state === 'kicked') return;
      // Just after the buzzer the server ends the question on read, so ask again then.
      let wait = v.state === 'question' && !v.paused ? (v.remaining ?? 0) + 600 + (isHost ? 0 : Math.random() * 500) : 15000;
      // The big screen also checks every 2.5s in the lobby and during questions, so a dropped
      // realtime message can never leave "0 of 3 answered" or a missing player on screen.
      if (isHost && (v.state === 'question' || v.state === 'lobby')) wait = Math.min(wait, 2500);
      timer = setTimeout(load, wait);
    };

    async function load() {
      if (inflight) { again = true; return; } // coalesce bursts of pings into one extra fetch
      inflight = true;
      try {
        const res = await fetch('/api/view?' + key, { cache: 'no-store' });
        const v = await res.json();
        if (alive && res.ok) { setView({ ...v, at: performance.now() }); schedule(v); }
        else if (alive) schedule({ state: 'retry', remaining: 0 });
      } catch {
        if (alive) schedule({ state: 'retry' });
      } finally {
        inflight = false;
        if (again && alive) { again = false; load(); }
      }
    }

    // Without a live connection (refused when a big game passes the Realtime plan's connection limit, or a network
    // that blocks websockets), a phone checks a tiny cached status every ~1.5s and fetches its view only on a change.
    let checking = false;
    async function check() {
      clearTimeout(poll);
      if (!alive || live || checking) return;
      checking = true;
      try {
        const res = await fetch('/api/stamp?pin=' + p.get('pin'));
        const s = await res.json();
        const next = JSON.stringify(s);
        if (alive && res.ok && stamp && next !== stamp) spread(300);
        if (res.ok) stamp = next;
      } catch { /* try again next time */ }
      checking = false;
      if (alive && !live) poll = setTimeout(check, 1200 + Math.random() * 600);
    }

    const sb = browserDb();
    const pin = p.get('pin');
    const channels = [sb.channel(`buzzline:game:${pin}`), ...(isHost ? [sb.channel(`buzzline:game:${pin}:host`)] : [])].map(c => c
      .on('broadcast', { event: 'update' }, ({ payload }) => {
        const ping = payload as { to?: string; players?: number };
        if (!isHost && typeof ping.players === 'number')
          setView(v => (v && v.state === 'lobby' ? { ...v, playerCount: ping.players } : v));
        if (isHost) { if (ping.to !== 'count') load(); }
        else if (ping.to === 'all') spread(300);
      })
      .subscribe(status => {
        if (status === 'SUBSCRIBED') { live = true; clearTimeout(poll); load(); } // catch anything missed while connecting
        else { live = false; if (!isHost && !checking) check(); }
      }));

    load();
    window.addEventListener(REFRESH, load);
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    if (!isHost) poll = setTimeout(check, 4000); // still not connected after a few seconds: start checking
    return () => {
      alive = false;
      clearTimeout(timer); clearTimeout(soon); clearTimeout(poll);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener(REFRESH, load);
      channels.forEach(c => sb.removeChannel(c));
    };
  }, [key]);

  return view;
}

/** Re-renders every `ms` while `active`, returning performance.now(). */
export function useNow(active: boolean, ms = 100) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(performance.now()), ms);
    return () => clearInterval(id);
  }, [active, ms]);
  return active ? now : performance.now();
}

/**
 * A question's countdowns that never run backwards. Each view gives them as milliseconds from when it arrived, and a
 * view that took longer to arrive places the same moment a little later, so the timer stepped back on a refetch:
 * the 3-2-1 flashed up again over an open question, or a second showed twice. This keeps the earliest estimate of
 * each moment for one question (`id`), and only takes a later one that moved by over a second (the moment changed).
 * While the round is `paused`, the times stand still.
 */
export function useSteadyTimes<K extends string>(id: string, at: number, now: number, spans: Record<K, number | undefined>, paused = false): Record<K, number> {
  const kept = useRef<{ id: string; ends: Partial<Record<K, number>> }>({ id: '', ends: {} });
  if (kept.current.id !== id || paused) kept.current = { id, ends: {} };
  // The ticking clock can lag a fresh view by up to a tick: never read it as earlier than the view.
  const t = paused ? at : Math.max(now, at);
  const out = {} as Record<K, number>;
  for (const k of Object.keys(spans) as K[]) {
    const fresh = at + (spans[k] ?? 0), prev = kept.current.ends[k];
    const end = prev != null && fresh > prev && fresh - prev < 1000 ? prev : fresh;
    kept.current.ends[k] = end;
    out[k] = end - t; // below zero once the moment has passed
  }
  return out;
}

// Pictures already asked for, kept so the browser doesn't drop a download before it is used.
const preloaded = new Map<string, HTMLImageElement>();

/**
 * Starts downloading pictures before they are shown (the next question's, during this one), so a question's
 * picture appears with the question instead of loading in after it.
 */
export function usePreload(...urls: (string | null | undefined)[]) {
  const key = urls.filter(Boolean).join('\n');
  useEffect(() => {
    for (const url of key ? key.split('\n') : []) {
      if (preloaded.has(url)) continue;
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      preloaded.set(url, img);
      if (preloaded.size > 40) preloaded.delete(preloaded.keys().next().value!);
    }
  }, [key]);
}

/** Fire-and-forget usage event (see app/api/track). Uses sendBeacon so it survives the page closing. */
export function beacon(data: Record<string, unknown>) {
  try {
    const body = JSON.stringify(data);
    if (navigator.sendBeacon?.('/api/track', new Blob([body], { type: 'application/json' }))) return;
    void fetch('/api/track', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {});
  } catch { /* counting is never worth an error */ }
}
