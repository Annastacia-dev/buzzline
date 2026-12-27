// One place for what Buzzline is: used by page metadata, structured data (JSON-LD), the FAQ and /llms.txt.

/** Canonical origin. Set NEXT_PUBLIC_SITE_URL for a custom domain; Vercel's production URL is the fallback. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')
).replace(/\/$/, '');

export const SITE = {
  name: 'Buzzline',
  title: 'Buzzline: free party games for every get-together',
  tagline: 'Party games for every get-together.',
  description:
    'Free party games for your social gatherings: live quizzes, Draw & Guess, Who Said It, Act It Out and Most Likely To. Put the game on the big screen and everyone plays from their phone, with no app or accounts: just share a 6-digit PIN.',
  keywords: [
    'party games', 'group games', 'icebreaker game', 'drawing game', 'charades online', 'most likely to game', 'live quiz game', 'multiplayer quiz', 'quiz maker', 'trivia night', 'pub quiz', 'classroom quiz',
    'Kahoot alternative', 'AI quiz generator', 'team building game', 'free quiz app', 'quiz with game PIN',
  ],
};

export const FEATURES = [
  'Five games: Buzzquiz (live quizzes), Draw & Guess (players take turns drawing on their phone), Who Said It (guess who wrote each answer), Act It Out (act out secret words while your team guesses) and Most Likely To (vote for who in the room it is)',
  'Live hosting: questions on a shared screen, answers from any phone browser',
  'Join with a 6-digit game PIN or QR code and a nickname: no app, no account',
  'Speed scoring (500 to 1,000 points per right answer), streak bonuses up to +500 and 2× double-points questions',
  'Up to 500 players per game',
  'Live answer chart, leaderboard after each question and a podium at the end',
  'AI quiz generator: type a topic and get up to 20 questions',
  'Import Kahoot-format spreadsheets (.xlsx) and download a ready-made template',
  'Auto mode that moves through the game on a timer',
  'Pause and resume at any point: the clock stops for everyone and nobody loses time',
  'Thirty-seven quiz themes (Classic, Doodlebug, Inkblot, Toybox, Glass, Retro, Receipt, Polaroid, Messages, Comic, Tarot, Postcard, Chalkboard, Typewriter, Concert ticket, Recipe card, Newspaper, Folk, Bare Branches, Christmas, Halloween, Fall, Easter, Valentine’s, Music, Sports, Diary, Puzzle, Glitterati, Reblog Era, Digital Dream, Folk Revival, The Anthology, Bedroom Confessions, Blue Velvet, Backstage and Popstar) that style the host screen, the join page and every player’s phone',
  'Seasonal effects on top of any theme: Christmas lights or fireworks, plus falling snow, autumn leaves, confetti, stars or hearts',
  'Picture questions, including grid reveal: the picture starts hidden behind tiles that clear as the timer runs',
  'Share a quiz with a link, and back up or restore all your quizzes as one file',
  'Question types: multiple choice, true or false, type the answer, put in order and polls',
  'Team mode with 2 to 4 teams, scored on each team’s average',
  'Challenge links: anyone plays a quiz alone on their phone, any time, against a shared leaderboard',
  'Play solo: five questions on any topic against a recording of someone who answered the same five, or the computer (easy, medium or hard)',
  'Ready-made quizzes with answers (Christmas, New Year, pub, office party and classroom), hosted in one click',
  'Sync link: the same quizzes on every device, with no account',
];

/** FAQ entries. An answer can have points (`list`, each "Name: text") and a line after them (`after`). */
export const FAQ: { q: string; a: string; list?: string[]; after?: string }[] = [
  {
    q: 'What is Buzzline?',
    a: 'Buzzline is a set of free party games for parties, team socials, classrooms and family nights. The host puts the game on a big screen (a TV, projector or shared video call), and everyone plays at the same time from their own phone. A leaderboard keeps the room competitive.',
  },
  {
    q: 'Which games can we play?',
    a: 'Five, with more on the way:',
    list: [
      'Buzzquiz: a quiz with questions on the big screen, and quicker right answers score more.',
      'Draw & Guess: players take turns drawing a secret word with their finger while everyone races to guess it.',
      'Who Said It: everyone answers a few questions about themselves, then guesses who wrote each answer.',
      'Act It Out: one player acts out secret words from their phone while their team shouts guesses against the clock.',
      'Most Likely To: everyone votes for who in the room it is, and the big screen crowns the winner.',
    ],
    after: 'AI can write the questions or words for any of them from a topic. On your own? Play solo is a five-question quiz for one.',
  },
  {
    q: 'Do players need to download an app or create an account?',
    a: 'No. Players open the join page in any phone browser, type the 6-digit game PIN (or scan the QR code on the host screen) and pick a nickname. Hosts don’t need an account either.',
  },
  {
    q: 'How many people can play at once?',
    a: 'Up to 500 players can join a single game, enough for a whole school assembly or conference hall.',
  },
  {
    q: 'How does scoring work?',
    a: 'Each right answer is worth 500 to 1,000 points depending on how fast it was given. Answering several in a row adds a streak bonus of +100 per answer, up to +500. Questions marked as double points score 2×.',
  },
  {
    q: 'Can I make a quiz with AI?',
    a: 'Yes. In the quiz studio choose “Generate with AI”, enter a topic and pick how many questions (up to 20), the seconds per question and the difficulty. The quiz is ready in under a minute, and you can edit every question before hosting.',
  },
  {
    q: 'Can I import quizzes from Kahoot or a spreadsheet?',
    a: 'Yes. Buzzline imports Kahoot-format .xlsx spreadsheets with the columns Question, Answer 1–4, Time limit and Correct answer. You can download a ready-made template from the studio.',
  },
  {
    q: 'Can I change how a quiz looks?',
    a: 'Yes. Pick a theme in the studio: Classic (bright pastel blocks), Doodlebug (blue ink on beige paper with handwriting and doodles), Inkblot (black and white line art), Toybox (soft pastel clay), Glass (frosted glass over glowing colour), Retro (old desktop windows and pixel art), Receipt (till receipts with torn edges and barcodes), Polaroid (a photo album with handwritten captions), Messages (text bubbles in a phone chat), Comic (inked panels, halftone dots and speech bubbles), Tarot (gilded cards on a midnight cloth), Postcard (airmail stripes, stamps and postmarks), Chalkboard (chalk on a green board in a wooden frame), Typewriter (a typed letter with a dated letterhead), Concert ticket (bright tickets with stubs and perforations) Recipe card (lined index cards with ingredient checkboxes), Newspaper (a broadsheet front page with headline questions), Folk (a snowy New England folk night with flannel and pine), Bare Branches (a New England autumn evening in pine, rust and ochre), Folk Revival (a sunlit barn-dance poster in burnt orange, pine and mustard), The Anthology (a book of poems with chapter headings and pressed ferns), Bedroom Confessions (blush notes, Polaroids and handwritten scribbles), Blue Velvet (old Hollywood film stills in midnight blue and gold), Backstage (photocopied gig posters, ticket stubs and venue stamps), Popstar (music-TV chrome and chunky 3D buttons), Music (album sleeves and vinyl records), Sports (a striped pitch with a scoreboard and team jerseys), Diary (a pink suede diary cover with taped-in notes), Puzzle (a plain white jigsaw in black type), Glitterati (a glossy pink 2000s homepage with chrome and butterflies), Reblog Era (an indie blog with film grain and taped-up snapshots), Digital Dream (a lavender sky with chrome orbs and pearly panels), or one for the season: Christmas, Halloween, Fall, Easter or Valentine’s. On top you can add Christmas lights or fireworks, and something falling: snow, autumn leaves, confetti, stars or hearts. The host screen, the join page and every player’s phone show them all.',
  },
  {
    q: 'Can I add pictures to questions?',
    a: 'Yes. Add an image to any question and it shows big on the host screen. Turn on grid reveal to hide the picture behind tiles that clear one by one while the timer runs, for “what’s in the picture?” rounds. Images are checked to make sure they suit all ages.',
  },
  {
    q: 'Where are my quizzes saved?',
    a: 'Quizzes are saved in your browser, so there is nothing to sign up for. To use them on other devices, turn on sync in the studio: you get a private link (and QR code) that opens the same quizzes anywhere and keeps them up to date. You can also share a single quiz with a link or download a backup.',
  },
  {
    q: 'Can we play in teams?',
    a: 'Yes. Pick 2, 3 or 4 teams before you host. Players are put in the smallest team as they join, and each team scores the average of its players, so a small team can still win.',
  },
  {
    q: 'Can people play a quiz on their own time?',
    a: 'Yes. Make a challenge link in the studio and send it round. Everyone plays alone on their phone, whenever they like, against the clock, and sees where they rank on a shared leaderboard. Good for homework and remote friends.',
  },
  {
    q: 'Can I play on my own?',
    a: 'Yes. Play solo gives you five quick questions on a topic you choose. Your opponent is a recording of someone who answered the same five earlier, with their real answers and speed, or the computer on easy, medium or hard. Your own game is saved for the next player under a made-up name, and you can send a friend a link to beat your score.',
  },
  {
    q: 'What kinds of questions can I ask?',
    a: 'Multiple choice with 2 to 4 answers, true or false, type the answer (small typos are forgiven), put items in the right order, and polls with no right answer.',
  },
  {
    q: 'Are there ready-made quizzes?',
    a: 'Yes. Buzzline has free ready-made quizzes with answers, including Christmas movies, Christmas around the world, New Year’s Eve, pub general knowledge, office party icebreakers and classroom science and geography. Host any of them in one click.',
  },
  {
    q: 'Is Buzzline free?',
    a: 'Yes. Hosting and playing are free.',
  },
];

/** An FAQ answer as plain text, its points included. */
export const faqText = (f: (typeof FAQ)[number]) => [f.a, ...(f.list ?? []), f.after ?? ''].join(' ').trim();
