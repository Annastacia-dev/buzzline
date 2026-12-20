// Most Likely To: "Who's most likely to miss their own flight?" Everyone votes for someone in the room on their phone, and
// the big screen crowns the winner. Rounds are questions of kind 'most' whose answers are the players' names, filled in as
// each round starts (lib/game.ts). Shared by the setup page (/most) and the server.
import type { PromptPack } from './who';

export const MOST_PACKS: PromptPack[] = [
  {
    id: 'family', name: 'Family', emoji: '🏡', blurb: 'For the whole house, kids included',
    prompts: ['fall asleep on the sofa first', 'eat the last slice of cake', 'cheat at a board game', 'laugh at their own joke', 'lose the TV remote',
      'cry at a cartoon', 'sing in the shower', 'be late for dinner', 'hide the good snacks', 'talk to pets like people', 'forget why they walked into a room',
      'win a pillow fight', 'become famous', 'get lost with a map', 'burn the toast', 'adopt ten cats', 'stay up past midnight', 'tell the longest story',
      'know everyone’s birthday', 'survive on a desert island'],
  },
  {
    id: 'friends', name: 'Friends', emoji: '🎉', blurb: 'A bit cheekier',
    prompts: ['miss their own flight', 'text the wrong person', 'reply three weeks later', 'start a dance floor', 'cry at an advert', 'spend their rent on concert tickets',
      'leave without saying goodbye', 'accidentally like a photo from five years ago', 'become a millionaire', 'talk their way out of a parking ticket',
      'go viral for something silly', 'book a trip on a whim', 'order for the whole table', 'be the last one home', 'fall over nothing', 'befriend the taxi driver',
      'show up in the wrong fancy dress', 'start a business by accident', 'win a reality show', 'mute the group chat'],
  },
  {
    id: 'work', name: 'Work', emoji: '💼', blurb: 'Safe for the office',
    prompts: ['talk while on mute', 'reply all by mistake', 'have the messiest desk', 'bring the best snacks', 'run the company one day',
      'book a meeting about a meeting', 'finish before the deadline', 'hear the office news first', 'drink the most coffee', 'have forty tabs open',
      'win the quiz night', 'fix the printer', 'name the office plant', 'take the longest lunch', 'use the most emojis in an email', 'wear shorts all year',
      'write the perfect spreadsheet', 'give the best leaving speech', 'forget it’s a public holiday', 'start an office sports team'],
  },
  {
    id: 'class', name: 'Classroom', emoji: '🏫', blurb: 'Kind ones, for school',
    prompts: ['invent something amazing', 'write a best-selling book', 'go to space', 'become a teacher', 'win an Olympic medal', 'help a lost puppy', 'know the answer first',
      'make everyone laugh', 'read the most books this year', 'be a famous artist', 'discover a new animal', 'share their lunch', 'remember everyone’s name',
      'build the tallest tower', 'star in a film', 'run a zoo', 'speak five languages', 'cheer someone up', 'solve a mystery', 'become president'],
  },
  {
    id: 'holidays', name: 'Holidays', emoji: '🎄', blurb: 'For the festive season',
    prompts: ['open a present early', 'fall asleep after dinner', 'wear the silliest jumper', 'pretend to like a present', 'still be wrapping at midnight', 'eat all the chocolates',
      'sing carols in July', 'start a snowball fight', 'forget to buy a gift', 'burn the dinner', 'cry at a Christmas film', 'break a resolution by lunchtime',
      'invite the whole street round', 'stay up for midnight', 'win the family quiz', 'buy their own present', 'get stuck in the chimney', 'give the best presents',
      'go back for thirds', 'lead the dancing on New Year’s Eve'],
  },
  {
    id: 'whatif', name: 'What if', emoji: '🚀', blurb: 'Silly situations',
    prompts: ['survive a zombie apocalypse', 'become a supervillain', 'befriend an alien', 'get lost in a museum overnight', 'join the circus', 'win a hot dog eating contest',
      'be secretly a spy', 'talk to ghosts', 'steal the crown jewels', 'live in a treehouse', 'train a pigeon', 'marry into royalty', 'be raised by wolves',
      'get a statue built of them', 'time travel and change nothing', 'wrestle a bear', 'open a museum of cheese', 'rule a small island',
      'turn into a vampire', 'find buried treasure'],
  },
];

/** "Who's most likely to miss a flight?" → "miss a flight": the part after "most likely to", however it was typed. */
const bare = (s: string) => s.replace(/\s+/g, ' ').trim()
  .replace(/^(who(['’]s| is| would be)?( the)? )?most likely to\s*(…|\.{3})?\s*/i, '').replace(/[?.!\s]+$/, '').slice(0, 100);

/** The prompts typed on the setup page: one per line, at most 30, without "most likely to". */
export const parseMost = (text: string) => [...new Set(text.split(/\n/).map(bare).filter(Boolean))].slice(0, 30);
/** The question a round asks. */
export const mostQuestion = (prompt: string) => `Who’s most likely to ${bare(prompt)}?`;

export const MOST_ROUNDS = [5, 8, 10, 12, 15];
export const MOST_TIMES = [15, 20, 30];
/** With two players there is nothing to vote on. */
export const MOST_MIN_PLAYERS = 3;
/** Votes it takes to be crowned (also in buzz_end_question): with one each, nobody is. */
export const MOST_MIN_VOTES = 2;
