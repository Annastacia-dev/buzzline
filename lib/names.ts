// Nicknames: a filter for rude ones, and friendly random names for hosts who'd rather nobody picks their own.
import crypto from 'crypto';

const ADJECTIVES = [
  'Brave', 'Bouncy', 'Bright', 'Cheeky', 'Clever', 'Cosy', 'Curious', 'Daring', 'Dizzy', 'Fluffy', 'Fuzzy', 'Gentle',
  'Giddy', 'Happy', 'Jolly', 'Lucky', 'Mighty', 'Nifty', 'Plucky', 'Quick', 'Quirky', 'Shiny', 'Snappy', 'Sneaky',
  'Sparkly', 'Speedy', 'Sunny', 'Swift', 'Tiny', 'Witty', 'Zesty', 'Zippy',
];
const ANIMALS = [
  'Otter', 'Panda', 'Koala', 'Fox', 'Owl', 'Penguin', 'Badger', 'Hedgehog', 'Llama', 'Gecko', 'Puffin', 'Walrus',
  'Moose', 'Lemur', 'Toucan', 'Beaver', 'Dolphin', 'Ferret', 'Hamster', 'Kitten', 'Lynx', 'Narwhal', 'Octopus', 'Panther',
  'Rabbit', 'Raccoon', 'Seal', 'Sloth', 'Tiger', 'Turtle', 'Yak', 'Zebra',
];

/** "Adjective Animal", at most 16 characters. */
export function randomName() {
  for (;;) {
    const n = `${ADJECTIVES[crypto.randomInt(ADJECTIVES.length)]} ${ANIMALS[crypto.randomInt(ANIMALS.length)]}`;
    if (n.length <= 16) return n;
  }
}

// Words caught anywhere in a name, even run together with others ("xxfuckxx").
const ANYWHERE = [
  'fuck', 'fck', 'shit', 'bitch', 'biatch', 'cunt', 'twat', 'wank', 'bollock', 'bastard', 'whore', 'slut',
  'pussy', 'penis', 'vagina', 'boob', 'porn', 'dildo', 'cock', 'jizz', 'nigger', 'nigga', 'faggot', 'retard', 'rapist',
  'molest', 'pedo', 'paedo', 'hitler', 'kkk', 'killyourself', 'motherf', 'asshole', 'arsehole', 'blowjob',
  'handjob', 'tranny', 'wetback', 'horny', 'orgasm', 'testicle',
];
// Short words that hide inside innocent ones (class, Dickens, Titus, Essex): only caught as a whole word.
const WHOLE = ['ass', 'arse', 'cum', 'sex', 'tit', 'tits', 'dick', 'fag', 'rape', 'piss', 'crap', 'damn', 'hoe', 'nob', 'knob', 'poo', 'butt', 'balls', 'gay', 'lesbo', 'homo', 'wtf', 'stfu', 'milf', 'thot', 'coon',
  'fuk', 'nazi', 'kys', 'chink', 'spic', 'kike', 'dyke', 'anal', 'semen'];
// Nor these, for names that happen to contain a caught word.
const ALLOWED = ['scunthorpe', 'cockatoo', 'cockatiel', 'peacock', 'woodcock', 'hancock', 'shitake', 'shiitake', 'hitchcock', 'torpedo', 'therapist'];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '!': 'i', '|': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '8': 'b', '9': 'g', '+': 't' };

const letters = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/[0-9!|@$+]/g, c => LEET[c] ?? c);

/** Why a nickname can't be used, or null if it's fine. */
export function nameProblem(name: string): string | null {
  const words = letters(name).split(/[^a-z]+/).filter(Boolean);
  const squash = (s: string) => s.replace(/(.)\1+/g, '$1'); // "fuuuck" -> "fuck"
  // The whole name run together, with and without repeated letters squashed, minus allowed words.
  let joined = words.join('');
  for (const ok of ALLOWED) joined = joined.split(ok).join(' ');
  const forms = [joined, squash(joined)];
  const bad = ANYWHERE.some(w => forms.some(f => f.includes(w)))
    || words.some(w => WHOLE.includes(w) || WHOLE.includes(squash(w)) || WHOLE.includes(w.replace(/s$/, '')));
  return bad ? 'Please pick a friendlier nickname' : null;
}
