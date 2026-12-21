// Draw & Guess, the game where players take turns drawing a secret word on their phone while everyone else guesses.
// Rounds are questions of kind 'draw' (the word is answers[0]); the drawer is buzz_games.drawer, picked in turn at
// the start of each round (lib/game.ts). Guesses come here: a right one is saved like a typed answer and scored
// by buzz_end_question; a wrong one only shows in the big screen's feed. Server only.
import { db, notify, sendEvent } from './supabase-server';
import { GameError } from './game';
import { distance, normalize, typedMatches } from './kinds';
import { nameProblem } from './names';
import { isNsfw } from './nsfw';
import type { Question } from './types';

/** Seconds a drawer gets, by choice in the setup. */
export const DRAW_TIMES = [60, 80, 100, 120];

/** A seeded shuffle, so the big screen reveals the same letters on every refresh. */
function order(n: number, seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const isLetter = (c: string) => /[\p{L}\p{N}]/u.test(c);

/**
 * The word as blanks: "_ _ _   _ _ _ _" (a wide gap between words). `elapsed` (0–1) shows letters as the round runs
 * down, never more than a third of the word: one at half time, another at three quarters.
 */
export function hintOf(word: string, elapsed: number, seed: string) {
  const chars = [...word.toUpperCase()];
  const slots = chars.map((c, i) => (isLetter(c) ? i : -1)).filter(i => i >= 0);
  const want = slots.length < 4 ? 0 : (elapsed >= 0.75 ? 2 : elapsed >= 0.5 ? 1 : 0);
  const show = new Set(order(slots.length, seed).slice(0, Math.min(want, Math.floor(slots.length / 3))).map(i => slots[i]));
  return {
    hint: chars.map((c, i) => (c === ' ' ? '  ' : isLetter(c) ? (show.has(i) ? c : '_') : c)).join(' '),
    letters: slots.length,
  };
}

/** A wrong guess that nearly spells the word, or has a good part of it. */
export function closeGuess(text: string, word: string) {
  const t = normalize(text), w = normalize(word);
  return t.length >= 3 && (distance(t, w) <= (w.length < 6 ? 1 : 2) || (w.includes(t) && t.length >= w.length / 2) || t.includes(w));
}

// One guess per player every 600ms, per server instance: enough for fast typists, not for a script.
const last = new Map<string, number>();

/**
 * A player's guess. Right: saved as their answer (the round ends once everyone but the drawer has it).
 * Wrong: shown in the big screen's feed (unless it's rude) and answered with whether it was close.
 */
export async function guess(pinIn: unknown, id: unknown, tok: unknown, textIn: unknown) {
  const arrived = new Date();
  const pin = String(pinIn ?? '').trim();
  const text = String(textIn ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!text) throw new GameError('Type a guess', 400);
  const key = `${pin}:${id}`, now = Date.now();
  if (now - (last.get(key) ?? 0) < 600) throw new GameError('Slow down a little', 429);
  last.set(key, now);
  if (last.size > 5000) last.clear();

  const [{ data: g, error: gErr }, { data: p, error: pErr }] = await Promise.all([
    db().from('buzz_games').select('state, q_index, q_start, drawer, quiz->questions').eq('pin', pin).maybeSingle(),
    db().from('buzz_players').select('id, name, avatar, answer').eq('pin', pin).eq('id', String(id)).eq('token', String(tok)).maybeSingle(),
  ]);
  if (gErr || pErr) throw new Error((gErr ?? pErr)!.message);
  if (!g) throw new GameError('No game with that PIN', 404);
  if (!p) throw new GameError('Not in this game', 403);
  const q = (g.questions as Question[] | null)?.[g.q_index as number];
  if (g.state !== 'question' || q?.kind !== 'draw') throw new GameError('Too late');
  if (!g.q_start || Date.parse(g.q_start) > now) throw new GameError('Not open yet');
  if (g.drawer === p.id) throw new GameError('You’re drawing this one!');
  const answer = p.answer as { q: number } | null;
  if (answer && answer.q === g.q_index) return { correct: true, already: true };

  const word = q.answers[0];
  const host = `buzzline:draw:${pin}`; // the drawing's channel: the big screen and the drawer listen there
  if (!typedMatches(text, [word])) {
    const close = closeGuess(text, word);
    // The feed shows wrong guesses, but never a rude one, and never one that nearly spells the word.
    if (!close && !nameProblem(text) && !isNsfw(text)) sendEvent(host, 'guess', { name: p.name, avatar: p.avatar, text, q: g.q_index });
    return { correct: false, close };
  }

  const { data, error } = await db().rpc('buzz_answer', {
    p_pin: pin, p_id: String(id), p_token: String(tok), p_choice: 0, p_arrived: arrived.toISOString(), p_q: g.q_index, p_kind: 'draw',
  });
  if (error) throw new Error(error.message);
  if (data === 'ok' || data === 'ended' || data === 'already') {
    sendEvent(host, 'guess', { name: p.name, avatar: p.avatar, got: true, q: g.q_index });
    await notify(pin, { to: data === 'ended' ? 'all' : 'host' });
    return { correct: true };
  }
  if (data === 'too_late') { await notify(pin, { to: 'all' }); throw new GameError('Too late'); }
  throw new GameError(data === 'drawer' ? 'You’re drawing this one!' : 'Couldn’t take that guess', 409);
}
