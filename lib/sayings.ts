// The lines on a phone between questions: while the others answer, with the result, and on the scoreboard.
// Written for all ages, so they tease the moment and never the player.
// Lines shown before the reveal must not hint at whether an answer was right.

const FAST = [
  'Blink and we’d have missed it.', 'Genius, or a very confident thumb?', 'Did you even read the question?', 'That was quick. Suspiciously quick.',
  'Your thumb deserves a medal.', 'Someone’s had their coffee.', 'Faster than the Wi-Fi.', 'Bold. Very bold.', 'No second thoughts? None at all?', 'Speedy! Let’s hope your brain kept up.',
];
const SLOW = [
  'Phew. Cutting it fine!', 'Right on the buzzer. Dramatic.', 'You like to live dangerously.', 'Better late than never.', 'Fashionably late, as always.',
  'We were about to send a search party.', 'Great suspense. The room felt it.', 'Good things take time. So did that.',
];
const WAIT = [
  'Final answer? Too late, it is now.', 'No take-backs.', 'Try to look confident.', 'Now act like you knew it all along.', 'Is that your gut or your brain talking?',
  'Don’t let anyone read your face.', 'Somewhere, a trivia champion just nodded.', 'Deep breath. It’s out of your hands.', 'Was that a guess? We won’t tell.',
  'Resist the urge to look at your neighbour.', 'Bet you’re rethinking it already.', 'The answer is sealed. So is your fate.', 'Feel free to hum the waiting music.',
  'Your answer is on its way to the judges.', 'Stare at the slow ones. It helps.', 'Sit back. Look mysterious.',
];
const POLL = [
  'Your voice has been heard.', 'Democracy in action.', 'An excellent opinion, as opinions go.', 'No wrong answers. Some brave ones, though.', 'Controversial? We’ll find out.', 'Thank you for your service.',
];
const MOST = [
  'Now avoid eye contact.', 'We won’t say a word.', 'Friendships have survived worse.', 'They’ll never know it was you.', 'Honest. Brutal, but honest.', 'Act natural.', 'You had that one ready, didn’t you?', 'Remember, they’re voting too.',
];
const WHO = [
  'Watch who’s trying not to laugh.', 'The writer is in this room. Sweating.', 'A detective in the making.', 'Someone is keeping a very straight face.', 'Case closed? We’ll see.', 'Trust nobody. Especially the quiet ones.', 'Interesting theory.', 'Look around. Who’s gone red?',
];
const DRAWN = [
  'You speak fluent scribble.', 'Now watch the others struggle.', 'An eye for fine art.', 'Shh. Don’t give it away!', 'Hang it in a gallery.', 'You saw it. Somehow.', 'Smile knowingly at everyone else.',
];
const RIGHT = [
  'You make it look easy.', 'Knew it, or guessed it? Our secret.', 'Take a small bow.', 'The brain cells showed up today.', 'Someone’s been paying attention.', 'Write that one on your CV.', 'Go on, do the little dance.',
  'Even the computer is impressed.', 'As if there was ever any doubt.', 'Smooth. Very smooth.', 'You may look smug for five seconds.', 'That’s going straight to your head, isn’t it?',
];
const WRONG = [
  'It was right in your heart, though.', 'In another universe, that’s correct.', 'Confident, though. We liked that.', 'We’ll pretend we didn’t see that.', 'Blame the Wi-Fi.', 'A bold and creative answer.', 'Plot twist!',
  'Shake it off. Next one’s yours.', 'Your thumb slipped. Obviously.', 'So close. Well, close-ish.', 'Now you’ll never forget it.', 'Every champion needs a comeback story.',
];
const MISSED = [
  'The clock wins this one.', 'Were you waiting for a sign?', 'Still thinking? We admire that.', 'Silence is also an answer. Just not the right one.', 'Time flies when you’re reading.', 'Next time, trust the thumb.',
];
const FIRST = [
  'It’s lovely up here, isn’t it?', 'Don’t look down.', 'Everyone’s coming for you now.', 'Heavy is the head that wears the crown.', 'Try to stay humble. Or don’t.', 'Enjoy the view.',
];
const CHASING = [
  'The leader can hear your footsteps.', 'One good answer changes everything.', 'Within striking distance.', 'Somebody up there is getting nervous.', 'The podium has your name on it. In pencil.', 'Keep that up and it gets interesting.',
];
const PACK = [
  'Lulling them into a false sense of security.', 'All part of the plan, right?', 'Slow start, legendary finish.', 'The comeback starts now.', 'Plenty of game left.', 'Saving your best for later. Wise.', 'Nobody suspects you. Perfect.', 'Everyone loves an underdog.',
];

const POOLS = { fast: FAST, slow: SLOW, wait: WAIT, poll: POLL, most: MOST, who: WHO, drawn: DRAWN, right: RIGHT, wrong: WRONG, missed: MISSED, first: FIRST, chasing: CHASING, pack: PACK };
export type Moment = keyof typeof POOLS;

/**
 * A line for this moment. The same player gets the same one all through a round (screens re-render several times a
 * second) and the next one along the round after, so none comes back until they've had the lot; players start at
 * different places, so neighbours rarely match.
 */
export function saying(moment: Moment, player: string, round: number) {
  let h = 2166136261;
  for (const c of player + moment) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const pool = POOLS[moment];
  return pool[((h >>> 0) + Math.max(0, round)) % pool.length];
}

/** While waiting for the others: a comment on how quickly they answered (`left` is the part of the time that remained), or a general one. */
export const waitMoment = (left?: number): Moment => (left == null ? 'wait' : left > 0.8 ? 'fast' : left < 0.15 ? 'slow' : 'wait');
/** On the scoreboard. */
export const rankMoment = (rank: number): Moment => (rank === 1 ? 'first' : rank <= 3 ? 'chasing' : 'pack');
