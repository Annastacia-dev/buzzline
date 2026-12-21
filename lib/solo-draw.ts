// Solo Draw & Guess: the pile of drawings people guess in Play solo, and adding to it. Server only.
//
// A drawing only gets in if its word is one of the ready-made ones and the AI check passes it (lib/moderate.ts), and is
// shown under the solo game's made-up name. One report takes it out of play until an admin keeps or deletes it.
import { db } from './supabase-server';
import { GameError } from './game';
import { WORD_PACKS } from './draw-words';
import { STARTERS, starterById } from './starter-drawings';
import { checkDrawing } from './moderate';
import { cleanStrokes, drawingPng } from './drawing';
import { shortId } from './self-paced';
import { track } from './track';
import type { Stroke } from './sketch';
import type { Question } from './types';

/** Seconds to guess one drawing. */
export const GUESS_TIME = 45;
const PER_GAME = 5; // drawings one solo game can add
const ID = /^[A-Za-z0-9]{12}$/;
const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

export const ARTIST = { name: 'Buzzline', avatar: 5 }; // who drew the starters
const WORDS = new Set(WORD_PACKS.flatMap(p => p.words));

type Piled = { id: string; word: string; name: string; avatar: number };

/** Every drawing in play: players' newest 1,000, and the starters. */
export async function pile(): Promise<{ players: Piled[]; starters: Piled[] }> {
  const { data, error } = await db().from('buzz_drawings').select('id, word, name, avatar').neq('status', 'reported').order('created_at', { ascending: false }).limit(1000);
  fail(error);
  return { players: (data ?? []) as Piled[], starters: STARTERS.map(s => ({ id: s.id, word: s.word, ...ARTIST })) };
}

export const drawQuestion = (d: Piled): Question => ({
  q: 'What’s this?', answers: [d.word], correct: 0, time: GUESS_TIME, kind: 'draw', drawing: { id: d.id, name: d.name, avatar: d.avatar },
});

/** A drawing's strokes, or null if it has been taken out of play since the game started. */
export async function strokesOf(id: string): Promise<Stroke[] | null> {
  const starter = starterById(id);
  if (starter) return starter.strokes;
  const { data, error } = await db().from('buzz_drawings').select('strokes, status').eq('id', id).maybeSingle();
  fail(error);
  return data && data.status !== 'reported' ? (data.strokes as Stroke[]) : null;
}

/** Adds a drawing to the pile. `run` is the finished solo game it comes from. */
export async function addDrawing(run: { id: string; name: string; avatar: number; finished_at: string | null }, wordIn: unknown, strokesIn: unknown) {
  if (!run.finished_at) throw new GameError('Finish your game first');
  const word = String(wordIn ?? '');
  if (!WORDS.has(word)) throw new GameError('Pick one of the words', 400);
  const strokes = cleanStrokes(strokesIn);
  if (!strokes) throw new GameError('Draw a bit more first (or a bit less, if it’s a masterpiece)', 400);
  const { count, error } = await db().from('buzz_drawings').select('id', { count: 'exact', head: true }).eq('run_id', run.id);
  fail(error);
  if ((count ?? 0) >= PER_GAME) throw new GameError('That’s plenty from one game. Play another to draw more', 429);
  await checkDrawing(await drawingPng(strokes), word);
  const id = shortId(12);
  const { error: e } = await db().from('buzz_drawings').insert({ id, word, strokes, name: run.name, avatar: run.avatar, run_id: run.id });
  fail(e);
  track('solo_drawing', null);
  return { id, left: PER_GAME - (count ?? 0) - 1 };
}

/** Takes a drawing out of play until an admin has looked, unless one already said it's fine. */
export async function reportDrawing(idIn: unknown) {
  const id = String(idIn ?? '');
  if (!ID.test(id) || starterById(id)) return { ok: true };
  const { data, error } = await db().from('buzz_drawings').select('status, reports').eq('id', id).maybeSingle();
  fail(error);
  if (!data) return { ok: true };
  const { error: e } = await db().from('buzz_drawings').update({
    reports: data.reports + 1, reported_at: new Date().toISOString(), ...(data.status === 'live' ? { status: 'reported' } : {}),
  }).eq('id', id);
  fail(e);
  return { ok: true };
}

// ---------- admin ----------

export async function listDrawings() {
  const { data, error } = await db().from('buzz_drawings').select('id, word, strokes, name, avatar, status, reports, created_at').order('created_at', { ascending: false }).limit(200);
  fail(error);
  // Reported ones always show, however old.
  const { data: old, error: e } = await db().from('buzz_drawings').select('id, word, strokes, name, avatar, status, reports, created_at').eq('status', 'reported').limit(200);
  fail(e);
  const items = [...(data ?? [])];
  for (const d of old ?? []) if (!items.some(i => i.id === d.id)) items.push(d);
  return items;
}
export async function keepDrawing(idIn: unknown) {
  const { error } = await db().from('buzz_drawings').update({ status: 'kept' }).eq('id', String(idIn ?? ''));
  fail(error);
}
export async function deleteDrawing(idIn: unknown) {
  const { error } = await db().from('buzz_drawings').delete().eq('id', String(idIn ?? ''));
  fail(error);
}
