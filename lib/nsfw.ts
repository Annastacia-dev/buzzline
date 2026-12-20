// The NSFW check for text in every game: what hosts write (quiz questions and answers, words to draw, questions to
// answer) and what players type (answers that go on the big screen). Anything here can end up in front of a class.
//
// Nicknames use the stricter filter in lib/names.ts, which also catches words run together ("xxfuckxx"). This one has to
// let real quiz content through ("Hitler", "Moby Dick", "cocktail", "penis" in a biology quiz, "blue tits"), so it
// only matches whole words that are swearing, slurs or sexual, with common endings and disguises ("sh1t", "f*ck").
// Pictures are checked separately, by Claude (lib/moderate.ts); AI-written content by the AI itself (lib/generate.ts).
import type { Quiz } from './types';

// Word stems: matched at the start of a word, with any ending ("fucking", "shitty", "wankers").
const STEMS = [
  'fuck', 'fck', 'motherf', 'shit', 'bullshit', 'cunt', 'bitch', 'biatch', 'twat', 'wank', 'whore', 'slut', 'nigger', 'nigga',
  'faggot', 'porn', 'dildo', 'jizz', 'blowjob', 'handjob', 'asshole', 'arsehole', 'dickhead', 'bellend', 'cocksuck', 'horny', 'orgasm',
  'masturbat', 'paedo', 'pedophil', 'paedophil', 'rapist', 'tranny', 'wetback', 'retarded', 'bollocks',
];
// Whole words only: short ones that are also the start of innocent words ("cockatoo", "cum laude" is rare enough).
// Left out on purpose, as quizzes use them innocently: sex (biology), naked (eye), nude (art), tits (birds), knob (door),
// dyke (geography), Nazis (history), hoe (garden), cum (laude), ass (donkey), crap, prick.
const WORDS = [
  'cock', 'cocks', 'pussy', 'pussies', 'titties', 'boobs', 'boobies', 'fag', 'fags', 'kike', 'chink', 'spic', 'coon',
  'retard', 'retards', 'kys', 'milf', 'thot', 'anal', 'sexy', 'nudes', 'stfu', 'wtf', 'piss', 'pissed', 'skank',
];
// Phrases, checked with the spaces taken out.
const PHRASES = ['killyourself', 'killurself', 'gokillyourself', 'suckmy', 'blowme'];
// Innocent words that start with a stem.
const ALLOWED = ['shitake', 'shiitake', 'cocktail', 'cockatoo', 'cockatiel', 'cockney', 'cockpit', 'cockroach', 'cockerel', 'cocker', 'shagbark',
  'scunthorpe'];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '!': 'i', '|': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '8': 'b', '9': 'g', '+': 't', '*': 'u' };

/** Lower case, accents off, look-alike digits and symbols turned into letters, letters repeated 3+ times squashed. */
function plain(s: string) {
  return s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/[0-9!|@$+*]/g, c => LEET[c] ?? c)
    .replace(/(\p{L})\1{2,}/gu, '$1');
}

/** Whether a piece of text has swearing, a slur or sexual content in it. */
export function isNsfw(text: string): boolean {
  const words = plain(text).split(/[^a-z]+/).filter(Boolean);
  if (words.some(w => WORDS.includes(w) || (STEMS.some(s => w.startsWith(s)) && !ALLOWED.some(a => w.startsWith(a))))) return true;
  // Spaced-out spellings ("f u c k") and phrases: the text run together, minus allowed words.
  let joined = words.join('');
  for (const a of ALLOWED) joined = joined.split(a).join('');
  if (PHRASES.some(p => joined.includes(p))) return true;
  const singles = words.every(w => w.length === 1);
  return singles && words.length >= 3 && STEMS.some(s => s.length >= 4 && joined.includes(s));
}

/** The message shown when something is refused. */
export const NSFW_MESSAGE = 'Please keep it friendly: everything here can end up on the big screen';

/**
 * The first piece of a quiz or game setup that isn't suitable, described for the host ("Question 3: …"), or null.
 * Covers titles, questions, answers, words to draw or act out, and the Who Said It and Most Likely To questions.
 */
export function quizProblem(quiz: Pick<Quiz, 'title' | 'questions' | 'who' | 'act' | 'most'>): string | null {
  if (quiz.title && isNsfw(String(quiz.title))) return 'The title';
  for (const [i, q] of (quiz.questions ?? []).entries()) {
    const n = q.kind === 'draw' ? `Word ${i + 1}` : `Question ${i + 1}`;
    if (isNsfw(String(q.q ?? ''))) return n;
    if ((q.answers ?? []).some(a => isNsfw(String(a ?? '')))) return q.kind === 'draw' ? n : `An answer to question ${i + 1}`;
  }
  const word = (quiz.act?.words ?? []).findIndex(w => isNsfw(String(w ?? '')));
  if (word >= 0) return `Word ${word + 1}`;
  const bad = (quiz.who?.prompts ?? quiz.most?.prompts ?? []).findIndex(p => isNsfw(String(p ?? '')));
  return bad >= 0 ? `Question ${bad + 1}` : null;
}
