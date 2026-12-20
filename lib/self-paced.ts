// Marking one question for someone playing at their own pace: challenge links (lib/challenge.ts) and Play solo
// (lib/solo.ts). Server only, as it sees the right answers. Timed and scored exactly like a live game.
import crypto from 'crypto';
import { GameError } from './game';
import { answersShown, checkedKinds, choiceFor, kindOf, points, type Submission } from './kinds';
import type { Question, QuestionKind } from './types';

/** An answer this late still counts: it was on its way when the clock ran out. */
export const GRACE_MS = 300;

export interface RunResult { q: number; correct: boolean; points: number; bonus: number; missed?: boolean; poll?: boolean; choice?: number | null }
export interface Mark { q: number; correct: boolean; points: number; ms: number | null }
export interface ShownQuestion { q: string; answers: string[]; double?: boolean; kind?: QuestionKind; image?: string; time: number }
export type ShownResult = RunResult & { answers: string[]; correctIndex: number; solution?: string[]; kind?: QuestionKind };

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
export const shortId = (n: number) => Array.from(crypto.randomBytes(n), b => ALPHABET[b % ALPHABET.length]).join('');

/** Nobody answered in time. */
export function missed(q: Question, qi: number, streak: number) {
  const poll = kindOf(q) === 'poll';
  const last: RunResult = { q: qi, correct: false, points: 0, bonus: 0, missed: true, poll, choice: null };
  return { last, mark: { q: qi, correct: false, points: 0, ms: null } as Mark, gained: 0, streak: poll ? streak : 0 };
}

/** Marks an answer that arrived `ms` after the question opened. */
export function judge(q: Question, qi: number, sub: Submission, seed: string, ms: number, streak: number) {
  const choice = choiceFor(q, sub, seed);
  if (choice === null) throw new GameError('Bad choice', 400);
  const kind = kindOf(q);
  const poll = kind === 'poll';
  const correct = !poll && choice === q.correct;
  const { gained, bonus } = correct ? points(ms, q.time, q.double, streak) : { gained: 0, bonus: 0 };
  const last: RunResult = { q: qi, correct, points: gained, bonus, poll, choice: checkedKinds.includes(kind) ? null : choice };
  const mark: Mark = { q: qi, correct, points: gained, ms: Math.round(Math.min(ms, q.time * 1000)) };
  return { last, mark, gained, streak: poll ? streak : correct ? streak + 1 : 0 };
}

/** What a phone may see while answering: no right answer. */
export function shownQuestion(q: Question, seed: string): ShownQuestion {
  const kind = kindOf(q);
  return { q: q.q, answers: answersShown(q, seed), double: q.double, time: q.time, ...(q.image ? { image: q.image } : {}), ...(kind !== 'choice' ? { kind } : {}) };
}

/** What it sees afterwards. */
export function shownResult(q: Question, last: RunResult): ShownResult {
  const kind = kindOf(q);
  return {
    ...last, answers: q.answers, correctIndex: kind === 'poll' ? -1 : q.correct,
    ...(kind !== 'choice' ? { kind } : {}), ...(checkedKinds.includes(kind) ? { solution: q.answers } : {}),
  };
}
