'use client';
// What this browser remembers for Play solo: the game in progress, the last choices ("Play again"), and which questions
// and games it has had, so it gets new ones and is never matched with itself. Nothing else identifies the player.
import { api } from './client';
import type { Level, SoloStart } from './solo';

export interface SoloChoice { pack?: string; topic?: string; friend?: string; rival: 'recording' | Level }
export interface SoloRun { run: string; token: string }

const RUN = 'bz.solo', CHOICE = 'bz.solo.choice', SEEN = 'bz.solo.seen', MINE = 'bz.solo.mine';
function read<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) || 'null') as T | null; } catch { return null; }
}
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} };
const add = (key: string, v: string) => write(key, [...(read<string[]>(key) ?? []).filter(x => x !== v), v].slice(-300));

export const savedRun = () => read<SoloRun>(RUN);
export const forgetRun = () => { try { localStorage.removeItem(RUN); } catch {} };
export const savedChoice = () => read<SoloChoice>(CHOICE);

/** Starts a game and remembers it; /solo/play picks it up. */
export async function startGame(choice: SoloChoice) {
  const r = await api<SoloStart>('/api/solo', { action: 'start', ...choice, seen: read(SEEN) ?? [], mine: read(MINE) ?? [] });
  const run = { run: r.run, token: r.token };
  write(RUN, run); write(CHOICE, choice); add(SEEN, r.set); add(MINE, r.run);
  return { run, view: r.view };
}
