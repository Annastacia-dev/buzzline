// Quiz themes. A quiz carries its theme id; the host screen, players' phones and the studio preview
// set it as data-theme, and globals.css restyles everything under that attribute.

export const THEMES = [
  { id: 'classic', name: 'Classic', blurb: 'Pastel blocks, black pills and stickers', swatch: ['#fbf6ec', '#161616', '#f7bddf', '#fbe18a'] },
  { id: 'doodlebug', name: 'Doodlebug', blurb: 'Blue ink on beige paper, handwriting and doodles', swatch: ['#f2e9d6', '#1f3fb9', '#cdd6f5', '#fbf6ea'] },
  { id: 'inkblot', name: 'Inkblot', blurb: 'Black and white line art, bold type, solid ink accents', swatch: ['#ffffff', '#111111', '#e4e4e2', '#111111'] },
  { id: 'toybox', name: 'Toybox', blurb: 'Soft pastel clay: puffy matte shapes with gentle light and soft shadows', swatch: ['#f9dfe6', '#c9bff3', '#a9e0cf', '#f8dc8c'] },
  { id: 'glass', name: 'Glass', blurb: 'Clear frosted glass floating over vivid, glowing bokeh', swatch: ['#3b1e80', '#ff7a35', '#3f7dff', '#ff3ea5'] },
  { id: 'retro', name: 'Retro', blurb: 'An old desktop: grey windows, blue title bars, chunky buttons and pixel art', swatch: ['#d6d5d2', '#1f4bb8', '#f2c530', '#c62f3c'] },
  { id: 'receipt', name: 'Receipt', blurb: 'Till receipts on a grey counter: torn edges, dashed lines and barcodes', swatch: ['#fbfbfa', '#27282b', '#c9cbce', '#f6c9d0'] },
  { id: 'polaroid', name: 'Polaroid', blurb: 'A photo album: white frames, handwritten captions and masking tape', swatch: ['#fffdf8', '#d4bd97', '#5d8fb8', '#d9705a'] },
  { id: 'messages', name: 'Messages', blurb: 'A phone chat: grey and coloured text bubbles, typing dots and timestamps', swatch: ['#ffffff', '#0a6ee8', '#e9e9ee', '#1f8a3d'] },
  { id: 'comic', name: 'Comic', blurb: 'A comic book: inked panels, halftone dots, speech bubbles and starbursts', swatch: ['#ffe066', '#d8291f', '#1666c4', '#14110f'] },
  { id: 'tarot', name: 'Tarot', blurb: 'Gilded tarot cards dealt on a midnight cloth full of gold stars', swatch: ['#1c1438', '#f7ecd0', '#c79a3a', '#962a4a'] },
  { id: 'postcard', name: 'Postcard', blurb: 'Postcards on a sky-blue desk: airmail stripes, perforated stamps and postmarks', swatch: ['#fffaf0', '#b9d0dc', '#c23b32', '#2b5aa8'] },
  { id: 'chalkboard', name: 'Chalkboard', blurb: 'Chalk handwriting on a green board in a wooden frame, with wavy underlines', swatch: ['#2c4a3b', '#f3f1e7', '#f5dc6e', '#a5703e'] },
  { id: 'typewriter', name: 'Typewriter', blurb: 'A typed letter: monospace on cream paper, uneven ink, a dated letterhead and a blinking cursor', swatch: ['#f5eedb', '#26221d', '#b3261e', '#2c4a8a'] },
  { id: 'ticket', name: 'Concert ticket', blurb: 'Bright concert tickets with stubs, punched notches and perforations under stage spotlights', swatch: ['#17112a', '#ff4f8b', '#3fb8ff', '#ffb02e'] },
  { id: 'recipe', name: 'Recipe card', blurb: 'Lined index cards on a gingham cloth: a red header rule, serif type and ingredient checkboxes', swatch: ['#fffdf6', '#d9534f', '#bfd4ea', '#3f8a4a'] },
  { id: 'christmas', name: 'Christmas', blurb: 'Gold-framed Christmas cards on a snowy red night, with candy canes, holly and gift-wrapped answers', swatch: ['#8f1d22', '#fff8ec', '#1f6b3a', '#d9a326'] },
  { id: 'fall', name: 'Fall', blurb: 'Cosy stitched patches on flannel plaid in pumpkin, mustard and rust, with maple leaves', swatch: ['#efd4a8', '#d0611f', '#9c3220', '#6f7a2e'] },
  { id: 'halloween', name: 'Halloween', blurb: 'A moonlit night of bats and cobwebs: parchment cards dripping with slime, glowing answers, tombstones and pumpkins', swatch: ['#1d1030', '#f47b20', '#79d64a', '#8c52dc'] },
  { id: 'newspaper', name: 'Newspaper', blurb: 'A broadsheet front page in newsprint and black ink: headline questions under a red BREAKING kicker, the answers as sections of the paper', swatch: ['#e9e3d3', '#141414', '#c4161c', '#f2c4a4'] },
  { id: 'folk', name: 'Folk', blurb: 'A snowy New England folk night: set lists taped up under a flannel band, pine woods at dusk, and answers in flannel, pine, porch light and lake blue', swatch: ['#c9d4d6', '#2f4a3b', '#a3352c', '#e0a83e'] },
  { id: 'stick', name: 'Bare Branches', blurb: 'A New England autumn evening once the leaves are down: deep pine green with film grain and bare trees, the question a printed notice, answers lettered on parchment in rust, moss and ochre', swatch: ['#293b32', '#e9dfc9', '#a45f42', '#c49a65'] },
  { id: 'easter', name: 'Easter', blurb: 'Painted eggs on a pastel polka-dot cloth, with spring grass along every card', swatch: ['#e4f3ea', '#f7a8bf', '#9fc8f2', '#ffd76a'] },
  { id: 'valentine', name: "Valentine's", blurb: 'Lace doilies and pastel candy hearts on a pink cloth scattered with little hearts', swatch: ['#ffe1e9', '#e23d6d', '#ffc2d4', '#fffafb'] },
  { id: 'music', name: 'Music', blurb: 'Album sleeves on a dark record-shop wall, with a stave across the question and every answer on vinyl', swatch: ['#1d1828', '#fbf3e4', '#e8553d', '#f2b43a'] },
  { id: 'sports', name: 'Sports', blurb: 'A striped pitch with chalk lines, an LED scoreboard for the question and team jerseys for answers', swatch: ['#2f8f46', '#13213c', '#ffd23f', '#d7263d'] },
  { id: 'diary', name: 'Diary', blurb: 'A pink suede diary with stitched edges and pen doodles: notes taped in with washi tape, and badges are hearts', swatch: ['#cf7d8a', '#fbeeea', '#9c2445', '#241318'] },
  { id: 'puzzle', name: 'Puzzle', blurb: 'A plain white jigsaw in black type: every card is a piece, the answers fit together and badges are the missing piece', swatch: ['#f4f3ef', '#fbfaf7', '#cbc6bd', '#111111'] },
  { id: 'glitterati', name: 'Glitterati', blurb: 'A glamorous 2000s homepage: blush pink and glossy hot-pink capsules, chrome frames, sparkles, hearts and butterflies', swatch: ['#ffdcea', '#d6106f', '#c9c6d6', '#c9b2f5'] },
  { id: 'reblog', name: 'Reblog Era', blurb: 'A 2014 indie blog: faded charcoal and film grain, taped-up black-and-white photos, questions from anonymous in an editorial serif', swatch: ['#38363a', '#f3eee6', '#d2a3a4', '#6b2833'] },
  { id: 'dream', name: 'Digital Dream', blurb: 'The early internet, half asleep: lavender skies and clouds, chrome orbs and stars, pearly panels with luminous edges', swatch: ['#c9c2ff', '#b5dcff', '#a9efe6', '#6a3cf0'] },
  { id: 'revival', name: 'Folk Revival', blurb: 'A sunlit barn-dance poster: warm parchment and film grain, letterpress type, handwritten labels, and answers in burnt orange, forest green and mustard', swatch: ['#f1e4c8', '#c4581f', '#2f5a3c', '#d9a53a'] },
  { id: 'anthology', name: 'The Anthology', blurb: 'A book of poems: cream pages with chapter headings and page numbers, pressed-fern drawings, and quiet ruled answers in forest green, brown and burgundy', swatch: ['#f4efe2', '#34493a', '#6e5642', '#7a2e35'] },
  { id: 'confessions', name: 'Bedroom Confessions', blurb: 'A late-afternoon bedroom wall: ivory and dusty pink, soft rounded notes, Polaroids and tape, and handwritten scribbles in the margins', swatch: ['#f7ece6', '#c98f95', '#7c2f40', '#f2c2a8'] },
  { id: 'velvet', name: 'Blue Velvet', blurb: 'An old Hollywood film still: midnight blue with film grain, ivory cards framed in gold, and thin outlined answers in dusty rose and gold', swatch: ['#121a33', '#efe6d2', '#c9a25a', '#c98c95'] },
  { id: 'backstage', name: 'Backstage', blurb: 'A basement gig: photocopied posters on a black wall, heavy condensed type, ticket stubs, venue stamps and tape in red, acid yellow and electric blue', swatch: ['#141414', '#f2efe6', '#d1202a', '#e8f03c'] },
  { id: 'popstar', name: 'Popstar', blurb: 'Music-TV countdown glamour: brushed silver and icy pink, chrome type, holographic shine, and chunky 3D buttons in hot pink and electric blue', swatch: ['#dfe3ea', '#ff2d8f', '#1d6cff', '#f9d7ea'] },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];
export const DEFAULT_THEME: ThemeId = 'classic';

/** The categories themes are listed under, in order. */
const GROUPS = [
  { id: 'playful', name: 'Playful & Illustrative', blurb: 'Friendly, colourful, approachable designs with illustrated or tactile elements.' },
  { id: 'print', name: 'Editorial & Print', blurb: 'Inspired by printed materials, publications and traditional typography.' },
  { id: 'nostalgic', name: 'Nostalgic & Travel', blurb: 'Physical memorabilia, vintage technology, photography and travel ephemera.' },
  { id: 'pop', name: 'Pop Culture & Entertainment', blurb: 'Inspired by media, entertainment, communication and popular culture.' },
  { id: 'fandom', name: 'Music & Fandom', blurb: 'Looks for fans, drawn from the mood of the music they love.' },
  { id: 'y2k', name: 'Y2K & Internet Culture', blurb: 'Glitter graphics, reblogs and daydreams from the early web.' },
  { id: 'personal', name: 'Personal & Lifestyle', blurb: 'Everyday personal objects and activities.' },
  { id: 'atmospheric', name: 'Mystical & Atmospheric', blurb: 'Immersive, atmospheric and visually distinctive looks.' },
  { id: 'seasonal', name: 'Seasonal & Celebratory', blurb: 'Holidays and seasonal occasions.' },
] as const;

/** Every theme's category (a new theme doesn't compile until it has one). */
const GROUP_OF: Record<ThemeId, (typeof GROUPS)[number]['id']> = {
  classic: 'playful', doodlebug: 'playful', toybox: 'playful', chalkboard: 'playful', puzzle: 'playful',
  inkblot: 'print', newspaper: 'print', typewriter: 'print', receipt: 'print',
  retro: 'nostalgic', polaroid: 'nostalgic', postcard: 'nostalgic', ticket: 'nostalgic',
  messages: 'pop', comic: 'pop', music: 'pop', sports: 'pop',
  folk: 'fandom', stick: 'fandom',
  revival: 'fandom', anthology: 'fandom', confessions: 'fandom', velvet: 'fandom', backstage: 'fandom', popstar: 'fandom',
  glitterati: 'y2k', reblog: 'y2k', dream: 'y2k',
  diary: 'personal', recipe: 'personal',
  tarot: 'atmospheric', glass: 'atmospheric',
  christmas: 'seasonal', halloween: 'seasonal', fall: 'seasonal', easter: 'seasonal', valentine: 'seasonal',
};

/** The categories with their themes, A to Z by name within each, for the studio's picker and the home page. */
export const THEME_GROUPS = GROUPS.map(g => ({
  ...g, themes: THEMES.filter(t => GROUP_OF[t.id] === g.id).sort((a, b) => a.name.localeCompare(b.name, 'en')),
}));

/** Ids a theme used to have; quizzes saved under the old id get the theme it became. */
const RENAMED: Record<string, ThemeId> = { collage: 'diary' };

/** Any stored or posted value → a known theme id (unknown or missing means the default). */
export const themeOf = (v: unknown): ThemeId =>
  THEMES.some(t => t.id === v) ? (v as ThemeId) : (typeof v === 'string' && RENAMED[v]) || DEFAULT_THEME;

/** The ink colour for things drawn outside CSS, such as the lobby QR code. */
export const themeInk = (t: ThemeId) => (t === 'doodlebug' ? '#1f3fb9' : t === 'inkblot' ? '#111111' : t === 'glass' ? '#2c1d63' : t === 'music' ? '#241c2e' : t === 'sports' ? '#13213c' : t === 'diary' ? '#241318' : t === 'puzzle' ? '#111111' : t === 'newspaper' ? '#141414' : t === 'folk' ? '#2b2118' : t === 'stick' ? '#293b32' : t === 'glitterati' ? '#4a0d33' : t === 'reblog' ? '#1d1b1e' : t === 'dream' ? '#2a1b66' : t === 'revival' ? '#2b2015' : t === 'anthology' ? '#26231f' : t === 'confessions' ? '#3b2228' : t === 'velvet' ? '#121a33' : t === 'backstage' ? '#141414' : t === 'popstar' ? '#141a3a' : t === 'halloween' ? '#1d1226' : t === 'christmas' ? '#2a1a14' : t === 'fall' ? '#3b2416' : t === 'easter' ? '#3c3350' : t === 'valentine' ? '#5a1530' : t === 'typewriter' ? '#26221d' : t === 'ticket' ? '#1d1530' : t === 'recipe' ? '#2b2420' : t === 'chalkboard' ? '#1f3a2c' : t === 'postcard' ? '#24324f' : t === 'messages' ? '#111114' : t === 'comic' ? '#14110f' : t === 'tarot' ? '#2b1c46' : t === 'polaroid' ? '#35291f' : t === 'receipt' ? '#27282b' : t === 'retro' ? '#14161f' : t === 'toybox' ? '#3a3d6b' : '#161616');

/** Confetti for themes whose own palette isn't the pastels (the rest use the default). Newspaper: ticker tape; Folk: snow and flannel; Bare Branches: autumn leaves; Glitterati: pink and silver glitter; Reblog Era: torn paper; Digital Dream: holographic foil; Folk Revival: autumn leaves; The Anthology: page scraps; Bedroom Confessions: blush petals; Blue Velvet: gold and rose; Backstage: torn flyers; Popstar: silver and neon. */
export const CONFETTI: Partial<Record<ThemeId, readonly string[]>> = {
  newspaper: ['#f8f4ea', '#f8f4ea', '#e9e3d3', '#141414', '#141414', '#c4161c', '#f2c4a4', '#d6d1c4'],
  folk: ['#fbfaf6', '#fbfaf6', '#fbfaf6', '#a3352c', '#2f4a3b', '#e0a83e', '#56728c', '#f3ead6'],
  stick: ['#a45f42', '#a45f42', '#c49a65', '#c49a65', '#d9a35b', '#8a4a2f', '#536b52', '#e9dfc9'],
  glitterati: ['#ff4fa3', '#ff4fa3', '#d6106f', '#ffffff', '#ffffff', '#d9d7e4', '#b8b4c8', '#c9b2f5'],
  reblog: ['#f3eee6', '#f3eee6', '#d8d2c8', '#d2a3a4', '#d2a3a4', '#6b2833', '#4d6478', '#1d1b1e'],
  dream: ['#ffffff', '#cdbcff', '#cdbcff', '#b5dcff', '#a9efe6', '#ffcdea', '#8f6bff', '#e9e4ff'],
  revival: ['#c4581f', '#c4581f', '#d9a53a', '#d9a53a', '#2f5a3c', '#8a3f1c', '#f6ecd6', '#a8742e'],
  anthology: ['#fbf8f0', '#fbf8f0', '#e8e0cc', '#34493a', '#6e5642', '#7a2e35', '#b9a98a', '#fbf8f0'],
  confessions: ['#fffaf6', '#fffaf6', '#e9b9bd', '#e9b9bd', '#f2c2a8', '#c98f95', '#7c2f40', '#f7ece6'],
  velvet: ['#c9a25a', '#c9a25a', '#e6cc8f', '#efe6d2', '#efe6d2', '#c98c95', '#8f5f68', '#f6eedc'],
  backstage: ['#f2efe6', '#f2efe6', '#d1202a', '#d1202a', '#e8f03c', '#2b5cff', '#141414', '#cfcbc0'],
  popstar: ['#ffffff', '#ffffff', '#ff2d8f', '#ff2d8f', '#1d6cff', '#c9d1dc', '#f9d7ea', '#9fe8ff'],
};

/** Themes with their own drawings in lib/doodles.tsx (the others decorate with shapes or colour). */
export const hasDoodles = (t: ThemeId) => t === 'doodlebug' || t === 'inkblot' || t === 'retro';
