// Act It Out: one player at a time acts out secret words from their phone while their team (or everyone, without teams)
// shouts guesses. Rounds are questions of kind 'act'; the words come from quiz.act.words as the game goes (lib/game.ts).
// Shared by the setup page (/act), the phones and the server, so it must stay free of server-only imports.
import type { WordPack } from './draw-words';

export const ACT_PACKS: WordPack[] = [
  {
    id: 'party', name: 'Party mix', emoji: '🎉', blurb: 'A bit of everything, for any group',
    words: ['taking a selfie', 'karaoke', 'robot dance', 'stuck in a lift', 'walking on ice', 'stubbing your toe', 'bad driver', 'sneezing',
      'proposing marriage', 'lost your keys', 'cooking pasta', 'changing a nappy', 'ironing a shirt', 'threading a needle', 'catching a fish',
      'parallel parking', 'a magician', 'a hairdresser', 'a tightrope walker', 'a weightlifter', 'a waiter', 'a sleepwalker', 'a referee',
      'a yoga class', 'a limbo contest', 'opening a present', 'a surprise party', 'missing the bus', 'running for a train', 'sunbathing',
      'getting a tattoo', 'milking a cow', 'a spider in the bath', 'brain freeze', 'hiccups', 'a tug of war', 'an air guitar solo',
      'hailing a taxi', 'making the bed', 'wrapping a present', 'a food fight', 'a photocopier', 'a vending machine', 'a seagull stealing chips',
      'first day at the gym', 'a flat tyre', 'fixing a leaky tap', 'walking a big dog', 'a pillow fight', 'a standing ovation'],
  },
  {
    id: 'kids', name: 'Kids', emoji: '🧸', blurb: 'Easy ones for little actors',
    words: ['monkey', 'elephant', 'penguin', 'frog', 'snake', 'kangaroo', 'chicken', 'lion', 'rabbit', 'crab', 'butterfly', 'dinosaur',
      'brushing your teeth', 'eating ice cream', 'sleeping', 'swimming', 'jumping', 'dancing', 'crying', 'laughing', 'hopping', 'tiptoeing',
      'robot', 'superhero', 'pirate', 'princess', 'zombie', 'ballerina', 'clown', 'ghost', 'astronaut', 'mermaid',
      'riding a bike', 'kicking a ball', 'flying a kite', 'blowing bubbles', 'putting on shoes', 'having a bath', 'playing hide and seek',
      'a car', 'a train', 'an aeroplane', 'a tree', 'a teapot', 'a balloon', 'a snowman', 'washing your hands', 'a baby', 'a cat', 'a dog'],
  },
  {
    id: 'life', name: 'Everyday life', emoji: '🏠', blurb: 'Things everyone does at home',
    words: ['doing the dishes', 'hanging out laundry', 'taking out the bins', 'vacuuming', 'cleaning a window', 'mowing the lawn', 'watering plants',
      'chopping onions', 'cracking an egg', 'flipping a pancake', 'making tea', 'opening a jar', 'shaving', 'putting in contact lenses', 'tying shoelaces',
      'putting on tights', 'brushing your hair', 'having a shower', 'snoozing the alarm', 'yawning', 'looking for the remote', 'changing a light bulb',
      'assembling furniture', 'painting a wall', 'hammering a nail', 'feeding a baby', 'reading a bedtime story', 'playing a video game',
      'watching a scary film', 'falling asleep on the sofa', 'checking the fridge again', 'swatting a fly', 'plumping a pillow', 'sweeping the floor',
      'carrying heavy shopping', 'answering the door', 'typing an email', 'on a video call', 'pouring a drink', 'burning your tongue'],
  },
  {
    id: 'animals', name: 'Animals', emoji: '🦒', blurb: 'No sounds allowed!',
    words: ['giraffe', 'gorilla', 'flamingo', 'octopus', 'crocodile', 'sloth', 'owl', 'peacock', 'shark', 'tortoise', 'hippo', 'ostrich', 'camel',
      'meerkat', 'bee', 'spider', 'lobster', 'horse', 'sheep', 'pig', 'cow', 'duck', 'pigeon', 'bat', 'bear', 'wolf', 'kangaroo', 'koala', 'snail',
      'worm', 'goldfish', 'whale', 'dolphin', 'seal', 'penguin', 'rhino', 'zebra', 'cheetah', 'squirrel', 'hedgehog', 'mosquito', 'unicorn', 'dragon',
      'chameleon', 'elephant', 'goat'],
  },
  {
    id: 'jobs', name: 'Jobs & sports', emoji: '🏋️', blurb: 'What people do all day',
    words: ['dentist', 'firefighter', 'barista', 'bus driver', 'DJ', 'surgeon', 'teacher', 'farmer', 'pilot', 'photographer', 'builder', 'chef', 'judge',
      'orchestra conductor', 'lifeguard', 'traffic police', 'window cleaner', 'tailor', 'vet', 'weather presenter', 'boxing', 'archery', 'bowling', 'golf', 'tennis',
      'surfing', 'skiing', 'ice skating', 'weightlifting', 'fencing', 'rowing', 'basketball', 'table tennis', 'gymnastics', 'karate', 'sumo wrestling',
      'horse riding', 'rock climbing', 'skateboarding', 'penalty shootout', 'relay race', 'hurdles', 'javelin', 'darts', 'synchronised swimming'],
  },
  {
    id: 'holidays', name: 'Holidays', emoji: '🎄', blurb: 'For the festive season',
    words: ['decorating the tree', 'santa', 'reindeer', 'building a snowman', 'a snowball fight', 'unwrapping a present', 'pretending to like a present',
      'carol singing', 'an elf', 'pulling a cracker', 'carving the turkey', 'eating too much', 'ice skating', 'sledging', 'kissing under the mistletoe',
      'untangling fairy lights', 'coming down the chimney', 'a gingerbread man', 'a snow globe', 'roasting marshmallows', 'the midnight countdown',
      'fireworks', 'popping a cork', 'an advent calendar', 'wearing an itchy jumper', 'writing to santa', 'a snow angel', 'a penguin',
      'falling asleep after dinner', 'last-minute shopping', 'a nativity play', 'peeling potatoes', 'a sleigh ride', 'hanging a stocking',
      'making a resolution', 'a board game argument', 'licking the spoon', 'travelling with too many bags', 'taking a family photo', 'a candy cane',
      'shivering', 'putting the star on the tree', 'washing up for twenty people', 'hiding presents', 'dancing with grandma'],
  },
];

export const ACT_TURNS = [4, 6, 8, 10, 12];
export const ACT_TIMES = [45, 60, 90];
/** The most words one turn gets; the rest wait for later turns. */
export const ACT_PER_TURN = 30;
export const ACT_MAX_WORDS = 300;
/** Fewest words a game can be set up with. */
export const ACT_MIN_WORDS = 10;
/** Points for each word guessed (also in buzz_end_question). */
export const ACT_POINTS = 100;
/** Each team needs someone to act and someone to guess. Without teams, two players are enough. */
export const actMinPlayers = (teams: number) => (teams ? teams * 2 : 2);
