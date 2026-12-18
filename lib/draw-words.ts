// Ready-made word packs for Draw & Guess. Every word should be drawable in a minute by someone who can't draw.
// Shared by the setup page (/draw) and the server (it only checks words, never needs the packs).

export type WordPack = { id: string; name: string; emoji: string; blurb: string; words: string[] };

export const WORD_PACKS: WordPack[] = [
  {
    id: 'easy', name: 'Easy mix', emoji: '✏️', blurb: 'Quick wins for any age',
    words: ['cat', 'house', 'sun', 'tree', 'fish', 'car', 'apple', 'star', 'boat', 'flower', 'moon', 'cake', 'ball', 'hat', 'dog', 'bird',
      'clock', 'chair', 'book', 'cloud', 'snowman', 'rainbow', 'pizza', 'bicycle', 'umbrella', 'kite', 'banana', 'shoe', 'key', 'glasses',
      'balloon', 'candle', 'cup', 'egg', 'heart', 'lamp', 'ladder', 'phone', 'robot', 'rocket', 'spoon', 'train', 'window', 'door', 'bed'],
  },
  {
    id: 'animals', name: 'Animals', emoji: '🦒', blurb: 'From pets to the zoo',
    words: ['giraffe', 'elephant', 'snake', 'penguin', 'octopus', 'turtle', 'rabbit', 'spider', 'shark', 'monkey', 'lion', 'owl', 'frog',
      'crab', 'snail', 'bee', 'butterfly', 'kangaroo', 'whale', 'zebra', 'pig', 'cow', 'duck', 'bat', 'camel', 'crocodile', 'dolphin',
      'flamingo', 'hedgehog', 'jellyfish', 'koala', 'mouse', 'peacock', 'polar bear', 'sheep', 'squirrel', 'starfish', 'tiger', 'unicorn', 'worm'],
  },
  {
    id: 'food', name: 'Food & drink', emoji: '🍔', blurb: 'Snacks, meals and treats',
    words: ['hamburger', 'ice cream', 'spaghetti', 'sandwich', 'carrot', 'cheese', 'donut', 'hot dog', 'popcorn', 'watermelon', 'pancakes',
      'sushi', 'taco', 'cupcake', 'cookie', 'french fries', 'grapes', 'lemon', 'mushroom', 'pineapple', 'pretzel', 'strawberry', 'toast',
      'birthday cake', 'coffee', 'milkshake', 'corn', 'broccoli', 'chocolate', 'egg', 'lollipop', 'pear', 'pie', 'soup', 'tea'],
  },
  {
    id: 'things', name: 'Around the house', emoji: '🏠', blurb: 'Everyday objects',
    words: ['toothbrush', 'scissors', 'sofa', 'television', 'fridge', 'bathtub', 'pillow', 'mirror', 'fork', 'teapot', 'light bulb',
      'remote control', 'vacuum cleaner', 'washing machine', 'stairs', 'toilet', 'fan', 'clock', 'bucket', 'broom', 'camera', 'computer',
      'guitar', 'hammer', 'headphones', 'keyboard', 'paintbrush', 'plant', 'sock', 'suitcase', 'tent', 'towel', 'wallet', 'watch'],
  },
  {
    id: 'actions', name: 'Actions', emoji: '🏃', blurb: 'Harder: draw what someone is doing',
    words: ['swimming', 'sleeping', 'dancing', 'fishing', 'skiing', 'juggling', 'cooking', 'reading', 'singing', 'running', 'climbing',
      'surfing', 'painting', 'skateboarding', 'sneezing', 'crying', 'laughing', 'jumping', 'flying', 'brushing teeth', 'riding a horse',
      'playing football', 'taking a photo', 'walking the dog', 'blowing bubbles', 'building a snowman', 'eating', 'yawning', 'waving', 'digging'],
  },
  {
    id: 'christmas', name: 'Christmas', emoji: '🎄', blurb: 'Festive and wintry',
    words: ['christmas tree', 'snowman', 'reindeer', 'present', 'candy cane', 'stocking', 'sleigh', 'santa', 'elf', 'snowflake', 'bell',
      'gingerbread man', 'mistletoe', 'fireplace', 'mittens', 'scarf', 'star', 'wreath', 'turkey', 'cracker', 'chimney', 'penguin',
      'hot chocolate', 'ice skates', 'angel', 'candle', 'carol singers', 'north pole', 'sledge', 'snowball'],
  },
  {
    id: 'places', name: 'Places & jobs', emoji: '🗺️', blurb: 'Where people go and what they do',
    words: ['beach', 'castle', 'airport', 'hospital', 'school', 'farm', 'volcano', 'island', 'desert', 'jungle', 'lighthouse', 'pyramid',
      'bridge', 'camping', 'circus', 'zoo', 'doctor', 'firefighter', 'pilot', 'chef', 'astronaut', 'pirate', 'police officer', 'teacher',
      'farmer', 'artist', 'king', 'wizard', 'clown', 'nurse', 'builder', 'diver', 'detective', 'mermaid', 'superhero'],
  },
];

/** Splits typed or pasted words (one per line, or comma separated) into a clean, de-duplicated list. */
export function parseWords(text: string) {
  const seen = new Set<string>();
  return text.split(/[\n,;]+/).map(w => w.replace(/\s+/g, ' ').trim().slice(0, 40)).filter(w => {
    const k = w.toLowerCase();
    if (!w || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** `n` words picked at random from a list, no repeats (fewer if the list is shorter). */
export function pickWords(words: string[], n: number) {
  const a = [...words];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}
