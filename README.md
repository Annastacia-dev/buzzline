# Buzzline

A live multiplayer quiz game. One big screen hosts; players join on their phones with a PIN.

## Run it

1. Create a Supabase project and run `supabase/migrations/*.sql` in its SQL editor (or `supabase db push`).
2. Copy `.env.example` to `.env.local` and fill in the three values. On Vercel, add the same three env vars.
3. Optional, for **Generate with AI**: add `ANTHROPIC_API_KEY` (a Claude API key) to `.env.local` and to Vercel.
4. Optional, for the **admin dashboard** at `/admin`: see [Admin dashboard](#admin-dashboard).

This project uses [pnpm](https://pnpm.io) (pinned in `package.json`). If you don't have it: `corepack enable`.

```bash
pnpm install
pnpm dev           # or: pnpm build && pnpm start
```

- Host screen: http://localhost:3000/host. Pick or write a quiz, then click **Host this quiz**.
- Players: open the address shown in the lobby (your computer's Wi-Fi IP, port 3000) and enter the PIN.
  On Windows you may need to allow Node through the firewall the first time.

## How it plays

Lobby → 10‑second countdown after Start game → 3‑second "get ready" → question with timer → answer reveal and chart → scoreboard → … → podium.

Players get a random avatar when they join and can pick another in the lobby. The big screen plays music
and sound effects for each stage (lobby, countdown, question, last five seconds, reveal, scoreboard, podium);
phones play short effects only. Both have a mute button. Everything is synthesized in `lib/sound.tsx`, no audio files.

**Auto** (top bar) moves from the answer reveal to the scoreboard to the next question by itself; the host picks how many
seconds each of those screens stays up (3 by default).

Scoring: a correct answer is worth 500–1000 points (faster is more), ×2 on double-points questions,
plus a streak bonus of +100 for each answer in a row (up to +500). A round ends early once everyone has answered.

**Up to 500 players** can join one game; the 501st is told the game is full.

**Joining late**: players can join any time until the podium. A late joiner starts on 0 at the bottom of the
standings and plays from the question on screen (or, during a reveal or scoreboard, from the next one).

**Keeping it friendly** (`lib/names.ts`):
- Nicknames go through a word filter, for live games and challenges. It sees through leetspeak, spacing and repeated
  letters ("F u u u ck", "B1tch"). Short words that hide inside real names (ass, tit, dick…) only count as whole words,
  so Cassidy, Titus and Dickens are fine.
- **Pause** (top bar, or the P key) stops the clock for everyone and covers the question on every screen; **Resume** carries
  on with exactly the time that was left. Answers sent while paused are turned away. It works by parking the round's start
  time far in the future (`lib/pause.ts`), so the database functions need no special case. On a reveal or scoreboard it
  holds auto mode.
- Phones show a witty line while waiting for the others, with each result and on the scoreboard (`lib/sayings.ts`). The
  ones shown before the reveal never hint at whether an answer was right.
- **Lock** (top bar) stops anyone else joining, at any point in the game.
- **🎲 Random names** (lobby) gives everyone who joins from then on a friendly "Adjective Animal" name instead of
  letting them type one.
- Clicking a player in the lobby opens a menu: give them extra time, or remove them.

**Accessibility**:
- **Extra time**: a player given extra time gets 1.5× every question's time, and their points are measured against
  their own, longer window. The round stays open after the normal buzzer only while someone with extra time still has to
  answer; the big screen then shows an "Extra time" countdown. The database enforces and scores it (`buzz_answer`,
  `buzz_end_question`).
- **Read aloud**: a button on the phone (live games and challenges) reads the question and its answers out, with
  each answer's shape. It uses the browser's own voice.
- **Calm mode**: the wavy-lines button on phones and on the big screen turns off animation, falling effects and
  confetti on that device. It starts on when the system asks for reduced motion (`lib/calm.tsx`).

**Sharing a result**: when the game ends, each phone offers **Share your win** (or **Share my result**), **Play again**
and a link to host a quiz of their own. Sharing uses the phone's share sheet, or copies the link where there isn't one.
The link, `/r/<code>`, carries the player's name, avatar, place, score, the quiz title and theme, signed with a key
derived from `SUPABASE_SECRET_KEY` (`lib/results.ts`). That means it needs no database table, keeps working after the
game is cleaned up, and an edited link just shows "not found". `/api/result` only signs a result for a real player of
a finished game. The page shows the result in the quiz's theme with a "make your own quiz" button. Its preview picture
in chats is drawn at `/r/<code>/card` (`lib/og-result.tsx`). Result pages are `noindex`.

## Question types, teams and challenges

**Question types** (the type picker on each question in **Edit quiz**, `lib/kinds.ts`):

- **Multiple choice** (2–4 answers; 2 makes it true or false), as before.
- **Type answer**: players type it. The host adds the answer plus other spellings that also count. The check ignores case,
  accents, punctuation and a leading "the/a/an", and forgives one typo (two in long words). Numbers must match exactly.
- **Put in order**: the host types 2–4 items in the right order. Every screen shows them in the same shuffled order
  (seeded by the PIN and question), and players tap them in order.
- **Poll**: no right answer and no points, and it doesn't break anyone's streak. The reveal shows the votes.

Typed answers and orders are checked by the server against the question they were given for, then stored as right (0) or
wrong (1). `buzz_answer()` only accepts that from the server, so a raw "choice 0" can't score a typed question. Phones
never see the accepted answers or the right order before the reveal.

**Team mode**: pick **Solo** or **2–4 teams** next to the theme before hosting. Players join the smallest team (Foxes, Owls,
Bees, Frogs; `lib/teams.ts`). A team scores the average of its players' scores, so a small team can win. The lobby shows
the teams, the scoreboard shows team standings above the players, the podium names the winning team, and each phone
shows its team and place.

**Challenge links** (**🏁 Challenge link** in the studio, `lib/challenge.ts`, `/c/<id>`): anyone plays the quiz alone on
their phone, whenever they like, against a shared leaderboard. The server keeps each player's clock, so answers are timed
and scored exactly like a live game. Nicknames are unique per challenge, and a reloaded page carries on where it left off.
Links last 30 days (`buzz_challenges`, `buzz_challenge_runs`).

**Play solo** (`/solo`, `lib/solo.ts`): five questions alone on a phone, on a ready-made topic or anything typed (AI writes
them). The opponent is a recording of someone who answered the same five, or the computer (easy, medium, hard) when there
isn't one. Every finished game becomes a recording for the next player, under a made-up name, unless the player had seen the
questions before or hardly answered. Ready-made quizzes are always cut into the same fives, and people who type the same topic
share its questions, so recordings match up. `/solo/<id>` is the link for a friend to beat. The server keeps the clock and marks
answers with the same code as challenge links (`lib/self-paced.ts`). Games are kept for six months (`buzz_solo_runs`).

Solo **Draw & Guess** (`lib/solo-draw.ts`) swaps the questions for five drawings that play back while you type guesses. Players
can add a drawing after a game, always of a ready-made word. Each is checked by AI before it's saved (`checkDrawing` in
`lib/moderate.ts`), one report takes it out of play, and an admin keeps or deletes it in `/admin#drawings`. Drawings live in
`buzz_drawings`; the first ones are made in code (`lib/starter-drawings.ts`). Live Draw & Guess games still save nothing.

## Ready-made quizzes

`/quiz` lists free quizzes with answers, and each has its own page at `/quiz/<slug>`: Christmas movies, Christmas around
the world, Christmas music, New Year's Eve, winter science, a pub quiz, food, 90s and 2000s, an office party quiz, capital
cities, science and animals (`lib/packs.ts`). Pages are static, carry `Quiz` JSON-LD and are in the sitemap.
**Host this quiz** opens `/host?pack=<slug>`, which adds the quiz to the studio once, in its suggested theme.
To add a quiz, add it to `PACKS`. Every question must pass the same checks as a hosted quiz.

## Times hosted

The studio shows how many times each quiz has been hosted. Only games that reach the podium count: a game ended early
doesn't. Each finished game leaves its id on the quiz (`lib/plays.ts`), so refreshing the podium doesn't count twice.

## Sync link (quizzes on every device)

**☁️ Sync devices** in the studio sidebar makes a private link, `/host?sync=<secret>`, shown with a QR code. Every browser
that opens it shares one library, with no account or email. Each quiz carries the time it was last changed. Deletes are
kept for 120 days as tombstones. Browsers send their changes a moment after each edit and pick up others' changes when
the studio opens or the tab comes back into view. The newest copy of each quiz wins, and games hosted on any of them are added up (`lib/sync.ts`). The server stores
the library under a SHA-256 of the secret (`buzz_sync_libraries`), so the table alone can't open anyone's quizzes.
Anyone with the link can change the quizzes, and the studio says so.

## Generate with AI

In the quiz studio, **✨ Generate with AI** asks for a topic, number of questions (up to 20), seconds per question
and difficulty. `app/api/generate` sends that to Claude (`claude-opus-5-5`, structured JSON output) in `lib/generate.ts`,
checks every question for its type and the new quiz opens in the editor for changes. Pick any **question types**: multiple
choice, true or false, type answer and put in order (all on to start with). Multiple choice gets
the biggest share. Picture questions are never put-in-order. Each difficulty is spelled out as who should be
able to answer (`LEVELS`), and hard quizzes get more thinking time. Topics that don't suit all ages are rejected with
a message: Claude judges the topic before writing (`suitable`), and educational topics such as wars or biology are fine.

**🖼 Questions with pictures** can be *None*, *Some* (a percentage you set, spread through the quiz) or *All* (also set by a 🖼 topic
idea such as *Flags of the world*). Claude writes each picture question about the picture ("Which country's flag is this?") without naming the answer, plus the words of a
Wikimedia Commons file name for it. `lib/pictures.ts` looks that up on Commons (exact file name first, then titles that
contain every key word, then a close match; a wrong picture is worse than none), and each picture goes through the same
all-ages check as an upload before it is stored in the `buzz-images` bucket. Questions without a usable picture are
dropped, so Claude writes a few spares (in a mixed quiz, spare text questions too). Commons files are free to use, but many photos ask for credit to their author.
Each server instance allows 10 generations per visitor per hour. Without `ANTHROPIC_API_KEY` the button shows a
"not set up" message and everything else works.

## Quiz themes

Pick a theme from the dropdown next to **Host this quiz** in the studio. The choice is remembered in the browser and
stays as you switch quizzes; the preview, the host screen and every player's phone use it. The join page takes on the
game's theme as soon as the PIN matches a game (including PINs that arrive in a link), and the landing page lets you
re-dress one sample question in any of them.

- **Classic** (default): cream paper, pastel blocks, black pills and stickers.
- **Doodlebug**: blue ink on beige paper, handwriting (Caveat Brush and Patrick Hand) and wobbly hand-drawn outlines,
  with doodle illustrations by a little bee mascot.
- **Inkblot**: black and white line art, Space Grotesk with Space Mono labels, solid ink accents, hatched fills and
  flat grey circles behind the illustrations, with a buzzer mascot.
- **Toybox**: soft pastel clay: puffy matte shapes in lavender, pink, mint and butter, lit from the top-left with soft
  tinted shadows, that squish when tapped. Rounded Fredoka font, with Classic's shapes as clay cut-outs.
- **Glass**: clear frosted glass floating over vivid, glowing bokeh: soft pools of orange, blue, magenta and teal
  with drifting circles of light, thin bright rims, white text in the device's own system font, pill-shaped answers
  with round glass badges and tinted glass buttons. Each phone moment swaps the colours (teal for correct, pink for
  wrong, gold for the podium). The QR card stays white so it scans.
- **Retro**: an old desktop. Grey windows with blue title bars, bevelled buttons, a blocky progress bar, VT323 and
  Silkscreen pixel type, a pixel mouse pointer, and pixel-art illustrations (`lib/pixels.tsx`) with a computer mascot.
- **Receipt**: till receipts hanging from a printer slot over a grey counter: shaded paper, torn edges, dashed lines,
  Space Mono, a barcode timer, and answers on carbon-copy sheets (white, pink, yellow, blue).
- **Polaroid**: a kraft-paper photo album. White prints with a thick bottom margin, tilted and held on with masking tape.
  Answers are four prints with handwritten captions, and lobby and podium players are prints too.
- **Messages**: a phone chat set in Inter. The question is a grey bubble, answers are coloured bubbles, the top bar is
  the chat's contact, and phones read like a thread, with Delivered receipts and typing dots while others answer.
- **Comic**: a comic book. Bangers and Comic Neue, black-inked panels, halftone dots, speech bubbles, starburst badges,
  and a POW!, ZAP! or OOPS! on phones.
- **Tarot**: gilded cream cards on a midnight cloth full of gold stars, set in Cinzel and Cormorant. Answers are four
  cards numbered I to IV, and each phone moment is a card of the major arcana (The Sun for a right answer).
- **Postcard**: postcards on a sky-blue desk, written in Kalam with Alfa Slab One headings. The question is the back
  of a postcard with a stamp and postmark, answers carry perforated stamps, and cards have airmail-striped edges.
- **Chalkboard**: chalk on a green board in a wooden frame, written in Schoolbell with Cabin Sketch headings. Headings
  and the question get wavy underlines, answers are boxes drawn in coloured chalk, and the phone's footer is the chalk ledge.
- **Typewriter**: a typed letter on cream paper in Special Elite and Courier Prime, with uneven ink. The host screen has a
  letterhead dated today, the question opens "Dear players," and ends in a blinking cursor, and badges are rubber stamps.
- **Concert ticket**: bright tickets under stage spotlights, set in Bebas Neue and Barlow Condensed. The question is a
  ticket with an ADMIT ONE stub, answers are tickets with punched notches and perforations, and phones tear off a stub.
- **Recipe card**: lined index cards with a red header rule on a gingham tablecloth, set in Playfair Display and Lora.
  Answers are ingredients with checkboxes, and the right one gets ticked.
- **Christmas**: gold-framed cream cards on a snowy red night, set in Mountains of Christmas and Nunito. The question has
  a candy-cane edge and holly, answers are wrapped presents with ribbons, and badges are glass baubles.
- **Fall**: stitched patches on flannel plaid in pumpkin, mustard, rust and olive, set in Fraunces and Work Sans.
  Answer shapes sit on leaves, and a maple leaf is caught on the question's corner.
- **Easter**: white cards on a pastel polka-dot cloth, set in Baloo 2 and Nunito. Answer shapes are painted on eggs,
  badges are banded eggs, and spring grass grows along the question and phone cards.
- **Valentine's**: lace doilies with scalloped edges on a pink cloth of little hearts, set in Dancing Script and
  Quicksand. Answers are pastel candy hearts printed in red, and badges are big hearts.
- **Newspaper**: a broadsheet front page in its own newsprint palette (not the pastels): faint columns of set type
  and halftone dots, a blackletter masthead in UnifrakturMaguntia, Playfair Display headlines and Old Standard TT text.
  Cards are clippings under a thick-and-thin rule, and the question is the lead headline under a red BREAKING kicker.
  Answers are sections of the paper (front-page red, black opinion, salmon business pages, halftone-grey sport), the
  podium is stacks of papers and badges are red "EXTRA" rubber stamps.
- **Folk**: a snowy New England folk night in its own palette (not the pastels): a pale winter-dusk sky with falling
  snow over a pine tree line, hand-lettered Amatic SC headings and Cabin text (the PIN and timer stay in Cabin, to read
  across a room). Cards are kraft set lists taped up under a buffalo-check flannel band, and the question is
  "Tonight's set". Answers are flannel, pine, porch light and lake blue, the podium is stacked firewood (snow on the
  winner's pile) and badges are embroidered flannel patches ("Right on", "Next verse", "Tuning up").
- **Bare Branches**: a New England autumn evening once the leaves are down, in its own palette (not the pastels):
  deep pine green with a faint 35mm grain, a faded line of hills and bare trees, and a few autumn leaves in the
  corners (never behind text on phones). Fraunces for headings, numbers and the question; DM Sans for reading;
  Caveat only for large accent words. The question is a printed notice with a ruled frame. Answers are parchment
  cards marked A–D in rust, moss, ochre and pine squares, and the letters replace the shapes on the tiles, the
  studio preview and the result bars, so they always match. The reveal turns the right answer moss and the rest
  muted rust; the timer is a thin ochre line. The join page is parchment with fern line drawings, lobby players are
  paper tags, the scoreboard has big serif ranks in ochre, rust and moss, and the winner's block is a postcard with
  a stamp. Confetti falls in autumn colours. No artist photos, album art, logos or lyrics.
- **Halloween**: a moonlit night sky with bats and a cobweb in the corner, set in Creepster and Nunito. Cards are
  scorched parchment with green slime dripping over the top, answers glow as a ribbed pumpkin, witch purple, slime and a
  ghost, the podium is three tombstones and badges are pumpkins.
- **Music**: cream album sleeves on a dark record-shop wall, set in Righteous and Outfit. The question has a stave and a
  note across the top, each answer's shape sits on a vinyl record, the answer bars are an equaliser and badges are records.
- **Sports**: a mowed, striped pitch with chalk lines, set in Graduate and Barlow Condensed. The question is an LED
  scoreboard, answers are team jerseys with a sash, badges are match balls and the podium is gold, silver and bronze.
- **Diary**: a dusty pink suede diary cover with a stitched edge and hearts and stars doodled in pen, set in Caveat Brush
  and Kalam. Cards are ruled notepaper taped on with washi tape, answers are pen-outlined notes in four stationery
  colours, highlighted words are underlined in lipstick and badges are hearts. (Its id was `collage` when it was called
  Cut & paste; quizzes saved with that id open in Diary.)
- **Puzzle**: a plain white jigsaw set in black Inter capitals, with a script word for emphasis. Faint cut lines run across
  the background, every card is a piece with a tab on top, the four answers fit together with no gap and are told apart
  by their black shapes, and badges are the missing piece: a piece-shaped hole onto a dark photo.
- **Glitterati**: a glamorous 2000s homepage in its own palette (not the pastels): blush, hot pink, chrome silver and
  lilac, set in Bagel Fat One and Nunito. Panels sit in a chrome frame with a pink glow and star and heart stickers,
  answers are glossy capsules, big headings are chrome (the question stays in plain ink) and badges are glossy hearts.
- **Reblog Era**: an indie blog from 2012 to 2015 in its own palette (not the pastels): faded charcoal with film grain,
  off-white posts, dusty rose, muted blue and burgundy, set in Instrument Serif and Barlow Condensed. The question is an
  ask from anonymous with a timestamp and tags, taped black-and-white snapshots (drawn, not photos) fill the gaps and
  the scoreboard is one long list.
- **Digital Dream**: a sleepy early-internet sky in its own palette (not the pastels): lavender to pale blue with clouds,
  stars, chrome orbs and a ringed planet, set in Comfortaa and Quicksand. Panels are pearly with an iridescent rim and
  nearly solid, with no live blur, so they stay readable and cheap to cast. The orbs drift in the lobby only.

- **Folk Revival**: a sunlit barn-dance poster in its own palette: warm parchment with film grain, oak leaves and
  pine sprigs in the margins, IM Fell English letterpress headings, Alegreya Sans text and handwritten labels. Answers
  are flat rectangular signs in burnt orange, forest green, mustard and barn brown (a stacked list on phones), the
  question is a ruled poster headline, pictures are prints held by paper corners, and the podium is hay bales.
- **The Anthology**: a book of poems: cream pages with a ruled frame, Cormorant headings and EB Garamond text,
  small-caps labels set between rules like chapter headings, a fleuron over each card and an ornament closing it,
  and pressed ferns and wildflowers drawn in the margins. Answers are quiet ruled rows numbered i–iv with one accent
  each (forest green, brown, burgundy, slate), and the scoreboard is a table of contents with dotted leaders.
- **Bedroom Confessions**: a late-afternoon bedroom wall in ivory and dusty pink: soft rounded notes with tape,
  Polaroids pinned up, handwritten scribbles in Nothing You Could Do, Gilda Display headings and Work Sans text.
  Answers are soft rounded notes in rose, peach, burgundy and ivory, each stuck up at its own tilt, that straighten
  when picked.
- **Blue Velvet**: an old Hollywood film still: midnight blue with grain, letterbox bars, ivory cards framed in a thin
  gold double rule, Bodoni Moda headings and spaced Josefin Sans capitals. The controls sit up in the black letterbox
  bar, and the answers are four frames of a film strip in one row, each with a numbered reel mark; the right one
  fills ivory.
- **Backstage**: a basement gig: a black wall of photocopied posters, Anton headlines over Barlow Condensed, tape and
  venue stamps in Special Elite, and the question on a torn flyer. Answers are bold blocks in red, off-white, acid
  yellow and electric blue; blocks are stacked unevenly and slam down onto their shadow when pressed; the scoreboard is a list of ticket stubs.
- **Popstar**: a music-TV countdown in brushed silver and icy pink: Orbitron headings and a chrome game PIN over Exo 2, glossy
  rounded panels with a holographic rim, sparkles in the corners, and chunky 3D buttons in hot pink, electric blue,
  icy pink and silver that press down when tapped. The controls float in a pill toolbar and pictures play on a TV.

These are original Buzzline designs: no artist names, photos, album art, logos or lyrics.

Those three and the six above live in their own files in `app/themes/`; the rest are in `app/globals.css`.

### Seasonal effects

Two dropdowns next to the theme add an animated layer over any theme, and they can be combined (lights *and*
snow, say):

- **Decoration**: **Christmas lights** (a string of twinkling bulbs along the top) or **Fireworks**.
- **Falling effect**: **Falling snow**, **Autumn leaves**, **Confetti**, **Falling stars** or **Floating hearts**
  (which rise).

Both are saved with the quiz (`quiz.effect` and `quiz.fall`), so the host screen, the join page, every phone and
challenge links show them, and the studio preview shows them over the card. Like the theme, the choices are
remembered in the browser; the Christmas and New Year packs suggest some. Quizzes saved before the split kept snow,
leaves or hearts in `effect`; `effectsOf()` reads those as the falling effect. Everything is drawn on one canvas
(`lib/effects.tsx`) that never takes taps, sizes itself to the screen, pauses while the tab is hidden and, with
"reduce motion" on, shows only the lights, held still. Effect ids are in `lib/effect-ids.ts`.

Illustrations for the illustrated themes are in `lib/doodles.tsx`. Themes are listed in `lib/themes.ts`. Each is a `[data-theme=…]` block of CSS variables and overrides at the end of
`app/globals.css`, so a new theme is a new entry there plus its CSS.

## Sharing, backups and images

Quizzes are saved in the browser, so the studio has three ways to move them around:

- **🔗 Share** saves a copy of the quiz on the server (`buzz_shared_quizzes`) and gives a link,
  `/host?quiz=<id>`. Opening it adds the quiz to that browser's studio once; opening it again just selects it.
  Later edits aren't in the copy, so share again to send them.
- **⤓ Back up** downloads every quiz as one JSON file. **Restore a backup** (or Import) adds the quizzes from it,
  skipping ones that are already there.
- **Question images**: add a picture under any question (click or drop). The browser shrinks it to at most 1600 px
  WebP (a GIF becomes a still of its first frame), then `/api/image` checks the file's real type and size (1.2 MB),
  asks Claude Haiku whether it is suitable for all ages (`lib/moderate.ts`) and only then stores it in the public
  `buzz-images` Supabase Storage bucket. Nudity, sexual content, gore, hate symbols and the like are refused, and so
  is any upload the check can't complete, so image uploads need `ANTHROPIC_API_KEY` too.
- **🧩 Grid reveal**: tick it under a question's image and the picture starts hidden behind a 5 × 4 grid of tiles
  that clear one at a time, in a random order, while the timer runs. The last tile only goes when time is up, and the
  answer screen shows the whole picture. Good for "what's in the picture?" rounds (`lib/reveal.tsx`). The host screen shows it in place of the mascot. Quizzes only keep image URLs from that
  bucket, so a shared quiz can't pull in pictures from other sites.

Both API routes are rate-limited per IP (30 shares and 120 images an hour). The table and bucket are created by
`supabase/migrations/20261123000000_shared_quizzes_and_images.sql`.

## Admin dashboard

`/admin` shows how Buzzline is used: visits and unique visitors, quizzes created (and by how many people, and where
they came from: written, AI, imported, ready-made, shared link, sample), games played, players, challenge-link plays,
top pages and referring sites. Pick 7 days, 30 days, 90 days or 12 months. Each number shows the change on the
period before it, and every chart can switch to a table.

**Quizzes created** lists each quiz added to a studio: when, how, its title and its number of questions. Quizzes live in their
makers' browsers, so the questions themselves are not sent. Once a quiz is hosted, its row opens that game's record, which has
them (the quiz's random id links the two, in `buzz_events`).

**Sign-in** is "Sign in with Google", checked on the server (`lib/admin.ts`): Google verifies the token, the address
must be in `ADMIN_EMAILS`, and a signed httpOnly cookie keeps you in for 7 days. Removing an address from
`ADMIN_EMAILS` signs it out. To set it up:

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an **OAuth client ID** of
   type **Web application**. Under **Authorized JavaScript origins** add your site (e.g. `https://www.buzzline.click`)
   and `http://localhost:3030` for local use. No redirect URIs are needed.
2. Set these in `.env.local` and in Vercel:
   - `NEXT_PUBLIC_GOOGLE_CLIENT_ID`: the client ID from step 1.
   - `ADMIN_EMAILS`: the Google addresses allowed in, comma-separated.
   - `ADMIN_SESSION_SECRET`: a long random string that signs the session cookie, e.g. `openssl rand -hex 32`.
     Optional: without it, a key derived from `SUPABASE_SECRET_KEY` is used.
3. Redeploy, open `/admin` and sign in.

**Tracking** is Buzzline's own, in the `buzz_events` table (`supabase/migrations/20261125000000_usage_events.sql`,
`lib/track.ts`). It uses no cookies and stores no IP addresses or names. A visitor is a hash of a server secret, the
day, the IP and the browser, so unique visitors are counted per day and can't be followed from day to day. Pages
report visits with a beacon (`app/VisitTracker.tsx` → `/api/track`). The studio reports new quizzes the same way,
and the API routes record games, joins and challenges. Bots are skipped. Local dev shares the production database,
so `pnpm dev` records nothing unless `BUZZ_TRACK_DEV=1`. The numbers start from when tracking went live: games
before then are deleted after 6 hours, so they can't be counted after the fact.

## Brand, SEO and GEO

- **Brand assets** live in `public/brand/` (logo, white logo, logo + mark lockup, the "b." mark; SVG and PNG) and are
  built from the brand font by `pnpm brand` (`scripts/brand.mjs`), which also writes the favicon (`app/favicon.ico`,
  `app/icon.svg`), the Apple touch icon and the web app icons in `public/icons/`. Fonts are in `assets/fonts/` (SIL OFL).
- **Share images** are plain JPEG files in `public/share/` (`home`, `host`, `join`), since chat apps such as WhatsApp
  show those most reliably. They're drawn with `next/og` in `lib/og-cards.tsx` (served as PNG drafts at `/og/<name>`);
  after changing a drawing, run the app and `pnpm og` (or `pnpm og http://localhost:3030`) to save new JPEGs. Game
  links (`/join?pin=…`) are drawn on request by `app/join/card/route.ts` (`lib/og-join.tsx`) with the quiz's name and
  PIN in its theme's colours, with a matching title (and `noindex`).
- **Metadata**: titles, descriptions, canonical links and Open Graph / X cards in each segment's `layout.tsx`;
  `app/sitemap.ts`, `app/robots.ts` and `app/manifest.ts`. The in-game `/play` screen is `noindex`.
- **GEO** (answer engines like ChatGPT, Claude, Perplexity and Google AI Overviews): the landing page has a visible FAQ plus
  JSON-LD (`WebSite`, `WebApplication`, `FAQPage`), `/llms.txt` gives a plain-text summary, and `robots.txt` welcomes AI crawlers.
  All of it comes from one source, `lib/site.ts`, so the facts stay in step.
- Set `NEXT_PUBLIC_SITE_URL` if you add a custom domain; otherwise Vercel's production URL is used for canonical links.

## How it's built

- **Next.js App Router**. Pages: `app/page.tsx` (landing), `app/join`, `app/play` (phone), `app/host` (quiz studio + stage).
- **Game state** lives in Supabase (`buzz_games` and `buzz_players` tables, schema in `supabase/migrations/`; challenges, sync links and shared quizzes have their own `buzz_` tables).
  Route handlers use the secret key; browsers never touch the tables (RLS is on with no policies).
  Answers go through `buzz_answer()` and scoring through `buzz_end_question()`: database functions that lock
  the game row, so simultaneous answers can't double-score or miss ending the round.
- **Real-time** uses Supabase Realtime Broadcast: after each change the server pings channel `buzzline:game:<PIN>`,
  and each screen refetches its own view from `/api/view`. Question timers need no background job:
  the first read after the buzzer ends the question. This makes it safe on serverless hosts like Vercel.
- **Up to 500 players** per game (`MAX_PLAYERS` in `lib/game.ts`). To keep that cheap:
  - pings only the big screen needs (each answer, each join) go to `buzzline:game:<PIN>:host`, so 500 answers don't
    become 250,000 messages to phones; phones get the lobby head count on every join up to 50, then every 10th;
  - phones read their view through `buzz_player_view()`, one database call returning a few hundred bytes (their own
    score, the question on screen, the head count, the player just ahead and team totals), not the whole quiz and
    every player;
  - phones spread their refetches over 0.3s after a ping (0.5s at the buzzer), so they don't all arrive at once;
  - a phone without a live connection checks `/api/stamp?pin=` (state, question and last update, cached by the CDN
    for 1s) every ~1.5s and refetches its view only when that changes. Supabase's Free plan allows 200 Realtime
    connections and Pro 500, so on Free the phones past 200 still play, a second or so behind.
  - the host lobby switches to compact chips in a scrolling box above 60 players.
- **Region**: `vercel.json` runs functions in Dublin (`dub1`), next to the Supabase project (eu-west-1).
  If your Supabase project is elsewhere, change it to the nearest Vercel region.
- **Folders** (`lib/folders.ts`): **+ New folder** above the quiz list, then drag quizzes onto a folder or pick one
  from the 📁 menu beside the quiz title (which also has **New folder…**). Folders fold shut, and a folded folder is
  highlighted when it holds the quiz you have open. ✎ renames a folder (renaming it to another folder's name puts
  the two together) and ✕ deletes it, keeping its quizzes. A folder is just a name on each quiz in it
  (`Quiz.folder`), so folders come along with sync and backups; a folder with nothing in it yet is kept in this
  browser only. Shared copies of a quiz leave the folder behind.
- **Quizzes** are saved in the host browser's localStorage. Each quiz opens in **Preview** (questions and answers, with the right
  answer hidden); **Edit quiz** shows the answers and lets the host add, edit, duplicate, delete and reorder questions
  (one question at a time, with a scrollable rail of all questions: drag in the rail or use the arrows). **Import spreadsheet** creates a quiz from a Kahoot-format `.xlsx`
  (header row Question, Answer 1–4, Time limit (seconds), Correct answer(s), with Kahoot's official template also accepted;
  read in the browser by `lib/spreadsheet.ts`). Rows it can't use are listed after the import.
  The same **Import** button takes a **PowerPoint `.pptx`** (up to 60 MB, read in the browser by `lib/slides.ts`; save `.ppt`,
  Keynote or Google Slides as `.pptx` first):
  - **Question slides** become questions as they are. That means a title that ends in "?" (or starts "Q3"), with 2–4 answers
    below it. The right answer is marked with ✓/✔/★ or `*`, "(correct)", bold, or an `Answer: B` / `Answer: Paris` line on
    the slide or in the speaker notes. "30 seconds" in the notes sets the timer (20 by default). The biggest picture on the
    slide comes along as the question's picture, through the usual upload and safety check. Other slides, like a title or
    a thank-you slide, are ignored; question slides with no answer marked are listed as skipped.
  - **Any other deck** (a lesson, a talk) offers **✨ Write the quiz**. Its slide text and speaker notes (up to 30,000
    characters, `deckText`) go to `/api/generate` as `source`. Claude then writes questions only about what the slides
    cover, with the same choice of number, time, difficulty and types as Generate with AI.
  **Download spreadsheet template** under the button gives a ready `.xlsx` with those columns and four example questions
  (built in the browser by `lib/template.ts`); a filled-in template also imports into Kahoot.
