import Link from 'next/link';
import { Archivo, Caveat } from 'next/font/google';
import { Shape } from '@/lib/client';
import { Scallop } from '@/lib/deco';
import { Avatar } from '@/lib/avatars';
import { Doodle } from '@/lib/doodles';
import { FAQ, FEATURES, SITE, SITE_URL } from '@/lib/site';
import { THEMES, THEME_GROUPS, hasDoodles, type ThemeId } from '@/lib/themes';
import PlayDemo from './PlayDemo';
import QuickJoin from './QuickJoin';
import ThemePicker from './ThemePicker';
import TopicStart from './TopicStart';
import { themeSamples } from './themeSamples';
import styles from './landing.module.css';

// The landing page's own voice: a condensed poster face for headlines, and a marker hand for the odd note in the margin.
const poster = Archivo({ variable: '--font-poster', subsets: ['latin'], axes: ['wdth'] });
const scribble = Caveat({ variable: '--font-scribble', subsets: ['latin'], weight: '700' });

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
  { big: '500', small: 'players in one game' },
  { big: '0', small: 'apps to download' },
  { big: '1,000', small: 'points for the fastest right answer' },
  { big: '2×', small: 'double-points questions' },
];

// Structured data for search engines and AI answer engines: the app itself, the site, and the FAQ below.
const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', '@id': `${SITE_URL}/#website`, name: SITE.name, url: SITE_URL, description: SITE.description, inLanguage: 'en' },
    {
      '@type': 'WebApplication', '@id': `${SITE_URL}/#app`, name: SITE.name, url: SITE_URL, description: SITE.description,
      applicationCategory: 'GameApplication', applicationSubCategory: 'Quiz game', operatingSystem: 'Any (web browser)',
      browserRequirements: 'Requires a modern web browser with JavaScript', isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      featureList: FEATURES, image: `${SITE_URL}/share/home.jpg`, screenshot: `${SITE_URL}/share/home.jpg`,
      audience: { '@type': 'Audience', audienceType: 'Teachers, event hosts, teams and friends running quiz nights' },
    },
    {
      '@type': 'FAQPage', '@id': `${SITE_URL}/#faq`,
      mainEntity: FAQ.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    },
  ],
};

// One theme's sample question, dressed in that theme, for the theme picker.
function ThemePreview({ id, i }: { id: ThemeId; i: number }) {
  const t = THEMES.find(x => x.id === id)!, ex = themeSamples[id];
  return (
    <figure className={styles.theme}>
      <div className={styles.themeStage} data-theme={id} aria-hidden>
        {!hasDoodles(id)
          ? <Scallop color="var(--pink)" size={120} rotate={-18} className={styles.themeDeco} />
          : <Doodle theme={id} name="mascot" size={66} className={`bob ${styles.themeMascot}`} />}
        <div className={`card ${styles.themeCard}`}>
          <div className={styles.liveTop}><span className="pill dark">Q {(i % 12) + 1} / 12</span><span className={styles.liveTimer}>{6 + (i * 7) % 11}</span></div>
          <div className={styles.liveQ}>{ex.q}</div>
          <div className={styles.liveTiles}>
            {ex.answers.map((a, j) => <div key={a} className={`tile c${j} ${j === ex.right ? 'right' : ''}`}><Shape i={j} />{a}</div>)}
          </div>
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

      <div className={styles.navBar}>
      <nav className={`${styles.wrap} ${styles.nav}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a small static SVG mark */}
        <Link href="/" className={styles.mark}><img src="/brand/buzzline-mark.svg" alt="Buzzline" width={46} height={46} /></Link>
        <div className={styles.navLinks}>
          <a href="#how">How it works</a>
          <a href="#themes">Themes</a>
          <Link href="/quiz">Ready-made quizzes</Link>
          <a href="#faq">FAQ</a>
        </div>
        <div className={styles.navCta}>
          <Link href="/join" className={styles.navJoin}>Join a game</Link>
          <Link href="/host" className={styles.inkBtn}>Host a quiz</Link>
        </div>
      </nav>
      </div>

      {/* ---------- hero: the promise on the left, a question you can actually play on the right ---------- */}
      <header className={`${styles.wrap} ${styles.hero}`}>
        <div className={styles.heroText}>
          <p className={styles.stamp}>Free <i /> No app <i /> No sign-up</p>
          <h1><span>Who here</span> <span>knows the</span> <span className={styles.hl}>most?</span></h1>
          <p className={styles.lede}>Type any topic and Buzzline writes the quiz. Put it on the big screen, everyone answers on their own phone, and the scoreboard settles it.</p>
          <TopicStart id="topic-hero" />
          <div className={styles.heroMore}>
            <Link href="/host" className={styles.under}>or write your own questions</Link>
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
        <span className={styles.tickerLabel}>Try</span>
        <div className={styles.tickerRun}>
          {[0, 1].map(k => (
            <div key={k} className={styles.tickerTrack} aria-hidden={k === 1 || undefined}>
              {TOPICS.map(t => <Link key={t} href={ai(t)} tabIndex={k === 1 ? -1 : undefined}>{t}</Link>)}
            </div>
          ))}
        </div>
      </div>

      {/* ---------- how a game goes ---------- */}
      <section id="how" className={`${styles.wrap} ${styles.how}`}>
        <h2 className={styles.label}>How a game goes</h2>
        <ol>
          <li>
            <span className={styles.num}>01</span>
            <h3>Type a topic</h3>
            <p>Claude writes up to 20 questions in seconds: multiple choice, true or false, typed answers and put-in-order. Change anything you like, or write them all yourself.</p>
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
            <p>Players join from any phone browser with a nickname. Quicker right answers score more, and the podium waits at the end.</p>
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
            <h2 className={styles.poster}>One quiz.<br />{THEMES.length} looks.</h2>
            <p>Same questions, a different room. Pick a name to re-dress the screen, the way it’ll look on the night.</p>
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
        <p>Also in the box: picture questions that reveal tile by tile, team mode, challenge links to play alone any time, Kahoot spreadsheet import, and <Link href="/quiz">ready-made quizzes</Link> you can host in one click.</p>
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
            </details>
          ))}
        </div>
      </section>

      {/* ---------- closing ---------- */}
      <section className={styles.closing}>
        <div className={styles.wrap}>
          <h2 className={styles.poster}>Got a topic?<br />That’s a game.</h2>
          <TopicStart id="topic-end" tone="dark" />
          <p>Free to host, free to play. About a minute from topic to PIN.</p>
        </div>
      </section>

      <footer className={`${styles.wrap} ${styles.footer}`}>
        <span className="logo">Buzzline<span className="dot" /></span>
        <nav aria-label="Footer">
          <Link href="/host">Host a quiz</Link>
          <Link href="/join">Join a game</Link>
          <Link href="/quiz">Ready-made quizzes</Link>
          <a href="#faq">FAQ</a>
        </nav>
        <span>Made for classrooms, team socials and quiz nights.</span>
      </footer>
    </div>
  );
}
