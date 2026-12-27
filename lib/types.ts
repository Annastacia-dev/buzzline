import type { ThemeId } from './themes';
import type { EffectId, FallId } from './effect-ids';

export type State = 'lobby' | 'question' | 'reveal' | 'leaderboard' | 'end';

/** Every question shows for READY_MS (with a 3-2-1) before answers open. */
export const READY_MS = 3000;
/** The first question also waits INTRO_MS before that, behind a "get ready" countdown after Start game. */
export const INTRO_MS = 10000;

/**
 * `image`: optional picture shown with the question, a URL in Buzzline's image bucket (see lib/images.ts).
 * `reveal`: the picture starts behind a grid of tiles that clear while the question runs (lib/reveal.tsx).
 */
export type QuestionKind = 'choice' | 'type' | 'order' | 'poll' | 'draw' | 'who' | 'act' | 'most';
/**
 * `kind`: how players answer (lib/kinds.ts). Default 'choice'. For 'type' the answers are the accepted spellings,
 * for 'order' the items in the right order, and for 'poll' there is no right answer. `correct` is 0 for those.
 */
export interface Question {
  q: string; answers: string[]; correct: number; time: number; double?: boolean; image?: string; reveal?: boolean; kind?: QuestionKind;
  /** Who Said It ('who') rounds: q is the prompt, `said` the answer someone wrote, `answers` the players' names, `faces`
   *  their avatars, `correct` the writer's place in that list and `by` their id (never sent to phones). */
  said?: string; faces?: number[]; by?: string;
  /** Act It Out ('act') rounds: `answers` are this turn's words in order, `tally` how each one so far went, `actor` who acted.
   *  Without teams, `names`, `faces` and `ids` are the players who can guess. */
  tally?: { ok: boolean; by?: string | null }[]; actor?: string; names?: string[];
  /** Players' ids. For Most Likely To ('most'), in `answers` order: its answers are the players' names. */
  ids?: string[];
  /** Solo Draw & Guess: which saved drawing this is, and who drew it (lib/solo-draw.ts). */
  drawing?: { id: string; name: string; avatar: number };
}
/**
 * `from`: the share id or pack this quiz was opened from, so opening the same link twice doesn't add it twice.
 * `updated`: when it was last changed in the studio (ms), so sync links keep the newest copy.
 */
/** `plays`: the ids of this quiz's games that were hosted to the end (lib/plays.ts). */
/** `folder`: the name of the studio folder it's filed in (none: not in a folder). */
/** `mode`: 'draw' for a Draw & Guess game, whose rounds are 'draw' questions (the word is answers[0]). */
/** 'who' for Who Said It: no questions until the game starts; they're built from what players wrote for `who.prompts`. */
/** 'act' for Act It Out (words in `act`), 'most' for Most Likely To (prompts in `most`): the server makes their rounds. */
export type GameMode = 'quiz' | 'draw' | 'who' | 'act' | 'most';
export interface WhoSetup { prompts: string[]; rounds: number; time: number }
/** `words` still to come, in order; `used` the ones guessed already, in case the words run out. */
export interface ActSetup { words: string[]; used?: string[]; rounds: number; time: number }
export interface MostSetup { prompts: string[]; time: number }
export interface Quiz { mode?: GameMode; who?: WhoSetup; act?: ActSetup; most?: MostSetup; id?: string; plays?: string[]; folder?: string; title: string; questions: Question[]; theme?: ThemeId; effect?: EffectId; fall?: FallId; from?: string; updated?: number }

/** A team in team mode: its number (0–3), name, and score, the average of its players' scores. */
export interface TeamScore { team: number; name: string; emoji: string; score: number; players: number }

export interface HostView {
  role: 'host'; state: State; pin: string; title: string; theme: ThemeId; effect?: EffectId; fall?: FallId; qIndex: number; total: number;
  players: { id: string; name: string; avatar: number; score: number; extra?: boolean }[];
  /** Nobody else can join; players get random names instead of choosing their own. */
  locked: boolean; randomNames: boolean;
  question?: { q: string; answers: string[]; time: number; double?: boolean; image?: string; reveal?: boolean; kind?: QuestionKind };
  answered?: number; remaining?: number; startsIn?: number;
  /** The host paused the round: `remaining` and the other times stand still. */
  paused?: boolean;
  /** Time left for players with extra time, once the normal time has run out. */
  extraLeft?: number;
  /** The next question's picture, so the screen can download it before it is needed. */
  nextImage?: string;
  /** At the reveal. For type and order questions `distribution` is [right, wrong] and `solution` the accepted answers or the right order. */
  correct?: number; distribution?: number[]; solution?: string[];
  /** Team mode only: the number of teams, each player's team, and the standings. */
  teams?: number; playerTeams?: Record<string, number>; teamBoard?: TeamScore[];
  leaderboard?: { name: string; avatar: number; score: number; streak: number; gained: number; up: number }[];
  /** Draw & Guess rounds: who is drawing, the word as blanks (letters appear as time runs down), and who has guessed it. */
  draw?: DrawInfo & { guessed: string[] };
  /** Who Said It. In the lobby: the prompts and who has written their answers. In a round: what was said and the
   *  players' avatars (in `question.answers` order); at the reveal, `correct` is the writer. */
  who?: { prompts?: string[]; written?: string[]; said?: string; faces?: number[] };
  /** Act It Out: who is acting, for which team, and the words guessed so far (by whom, without teams). */
  act?: ActInfo & { got: { word: string; by?: string }[]; skipped: number };
  /** Most Likely To: the players' avatars (in `question.answers` order) and, at the reveal, the places of whoever won the vote. */
  most?: { faces: number[]; crown?: number[] };
  mode?: GameMode;
}

/** A Draw & Guess round: who draws, and the word as blanks ("_ _ _"), or the word itself for the drawer and at the reveal. */
export interface DrawInfo { drawer: { id: string; name: string; avatar: number } | null; hint: string; letters: number; word?: string }

/** An Act It Out round: the actor, and their team's number in team mode. */
export interface ActInfo { actor: { id: string; name: string; avatar: number } | null; team: number | null }

export interface PlayerView {
  role: 'player'; state: State; pin: string; title: string; theme: ThemeId; effect?: EffectId; fall?: FallId; name: string; avatar: number;
  score: number; rank: number; playerCount: number; qIndex: number; total: number;
  question?: { q: string; answers: string[]; double?: boolean; kind?: QuestionKind; image?: string; reveal?: boolean };
  remaining?: number; startsIn?: number; myAnswer?: number | null;
  /** The host paused the round: the times stand still and answers are closed. */
  paused?: boolean;
  /** This player has extra time (1.5x); `remaining` already includes it. */
  extra?: boolean;
  /** The next question's picture, so the phone can download it before it is needed. */
  nextImage?: string;
  /** `drawer`: this player drew the round, and `guessed` of `of` players got it. */
  /** Who Said It: `who` when this player wrote the round's answer; `fooled` of `of` guessed someone else. */
  last?: { correct: boolean; points: number; bonus: number; missed?: boolean; poll?: boolean; drawer?: boolean; guessed?: number; of?: number; who?: boolean; fooled?: number;
    /** Act It Out: `words` guessed that scored for this player; `actor` when they acted, `side` when their team did. */
    act?: boolean; words?: number; actor?: boolean; side?: boolean;
    /** Most Likely To: voted with the room, was crowned, got this many votes, and the places of whoever was crowned. */
    most?: boolean; agreed?: boolean; crowned?: boolean; votes?: number; crown?: number[] } | null;
  streak?: number; correct?: number; answers?: string[]; kind?: QuestionKind; solution?: string[];
  /** Team mode only: this player's team and where it stands. */
  team?: TeamScore & { rank: number; of: number };
  behind?: { name: string; by: number };
  /** Draw & Guess: the round's drawer and hint; `me` when this phone is drawing (then `word` is set). */
  draw?: DrawInfo & { me: boolean };
  /** Who Said It. In the lobby: the prompts and what this player wrote. In a round: what was said, the avatars,
   *  and `me` when this player wrote it. */
  who?: { prompts?: string[]; mine?: string[]; said?: string; faces?: number[]; me?: boolean };
  /** Act It Out: `me` when this phone is acting (then `words` are the turn's words, `n` how many are done, and without
   *  teams `guessers` who can have guessed); `side` when this player is one of those guessing. */
  act?: ActInfo & { me: boolean; side: boolean; words?: string[]; n?: number; guessers?: { id: string; name: string; avatar: number }[] };
  /** Most Likely To: the players' avatars, in `question.answers` order. */
  most?: { faces: number[] };
  mode?: GameMode;
}

/** Terminal messages pushed when a game ends or a player is removed. */
export type EndView = { state: 'closed' | 'kicked' };

/** End-of-game report for the host. Times in ms. Only scored questions are included. */
export interface GameAnalytics {
  title: string;
  summary: { players: number; questions: number; accuracy: number; avgMs: number | null; hardest: number | null; easiest: number | null };
  questions: {
    q: string; answers: string[]; correct: number; double?: boolean; time: number;
    counts: number[];          // players per answer
    answered: number; correctCount: number; missed: number; players: number;
    avgMs: number | null;      // over players who answered
    fastest: { name: string; ms: number } | null; // fastest correct answer
  }[];
  players: {
    name: string; avatar: number; rank: number; score: number;
    correct: number; answered: number; avgMs: number | null; bestStreak: number;
  }[];
}
