'use client';
// The admin dashboard: Google sign-in, then usage numbers for a period with charts.
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart, LineChart, RankBars, type Row, type Series } from './Charts';
import RangePicker, { presets, todayLocal, type Range } from './RangePicker';
import Feedback, { type Item } from './Feedback';
import Games from './Games';
import Quizzes from './Quizzes';
import Drawings, { type Drawing } from './Drawings';
import { DrawingsSkeleton, FeedbackSkeleton, GamesSkeleton, UsageSkeleton } from './Skeletons';

type Totals = {
  visits: number; visitors: number; quizzes: number; creators: number; hosted: number; hosts: number;
  games: number; finished: number; players: number; playersInGames: number; challenges: number; runs: number; runsFinished: number; ai: number;
};
type Day = { day: string; visits: number; visitors: number; quizzes: number; creators: number; games: number; players: number; runs: number };
type GameRow = { game: string; hosted: number; games: number; finished: number; players: number };
type Stats = {
  days: number; from: string; game: Game; totals: Totals; previous: Totals; daily: Day[]; solo?: { played: number; finished: number; before: number };
  words?: Record<string, number>; byGame?: GameRow[];
  sources: Record<string, number>; pages: { path: string; visits: number; visitors: number }[]; referrers: { ref: string; visits: number }[];
};

/* eslint-disable @next/next/no-img-element -- the Buzzline mark is a small static SVG */
const Mark = ({ size }: { size: number }) => <img src="/brand/buzzline-mark.svg" alt="Buzzline" width={size} height={size} />;

type GoogleId = {
  initialize(o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string; auto_select?: boolean }): void;
  renderButton(el: HTMLElement, o: Record<string, unknown>): void;
  disableAutoSelect(): void;
};
declare global { interface Window { google?: { accounts: { id: GoogleId } } } }

const C = { 1: 'var(--c1)', 2: 'var(--c2)', 3: 'var(--c3)', 4: 'var(--c4)', 5: 'var(--c5)', 6: 'var(--c6)' } as const;
export const SOURCE_NAMES: Record<string, string> = {
  blank: 'Written from scratch', ai: 'Generated with AI', import: 'Imported spreadsheet', pack: 'Ready-made quiz', shared: 'Opened a shared link', sample: 'Sample quiz',
};
const fmt = (n: number) => n.toLocaleString('en-US');
const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { cache: 'no-store', ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'Something went wrong'), { status: r.status });
  return d as T;
}

export default function Admin({ clientId }: { clientId?: string }) {
  const [me, setMe] = useState<string | null | undefined>(undefined);
  useEffect(() => { call<{ email: string | null }>('/api/admin/session').then(d => setMe(d.email), () => setMe(null)); }, []);
  const signOut = async () => {
    await call('/api/admin/session', { method: 'DELETE' }).catch(() => {});
    window.google?.accounts.id.disableAutoSelect();
    setMe(null);
  };
  if (me === undefined) return <Opening />;
  if (!me) return <SignIn clientId={clientId} onIn={setMe} />;
  return <Dashboard email={me} onSignOut={signOut} onExpired={() => setMe(null)} />;
}

/** While the sign-in is checked: the dashboard's frame, on the view in the address. */
function Opening() {
  const [view, setView] = useState<View>('all');
  useEffect(() => { setView(viewFromHash()); }, []);
  return (
    <div className="adm-shell">
      <aside className="adm-side" aria-hidden>
        <div className="adm-brand"><span className="adm-mark"><Mark size={44} /></span><span className="adm-tag">Admin</span></div>
        <div className="adm-nav">
          {GROUPS.map(group => (
            <div key={group} className="adm-nav-group">
              <span className="adm-nav-label">{group}</span>
              {VIEWS.filter(v => v.group === group).map(v => <span key={v.id} className="bone adm-nav-bone" />)}
            </div>
          ))}
        </div>
      </aside>
      <main className="adm">
        <div className="adm-head"><h1>{HEADLINES[view]}</h1>{hasRange(view) && <span className="bone adm-range-bone" />}</div>
        {view === 'feedback' ? <FeedbackSkeleton /> : view === 'drawings' ? <DrawingsSkeleton /> : view === 'games' || view === 'quizzes' ? <GamesSkeleton /> : <UsageSkeleton game={view} />}
      </main>
    </div>
  );
}

function SignIn({ clientId, onIn }: { clientId?: string; onIn: (email: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!clientId) return;
    const ready = () => {
      const id = window.google?.accounts.id;
      if (!id || !box.current) return;
      id.initialize({
        client_id: clientId,
        callback: async ({ credential }) => {
          setErr('');
          try { onIn((await call<{ email: string }>('/api/admin/session', { method: 'POST', body: JSON.stringify({ credential }) })).email); }
          catch (e) { setErr((e as Error).message); }
        },
      });
      id.renderButton(box.current, { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', width: 280 });
    };
    if (window.google?.accounts) { ready(); return; }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = ready;
    s.onerror = () => setErr("Couldn't load Google sign-in. Check your connection or ad blocker.");
    document.head.appendChild(s);
  }, [clientId, onIn]);
  return (
    <main className="adm adm-signin">
      <div className="adm-card adm-signin-card">
        <Link href="/" className="adm-mark"><Mark size={52} /></Link>
        <span className="adm-tag">Staff only</span>
        <h1>Admin</h1>
        <p>Sign in with the Google account that runs Buzzline to see how it&rsquo;s being used.</p>
        {clientId ? <div ref={box} className="adm-gsi" /> : <p className="error">Google sign-in isn&rsquo;t set up on this server yet (NEXT_PUBLIC_GOOGLE_CLIENT_ID).</p>}
        {err && <p className="error" role="alert">{err}</p>}
      </div>
    </main>
  );
}

/** "Nov 24" for the axis, "Mon, Nov 24, 2026" for tooltips and tables. Days arrive as YYYY-MM-DD. */
function dayLabels(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`);
  return {
    label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
    long: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }),
  };
}

/** Daily rows, or weekly ones for a year (52 bars read better than 365). */
function toRows(daily: Day[], weekly: boolean): Row[] {
  if (!weekly) return daily.map(d => ({ ...d, ...dayLabels(d.day) }));
  const out: Row[] = [];
  for (let i = 0; i < daily.length; i += 7) {
    const wk = daily.slice(i, i + 7), first = dayLabels(wk[0].day), end = dayLabels(wk[wk.length - 1].day);
    const sum = (k: keyof Day) => wk.reduce((n, d) => n + Number(d[k]), 0);
    out.push({
      label: first.label, long: `Week of ${first.long}${wk.length < 7 ? ` (to ${end.label})` : ''}`,
      visits: sum('visits'), visitors: sum('visitors'), quizzes: sum('quizzes'), creators: sum('creators'), games: sum('games'), players: sum('players'), runs: sum('runs'),
    });
  }
  return out;
}

function Delta({ now, before }: { now: number; before: number }) {
  if (!before && !now) return <span className="adm-delta">No change</span>;
  if (!before) return <span className="adm-delta up">New this period</span>;
  const pct = Math.round(((now - before) / before) * 100);
  return (
    <span className={`adm-delta ${pct > 0 ? 'up' : pct < 0 ? 'down' : ''}`}>
      {pct > 0 ? '▲' : pct < 0 ? '▼' : '='} {Math.abs(pct)}% <small>vs {fmt(before)} before</small>
    </span>
  );
}

function Kpi({ name, value, before, note, onOpen, open = 'See the games' }: { name: string; value: number; before: number; note?: string; onOpen?: () => void; open?: string }) {
  const body = (
    <>
      <span className="adm-kpi-name">{name}</span>
      <b>{fmt(value)}</b>
      <Delta now={value} before={before} />
      {note && <small className="adm-kpi-note">{note}</small>}
      {onOpen && <span className="adm-kpi-open">{open} <span aria-hidden>→</span></span>}
    </>
  );
  // A card that opens the games behind its number.
  return onOpen ? <button type="button" className="adm-kpi adm-kpi-link" onClick={onOpen}>{body}</button> : <div className="adm-kpi">{body}</div>;
}

export type Game = 'all' | 'quiz' | 'draw' | 'who' | 'act' | 'most';
type View = Game | 'games' | 'quizzes' | 'drawings' | 'feedback';
const hasRange = (v: View) => v !== 'feedback' && v !== 'drawings';
const GROUPS = ['Usage', 'Games', 'Inbox'] as const;
const VIEWS: { id: View; name: string; group: (typeof GROUPS)[number] }[] = [
  { id: 'all', name: 'Overview', group: 'Usage' },
  { id: 'quiz', name: 'Buzzquiz', group: 'Usage' },
  { id: 'draw', name: 'Draw & Guess', group: 'Usage' },
  { id: 'who', name: 'Who Said It', group: 'Usage' },
  { id: 'act', name: 'Act It Out', group: 'Usage' },
  { id: 'most', name: 'Most Likely To', group: 'Usage' },
  { id: 'games', name: 'Games played', group: 'Games' },
  { id: 'quizzes', name: 'Quizzes created', group: 'Games' },
  { id: 'feedback', name: 'Feedback', group: 'Inbox' },
  { id: 'drawings', name: 'Solo drawings', group: 'Inbox' },
];
export const GAME_NAMES: Record<string, string> = { quiz: 'Buzzquiz', draw: 'Draw & Guess', who: 'Who Said It', act: 'Act It Out', most: 'Most Likely To' };
const WORD_NAMES: Record<string, string> = { pack: 'Word pack', ai: 'AI from a topic', own: 'Their own words' };
const QUESTION_NAMES: Record<string, string> = { pack: 'Question pack', own: 'Their own questions' };
const HEADLINES: Record<View, React.ReactNode> = {
  all: <>How it&rsquo;s <em>going</em></>,
  quiz: <>The <em>quiz</em></>,
  draw: <>Draw <em>&amp;</em> Guess</>,
  who: <>Who said <em>it?</em></>,
  act: <>Act it <em>out</em></>,
  most: <>Most <em>likely</em> to</>,
  games: <>Games <em>played</em></>,
  quizzes: <>Quizzes <em>created</em></>,
  drawings: <>Solo <em>drawings</em></>,
  feedback: <>What people <em>say</em></>,
};
/** The view in the address (#draw), so a reload or a shared link opens the same one. */
const viewFromHash = (): View => {
  const h = typeof location === 'undefined' ? '' : location.hash.slice(1);
  return VIEWS.some(v => v.id === h) ? (h as View) : 'all';
};

function Dashboard({ email, onSignOut, onExpired }: { email: string; onSignOut: () => void; onExpired: () => void }) {
  const [view, setViewState] = useState<View>('all');
  useEffect(() => {
    setViewState(viewFromHash());
    const on = () => setViewState(viewFromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const setView = (v: View) => { history.replaceState(null, '', v === 'all' ? location.pathname : `#${v}`); setViewState(v); };
  const game = view === 'feedback' || view === 'drawings' || view === 'games' || view === 'quizzes' ? null : view;
  // Which game the Games played list shows; a usage view's cards open it on their own game.
  const [listGame, setListGame] = useState<Game>('all');
  const openGames = (g: Game) => { setListGame(g); setView('games'); };

  const [range, setRange] = useState<Range>(() => presets(todayLocal()).find(p => p.id === '30')!.range);
  const [s, setS] = useState<Stats | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const load = useCallback(async (r: Range, g: string) => {
    setLoading(true); setErr('');
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      setS(await call<Stats>(`/api/admin/stats?from=${r.from}&to=${r.to}&tz=${encodeURIComponent(tz)}&game=${g}`));
    } catch (e) {
      if ((e as { status?: number }).status === 401) onExpired();
      else setErr((e as Error).message);
    } finally { setLoading(false); }
  }, [onExpired]);
  useEffect(() => { if (game) void load(range, game); }, [range, game, load]);

  const [inbox, setInbox] = useState<Item[] | null>(null);
  const [inboxErr, setInboxErr] = useState('');
  const loadInbox = useCallback(async () => {
    setInboxErr('');
    try { setInbox((await call<{ items: Item[] }>('/api/admin/feedback')).items); }
    catch (e) {
      if ((e as { status?: number }).status === 401) onExpired();
      else setInboxErr((e as Error).message);
    }
  }, [onExpired]);
  useEffect(() => { void loadInbox(); }, [loadInbox]);
  const [drawings, setDrawings] = useState<Drawing[] | null>(null);
  const [drawingsErr, setDrawingsErr] = useState('');
  const loadDrawings = useCallback(async () => {
    setDrawingsErr('');
    try { setDrawings((await call<{ items: Drawing[] }>('/api/admin/drawings')).items); }
    catch (e) {
      if ((e as { status?: number }).status === 401) onExpired();
      else setDrawingsErr((e as Error).message);
    }
  }, [onExpired]);
  useEffect(() => { void loadDrawings(); }, [loadDrawings]);
  const reported = drawings?.filter(d => d.status === 'reported').length ?? 0;
  const unread = inbox?.filter(i => i.status === 'new').length ?? 0;

  // Only the picked game's numbers are shown: another game's give way to the skeleton. A new period fades them instead.
  const shown = s && s.game === game ? s : null;

  return (
    <div className="adm-shell">
      <aside className="adm-side" aria-label="Admin">
        <div className="adm-brand">
          <Link href="/" className="adm-mark"><Mark size={44} /></Link>
          <span className="adm-tag">Admin</span>
        </div>
        <nav className="adm-nav" aria-label="Admin sections">
          {GROUPS.map(group => (
            <div key={group} className="adm-nav-group">
              <span className="adm-nav-label">{group}</span>
              {VIEWS.filter(v => v.group === group).map(v => (
                <button key={v.id} type="button" className={view === v.id ? 'on' : ''} aria-current={view === v.id ? 'page' : undefined} onClick={() => setView(v.id)}>
                  <span className={`adm-nav-dot ${v.id}`} aria-hidden />{v.name}
                  {v.id === 'feedback' && unread > 0 && <span className="adm-badge">{unread}</span>}
                  {v.id === 'drawings' && reported > 0 && <span className="adm-badge">{reported}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="adm-who">
          <span title={email}>{email}</span>
          <button type="button" className="adm-out" onClick={onSignOut}>Sign out</button>
        </div>
      </aside>

      <main className="adm">
        <div className="adm-head">
          <h1>{HEADLINES[view]}</h1>
          {hasRange(view) && <RangePicker value={range} onChange={setRange} />}
        </div>

        {view === 'games' && <Games range={range} game={listGame} onGame={setListGame} onExpired={onExpired} />}
        {view === 'quizzes' && <Quizzes range={range} onExpired={onExpired} />}
        {view === 'feedback' && <Feedback items={inbox} error={inboxErr} onChange={setInbox} onRetry={loadInbox} />}
        {view === 'drawings' && <Drawings items={drawings} error={drawingsErr} onChange={setDrawings} onRetry={loadDrawings} />}
        {game && err && <p className="error" role="alert">{err} <button type="button" className="adm-link" onClick={() => load(range, game)}>Try again</button></p>}
        {game && !shown && !err && <UsageSkeleton game={game} />}
        {game && shown && <Usage s={shown} game={game} busy={loading} onGames={() => openGames(game)} onQuizzes={() => setView('quizzes')} />}
      </main>
    </div>
  );
}

/** The usage numbers: everything, or one game's. */
function Usage({ s, game, busy, onGames, onQuizzes }: { s: Stats; game: Game; busy: boolean; onGames: () => void; onQuizzes: () => void }) {
  // Every game but Buzzquiz: no quizzes or challenge links. Some are set up with questions, the others with words.
  const party = game !== 'all' && game !== 'quiz', asks = game === 'who' || game === 'most';
  const t = s.totals, p = s.previous;
  const weekly = s.days > 90;
  const rows = toRows(s.daily, weekly);
  const per = weekly ? 'per week' : 'per day';
  const visits: Series[] = [{ key: 'visits', name: 'Page views', color: C[1] }, { key: 'visitors', name: 'Unique visitors', color: C[2] }];
  const playing: Series[] = party
    ? [{ key: 'players', name: 'Players in games', color: C[1] }]
    : [{ key: 'players', name: 'Players in live games', color: C[1] }, { key: 'runs', name: 'Challenge plays', color: C[3] }];
  const sources = Object.entries(s.sources).map(([k, v]) => ({ name: SOURCE_NAMES[k] ?? k, value: v })).sort((a, b) => b.value - a.value);
  const words = Object.entries(s.words ?? {}).map(([k, v]) => ({ name: (asks ? QUESTION_NAMES : WORD_NAMES)[k] ?? k, value: v })).sort((a, b) => b.value - a.value);
  const perGame = t.games ? `${(t.playersInGames / t.games).toFixed(1)} per game on average` : undefined;
  const pagesNote = party ? `Visits to /${game}` : game === 'quiz' ? 'Visits to the studio, ready-made quizzes and challenge links' : null;

  return (
    <div className={`adm-body ${busy ? 'loading' : ''}`} aria-busy={busy}>
      <div className="adm-kpis">
        <Kpi name="Unique visitors" value={t.visitors} before={p.visitors} note={pagesNote ? `${plural(t.visits, 'page view')} · ${pagesNote.toLowerCase()}` : plural(t.visits, 'page view')} />
        {!party && <Kpi name="Quizzes created" value={t.quizzes} before={p.quizzes} note={`by ${plural(t.creators, 'person', 'people')}`} onOpen={onQuizzes} open="See the quizzes" />}
        {party && <Kpi name="Games set up" value={t.hosted} before={p.hosted} note={`by ${plural(t.hosts, 'person', 'people')}`} />}
        <Kpi name="Games played" value={t.games} before={p.games} note={`${fmt(t.finished)} played to the end`} onOpen={onGames} />
        <Kpi name="Players in games" value={t.players} before={p.players} note={perGame} onOpen={onGames} />
        {!party && <Kpi name="Challenge plays" value={t.runs} before={p.runs} note={`${plural(t.challenges, 'link')} made · ${fmt(t.runsFinished)} finished`} />}
        {s.solo && <Kpi name="Solo games" value={s.solo.played} before={s.solo.before} note={`${fmt(s.solo.finished)} finished`} />}
        {party
          ? <Kpi name={asks ? 'AI question lists' : 'AI word lists'} value={t.ai} before={p.ai}
              note={asks ? 'Questions written from a topic' : 'Lists of words written from a topic'} />
          : <Kpi name="People hosting" value={t.hosts} before={p.hosts} note={`${plural(t.hosted, 'game')} set up · ${plural(t.ai, 'AI quiz', 'AI quizzes')}`} />}
      </div>

      {game === 'all' && s.byGame && <ByGame rows={s.byGame} />}

      <LineChart title="Visits" sub={pagesNote ? `${pagesNote}, ${per}` : `Page views and unique visitors ${per}`} series={visits} rows={rows} />
      <div className="adm-grid">
        <BarChart title="Games played" sub={`Live games started ${per}`} series={[{ key: 'games', name: 'Games played', color: C[1] }]} rows={rows} />
        <BarChart title="People playing" sub={party ? `Players who joined a game ${per}` : `Players who joined a live game, and challenge-link plays, ${per}`} series={playing} rows={rows} />
        {party
          ? <RankBars title={asks ? 'Where the questions came from' : 'Where the words came from'}
              sub={`Every ${GAME_NAMES[game]} game set up this period`} items={words} color={C[1]} />
          : <>
              <BarChart title="Quizzes created" sub={`New quizzes in the studio ${per}`} series={[{ key: 'quizzes', name: 'Quizzes created', color: C[1] }]} rows={rows} />
              <RankBars title="Where quizzes came from" sub="Every quiz added to a studio this period" items={sources} color={C[1]} />
            </>}
      </div>
      {game === 'all' && (
        <div className="adm-grid">
          <section className="adm-card">
            <header className="adm-card-head"><div><h2>Top pages</h2><p>Page views and unique visitors</p></div></header>
            {s.pages.length === 0 ? <p className="adm-empty">No visits yet in this period.</p> : (
              <table className="adm-table">
                <thead><tr><th>Page</th><th>Views</th><th>Visitors</th></tr></thead>
                <tbody>{s.pages.map(x => <tr key={x.path}><td><code>{x.path}</code></td><td>{fmt(x.visits)}</td><td>{fmt(x.visitors)}</td></tr>)}</tbody>
              </table>
            )}
          </section>
          <RankBars title="Where visitors came from" sub="Other sites that linked here (direct visits not counted)" items={s.referrers.map(r => ({ name: r.ref, value: r.visits }))} color={C[2]} />
        </div>
      )}
      <p className="adm-foot">
        Counted by Buzzline itself, without cookies or stored IP addresses. A unique visitor is one browser on one day, so a person who comes
        back on three days counts three times. Numbers start from when tracking went live.
        {game !== 'all' && ' Games have been counted per game only since this page could split them; earlier games all count as quiz.'}
      </p>
    </div>
  );
}

/** Overview only: each game side by side. */
function ByGame({ rows }: { rows: GameRow[] }) {
  return (
    <section className="adm-card">
      <header className="adm-card-head"><div><h2>By game</h2><p>Each game this period</p></div></header>
      <table className="adm-table">
        <thead><tr><th>Game</th><th>Set up</th><th>Played</th><th>Finished</th><th>Players</th><th>Players per game</th></tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.game}>
              <td><span className={`adm-nav-dot ${r.game}`} aria-hidden /> {GAME_NAMES[r.game] ?? r.game}</td>
              <td>{fmt(r.hosted)}</td><td>{fmt(r.games)}</td><td>{fmt(r.finished)}</td><td>{fmt(r.players)}</td>
              <td>{r.games ? (r.players / r.games).toFixed(1) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
