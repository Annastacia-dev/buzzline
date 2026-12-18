// Who Said It: everyone answers a few prompts on their phone in the lobby ("Worst holiday ever?"), then each round the
// big screen shows one answer and everyone guesses who wrote it. Shared by the setup page (/who), the phones and the
// server, so it must stay free of server-only imports.

export type PromptPack = { id: string; name: string; emoji: string; blurb: string; prompts: string[] };

export const PROMPT_PACKS: PromptPack[] = [
  {
    id: 'icebreakers', name: 'Icebreakers', emoji: '👋', blurb: 'Easy, fun and safe for any group',
    prompts: [
      'What was your first job?', 'What is your most useless talent?', 'Which food could you eat every day?', 'Your worst holiday ever?',
      'What did you want to be when you grew up?', 'Your go-to karaoke song?', 'The weirdest thing you believed as a kid?',
      'What would your autobiography be called?', 'Your most-used emoji?', 'The last thing that made you laugh out loud?',
      'A film you could watch again and again?', 'Your guilty-pleasure TV show?', 'What would you do with a free Tuesday?',
      'The best gift you ever got?', 'Your hidden hobby?', 'A smell that takes you straight back to childhood?',
    ],
  },
  {
    id: 'work', name: 'Work & team', emoji: '💼', blurb: 'Get to know your colleagues',
    prompts: [
      'Your dream job if money didn’t matter?', 'The strangest job you’ve ever had?', 'Your desk snack of choice?',
      'Meeting or email: which do you secretly love?', 'Your most-used phrase at work?', 'The best advice a boss ever gave you?',
      'What would you name the office pet?', 'Your perfect lunch break?', 'Your out-of-office message, in five words?',
      'The app you couldn’t work without?', 'Your work superpower?', 'The first thing you do on a Monday morning?',
      'If our team were a film, what would it be called?', 'Something on your bucket list?', 'Your most impressive non-work skill?',
    ],
  },
  {
    id: 'party', name: 'Party', emoji: '🎉', blurb: 'A bit cheekier, for friends',
    prompts: [
      'Your most embarrassing moment?', 'The worst haircut you’ve ever had?', 'Your weirdest food combination?',
      'The pettiest thing you’ve ever done?', 'Your most irrational fear?', 'Your worst date, in one sentence?',
      'The celebrity you’d swap lives with for a day?', 'Your signature dance move?', 'The worst present you ever gave?',
      'What would get you kicked out of a library?', 'Your most dramatic overreaction?', 'Your dream party theme?',
      'A rule you always break?', 'The most rebellious thing you did as a teenager?', 'Your useless claim to fame?',
    ],
  },
  {
    id: 'family', name: 'Family & kids', emoji: '🧸', blurb: 'Fun for all ages',
    prompts: [
      'Your favourite animal and why?', 'If you could have any superpower?', 'Your favourite ice-cream flavour?',
      'What would you do if you were invisible for a day?', 'Your favourite thing to do on a rainy day?', 'The best pet name ever?',
      'If you were a vegetable, which one?', 'Your dream treehouse has…?', 'What would you buy with a million pounds?',
      'Your favourite joke?', 'Where would you go in a time machine?', 'The yuckiest food you’ve tried?',
      'If you ran a school for a day, the first new rule?', 'Your favourite cartoon character?', 'What would your robot do for you?',
    ],
  },
  {
    id: 'hypothetical', name: 'What would you do', emoji: '🤔', blurb: 'Imaginary situations',
    prompts: [
      'You win the lottery. First purchase?', 'You can only eat one food forever. Which?', 'You get a free billboard. What does it say?',
      'Stranded on an island with one item. What is it?', 'You can master any skill overnight. Which?', 'You can live in any film. Which one?',
      'You can talk to one kind of animal. Which?', 'You can delete one thing from the world. What?', 'You get a theme song. Which one?',
      'You can have dinner with anyone, living or dead. Who?', 'You must swap jobs with someone here for a day. What do you do first?',
      'You can only use one app for a year. Which?', 'You open a restaurant. What’s it called?', 'Your life is a sitcom. What’s it called?',
    ],
  },
  {
    id: 'holidays', name: 'Holidays', emoji: '🎄', blurb: 'For the festive season',
    prompts: [
      'Your favourite holiday tradition?', 'The best present you ever unwrapped?', 'Your go-to festive film?', 'The worst present you ever got?',
      'Your holiday dinner must-have?', 'Your New Year’s resolution that lasted a day?', 'Your most chaotic family holiday moment?',
      'Real tree or fake tree?', 'Your festive jumper looks like…?', 'The holiday song you’d ban forever?', 'Your ideal way to spend a snow day?',
      'If you were an elf, your job would be…?', 'What you’d ask for if you could have anything?', 'The best thing about winter?',
    ],
  },
];

/** The prompts typed on the setup page: one per line, blank lines dropped, at most 20. */
export function parsePrompts(text: string) {
  return [...new Set(text.split(/\n/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean).map(s => s.slice(0, 120)))].slice(0, 20);
}

/** `n` prompts picked at random from a pack (or all of them, if there are fewer). */
export function pickPrompts(prompts: string[], n: number) {
  const a = [...prompts];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, Math.max(1, Math.min(n, a.length)));
}

export const WHO_ROUNDS = [6, 8, 10, 12, 15];
export const WHO_TIMES = [15, 20, 30];
export const WHO_PER_PLAYER = [1, 2, 3];
/** Longest answer a player can write. */
export const WHO_MAX = 120;
/** Who Said It needs three players: with two, the guesser always knows it was the other one. */
export const WHO_MIN_PLAYERS = 3;
