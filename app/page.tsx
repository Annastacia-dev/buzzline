import Link from 'next/link';
import { Shape } from '@/lib/client';
import { Scallop } from '@/lib/deco';
import { Avatar } from '@/lib/avatars';
import { Doodle } from '@/lib/doodles';
import { FAQ, FEATURES, SITE, SITE_URL, faqText } from '@/lib/site';
import { THEMES, THEME_GROUPS, hasDoodles, type ThemeId } from '@/lib/themes';
import PlayDemo from './PlayDemo';
import QuickJoin from './QuickJoin';
import ThemePicker from './ThemePicker';
import TopicStart from './TopicStart';
import { themeSamples } from './themeSamples';
import styles from './landing.module.css';
import { poster, scribble } from '@/lib/fonts';
import { SiteFooter, SiteNav } from './SiteChrome';


// Topics on the ticker; each one opens the AI writer with it filled in.
const TOPICS = ['90s pop', 'Capital cities', 'The Office', 'Dinosaurs', 'The periodic table', 'Premier League', 'Disney films',
  'Flags of the world', 'Space', 'Famous paintings', 'Cheese', 'Harry Potter', 'The water cycle', '2000s TV', 'Inventions', 'Volcanoes', 'Musicals', 'Board games'];
const ai = (topic: string) => `/host?ai=${encodeURIComponent(topic)}`;

const ROOMS = [
  { who: 'Friends & parties', line: 'Settle the group chat’s longest argument, once and for all.', topic: '2000s pop' },
  { who: 'Team socials', line: 'Friday drinks, new-starter icebreakers and the office league.', topic: 'Office films and TV' },
  { who: 'Classrooms', line: 'Revision that even the back row wants to answer.', topic: 'The water cycle' },
  { who: 'Family nights', line: 'Grandparents against grandkids, every phone in the room.', topic: 'Disney films' },
  { who: 'Video calls', line: 'Share your screen and everyone plays from wherever they are.', topic: 'Flags of the world' },
];

const FACTS = [
  { big: 'Free', small: 'to host and to play' },
  { big: '5', small: 'games, with more on the way' },
  { big: '500', small: 'players in one game' },
  { big: '0', small: 'apps to download' },
  { big: '1 min', small: 'from idea to PIN' },
];

// Structured data for search engines and AI answer engines: the app itself, the site, and the FAQ below.
const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', '@id': `${SITE_URL}/#website`, name: SITE.name, url: SITE_URL, description: SITE.description, inLanguage: 'en' },
    {
      '@type': 'WebApplication', '@id': `${SITE_URL}/#app`, name: SITE.name, url: SITE_URL, description: SITE.description,
      applicationCategory: 'GameApplication', applicationSubCategory: 'Party game', operatingSystem: 'Any (web browser)',
      browserRequirements: 'Requires a modern web browser with JavaScript', isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      featureList: FEATURES, image: `${SITE_URL}/share/home.jpg`, screenshot: `${SITE_URL}/share/home.jpg`,
      audience: { '@type': 'Audience', audienceType: 'Friends, families, teams, teachers and event hosts at social gatherings' },
    },
    {
      '@type': 'FAQPage', '@id': `${SITE_URL}/#faq`,
      mainEntity: FAQ.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: faqText(f) } })),
    },
  ],
};

// The party games in every theme: the same house, answer and players, so only the look changes.
const HOUSE = ['M60 62h80v52H60z', 'M50 64 100 24l50 40', 'M92 114V88h16v26', 'M70 74h14v12H70z', 'M116 74h14v12h-14z', 'M124 40V26h10v22'];
const INKS = ['var(--ink)', 'var(--pink-ink)', 'var(--lilac-ink)', 'var(--ink)', 'var(--sage-ink)', 'var(--butter-ink)'];
const SUSPECTS = [{ name: 'Maya', avatar: 3 }, { name: 'Theo', avatar: 9 }, { name: 'Priya', avatar: 13 }];

// One theme's sample of each game, dressed in that theme, for the theme picker; the picker shows the game picked.
function ThemePreview({ id, i }: { id: ThemeId; i: number }) {
  const t = THEMES.find(x => x.id === id)!, ex = themeSamples[id];
  return (
    <figure className={styles.theme}>
      <div className={styles.themeStage} data-theme={id} aria-hidden>
        {!hasDoodles(id)
          ? <Scallop color="var(--pink)" size={120} rotate={-18} className={styles.themeDeco} />
          : <Doodle theme={id} name="mascot" size={66} className={`bob ${styles.themeMascot}`} />}
        <div className={`card ${styles.themeCard}`} data-g="quiz">
          <div className={styles.liveTop}><span className="pill dark">Q {(i % 12) + 1} / 12</span><span className={styles.liveTimer}>{6 + (i * 7) % 11}</span></div>
          <div className={styles.liveQ}>{ex.q}</div>
          <div className={styles.liveTiles}>
            {ex.answers.map((a, j) => <div key={a} className={`tile c${j} ${j === ex.right ? 'right' : ''}`}><Shape i={j} />{a}</div>)}
          </div>
        </div>
        <div className={`card ${styles.themeCard}`} data-g="draw">
          <div className={styles.liveTop}><span className="pill dark">Maya is drawing</span><span className={styles.liveTimer}>{12 + (i * 5) % 40}</span></div>
          <div className={styles.liveBlanks}>H _ _ _ _</div>
          <div className={styles.liveSketch}>
            <svg viewBox="40 16 130 104">{HOUSE.map((d, j) => <path key={d} d={d} stroke={INKS[j]} />)}</svg>
          </div>
          <div className={styles.liveGuesses}><span className="pill">Theo: a tent?</span><span className="pill">Priya got it!</span></div>
        </div>
        <div className={`card ${styles.themeCard}`} data-g="who">
          <div className={styles.liveTop}><span className="pill dark">Round {(i % 8) + 1} / 8</span><span className={styles.liveTimer}>{5 + (i * 3) % 15}</span></div>
          <div className={styles.liveWhoQ}>Your hidden talent?</div>
          <div className={`tile c1 ${styles.liveQuote}`}>“I can peel an orange in one go with my eyes shut”</div>
          <div className={styles.liveSuspects}>{SUSPECTS.map(s => <span key={s.name}><Avatar i={s.avatar} size={38} />{s.name}</span>)}</div>
        </div>
        <div className={`card ${styles.themeCard}`} data-g="act">
          <div className={styles.liveTop}><span className="pill dark">Turn {(i % 8) + 1} / 8</span><span className={styles.liveTimer}>{14 + (i * 7) % 40}</span></div>
          <div className={styles.liveActor}><Avatar i={9} size={76} /><span><b>Theo</b> is acting</span></div>
          <ul className="act-words"><li><b>brain freeze</b></li><li><b>a tug of war</b></li><li><b>a waiter</b></li></ul>
        </div>
        <div className={`card ${styles.themeCard}`} data-g="most">
          <div className={styles.liveTop}><span className="pill dark">Round {(i % 10) + 1} / 10</span><span className={styles.liveTimer}>{4 + (i * 3) % 15}</span></div>
          <div className={styles.liveQ}>Who’s most likely to miss their own flight?</div>
          <ul className="who-votes">
            {SUSPECTS.map((s, j) => <li key={s.name} className={j === 1 ? 'right' : ''}><Avatar i={s.avatar} size={28} /><span className="nm">{s.name}</span><span className="bar" style={{ width: `${[30, 100, 15][j]}%` }} /><b>{[2, 6, 1][j]}</b></li>)}
          </ul>
        </div>
      </div>
      <figcaption>
        <h4>{t.name}</h4>
        <p>{t.blurb}. {ex.note}</p>
      </figcaption>
    </figure>
  );
}

export default function Landing() {
  const groups = THEME_GROUPS.map(g => ({ id: g.id, name: g.name, themes: g.themes.map(t => ({ id: t.id, name: t.name, swatch: t.swatch })) }));
  const order = groups.flatMap(g => g.themes.map(t => t.id));
  return (
    <div className={`${styles.page} ${poster.variable} ${scribble.variable}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />

      <SiteNav page="home" />

      {/* ---------- hero: the promise on the left, a question you can actually play on the right ---------- */}
      <header className={`${styles.wrap} ${styles.hero}`}>
        <div className={styles.heroText}>
          <p className={styles.stamp}>Free <i /> No app <i /> No sign-up</p>
          <h1><span>Games for</span> <span>every</span> <span className={styles.hl}>get-together</span></h1>
          <p className={styles.lede}>Quizzes, drawing, acting and voting games for parties, team socials, classrooms and family nights. Put the game on the big screen, everyone plays on their own phone, and the scoreboard settles it.</p>
          <TopicStart id="topic-hero" />
          <div className={styles.heroMore}>
            <a href="#games" className={styles.under}>or pick another game</a>
            <Link href="/solo" className={styles.under}>play solo</Link>
            <QuickJoin />
          </div>
        </div>
        <div className={styles.heroPlay}>
          <p className={styles.note} aria-hidden>go on, have a go
            <svg viewBox="0 0 60 50" width="46" height="38"><path d="M4 6c18 0 34 8 40 30M44 36l-9-5M44 36l3-10" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
          </p>
          <PlayDemo />
        </div>
      </header>

      {/* ---------- ticker of topics, each a shortcut into the AI writer ---------- */}
      <div className={styles.ticker}>
        <span className={styles.tickerLabel}>Quiz ideas</span>
        <div className={styles.tickerRun}>
          {[0, 1].map(k => (
            <div key={k} className={styles.tickerTrack} aria-hidden={k === 1 || undefined}>
              {TOPICS.map(t => <Link key={t} href={ai(t)} tabIndex={k === 1 ? -1 : undefined}>{t}</Link>)}
            </div>
          ))}
        </div>
      </div>

      {/* ---------- the games ---------- */}
      <section id="games" className={`${styles.wrap} ${styles.games}`}>
        <h2 className={styles.label}>Pick a game</h2>
        <ul>
          <li className={styles.gameQuiz}>
            <div className={styles.gameArt} aria-hidden>
              <div className={styles.artTiles}>{['#f05b35', '#2d6fe0', '#f5d66f', '#3aa35b'].map((c, i) => <span key={c} style={{ background: c }}><Shape i={i} /></span>)}</div>
            </div>
            <div className={styles.gameText}>
              <span className={styles.gameTag}>The classic</span>
              <h3>Buzzquiz</h3>
              <p>Type a topic or write your own questions. Everyone answers on their phone, quick right answers score more, and the podium settles it.</p>
              <Link href="/host" className={styles.gameGo}>Host a quiz <span aria-hidden>→</span></Link>
            </div>
          </li>
          <li className={styles.gameDraw}>
            <div className={styles.gameArt} aria-hidden>
              <svg viewBox="0 0 200 150" className={styles.artSketch}>
                <rect x="6" y="6" width="188" height="138" rx="12" fill="#fff" stroke="#1b1b1b" strokeWidth="4" />
                <path d="M40 112c10-30 30-48 60-50s48 18 56 48" fill="none" stroke="#1b1b1b" strokeWidth="5" strokeLinecap="round" />
                <circle cx="100" cy="46" r="18" fill="none" stroke="#e5432d" strokeWidth="5" />
                <path d="M93 44h0M107 44h0" stroke="#1b1b1b" strokeWidth="6" strokeLinecap="round" />
                <path d="M92 52c4 4 12 4 16 0" fill="none" stroke="#1b1b1b" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M30 128h140" stroke="#3aa35b" strokeWidth="5" strokeLinecap="round" strokeDasharray="2 12" />
              </svg>
              <span className={styles.artGuess}>a mountain?</span>
            </div>
            <div className={styles.gameText}>
              <span className={styles.gameTag}>New</span>
              <h3>Draw &amp; Guess</h3>
              <p>Take turns drawing a secret word with your finger. The drawing appears live on the big screen while everyone races to type the answer.</p>
              <Link href="/draw" className={styles.gameGo}>Host Draw &amp; Guess <span aria-hidden>→</span></Link>
            </div>
          </li>
          <li className={styles.gameWho}>
            <div className={styles.gameArt} aria-hidden>
              <span className={styles.artQuote}>“I once got lost in IKEA for three hours”</span>
              <svg viewBox="0 0 220 70" className={styles.artFaces}>
                {[['#f05b35', 35], ['#f5d66f', 110], ['#2d6fe0', 185]].map(([c, x]) => (
                  <g key={x}>
                    <circle cx={x} cy="35" r="28" fill={c as string} stroke="#1b1b1b" strokeWidth="4" />
                    <text x={x} y="47" textAnchor="middle" fontSize="34" fontWeight="900" fill="#1b1b1b">?</text>
                  </g>
                ))}
              </svg>
            </div>
            <div className={styles.gameText}>
              <span className={styles.gameTag}>New</span>
              <h3>Who Said It</h3>
              <p>Everyone answers a few fun questions on their phone. Then the answers hit the big screen, and you guess who wrote each one.</p>
              <Link href="/who" className={styles.gameGo}>Host Who Said It <span aria-hidden>→</span></Link>
            </div>
          </li>
          <li className={styles.gameAct}>
            <div className={styles.gameArt} aria-hidden>
              <span className={styles.artWord}><small>Act out</small>a waiter</span>
              <svg viewBox="0 0 160 170" className={styles.artMime}>
                <g fill="none" stroke="#1b1b1b" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="72" cy="38" r="20" fill="#f5d66f" strokeWidth="5" />
                  <path d="M72 60v52M72 112l-22 46M72 112l24 46M72 74l36-8 14-26M72 76l-30 18 12 20" />
                  <path d="M98 36h48" strokeWidth="7" />
                </g>
                <path d="M110 33a12 12 0 0 1 24 0z" fill="#f05b35" stroke="#1b1b1b" strokeWidth="4" />
              </svg>
            </div>
            <div className={styles.gameText}>
              <span className={styles.gameTag}>New</span>
              <h3>Act It Out</h3>
              <p>Secret words come up on your phone. Act out as many as you can while your team shouts guesses against the clock. No typing, so everyone from kids to grandparents can play.</p>
              <Link href="/act" className={styles.gameGo}>Host Act It Out <span aria-hidden>→</span></Link>
            </div>
          </li>
          <li className={styles.gameMost}>
            <div className={styles.gameArt} aria-hidden>
              <span className={styles.artQuote}>…miss their own flight?</span>
              <svg viewBox="0 0 220 96" className={styles.artFaces}>
                <path d="M86 30 82 6l16 12L110 0l12 18 16-12-4 24z" fill="#f5d66f" stroke="#1b1b1b" strokeWidth="4" strokeLinejoin="round" />
                {[['#bde9d9', 35, 24], ['#f05b35', 110, 30], ['#2d6fe0', 185, 24]].map(([c, x, r]) => (
                  <g key={x}>
                    <circle cx={x} cy="62" r={r} fill={c as string} stroke="#1b1b1b" strokeWidth="4" />
                    <path d={`M${+x - 8} 58h0M${+x + 8} 58h0`} stroke="#1b1b1b" strokeWidth="7" strokeLinecap="round" />
                    <path d={`M${+x - 8} 69c4 5 12 5 16 0`} fill="none" stroke="#1b1b1b" strokeWidth="4" strokeLinecap="round" />
                  </g>
                ))}
              </svg>
            </div>
            <div className={styles.gameText}>
              <span className={styles.gameTag}>New</span>
              <h3>Most Likely To</h3>
              <p>Who’s most likely to fall asleep first? Everyone votes for someone in the room, then the big screen crowns the winner. Score when you vote with the crowd.</p>
              <Link href="/most" className={styles.gameGo}>Host Most Likely To <span aria-hidden>→</span></Link>
            </div>
          </li>
        </ul>
        <div className={styles.solo}>
          <div className={styles.soloText}>
            <h3>On your own? Play solo</h3>
            <p>Answer five quick questions or guess five drawings, against a recording of someone who already played them, or the computer. No PIN and no big screen.</p>
          </div>
          <div className={styles.soloDuel} aria-hidden>
            <Avatar i={3} size={64} /><b>vs</b><Avatar i={10} size={64} />
          </div>
          <Link href="/solo" className={styles.gameGo}>Play now <span aria-hidden>→</span></Link>
        </div>
        <p className={styles.gamesMore}>More games are on the way. <Link href="/feedback?type=feature">Tell us what to build next →</Link></p>
      </section>

      {/* ---------- how a game goes ---------- */}
      <section id="how" className={`${styles.wrap} ${styles.how}`}>
        <h2 className={styles.label}>How a game goes</h2>
        <ol>
          <li>
            <span className={styles.num}>01</span>
            <h3>Pick a game</h3>
            <p>A quiz, drawing, acting, voting or guessing who said what. Type a topic and AI writes the questions or words in seconds, use a ready-made pack, or write your own.</p>
            <div className={styles.mockTopic} aria-hidden><span>Dinosaurs</span><b>10 questions · mixed</b><i /><i /><i /></div>
          </li>
          <li>
            <span className={styles.num}>02</span>
            <h3>Dress the room</h3>
            <p>Pick one of {THEMES.length} themes. The big screen, the join page and every player’s phone change with it.</p>
            <div className={styles.mockFan} aria-hidden>
              {(['backstage', 'chalkboard', 'glitterati', 'velvet', 'comic', 'classic'] as ThemeId[]).map(id => {
                const t = THEMES.find(x => x.id === id)!;
                return <span key={id} style={{ background: t.swatch[0], color: t.swatch[1], borderColor: t.swatch[1] }}>{t.name}</span>;
              })}
            </div>
          </li>
          <li>
            <span className={styles.num}>03</span>
            <h3>Share the PIN</h3>
            <p>Everyone joins from their phone browser with a nickname. Quick answers and good guesses score, and the podium waits at the end.</p>
            <div className={styles.mockPin} aria-hidden>
              <div>{'482913'.split('').map((d, i) => <b key={i}>{d}</b>)}</div>
              <span>{[3, 9, 13, 0, 20, 5].map(a => <Avatar key={a} i={a} size={30} />)}<em>+ 26 joined</em></span>
            </div>
          </li>
        </ol>
      </section>

      {/* ---------- themes: one question, every look ---------- */}
      <section id="themes" className={styles.themesBand}>
        <div className={styles.wrap}>
          <div className={styles.bandHead}>
            <h2 className={styles.poster}>Every game.<br />{THEMES.length} looks.</h2>
            <p>Same game, a different room. Every game can wear any theme: pick a name to re-dress the screen, the way it’ll look on the night.</p>
          </div>
          <ThemePicker groups={groups} first="classic">
            {order.map((id, i) => <ThemePreview key={id} id={id} i={i} />)}
          </ThemePicker>
        </div>
      </section>

      {/* ---------- who it's for ---------- */}
      <section className={`${styles.wrap} ${styles.rooms}`}>
        <h2 className={styles.label}>Made for</h2>
        <ul>
          {ROOMS.map(r => (
            <li key={r.who}>
              <Link href={ai(r.topic)}>
                <b>{r.who}</b>
                <span>{r.line}</span>
                <em>Try “{r.topic}” <span aria-hidden>→</span></em>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ---------- the small print ---------- */}
      <section className={`${styles.wrap} ${styles.facts}`} aria-label="At a glance">
        <dl>
          {FACTS.map(f => <div key={f.big}><dt>{f.big}</dt><dd>{f.small}</dd></div>)}
        </dl>
        <p>Also in the box for quizzes: picture questions that reveal tile by tile, team mode, challenge links to play alone any time, Kahoot spreadsheet import, and <Link href="/quiz">ready-made quizzes</Link> you can host in one click.</p>
      </section>

      {/* ---------- FAQ (also published as structured data above) ---------- */}
      <section id="faq" className={`${styles.wrap} ${styles.faq}`}>
        <div className={styles.faqHead}>
          <h2 className={styles.label}>Asked a lot</h2>
          <p>Something else? The studio explains itself as you go, and nothing needs an account.</p>
        </div>
        <div className={styles.faqList}>
          {FAQ.map((f, i) => (
            <details key={f.q} open={i === 0}>
              <summary><h3>{f.q}</h3><span aria-hidden /></summary>
              <p>{f.a}</p>
              {f.list && <ul>{f.list.map(l => { const at = l.indexOf(': '); return <li key={l}><b>{l.slice(0, at)}:</b> {l.slice(at + 2)}</li>; })}</ul>}
              {f.after && <p>{f.after}</p>}
            </details>
          ))}
        </div>
      </section>

      {/* ---------- closing ---------- */}
      <section className={styles.closing}>
        <div className={styles.wrap}>
          <h2 className={styles.poster}>Got a topic?<br />That’s a game.</h2>
          <TopicStart id="topic-end" tone="dark" />
          <p>Free to host, free to play. About a minute from topic to PIN, or <a href="#games">pick another game</a>.</p>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
