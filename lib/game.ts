// Buzzline game engine, backed by Supabase so it works across serverless instances (e.g. Vercel).
// Every state change is a conditional update ("only if still in state X"), so concurrent requests
// can't apply the same step twice. Scoring runs in the buzz_end_question() database function.
import crypto from 'crypto';
import { after } from 'next/server';
import { db, notify } from './supabase-server';
import { track } from './track';
import { READY_MS, INTRO_MS, type Quiz, type Question, type HostView, type PlayerView, type State, type GameAnalytics, type GameMode } from './types';
import { avatarCount, validAvatar } from './avatars';
import { themeOf } from './themes';
import { effectsOf } from './effect-ids';
import { validImage } from './images';
import { answersShown, checkedKinds, solvedKinds, choiceFor, kindError, kindOf, shuffleSeed, type Submission } from './kinds';
import { smallestTeam, teamBoard, teamBoardFrom, validTeams } from './teams';
import { nameProblem, randomName } from './names';
import { hintOf } from './draw';
import { WHO_MAX, WHO_MIN_PLAYERS } from './who';
import { ACT_MAX_WORDS, ACT_MIN_WORDS, ACT_PER_TURN, actMinPlayers } from './act';
import { MOST_MIN_PLAYERS, MOST_MIN_VOTES, mostQuestion } from './most';
import { parseWords } from './draw-words';
import { clock, isPaused, parked, resumed } from './pause';
import { NSFW_MESSAGE, isNsfw, quizProblem } from './nsfw';

interface GameRow {
  pin: string; host_token: string; quiz: Quiz; state: State; q_index: number; q_start: string | null; updated_at: string; teams: number;
  locked: boolean; random_names: boolean; drawer: string | null;
}
interface PlayerRow {
  id: string; pin: string; token: string; name: string; avatar: number; score: number; streak: number; rank: number; prev_rank: number;
  answer: { q: number; choice: number; ms: number } | null;
  last: { correct: boolean; points: number; bonus: number; missed?: boolean } | null;
  history: { q: number; choice: number | null; ms: number | null; correct: boolean; points: number; drawer?: boolean }[];
  joined_at: string; team: number | null; extra: boolean;
}

const GRACE_MS = 300;   // network slack after the buzzer
const EXTRA = 1.5;      // time multiplier for players given extra time (also in buzz_answer / buzz_end_question)
export const MAX_PLAYERS = 500;
// Screens only need these columns; `history` (every past answer) is left out, as it grows with each question.
const VIEW_COLUMNS = 'id, pin, token, name, avatar, score, streak, rank, prev_rank, answer, last, joined_at, team, extra';

export class GameError extends Error { constructor(msg: string, public status = 409) { super(msg); } }

const token = () => crypto.randomBytes(12).toString('hex');
const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

export function validateQuiz(quiz: Quiz | undefined): string | null {
  // Who Said It has no questions until it starts: they're made from what the players write.
  if (quiz?.mode === 'who') {
    return Array.isArray(quiz.who?.prompts) && quiz.who.prompts.some(p => String(p ?? '').trim()) ? null : 'Add at least one question for players to answer';
  }
  // Act It Out and Most Likely To bring words or prompts; cleanQuiz makes their rounds.
  if (quiz?.mode === 'act') return Array.isArray(quiz.act?.words) && quiz.act.words.length >= ACT_MIN_WORDS ? null : `Add at least ${ACT_MIN_WORDS} words to act out`;
  if (quiz?.mode === 'most') return Array.isArray(quiz.most?.prompts) && quiz.most.prompts.some(p => String(p ?? '').trim()) ? null : 'Add at least one “most likely to…”';
  if (!quiz || !Array.isArray(quiz.questions) || quiz.questions.length === 0) return 'Quiz needs at least one question';
  if (quiz.questions.length > 100) return 'Quiz can have at most 100 questions';
  for (const [i, q] of quiz.questions.entries()) {
    if (kindOf(q) !== 'draw' && (!q.q || !String(q.q).trim())) return `Question ${i + 1} has no text`;
    const err = kindError(q, i + 1);
    if (err) return err;
  }
  return null;
}

// ---------- reads ----------

async function loadGame(pin: unknown): Promise<GameRow | null> {
  const { data, error } = await db().from('buzz_games').select('*').eq('pin', String(pin ?? '').trim()).maybeSingle();
  fail(error);
  return data as GameRow | null;
}

async function mustGame(pin: unknown) {
  const g = await loadGame(pin);
  if (!g) throw new GameError('No game with that PIN', 404);
  return g;
}

/** A game's players, oldest first. `full` includes each player's answer history (for results and analytics). */
async function loadPlayers(pin: string, full = false): Promise<PlayerRow[]> {
  const { data, error } = await db().from('buzz_players').select(full ? '*' : VIEW_COLUMNS).eq('pin', pin).order('joined_at');
  fail(error);
  return (data ?? []) as unknown as PlayerRow[];
}

const currentQ = (g: GameRow): Question => g.quiz.questions[g.q_index];
/** The picture of the question after this one (the first, in the lobby), to download ahead of time. */
const nextImage = (g: GameRow): string | undefined =>
  g.state === 'end' ? undefined : g.quiz.questions[g.state === 'lobby' ? 0 : g.q_index + 1]?.image;
const openAt = (g: GameRow) => (g.q_start ? Date.parse(g.q_start) : 0);
const deadline = (g: GameRow) => openAt(g) + currentQ(g).time * 1000;
const answeredNow = (g: GameRow, p: PlayerRow) => !!p.answer && p.answer.q === g.q_index;
/** One player's buzzer: later with extra time. */
const deadlineFor = (g: GameRow, p: PlayerRow) => openAt(g) + currentQ(g).time * 1000 * (p.extra ? EXTRA : 1);
/** When the round ends on time: the normal buzzer, or later while someone with extra time is still answering. */
const roundDeadline = (g: GameRow, ps: PlayerRow[]) =>
  // In Act It Out nobody answers: only an actor with extra time makes the round longer.
  ps.some(p => p.extra && (kindOf(currentQ(g)) === 'act' ? p.id === g.drawer : !answeredNow(g, p))) ? openAt(g) + currentQ(g).time * 1000 * EXTRA : deadline(g);
const ranked = (ps: PlayerRow[]) => [...ps].sort((a, b) => b.score - a.score || Date.parse(a.joined_at) - Date.parse(b.joined_at));

// ---------- transitions ----------

/** Moves a game from (fromState, fromIndex) to the next question. Returns false if someone else already did. */
async function startQuestion(g: GameRow, fromState: State) {
  // Starting from the lobby adds the 10-second "get ready" countdown before the first question.
  const wait = READY_MS + (fromState === 'lobby' ? INTRO_MS : 0);
  const next = g.q_index + 1;
  // Draw & Guess: players take turns to draw, in the order they joined.
  let drawer: string | null = null, quiz: Quiz | undefined;
  if (g.quiz.questions[next]?.kind === 'draw') {
    const { data: ps, error: pErr } = await db().from('buzz_players').select('id').eq('pin', g.pin).order('joined_at');
    fail(pErr);
    drawer = ps?.length ? (ps[next % ps.length].id as string) : null;
  } else if (g.quiz.questions[next]?.kind === 'who') {
    // Who Said It: the writer of this round's answer sits it out, like a drawer (the database scores them for who they fooled).
    drawer = g.quiz.questions[next].by ?? null;
  } else if (g.quiz.mode === 'act' || g.quiz.mode === 'most') {
    const ps = await loadPlayers(g.pin);
    if (g.quiz.mode === 'act') ({ drawer, quiz } = nextTurn(g, ps, next));
    else {
      // Whoever is in the game now can be voted for, in alphabetical order so a name is easy to find.
      const all = [...ps].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
      quiz = withQuestion(g.quiz, next, { answers: all.map(p => p.name), faces: all.map(p => p.avatar), ids: all.map(p => p.id) });
    }
  }
  const { data, error } = await db().from('buzz_games')
    .update({ state: 'question', q_index: next, q_start: new Date(Date.now() + wait).toISOString(), updated_at: new Date().toISOString(), drawer, ...(quiz ? { quiz } : {}) })
    .eq('pin', g.pin).eq('state', fromState).eq('q_index', g.q_index)
    .select('pin');
  fail(error);
  if (data?.length) await notify(g.pin, { to: 'all' });
}

const withQuestion = (quiz: Quiz, i: number, patch: Partial<Question>): Quiz =>
  ({ ...quiz, questions: quiz.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) });

/**
 * Act It Out: who acts next and with which words. Teams take turns, and the players in a team do too; without teams,
 * players act in the order they joined. Words move through the game's list: guessed ones are done, while skipped ones and
 * the one on screen when time ran out go to the back. Guessed words only come round again if the list runs short.
 */
function nextTurn(g: GameRow, ps: PlayerRow[], next: number): { drawer: string | null; quiz: Quiz } {
  let actor: PlayerRow | undefined;
  if (g.teams) {
    for (let k = 0; !actor && k < g.teams; k++) {
      const side = ps.filter(p => p.team === (next + k) % g.teams);
      actor = side[Math.floor(next / g.teams) % side.length];
    }
  } else actor = ps[next % ps.length];

  const setup = g.quiz.act!;
  const before = next > 0 ? g.quiz.questions[next - 1] : undefined, tally = before?.tally ?? [];
  const seen = before ? before.answers.slice(0, tally.length + 1) : [];
  const got = seen.filter((_, i) => tally[i]?.ok);
  let words = [...setup.words.slice(seen.length), ...seen.filter(w => !got.includes(w))];
  let used = [...(setup.used ?? []), ...got];
  if (words.length < ACT_PER_TURN) { words = [...words, ...shuffled(used)]; used = []; }

  const guessers = g.teams ? [] : ps.filter(p => p.id !== actor?.id);
  const quiz = withQuestion(g.quiz, next, {
    answers: words.slice(0, ACT_PER_TURN), tally: [], actor: actor?.name,
    ...(g.teams ? {} : { names: guessers.map(p => p.name), faces: guessers.map(p => p.avatar), ids: guessers.map(p => p.id) }),
  });
  return { drawer: actor?.id ?? null, quiz: { ...quiz, act: { ...setup, words, used } } };
}

async function endQuestion(pin: string, q: number) {
  const { data, error } = await db().rpc('buzz_end_question', { p_pin: pin, p_q: q });
  fail(error);
  if (data === true) await notify(pin, { to: 'all' });
}

/** Ends the question if its timer has run out. Called whenever anyone reads the game, so no server timer is needed. */
async function expireIfDue(g: GameRow, ps: PlayerRow[]) {
  if (g.state === 'question' && clock(g.q_start) > roundDeadline(g, ps) + GRACE_MS) {
    await endQuestion(g.pin, g.q_index);
    return true;
  }
  return false;
}

// ---------- actions ----------

/** Public, PIN-only lookup so the join page can show which quiz you're joining, in that quiz's theme. */
export async function gameTitle(pinIn: unknown) {
  const pin = String(pinIn ?? '').trim();
  if (!/^\d{6}$/.test(pin)) throw new GameError('Enter the 6-digit PIN', 400);
  const { data, error } = await db().from('buzz_games').select('quiz->>title, quiz->>theme, quiz->>effect, quiz->>fall, state, locked, random_names').eq('pin', pin).maybeSingle();
  fail(error);
  const g = data as { title: string | null; theme: string | null; effect: string | null; fall: string | null; state: State; locked: boolean; random_names: boolean } | null;
  if (!g) throw new GameError('No game with that PIN', 404);
  return { title: g.title || 'Untitled quiz', theme: themeOf(g.theme), ...effectsOf(g),
    started: g.state !== 'lobby', ended: g.state === 'end', locked: g.locked, randomNames: g.random_names };
}

/** What changes when a game moves on: its state, question and last update. For phones polling without Realtime. */
export async function gameStamp(pinIn: unknown) {
  const pin = String(pinIn ?? '').trim();
  if (!/^\d{6}$/.test(pin)) return { s: 'closed' };
  const { data, error } = await db().from('buzz_games').select('state, q_index, updated_at').eq('pin', pin).maybeSingle();
  fail(error);
  return data ? { s: data.state as string, q: data.q_index as number, u: data.updated_at as string } : { s: 'closed' };
}

/** A player's own final result, for a share link. Only that player (by token), and only once the game is over. */
export async function playerResult(pinIn: unknown, id: unknown, token: unknown) {
  const pin = String(pinIn ?? '').trim();
  const [g, ps] = await Promise.all([loadGame(pin), /^\d{6}$/.test(pin) ? loadPlayers(pin) : Promise.resolve([])]);
  if (!g) throw new GameError('That game has closed', 404);
  const p = ps.find(x => x.id === id && x.token === token);
  if (!p) throw new GameError('Not a player in this game', 403);
  if (g.state !== 'end') throw new GameError('Results can be shared once the game is over', 409);
  return { name: p.name, avatar: p.avatar, rank: p.rank, players: ps.length, score: p.score, title: g.quiz.title || 'Untitled quiz', theme: themeOf(g.quiz.theme) };
}


/** A validated copy of a quiz with only known fields, trimmed to size. Throws if the quiz can't be played. */
export function cleanQuiz(quiz: Quiz): Quiz {
  const err = validateQuiz(quiz);
  if (err) throw new GameError(err, 400);
  // Hosting, challenge links and shared quizzes all come through here: nothing unsuitable goes on a big screen.
  const bad = quizProblem(quiz);
  if (bad) throw new GameError(`${bad} has a word that isn’t suitable for all ages. Please change it and try again.`, 400);
  const draw = quiz.mode === 'draw';
  const look = {
    theme: themeOf(quiz.theme),
    ...(({ effect, fall }) => ({ ...(effect !== 'none' ? { effect } : {}), ...(fall !== 'none' ? { fall } : {}) }))(effectsOf(quiz)),
  };
  const clamp = (n: unknown, lo: number, hi: number, d: number) => Math.min(hi, Math.max(lo, Math.round(Number(n)) || d));
  if (quiz.mode === 'act') {
    const words = shuffled(parseWords(quiz.act!.words.map(w => String(w ?? '')).join('\n')).slice(0, ACT_MAX_WORDS));
    if (words.length < ACT_MIN_WORDS) throw new GameError(`Add at least ${ACT_MIN_WORDS} words to act out`, 400);
    const rounds = clamp(quiz.act!.rounds, 2, 30, 8), time = clamp(quiz.act!.time, 30, 180, 60);
    return {
      mode: 'act', title: String(quiz.title || 'Act It Out').slice(0, 80), ...look, act: { words, rounds, time },
      questions: Array.from({ length: rounds }, () => ({ q: '', answers: [], correct: 0, time, kind: 'act' as const })),
    };
  }
  if (quiz.mode === 'most') {
    const time = clamp(quiz.most!.time, 10, 60, 20);
    const prompts = quiz.most!.prompts.map(p => String(p ?? '')).filter(p => p.trim()).slice(0, 30);
    return {
      mode: 'most', title: String(quiz.title || 'Most Likely To').slice(0, 80), ...look,
      questions: prompts.map(p => ({ q: mostQuestion(p), answers: [], correct: 0, time, kind: 'most' as const })),
    };
  }
  if (quiz.mode === 'who') {
    const w = quiz.who!;
    return {
      mode: 'who', title: String(quiz.title || 'Who Said It').slice(0, 80), ...look,
      who: {
        prompts: w.prompts.map(p => String(p ?? '').replace(/\s+/g, ' ').trim().slice(0, 120)).filter(Boolean).slice(0, 5),
        rounds: clamp(w.rounds, 3, 30, 10), time: clamp(w.time, 10, 60, 20),
      },
      questions: [],
    };
  }
  if (draw && quiz.questions.some(q => kindOf(q) !== 'draw')) throw new GameError('Every Draw & Guess round needs a word', 400);
  return {
    ...(draw ? { mode: 'draw' as const } : {}),
    title: String(quiz.title || (draw ? 'Draw & Guess' : 'Untitled quiz')).slice(0, 80),
    ...look,
    questions: quiz.questions.map((q): Question => {
      const image = validImage(q.image);
      const kind = kindOf(q);
      if (kind === 'who' || kind === 'act' || kind === 'most') throw new GameError('These rounds are made by the game itself', 400);
      if (kind === 'draw') {
        if (!draw) throw new GameError('Drawing rounds only work in a Draw & Guess game', 400);
        return { q: '', answers: [String(q.answers[0]).replace(/\s+/g, ' ').trim().slice(0, 40)], correct: 0, kind, time: Math.min(180, Math.max(30, Number(q.time) || 80)) };
      }
      return {
        q: String(q.q).slice(0, 240),
        answers: q.answers.map(a => String(a).trim().slice(0, 90)),
        correct: kind === 'choice' ? q.correct : 0,
        ...(kind !== 'choice' ? { kind } : {}),
        time: Math.min(120, Math.max(5, Number(q.time) || 20)),
        double: !!q.double,
        ...(image ? { image, ...(q.reveal ? { reveal: true } : {}) } : {}),
      };
    }),
  };
}

export async function createGame(quiz: Quiz, teamsIn?: unknown) {
  const clean = cleanQuiz(quiz);
  const teams = validTeams(teamsIn);

  // Housekeeping: drop games idle for 6 hours (their players go with them).
  await db().from('buzz_games').delete().lt('updated_at', new Date(Date.now() - 6 * 3600e3).toISOString());

  const hostToken = token();
  for (let attempt = 0; attempt < 8; attempt++) {
    const pin = String(crypto.randomInt(100000, 1000000));
    const { error } = await db().from('buzz_games').insert({ pin, host_token: hostToken, quiz: clean, teams });
    if (!error) return { pin, token: hostToken };
    if (error.code !== '23505') throw new Error(error.message); // 23505 = PIN taken, try another
  }
  throw new GameError('Could not allocate a PIN, try again', 503);
}

/**
 * Adds a player. `before` is the player this device already had in the game (its id and token), if any: someone who
 * went back to the join page and joined again is one person, so that earlier player is removed rather than left on
 * the list as a second, idle player.
 */
/** A quiz's mode if it's one of the party games. */
const partyMode = (m: unknown) => (['draw', 'who', 'act', 'most'] as const).find(x => x === m);
/** Which game a quiz is, for usage stats: its mode ('draw', 'who', 'act', 'most') or 'quiz'. Events from before games were tagged count as quiz. */
export const gameOf = (quiz: Pick<Quiz, 'mode'> | undefined | null): GameMode => partyMode(quiz?.mode) ?? 'quiz';

export async function join(pinIn: unknown, nameIn: unknown, before?: unknown) {
  const g = await mustGame(pinIn);
  // Players can join late, any time before the game is over (they start on 0 and play from the next question they see).
  if (g.state === 'end') throw new GameError('That game has finished');
  if (g.locked) throw new GameError('This game is locked');
  let name = String(nameIn ?? '').trim().replace(/\s+/g, ' ').slice(0, 16);
  if (!g.random_names) {
    if (!name) throw new GameError('Pick a nickname', 400);
    const bad = nameProblem(name);
    if (bad) throw new GameError(bad, 400);
  }

  // The device's earlier player in this game, if its id and token still match one.
  const prev = (before ?? {}) as { id?: unknown; token?: unknown };
  let replaced: string | null = null;
  if (typeof prev.id === 'string' && typeof prev.token === 'string') {
    const { data, error } = await db().from('buzz_players').select('id').eq('id', prev.id).eq('token', prev.token).eq('pin', g.pin).maybeSingle();
    fail(error);
    replaced = (data?.id as string | undefined) ?? null;
  }

  const { data: all, error: cErr } = await db().from('buzz_players').select('id, name, avatar, team').eq('pin', g.pin);
  fail(cErr);
  const taken = (all ?? []).filter(p => p.id !== replaced);
  // Checked before the earlier player is removed, so a taken nickname leaves this device still in the game.
  if (!g.random_names && taken.some(p => String(p.name).toLowerCase() === name.toLowerCase())) throw new GameError('That nickname is taken');
  const count = taken.length;
  if (count >= MAX_PLAYERS) throw new GameError('Game is full');

  // A random avatar nobody in this game has yet (any, once all are used).
  const used = new Set(taken.map(p => p.avatar));
  const free = Array.from({ length: avatarCount }, (_, i) => i).filter(i => !used.has(i));
  const pool = free.length ? free : Array.from({ length: avatarCount }, (_, i) => i);
  const avatar = pool[crypto.randomInt(pool.length)];

  if (replaced) {
    const { error } = await db().from('buzz_players').delete().eq('id', replaced).eq('pin', g.pin);
    fail(error);
  }

  const tok = token();
  const team = g.teams ? smallestTeam(g.teams, taken) : null;
  // A late joiner goes to the bottom of the standings until the next question is scored.
  const rank = g.state === 'lobby' ? 0 : count + 1;
  let id: string | undefined;
  for (let attempt = 0; !id; attempt++) {
    if (g.random_names) name = randomName();
    const { data, error } = await db().from('buzz_players').insert({ pin: g.pin, token: tok, name, avatar, team, rank, prev_rank: rank }).select('id').single();
    if (error?.code === '23505') {
      if (!g.random_names || attempt >= 8) throw new GameError('That nickname is taken');
      continue;
    }
    fail(error);
    id = data!.id as string;
  }
  // Host refetches; lobby phones just update their player count from the ping (no refetch storm).
  await notify(g.pin, { to: 'host', players: count + 1 });
  return { id, token: tok, pin: g.pin, avatar, name, game: gameOf(g.quiz) };
}

export async function setAvatar(pin: unknown, id: unknown, tok: unknown, avatar: unknown) {
  if (!validAvatar(avatar)) throw new GameError('Unknown avatar', 400);
  const { data, error } = await db().from('buzz_players').update({ avatar })
    .eq('id', String(id)).eq('token', String(tok)).eq('pin', String(pin ?? '')).select('id');
  fail(error);
  if (!data?.length) throw new GameError('Not in this game', 403);
  await notify(String(pin), { to: 'host' });
}

const ANSWER_ERRORS: Record<string, GameError> = {
  no_game: new GameError('No game with that PIN', 404),
  not_open: new GameError('Not open yet'),
  too_late: new GameError('Too late'),
  bad_choice: new GameError('Bad choice', 400),
  already: new GameError('Already answered'),
  not_in_game: new GameError('Not in this game', 403),
  drawer: new GameError('This one’s yours! Sit back and watch.'),
};

/**
 * Records an answer. One database call (buzz_answer) does the checks, the save, and ends the round if it was the last.
 * A typed answer or an order is checked here first (against the question it was given for) and saved as 0 (right) or 1 (wrong).
 */
export async function answer(pin: unknown, id: unknown, tok: unknown, sub: Submission) {
  const arrived = new Date(); // time the answer before any database round trip, so DB latency doesn't cost points
  const p = String(pin ?? '').trim();
  let choice = sub.choice, kind = 'choice', q: number | null = null;
  if (sub.text !== undefined || sub.order !== undefined) {
    const g = await mustGame(p);
    if (g.state !== 'question') throw ANSWER_ERRORS.too_late;
    const cur = currentQ(g);
    if (!checkedKinds.includes(kindOf(cur))) throw ANSWER_ERRORS.bad_choice;
    choice = choiceFor(cur, sub, shuffleSeed(g.pin, g.q_index));
    kind = kindOf(cur); q = g.q_index;
  }
  if (!Number.isInteger(choice)) throw ANSWER_ERRORS.bad_choice;
  const { data, error } = await db().rpc('buzz_answer', {
    p_pin: p, p_id: String(id), p_token: String(tok), p_choice: choice, p_arrived: arrived.toISOString(), p_q: q, p_kind: kind,
  });
  fail(error);
  if (data === 'ok') return notify(p, { to: 'host' });      // answer count changed
  if (data === 'ended') return notify(p, { to: 'all' });    // last answer: round scored, everyone moves on
  if (data === 'too_late') await notify(p, { to: 'all' });  // may have just closed an expired round
  throw ANSWER_ERRORS[data as string] ?? new Error(`Unexpected answer result: ${data}`);
}

export async function hostAction(pin: unknown, tok: unknown, action: unknown, playerId?: unknown) {
  const g = await mustGame(pin);
  if (g.host_token !== tok) throw new GameError('Not the host', 403);

  switch (action) {
    case 'start': {
      if (g.state !== 'lobby') throw new GameError('Already started');
      const { count } = await db().from('buzz_players').select('id', { count: 'exact', head: true }).eq('pin', g.pin);
      if (!count) throw new GameError('Wait for at least one player');
      if (g.quiz.mode === 'draw' && count < 2) throw new GameError('Draw & Guess needs at least two players: one draws, the others guess');
      if (g.quiz.mode === 'who' && count < WHO_MIN_PLAYERS) throw new GameError('Who Said It needs at least three players');
      if (g.quiz.mode === 'most' && count < MOST_MIN_PLAYERS) throw new GameError('Most Likely To needs at least three players');
      if (g.quiz.mode === 'act' && count < actMinPlayers(g.teams)) {
        throw new GameError(`Act It Out needs at least ${actMinPlayers(g.teams)} players${g.teams ? ': two in each team' : ''}`);
      }
      const ready = g.quiz.mode === 'who' ? await buildWhoRounds(g) : g;
      const r = await startQuestion(ready, 'lobby');
      logStart(ready, count);
      track('game_started', null, { meta: { pin: g.pin, players: count, questions: ready.quiz.questions.length, teams: g.teams ?? 0, game: gameOf(g.quiz) } });
      return r;
    }
    case 'skip':
      if (g.state === 'question') await endQuestion(g.pin, g.q_index);
      return;
    case 'pause':
    case 'resume': {
      // Stops the round's clock, or starts it again where it stopped. Between rounds nothing is timed, so there's nothing to do.
      if (g.state !== 'question' || !g.q_start || isPaused(g.q_start) === (action === 'pause')) return;
      // Already past the buzzer: let the round end instead of freezing it at zero.
      if (action === 'pause' && await expireIfDue(g, await loadPlayers(g.pin))) return;
      const { data, error } = await db().from('buzz_games')
        .update({ q_start: (action === 'pause' ? parked : resumed)(g.q_start), updated_at: new Date().toISOString() })
        .eq('pin', g.pin).eq('state', 'question').eq('q_index', g.q_index).eq('q_start', g.q_start).select('pin');
      fail(error);
      if (data?.length) await notify(g.pin, { to: 'all' });
      return;
    }
    case 'next':
      if (g.state === 'reveal') {
        const next: State = g.q_index + 1 >= g.quiz.questions.length ? 'end' : 'leaderboard';
        const { data, error } = await db().from('buzz_games').update({ state: next, updated_at: new Date().toISOString() })
          .eq('pin', g.pin).eq('state', 'reveal').eq('q_index', g.q_index).select('pin');
        fail(error);
        if (data?.length) {
          if (next === 'end') track('game_finished', null, { meta: { pin: g.pin, game: gameOf(g.quiz) } });
          await notify(g.pin, { to: 'all' });
          after(() => logReport(g.pin, next === 'end'));
        }
      } else if (g.state === 'leaderboard') {
        await startQuestion(g, 'leaderboard');
      }
      return;
    case 'kick': {
      const { error } = await db().from('buzz_players').delete().eq('id', String(playerId)).eq('pin', g.pin);
      fail(error);
      return notify(g.pin, { to: 'all' });
    }
    case 'lock':
    case 'names': {
      // Toggles: lock the game (any time), or random names (in the lobby, for people who join from then on).
      if (action === 'names' && g.state !== 'lobby') throw new GameError('Random names can only be changed in the lobby');
      const patch = action === 'lock' ? { locked: !g.locked } : { random_names: !g.random_names };
      const { error } = await db().from('buzz_games').update(patch).eq('pin', g.pin);
      fail(error);
      return notify(g.pin, { to: 'host' });
    }
    case 'extra': {
      // Toggles extra time for one player. Takes effect from the next question.
      const { data, error } = await db().from('buzz_players').select('extra').eq('id', String(playerId)).eq('pin', g.pin).maybeSingle();
      fail(error);
      if (!data) throw new GameError('No such player', 404);
      const { error: uErr } = await db().from('buzz_players').update({ extra: !data.extra }).eq('id', String(playerId)).eq('pin', g.pin);
      fail(uErr);
      return notify(g.pin, { to: 'all' });
    }
    case 'end': {
      if (g.state !== 'lobby') await logReport(g.pin, g.state === 'end', true); // before the game and its players go
      const { error } = await db().from('buzz_games').delete().eq('pin', g.pin);
      fail(error);
      return notify(g.pin, { to: 'all' });
    }
  }
  throw new GameError('Unknown action', 400);
}

// ---------- Who Said It ----------

function shuffled<T>(xs: T[]) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Saves a player's answers to the game's prompts (in the lobby; they can change them until the game starts). */
export async function saveWrites(pinIn: unknown, id: unknown, tok: unknown, answersIn: unknown) {
  const g = await mustGame(pinIn);
  if (g.quiz.mode !== 'who') throw new GameError('This game has nothing to write', 400);
  if (g.state !== 'lobby') throw new GameError('The game has started, so answers are locked in');
  const { data: p, error } = await db().from('buzz_players').select('id').eq('pin', g.pin).eq('id', String(id)).eq('token', String(tok)).maybeSingle();
  fail(error);
  if (!p) throw ANSWER_ERRORS.not_in_game;
  const list = Array.isArray(answersIn) ? answersIn : [];
  const rows = (g.quiz.who?.prompts ?? []).map((_, prompt) => ({
    pin: g.pin, player: p.id as string, prompt, text: String(list[prompt] ?? '').replace(/\s+/g, ' ').trim().slice(0, WHO_MAX),
  }));
  if (!rows.length || rows.some(r => !r.text)) throw new GameError('Answer every question', 400);
  if (rows.some(r => isNsfw(r.text))) throw new GameError(NSFW_MESSAGE, 400);
  const { error: uErr } = await db().from('buzz_writes').upsert(rows, { onConflict: 'player,prompt' });
  fail(uErr);
  await notify(g.pin, { to: 'host' });
  return { ok: true };
}

/** What each player has written: their answers by prompt. */
async function loadWrites(pin: string, player?: string) {
  let q = db().from('buzz_writes').select('player, prompt, text').eq('pin', pin);
  if (player) q = q.eq('player', player);
  const { data, error } = await q;
  fail(error);
  const by = new Map<string, string[]>();
  for (const w of data ?? []) {
    const list = by.get(w.player as string) ?? [];
    list[w.prompt as number] = w.text as string;
    by.set(w.player as string, list);
  }
  return by;
}

/**
 * Turns what the players wrote into the game's rounds, when the host starts. The suspects in every round are everyone
 * who wrote something, in alphabetical order so a name is easy to find; writers take turns, so nobody's answers come
 * up twice before everyone's has once.
 */
async function buildWhoRounds(g: GameRow): Promise<GameRow> {
  const who = g.quiz.who!;
  const [writes, ps] = await Promise.all([loadWrites(g.pin), loadPlayers(g.pin)]);
  const players = new Map(ps.map(p => [p.id, p]));
  const queues = shuffled([...writes].filter(([id]) => players.has(id)).map(([id, list]) =>
    shuffled(list.map((text, prompt) => ({ id, prompt, text })).filter(w => w.text && who.prompts[w.prompt]))).filter(q => q.length));
  if (queues.length < 2) throw new GameError('Wait until at least two players have written their answers');
  const suspects = queues.map(q => players.get(q[0].id)!).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  const picks: { id: string; prompt: number; text: string }[] = [];
  while (picks.length < who.rounds && queues.some(q => q.length)) {
    for (const q of queues) {
      const w = q.shift();
      if (w && picks.length < who.rounds) picks.push(w);
    }
  }
  const questions: Question[] = picks.map(w => ({
    kind: 'who', q: who.prompts[w.prompt], said: w.text, time: who.time,
    answers: suspects.map(s => s.name), faces: suspects.map(s => s.avatar),
    correct: suspects.findIndex(s => s.id === w.id), by: w.id,
  }));
  const quiz = { ...g.quiz, questions };
  const { data, error } = await db().from('buzz_games').update({ quiz, updated_at: new Date().toISOString() })
    .eq('pin', g.pin).eq('state', 'lobby').select('pin');
  fail(error);
  if (!data?.length) throw new GameError('Already started');
  return { ...g, quiz };
}

// ---------- Act It Out ----------

/** The actor marks word number `n` of their turn: guessed (by `by`, when there are no teams) or skipped. */
export async function actWord(pinIn: unknown, id: unknown, tok: unknown, n: unknown, ok: unknown, by: unknown) {
  const arrived = new Date(), pin = String(pinIn ?? '').trim();
  if (!Number.isInteger(n)) throw new GameError('Which word?', 400);
  const { data, error } = await db().rpc('buzz_act', {
    p_pin: pin, p_id: String(id), p_token: String(tok), p_n: n, p_ok: ok === true, p_by: typeof by === 'string' ? by : null, p_arrived: arrived.toISOString(),
  });
  fail(error);
  if (data === 'ok') await notify(pin, { to: 'host' });
  else if (data === 'ended' || data === 'too_late') await notify(pin, { to: 'all' });
  if (data === 'ok' || data === 'ended' || data === 'already') return { ok: true };
  if (data === 'not_actor') throw new GameError('Someone else is acting');
  throw ANSWER_ERRORS[data as string] ?? new Error(`Unexpected act result: ${data}`);
}

// ---------- views: what each screen is allowed to see ----------

/** Most Likely To: the places with the most votes, if anyone got enough (as buzz_end_question scores it). */
function crowned(votes: number[]) {
  const top = Math.max(0, ...votes);
  return top < MOST_MIN_VOTES ? [] : votes.flatMap((n, i) => (n === top ? [i] : []));
}

function hostView(g: GameRow, ps: PlayerRow[], written?: string[]): HostView {
  const v: HostView = {
    role: 'host', state: g.state, pin: g.pin, title: g.quiz.title, theme: themeOf(g.quiz.theme), ...effectsOf(g.quiz),
    ...(partyMode(g.quiz.mode) ? { mode: g.quiz.mode } : {}),
    qIndex: g.q_index, total: g.quiz.questions.length,
    players: ps.map(p => ({ id: p.id, name: p.name, avatar: p.avatar, score: p.score, ...(p.extra ? { extra: true } : {}) })),
    locked: !!g.locked, randomNames: !!g.random_names,
    nextImage: nextImage(g),
  };
  if (g.teams) {
    v.teams = g.teams;
    v.playerTeams = Object.fromEntries(ps.map(p => [p.id, p.team ?? 0]));
    if (g.state !== 'question') v.teamBoard = teamBoard(g.teams, ps);
  }
  if ((g.state === 'question' || g.state === 'reveal') && kindOf(currentQ(g)) === 'draw') {
    // Draw & Guess: the big screen never gets the word until the reveal, only blanks that fill in as time runs down.
    const q = currentQ(g), word = q.answers[0];
    const d = ps.find(p => p.id === g.drawer);
    const elapsed = g.state === 'question' ? (clock(g.q_start) - openAt(g)) / (q.time * 1000) : 1;
    const guessers = ps.filter(p => p.id !== g.drawer);
    v.question = { q: '', answers: [], time: q.time, kind: 'draw' };
    v.answered = guessers.filter(p => answeredNow(g, p)).length;
    v.draw = {
      drawer: d ? { id: d.id, name: d.name, avatar: d.avatar } : null,
      ...hintOf(word, elapsed, `${g.pin}:${g.q_index}`),
      guessed: guessers.filter(p => answeredNow(g, p)).map(p => p.id),
      ...(g.state === 'reveal' ? { word } : {}),
    };
    if (g.state === 'reveal') {
      v.distribution = [v.answered, guessers.length - v.answered];
      v.solution = [word];
    }
  } else if ((g.state === 'question' || g.state === 'reveal') && kindOf(currentQ(g)) === 'act') {
    // Act It Out: the big screen only gets words once they have been guessed; skipped ones may come round again.
    const q = currentQ(g), tally = q.tally ?? [], a = ps.find(p => p.id === g.drawer);
    v.question = { q: '', answers: [], time: q.time, kind: 'act' };
    v.act = {
      actor: a ? { id: a.id, name: a.name, avatar: a.avatar } : null, team: g.teams ? a?.team ?? null : null,
      got: tally.flatMap((t, i) => (t.ok ? [{ word: q.answers[i], ...(t.by ? { by: ps.find(p => p.id === t.by)?.name ?? '' } : {}) }] : [])),
      skipped: tally.filter(t => !t.ok).length,
    };
  } else if (g.state === 'question' || g.state === 'reveal') {
    const q = currentQ(g);
    const kind = kindOf(q);
    v.question = { q: q.q, answers: answersShown(q, shuffleSeed(g.pin, g.q_index)), time: q.time, double: q.double, image: q.image, reveal: q.reveal, ...(kind !== 'choice' ? { kind } : {}) };
    v.answered = ps.filter(p => answeredNow(g, p)).length;
    if (kind === 'who') v.who = { said: q.said, faces: q.faces };
    if (kind === 'most') v.most = { faces: q.faces ?? [] };
  }
  if (g.state === 'lobby' && g.quiz.mode === 'who') v.who = { prompts: g.quiz.who?.prompts ?? [], written: written ?? [] };
  if (g.state === 'question') {
    if (isPaused(g.q_start)) v.paused = true;
    v.remaining = Math.max(0, deadline(g) - clock(g.q_start));
    v.startsIn = Math.max(0, openAt(g) - clock(g.q_start));
    if (ps.some(p => p.extra)) v.extraLeft = Math.max(0, roundDeadline(g, ps) - clock(g.q_start));
  }
  if (g.state === 'reveal' && !v.draw && !v.act) {
    const q = currentQ(g);
    const checked = checkedKinds.includes(kindOf(q));
    v.correct = kindOf(q) === 'poll' ? -1 : q.correct;
    v.distribution = (checked ? [0, 1] : q.answers.map((_, i) => i)).map(i => ps.filter(p => answeredNow(g, p) && p.answer!.choice === i).length);
    if (checked) v.solution = q.answers;
    if (v.most) { v.correct = -1; v.most.crown = crowned(v.distribution); }
  }
  if (g.state === 'leaderboard' || g.state === 'end') {
    v.leaderboard = ranked(ps).slice(0, g.state === 'end' ? 10 : 5).map(p => ({
      name: p.name, avatar: p.avatar, score: p.score, streak: p.streak, gained: p.last?.points ?? 0,
      up: p.prev_rank ? p.prev_rank - p.rank : 0,
    }));
  }
  return v;
}

/** What buzz_player_view() returns: one phone's screen, without the rest of the quiz or the other players. */
interface LeanView {
  closed?: true; kicked?: true;
  game: { pin: string; state: State; q_index: number; q_start: string | null; teams: number; title: string | null; theme: string | null;
    effect: string | null; fall: string | null; total: number; question: Question | null; next_image: string | null;
    mode?: string | null; drawer?: string | null; drawer_name?: string | null; drawer_avatar?: number | null; drawer_team?: number | null; prompts?: string[] | null };
  me: Omit<PlayerRow, 'pin' | 'token' | 'prev_rank' | 'history'>;
  count: number; behind: { name: string; score: number } | null;
  teams: { team: number; total: number; n: number }[] | null; extra_waiting: boolean;
}

async function loadLean(pin: string, id: string, tok: string): Promise<LeanView> {
  const { data, error } = await db().rpc('buzz_player_view', { p_pin: pin, p_id: id, p_token: tok });
  fail(error);
  return data as LeanView;
}

function playerView(l: LeanView, mine?: string[]): PlayerView {
  const g = l.game, p = l.me, q = g.question;
  const open = g.q_start ? Date.parse(g.q_start) : 0;
  const answered = !!p.answer && p.answer.q === g.q_index;
  const v: PlayerView = {
    role: 'player', state: g.state, pin: g.pin, title: g.title ?? '', theme: themeOf(g.theme), ...effectsOf(g), name: p.name, avatar: p.avatar,
    score: p.score, rank: p.rank, playerCount: Number(l.count),
    qIndex: g.q_index, total: g.total, nextImage: g.next_image ?? undefined,
  };
  if (g.teams && p.team != null && l.teams) {
    const board = teamBoardFrom(g.teams, l.teams);
    const i = board.findIndex(t => t.team === p.team);
    if (i >= 0) v.team = { ...board[i], rank: i + 1, of: board.length };
  }
  v.mode = partyMode(g.mode);
  if (g.mode === 'who' && g.state === 'lobby') v.who = { prompts: g.prompts ?? [], mine: mine ?? [] };
  if (g.mode === 'who' && (g.state === 'question' || g.state === 'reveal') && q && kindOf(q) === 'who') {
    v.who = { said: q.said, faces: q.faces, me: g.drawer === p.id };
  }
  if ((g.state === 'question' || g.state === 'reveal') && q && kindOf(q) === 'draw') {
    // Only the drawer's phone gets the word while the round runs; everyone else gets blanks.
    const me = g.drawer === p.id, word = q.answers[0];
    v.draw = {
      drawer: g.drawer ? { id: g.drawer, name: g.drawer_name ?? '', avatar: g.drawer_avatar ?? 0 } : null,
      ...hintOf(word, 0, `${g.pin}:${g.q_index}`),
      me, ...(me || g.state === 'reveal' ? { word } : {}),
    };
  }
  if ((g.state === 'question' || g.state === 'reveal') && q && kindOf(q) === 'most') v.most = { faces: q.faces ?? [] };
  if ((g.state === 'question' || g.state === 'reveal') && q && kindOf(q) === 'act') {
    // Only the actor's phone gets the words.
    const me = g.drawer === p.id, team = g.teams ? g.drawer_team ?? null : null;
    v.act = {
      actor: g.drawer ? { id: g.drawer, name: g.drawer_name ?? '', avatar: g.drawer_avatar ?? 0 } : null,
      team, me, side: team == null || team === p.team,
      ...(me && g.state === 'question' ? {
        words: q.answers, n: q.tally?.length ?? 0,
        ...(g.teams ? {} : { guessers: (q.ids ?? []).map((id, i) => ({ id, name: q.names?.[i] ?? '', avatar: q.faces?.[i] ?? 0 })) }),
      } : {}),
    };
  }
  if (g.state === 'question' && isPaused(g.q_start)) v.paused = true;
  if (g.state === 'question' && q && kindOf(q) === 'act') {
    v.question = { q: '', answers: [], kind: 'act' };
    v.remaining = Math.max(0, open + q.time * 1000 * (p.extra ? EXTRA : 1) - clock(g.q_start));
    v.startsIn = Math.max(0, open - clock(g.q_start));
    v.myAnswer = null;
  } else if (g.state === 'question' && q && kindOf(q) === 'draw') {
    v.question = { q: '', answers: [], kind: 'draw' };
    v.remaining = Math.max(0, open + q.time * 1000 * (p.extra ? EXTRA : 1) - clock(g.q_start));
    v.startsIn = Math.max(0, open - clock(g.q_start));
    if (p.extra) v.extra = true;
    v.myAnswer = answered ? -1 : null;
  } else if (g.state === 'question' && q) {
    const kind = kindOf(q);
    v.question = {
      q: q.q, answers: answersShown(q, shuffleSeed(g.pin, g.q_index)), double: q.double, ...(kind !== 'choice' ? { kind } : {}),
      ...(q.image ? { image: q.image, ...(q.reveal ? { reveal: true } : {}) } : {}),
    };
    v.remaining = Math.max(0, open + q.time * 1000 * (p.extra ? EXTRA : 1) - clock(g.q_start));
    v.startsIn = Math.max(0, open - clock(g.q_start));
    if (p.extra) v.extra = true;
    // Typed answers and orders are already marked right or wrong: keep that for the reveal.
    v.myAnswer = answered ? (checkedKinds.includes(kind) ? -1 : p.answer!.choice) : null;
  }
  if (g.state === 'reveal' || g.state === 'leaderboard' || g.state === 'end') {
    v.last = p.last; v.streak = p.streak;
    if (g.state === 'reveal' && q) {
      const kind = kindOf(q);
      v.correct = kind === 'poll' || kind === 'most' ? -1 : q.correct;
      v.answers = kind === 'act' ? [] : q.answers; v.myAnswer = answered ? p.answer!.choice : null;
      if (kind !== 'choice') v.kind = kind;
      if (solvedKinds.includes(kind)) v.solution = q.answers;
    }
    if (l.behind) v.behind = { name: l.behind.name, by: l.behind.score - p.score };
  }
  return v;
}

/** The current view for one screen. Also ends an expired question, so timers need no background job. */
export async function getView(params: URLSearchParams): Promise<HostView | PlayerView | { state: 'closed' | 'kicked' }> {
  const pin = String(params.get('pin') ?? '').trim();
  if (params.get('role') !== 'host') {
    // Phones take the lean path: up to 500 of them refresh at once when a round changes.
    const id = String(params.get('id') ?? ''), tok = String(params.get('token') ?? '');
    let l = await loadLean(pin, id, tok);
    if (l.closed) return { state: 'closed' };
    if (l.kicked) return { state: 'kicked' };
    const g = l.game;
    if (g.state === 'question' && g.question && g.q_start &&
        clock(g.q_start) > Date.parse(g.q_start) + g.question.time * 1000 * (l.extra_waiting ? EXTRA : 1) + GRACE_MS) {
      await endQuestion(pin, g.q_index);
      l = await loadLean(pin, id, tok);
      if (l.closed) return { state: 'closed' };
      if (l.kicked) return { state: 'kicked' };
    }
    // Who Said It lobby: what this player has written so far.
    const mine = l.game.mode === 'who' && l.game.state === 'lobby' ? (await loadWrites(pin, id)).get(id) : undefined;
    return playerView(l, mine);
  }

  // Game and players in parallel: one database round trip instead of two.
  let [g, ps] = await Promise.all([loadGame(pin), loadPlayers(pin)]);
  if (!g || params.get('token') !== g.host_token) return { state: 'closed' };
  if (await expireIfDue(g, ps)) [g, ps] = await Promise.all([loadGame(pin), loadPlayers(pin)]);
  if (!g) return { state: 'closed' };
  if (g.quiz.mode === 'who' && g.state === 'lobby') {
    // Who has answered every prompt.
    const n = g.quiz.who?.prompts.length ?? 0, writes = await loadWrites(pin);
    return hostView(g, ps, [...writes].filter(([, list]) => list.filter(Boolean).length >= n).map(([id]) => id));
  }
  return hostView(g, ps);
}

// ---------- analytics ----------

const mean = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

/** The host's report for a game: per-question and per-player results. Host only. */
export async function getAnalytics(pin: unknown, tok: unknown): Promise<GameAnalytics> {
  const g = await mustGame(pin);
  if (g.host_token !== tok) throw new GameError('Not the host', 403);
  return buildReport(g, await loadPlayers(g.pin, true));
}

/** The results report for a game and its players (with their answer history). */
function buildReport(g: GameRow, ps: PlayerRow[]): GameAnalytics {  // Questions that have been scored: all up to the current one, unless it's still open.
  const scored = g.state === 'lobby' ? 0 : g.state === 'question' ? g.q_index : g.q_index + 1;

  const questions = g.quiz.questions.slice(0, scored).map((q, i) => ({ q, i })).filter(({ q }) => kindOf(q) !== 'poll').map(({ q, i }) => {
    if (kindOf(q) === 'act') {
      // A turn of Act It Out: out of the words that came up, how many were guessed.
      const tally = q.tally ?? [], got = tally.filter(t => t.ok).length;
      return {
        q: `${q.actor ?? 'Someone'} acted`, answers: ['Guessed', 'Skipped'], correct: 0, double: undefined, time: q.time, counts: [got, tally.length - got],
        answered: tally.length, correctCount: got, missed: 0, players: tally.length, avgMs: null, fastest: null,
      };
    }
    const checked = solvedKinds.includes(kindOf(q)), draw = kindOf(q) === 'draw';
    // A drawing round is about the guessers: the drawer's own row is left out (so is a Who Said It writer's).
    const rows = ps.map(p => ({ p, h: (p.history ?? []).find(h => h.q === i) })).filter(r => r.h && !r.h.drawer);
    const answered = rows.filter(r => r.h!.choice != null);
    const right = answered.filter(r => r.h!.correct);
    const fastest = right.reduce<{ name: string; ms: number } | null>(
      (best, r) => (best && best.ms <= r.h!.ms! ? best : { name: r.p.name, ms: r.h!.ms! }), null);
    if (kindOf(q) === 'most') {
      // "Right" is voting with the room; the winner is whoever got the most votes.
      const counts = q.answers.map((_, c) => answered.filter(r => r.h!.choice === c).length);
      return {
        q: q.q, answers: q.answers, correct: crowned(counts)[0] ?? -1, double: undefined, time: q.time, counts,
        answered: answered.length, correctCount: right.length, missed: rows.length - answered.length, players: rows.length,
        avgMs: mean(answered.map(r => r.h!.ms!)), fastest: null,
      };
    }
    return {
      q: draw ? `Draw: ${q.answers[0]}` : kindOf(q) === 'who' ? `${q.q} “${q.said}”` : q.q,
      answers: draw ? ['Guessed it', 'Missed it'] : checked ? [kindOf(q) === 'order' ? 'Right order' : `Right (${q.answers[0]})`, 'Wrong'] : q.answers, correct: q.correct, double: q.double, time: q.time,
      counts: (checked ? [0, 1] : q.answers.map((_, c) => c)).map(c => answered.filter(r => r.h!.choice === c).length),
      answered: answered.length, correctCount: right.length, missed: rows.length - answered.length, players: rows.length,
      avgMs: mean(answered.map(r => r.h!.ms!)), fastest,
    };
  });

  const players = ranked(ps).map((p, i) => {
    const hist = [...(p.history ?? [])].filter(h => !h.drawer).sort((a, b) => a.q - b.q); // drawing isn't answering
    let run = 0, bestStreak = 0;
    for (const h of hist) { run = h.correct ? run + 1 : 0; bestStreak = Math.max(bestStreak, run); }
    const answered = hist.filter(h => h.choice != null);
    return {
      name: p.name, avatar: p.avatar, rank: i + 1, score: p.score,
      correct: hist.filter(h => h.correct).length, answered: answered.length,
      avgMs: mean(answered.map(h => h.ms!)), bestStreak,
    };
  });

  const total = questions.reduce((a, q) => a + q.players, 0);
  const rate = (q: (typeof questions)[number]) => (q.players ? q.correctCount / q.players : 0);
  const byRate = questions.map((q, i) => ({ i, r: rate(q) })).sort((a, b) => a.r - b.r);
  return {
    title: g.quiz.title,
    summary: {
      players: ps.length, questions: questions.length,
      accuracy: total ? questions.reduce((a, q) => a + q.correctCount, 0) / total : 0,
      avgMs: mean(ps.flatMap(p => (p.history ?? []).filter(h => h.q < scored && h.ms != null).map(h => h.ms!))),
      hardest: byRate.length > 1 ? byRate[0].i : null,
      easiest: byRate.length > 1 ? byRate[byRate.length - 1].i : null,
    },
    questions, players,
  };
}

// ---------- game log, for the admin dashboard ----------
// Live games and their players are deleted when a game ends. Admin keeps a record of each game that starts: its title,
// questions, and the results report (nicknames, scores, how each question went), for LOG_DAYS days.

const LOG_DAYS = 90;
const LOG_TABLE = 'buzz_game_log';

/** Records a game that has just started (after the response is sent). Also clears records past LOG_DAYS. */
function logStart(g: GameRow, players: number) {
  after(async () => {
    try {
      const old = await db().from(LOG_TABLE).delete().lt('started_at', new Date(Date.now() - LOG_DAYS * 86_400_000).toISOString());
      if (old.error) throw old.error;
      const { error } = await db().from(LOG_TABLE).insert({
        pin: g.pin, game: gameOf(g.quiz), title: g.quiz.title ?? '', teams: g.teams ?? 0, players, questions: g.quiz.questions,
      });
      if (error) throw error;
    } catch (e) { console.error('game log: start', (e as Error).message ?? e); }
  });
}

/**
 * Saves the game's results report so far to its record: after each question, and when the host ends the game.
 * `ended`: the host closed the game, so the record is complete. Never throws: a game must never fail over its record.
 */
async function logReport(pin: string, finished: boolean, ended = false) {
  try {
    const g = await loadGame(pin);
    if (!g || g.state === 'lobby') return;
    const report = buildReport(g, await loadPlayers(pin, true));
    const now = new Date().toISOString();
    // These games fill in their rounds as they go, so the record's questions are refreshed too.
    const grows = g.quiz.mode === 'act' || g.quiz.mode === 'most';
    const patch: Record<string, unknown> = { report, updated_at: now, ...(grows ? { questions: g.quiz.questions } : {}), ...(finished ? { finished: true } : {}), ...(finished || ended ? { ended_at: now } : {}) };
    // The latest record for this PIN from the last day: PINs are reused, but not while a game is live.
    const { error } = await db().from(LOG_TABLE).update(patch).eq('pin', pin)
      .gt('started_at', new Date(Date.now() - 86_400_000).toISOString()).is('ended_at', null);
    if (error) throw error;
  } catch (e) { console.error('game log: report', (e as Error).message ?? e); }
}
