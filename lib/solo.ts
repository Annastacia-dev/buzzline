// Play solo (/solo): five questions alone on a phone. The opponent is a recording of someone who answered the same five
// before (their real answers and timing), or the computer when there's no recording or the player prefers it. Every
// finished game becomes a recording. Server only: the server keeps the clock, and phones never see an answer early.
//
// Recordings are shown under a made-up name and say they're recordings: nobody is told they're playing someone live,
// nobody's nickname is kept, and players can't message each other.
import crypto from 'crypto';
import { db } from './supabase-server';
import { track } from './track';
import { GameError, cleanQuiz } from './game';
import { generateQuiz } from './generate';
import { PACKS, packBySlug, type Pack } from './packs';
import { READY_MS, type Question, type Quiz } from './types';
import { kindOf, normalize, points, shuffleSeed, type Submission } from './kinds';
import { GRACE_MS, judge, missed, shortId, shownQuestion, shownResult, type Mark, type RunResult, type ShownQuestion, type ShownResult } from './self-paced';
import { avatarCount } from './avatars';
import { themeOf, type ThemeId } from './themes';
import { effectsOf, type EffectId, type FallId } from './effect-ids';
import { isNsfw } from './nsfw';

export const SOLO_COUNT = 5;
const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

export type Level = 'easy' | 'medium' | 'hard';
const LEVELS: Level[] = ['easy', 'medium', 'hard'];
/** recording: a stranger's earlier game. friend: the game whose link was opened. computer: made up by the server. */
interface Rival { kind: 'recording' | 'friend' | 'computer'; level?: Level; name: string; avatar: number; history: Mark[] }
interface RunRow {
  id: string; token: string; topic: string; set_key: string; quiz: Quiz; name: string; avatar: number; score: number; streak: number;
  q_index: number; q_start: string; answered_q: number; last: RunResult | null; history: Mark[]; rival: Rival; again: boolean;
  recording: boolean; finished_at: string | null;
}

/** What a solo player's phone shows. */
export interface SoloView {
  id: string; title: string; theme: ThemeId; effect: EffectId; fall: FallId; total: number; qIndex: number;
  name: string; avatar: number; score: number; streak: number;
  /** `at`: when they answered the question on screen, in ms after it opened (missing if they ran out of time). */
  rival: { kind: Rival['kind']; level?: Level; name: string; avatar: number; score: number; at?: number; result?: { correct: boolean; points: number } };
  /** ready: who you're up against, no clock yet. Then question and result for each question, and finished. */
  phase: 'ready' | 'question' | 'result' | 'finished';
  /** These five have been played on this phone before. */
  again?: boolean;
  question?: ShownQuestion; startsIn?: number; remaining?: number;
  result?: ShownResult;
  /** On the last screen: every question, its answer and who got it. */
  rounds?: { q: string; answer: string; me: boolean; rival: boolean }[];
}
export interface SoloStart { run: string; token: string; set: string; view: SoloView }
export interface SoloInfo { id: string; title: string; theme: ThemeId; total: number; name: string; avatar: number; score: number }

// ---------- made-up players ----------

const MOODS = [
  'Sunny', 'Brave', 'Swift', 'Clever', 'Jolly', 'Lucky', 'Cosmic', 'Mighty', 'Breezy', 'Dapper', 'Zesty', 'Snappy', 'Merry', 'Nimble', 'Groovy',
  'Sparky', 'Plucky', 'Curious', 'Peppy', 'Bold', 'Cheery', 'Witty', 'Gentle', 'Speedy', 'Dreamy', 'Bouncy', 'Sleepy', 'Noble', 'Quirky', 'Toasty',
];
/** One per avatar, in lib/avatars.tsx order. */
const ANIMALS = [
  'Fox', 'Panda', 'Frog', 'Unicorn', 'Octopus', 'Bee', 'Lion', 'Tiger', 'Koala', 'Monkey', 'Penguin', 'Owl', 'Turtle', 'Whale', 'Dino', 'Cat',
  'Dog', 'Bunny', 'Hedgehog', 'Ladybird', 'Flamingo', 'Snail', 'Dragon', 'Alien',
];
function madeUp() {
  const avatar = crypto.randomInt(avatarCount);
  return { name: `${MOODS[crypto.randomInt(MOODS.length)]} ${ANIMALS[avatar] ?? 'Star'}`, avatar };
}

/** How often the computer is right, and how much of the time it takes (from, to). */
const SKILL: Record<Level, { right: number; from: number; to: number }> = {
  easy: { right: 0.45, from: 0.4, to: 0.85 }, medium: { right: 0.65, from: 0.28, to: 0.65 }, hard: { right: 0.85, from: 0.15, to: 0.42 },
};
function computer(level: Level, questions: Question[]): Rival {
  const { right, from, to } = SKILL[level];
  let streak = 0;
  const history = questions.map((q, i): Mark => {
    const ms = Math.round(q.time * 1000 * (from + (Math.random() * (to - from))));
    const correct = Math.random() < right;
    const gained = correct ? points(ms, q.time, q.double, streak).gained : 0;
    streak = correct ? streak + 1 : 0;
    return { q: i, correct, points: gained, ms };
  });
  return { kind: 'computer', level, name: 'Computer', avatar: 0, history };
}

// ---------- five questions ----------

const keyOf = (questions: Question[]) => crypto.createHash('sha256').update(JSON.stringify(questions.map(q => [q.q, q.answers, q.time]))).digest('base64url').slice(0, 16);

type FiveOf = { topic: string; key: string; quiz: Quiz };
/** A ready-made quiz cut into fives, always the same way, so people meet the same five and can play each other's recordings. */
function fives(p: Pack): FiveOf[] {
  const all = p.questions.filter(q => kindOf(q) !== 'poll'); // polls have no right answer to race for
  return Array.from({ length: Math.max(1, Math.round(all.length / SOLO_COUNT)) }, (_, i) => {
    const at = Math.min(i * SOLO_COUNT, Math.max(0, all.length - SOLO_COUNT));
    const questions = all.slice(at, at + SOLO_COUNT);
    return { topic: p.slug, key: keyOf(questions), quiz: { title: p.title, questions, theme: p.theme, effect: p.effect, fall: p.fall } };
  });
}

/** Christmas quizzes only turn up in "Surprise me" around Christmas. */
const inSeason = (p: Pack) => p.category !== 'christmas' || [10, 11].includes(new Date().getUTCMonth());
const pickOne = <T,>(list: T[]): T | undefined => (list.length ? list[crypto.randomInt(list.length)] : undefined);

type Saved = Pick<RunRow, 'id' | 'topic' | 'set_key' | 'quiz' | 'name' | 'avatar' | 'history' | 'recording'>;
async function savedRuns(topic: string | null, onlyRecordings: boolean): Promise<Saved[]> {
  let q = db().from('buzz_solo_runs').select('id, topic, set_key, quiz, name, avatar, history, recording').order('created_at', { ascending: false }).limit(200);
  if (topic) q = q.eq('topic', topic);
  if (onlyRecordings) q = q.eq('recording', true);
  const { data, error } = await q;
  fail(error);
  return (data ?? []) as Saved[];
}

const strings = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length <= 24).slice(-max) : []);

// Per-instance limit on new games. Generous, as a school shares one address.
const hits = new Map<string, { n: number; since: number }>();
function rateLimit(ip: string) {
  const now = Date.now(), h = hits.get(ip);
  if (!h || now - h.since > 3600e3) { hits.set(ip, { n: 1, since: now }); return; }
  if (++h.n > 300) throw new GameError('That’s a lot of games. Try again in a while', 429);
}

/**
 * Starts a game. `pack` is a ready-made quiz's slug, `topic` anything typed (AI writes five, or people who typed the same
 * share them), `friend` the id of a game to beat, and none of them is a surprise. `rival` is 'recording' or a computer
 * level. `seen` (sets) and `mine` (games) come from this browser, so it gets new questions and never plays itself.
 */
export async function startSolo(b: Record<string, unknown>, ip: string): Promise<SoloStart> {
  rateLimit(ip);
  const seen = strings(b.seen, 300), mine = strings(b.mine, 300);
  const level = LEVELS.find(l => l === b.rival);

  let five: FiveOf | undefined;
  let saved: Saved[] = [];
  let friend: RunRow | undefined;
  if (b.friend) {
    friend = await loadFinished(b.friend);
    five = { topic: friend.topic, key: friend.set_key, quiz: friend.quiz };
  } else if (typeof b.topic === 'string' && b.topic.trim()) {
    const typed = b.topic.replace(/\s+/g, ' ').trim().slice(0, 200);
    const topic = `ai:${normalize(typed)}`;
    if (topic.length < 5) throw new GameError('Enter a topic', 400);
    if (isNsfw(typed)) throw new GameError('That topic isn’t suitable for all ages — try a different one', 422);
    saved = await savedRuns(topic, false);
    const fresh = saved.filter(r => !seen.includes(r.set_key));
    const from = pickOne(fresh.filter(r => r.recording)) ?? pickOne(fresh);
    if (from) five = { topic, key: from.set_key, quiz: from.quiz };
    else {
      const quiz = cleanQuiz(await generateQuiz({ topic: typed, count: SOLO_COUNT, time: 20, difficulty: 'mixed', kinds: ['choice', 'truefalse', 'type'] }, ip));
      five = { topic, key: keyOf(quiz.questions), quiz };
    }
  } else {
    const pack = b.pack ? packBySlug(String(b.pack)) : undefined;
    if (b.pack && !pack) throw new GameError('Pick a topic', 400);
    const all = (pack ? [pack] : PACKS.filter(inSeason)).flatMap(fives);
    saved = level ? [] : await savedRuns(pack?.slug ?? null, true);
    const fresh = all.filter(f => !seen.includes(f.key));
    const played = new Set(saved.filter(r => !mine.includes(r.id)).map(r => r.set_key));
    // New questions first, and among those the ones with someone to play against.
    five = pickOne(fresh.filter(f => played.has(f.key))) ?? pickOne(fresh) ?? pickOne(all.filter(f => played.has(f.key))) ?? pickOne(all)!;
  }

  const me = madeUp();
  const other = level || friend ? undefined : pickOne(saved.filter(r => r.recording && r.set_key === five.key && !mine.includes(r.id)));
  const rival: Rival = friend ? { kind: 'friend', name: friend.name, avatar: friend.avatar, history: friend.history }
    : other ? { kind: 'recording', name: other.name, avatar: other.avatar, history: other.history }
    : computer(level ?? 'medium', five.quiz.questions);

  if (Math.random() < 0.05) {
    // Housekeeping: games left half-way after two days, and everything after six months.
    const ago = (days: number) => new Date(Date.now() - days * 86400e3).toISOString();
    await db().from('buzz_solo_runs').delete().is('finished_at', null).lt('created_at', ago(2));
    await db().from('buzz_solo_runs').delete().lt('created_at', ago(180));
  }
  const token = crypto.randomBytes(12).toString('hex');
  const { data, error } = await db().from('buzz_solo_runs').insert({
    id: shortId(12), token, topic: five.topic, set_key: five.key, quiz: five.quiz, ...me, rival,
    again: seen.includes(five.key) || (!!friend && mine.includes(friend.id)),
  }).select('*').single();
  fail(error);
  const run = data as RunRow;
  track('solo_run', null, { meta: { topic: five.topic.startsWith('ai:') ? 'ai' : five.topic, rival: rival.kind } });
  return { run: run.id, token, set: five.key, view: view(run) };
}

// ---------- a game ----------

const ID = /^[A-Za-z0-9]{12}$/;
async function loadRun(idIn: unknown, token: unknown): Promise<RunRow> {
  const id = String(idIn ?? '');
  const { data, error } = ID.test(id) ? await db().from('buzz_solo_runs').select('*').eq('id', id).eq('token', String(token ?? '')).maybeSingle() : { data: null, error: null };
  fail(error);
  if (!data) throw new GameError('That game has ended. Start a new one', 404);
  return data as RunRow;
}
async function loadFinished(idIn: unknown): Promise<RunRow> {
  const id = String(idIn ?? '');
  const { data, error } = ID.test(id) ? await db().from('buzz_solo_runs').select('*').eq('id', id).maybeSingle() : { data: null, error: null };
  fail(error);
  if (!data?.finished_at) throw new GameError('That game has ended or never existed', 404);
  return data as RunRow;
}

/** The score to beat, for a link sent to a friend. */
export async function soloInfo(id: unknown): Promise<SoloInfo> {
  const r = await loadFinished(id);
  return { id: r.id, title: r.quiz.title, theme: themeOf(r.quiz.theme), total: r.quiz.questions.length, name: r.name, avatar: r.avatar, score: r.score };
}

const deadline = (r: RunRow) => Date.parse(r.q_start) + r.quiz.questions[r.q_index].time * 1000;
const seedOf = (r: RunRow) => shuffleSeed(r.id, r.q_index);

function view(r: RunRow): SoloView {
  const { history, kind, level, name, avatar } = r.rival;
  // Their score so far: only the questions this player has finished too.
  const done = history.filter(h => h.q <= r.answered_q);
  const rival = { kind, name, avatar, ...(level ? { level } : {}), score: done.reduce((n, h) => n + h.points, 0) };
  const base = {
    id: r.id, title: r.quiz.title, theme: themeOf(r.quiz.theme), ...effectsOf(r.quiz), total: r.quiz.questions.length, qIndex: r.q_index,
    name: r.name, avatar: r.avatar, score: r.score, streak: r.streak, rival, ...(r.again ? { again: true } : {}),
  };
  if (r.finished_at) {
    const got = (list: Mark[], q: number) => !!list.find(h => h.q === q)?.correct;
    return {
      ...base, phase: 'finished',
      rounds: r.quiz.questions.map((q, i) => ({
        q: q.q, answer: kindOf(q) === 'order' ? q.answers.join(' → ') : q.answers[q.correct], me: got(r.history, i), rival: got(history, i),
      })),
    };
  }
  if (r.q_index < 0) return { ...base, phase: 'ready' };
  const q = r.quiz.questions[r.q_index];
  const theirs = history.find(h => h.q === r.q_index);
  if (r.answered_q >= r.q_index && r.last) {
    return { ...base, phase: 'result', result: shownResult(q, r.last), rival: { ...rival, result: { correct: !!theirs?.correct, points: theirs?.points ?? 0 } } };
  }
  const now = Date.now();
  return {
    ...base, phase: 'question', question: shownQuestion(q, seedOf(r)), rival: { ...rival, ...(theirs?.ms != null ? { at: theirs.ms } : {}) },
    startsIn: Math.max(0, Date.parse(r.q_start) - now), remaining: Math.max(0, deadline(r) - now),
  };
}

/** Saves a marked question, unless another request got there first. */
async function saveMark(r: RunRow, m: ReturnType<typeof missed>): Promise<RunRow | undefined> {
  const { data, error } = await db().from('buzz_solo_runs').update({
    answered_q: r.q_index, score: r.score + m.gained, streak: m.streak, last: m.last, history: [...r.history, m.mark],
  }).eq('id', r.id).eq('answered_q', r.answered_q).select('*');
  fail(error);
  return data?.[0] as RunRow | undefined;
}

/** Marks the current question missed if its time ran out without an answer. */
async function expire(r: RunRow): Promise<RunRow> {
  if (r.finished_at || r.answered_q >= r.q_index || Date.now() <= deadline(r) + GRACE_MS) return r;
  return (await saveMark(r, missed(r.quiz.questions[r.q_index], r.q_index, r.streak))) ?? loadRun(r.id, r.token);
}

/** The game's current screen. */
export async function soloView(id: unknown, token: unknown) {
  return view(await expire(await loadRun(id, token)));
}

/** Marks an answer to the current question. */
export async function soloAnswer(id: unknown, token: unknown, sub: Submission) {
  const arrived = Date.now();
  const r = await loadRun(id, token);
  if (r.finished_at) throw new GameError('This game is over');
  if (r.answered_q >= r.q_index) throw new GameError('Already answered');
  const q = r.quiz.questions[r.q_index];
  const ms = arrived - Date.parse(r.q_start);
  if (ms < 0) throw new GameError('Not open yet');
  if (ms > q.time * 1000 + GRACE_MS) return view(await expire(r));
  const saved = await saveMark(r, judge(q, r.q_index, sub, seedOf(r), ms, r.streak));
  if (!saved) throw new GameError('Already answered');
  return view(saved);
}

/** Fair to play against: someone new to the questions, who mostly answered, at human speed. */
const fair = (r: RunRow) => !r.again && r.history.filter(h => h.ms !== null).length >= 3 && r.history.every(h => h.ms === null || h.ms > 400);

/** Opens the first question, moves on from a result to the next one, or finishes. */
export async function soloNext(id: unknown, token: unknown) {
  const r = await expire(await loadRun(id, token));
  if (r.finished_at) return view(r);
  if (r.answered_q < r.q_index) throw new GameError('Answer this one first');
  const last = r.q_index + 1 >= r.quiz.questions.length;
  const patch = last ? { finished_at: new Date().toISOString(), recording: fair(r) }
    : { q_index: r.q_index + 1, q_start: new Date(Date.now() + READY_MS).toISOString() };
  const { data, error } = await db().from('buzz_solo_runs').update(patch).eq('id', r.id).eq('q_index', r.q_index).is('finished_at', null).select('*');
  fail(error);
  if (last && data?.length) track('solo_finished', null, { meta: { rival: r.rival.kind } });
  return view((data?.[0] as RunRow) ?? (await loadRun(id, token)));
}
