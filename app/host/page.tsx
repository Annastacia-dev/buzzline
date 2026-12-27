'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api, refreshGame, Shape, useGameStream, useNow, usePreload, useSteadyTimes, type Stamped } from '@/lib/client';
import { Music, Sound, SoundToggle } from '@/lib/sound';
import { DrawGetReady, DrawReveal, DrawRound } from './DrawScreens';
import { WhoLobbyStatus, WhoReveal, WhoRound } from './WhoScreens';
import { FullscreenToggle, useFullscreenKey } from '@/lib/fullscreen';
import { CalmToggle } from '@/lib/calm';
import { Avatar } from '@/lib/avatars';
import { Confetti } from '@/lib/confetti';
import { podiumTimeline } from '@/lib/podium';
import { useAlertDialog } from '@/lib/dialog';
import { QuizSelect } from '@/lib/select';
import { recordPlay } from '@/lib/plays';
import Analytics from './Analytics';
import { READY_MS, type HostView, type EndView, type Quiz } from '@/lib/types';
import QRCode from 'qrcode';
import { Blob, Icon, Scallop, Sticker } from '@/lib/deco';
import Studio from './Studio';
import ShareInvite from './ShareInvite';
import { ActGetReady, ActReveal, ActRound } from './ActScreens';
import { MostReveal, MostRound } from './MostScreens';
import { actMinPlayers } from '@/lib/act';
import { MOST_MIN_PLAYERS } from '@/lib/most';
import { SiteFooter, SiteNav } from '../SiteChrome';
import site from '../site.module.css';
import { Doodle } from '@/lib/doodles';
import { CONFETTI, themeInk } from '@/lib/themes';
import { GridReveal, clearedAt, revealSeed } from '@/lib/reveal';
import { TEAMS } from '@/lib/teams';
import { SeasonalEffect } from '@/lib/effects';
import type { GameMode, TeamScore } from '@/lib/types';


/** `quizId` and `playId`: which quiz this is and which game, to count the game on the quiz once it reaches the podium. */
type HostSession = { pin: string; token: string; quizId?: string; playId?: string; mode?: Exclude<GameMode, 'quiz'> };

export default function HostPage() {
  const [session, setSession] = useState<HostSession | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  // Resume the game if the host refreshes the page.
  useEffect(() => {
    const s = sessionStorage.getItem('bz.host');
    if (s) setSession(JSON.parse(s));
    setReady(true);
  }, []);

  async function host(quiz: Quiz, teams = 0) {
    setError('');
    try {
      const { pin, token } = await api<HostSession>('/api/game', { quiz, teams });
      const s: HostSession = { pin, token, quizId: quiz.id, playId: `${pin}-${Date.now().toString(36)}` };
      sessionStorage.setItem('bz.host', JSON.stringify(s));
      setSession(s);
    } catch (e) { setError((e as Error).message); }
  }

  // Every game but Buzzquiz was set up on its own page (/draw, /who, /act, /most): that's where the host goes back to.
  function leave() { sessionStorage.removeItem('bz.host'); if (session?.mode) location.assign(`/${session.mode}`); else setSession(null); }

  // Render a loading shell (not null) before the session is read, so the server has something to prerender.
  if (!ready) return <div className="center" aria-busy="true"><div className="spinner" /></div>;
  if (!session) return <div className={site.site}><SiteNav page="host" /><Studio onHost={host} error={error} /><SiteFooter /></div>;
  return <Stage session={session} onLeave={leave} />;
}

function Stage({ session, onLeave }: { session: HostSession; onLeave: () => void }) {
  const { pin, token, quizId, playId } = session;
  const v = useGameStream<HostView | EndView>({ pin, token, role: 'host' });
  const [err, setErr] = useState('');
  // The button that was just pressed, shown as pending until the screen moves on.
  const [busy, setBusy] = useState('');
  // Auto mode: reveal → scoreboard → next question without clicks. Remembered in this browser.
  const [auto, setAutoState] = useState(false);
  useEffect(() => { setAutoState(localStorage.getItem('bz.auto') === '1'); }, []);
  const setAuto = (on: boolean) => { setAutoState(on); localStorage.setItem('bz.auto', on ? '1' : '0'); };
  // How long the reveal and scoreboard stay up before auto mode moves on; the host picks it.
  const [autoSecs, setAutoSecsState] = useState(DEFAULT_AUTO_SECS);
  useEffect(() => {
    const n = Number(localStorage.getItem('bz.autoSecs'));
    if (AUTO_CHOICES.includes(n)) setAutoSecsState(n);
  }, []);
  const setAutoSecs = (n: number) => { setAutoSecsState(n); localStorage.setItem('bz.autoSecs', String(n)); };
  const [dialog, ask] = useAlertDialog();
  const [report, setReport] = useState(false);
  // Paused from this screen. During a round the server stops the clock for everyone (h.paused); on the reveal and the
  // scoreboard only this screen moves the game on, so holding auto mode here is enough.
  const [held, setHeld] = useState(false);
  useFullscreenKey();
  const step = v && 'qIndex' in v ? `${v.state}:${v.qIndex}` : v?.state;

  useEffect(() => { if (v?.state === 'closed') onLeave(); }, [v?.state, onLeave]);
  // The podium means the game was played to the end: ending one early closes it instead.
  useEffect(() => { if (v?.state === 'end' && quizId && playId) recordPlay(quizId, playId); }, [v?.state, quizId, playId]);
  useEffect(() => { setBusy(''); }, [step]);
  // Carried on during a round (perhaps from another tab): nothing is held for the reveal either.
  const stopped = !!v && 'paused' in v && !!v.paused;
  const wasStopped = useRef(false);
  useEffect(() => { if (wasStopped.current && !stopped) setHeld(false); wasStopped.current = stopped; }, [stopped]);
  useEffect(() => () => Music.stop(), []);
  // This question's picture, and the next one's ahead of time, so pictures show the moment a question opens.
  const hv = v && 'players' in v ? (v as HostView) : null;
  usePreload(hv?.question?.image, hv?.nextImage);
  if (!v || v.state === 'closed' || v.state === 'kicked') return <div className="center"><div className="spinner" /></div>;
  const h = v as Stamped<HostView>;
  const paused = h.state === 'question' ? !!h.paused : held && (h.state === 'reveal' || h.state === 'leaderboard');

  const act = async (action: string, extra: object = {}) => {
    const moves = ['start', 'next', 'skip', 'pause', 'resume'].includes(action);
    if (moves && busy) return; // already on its way
    setErr('');
    if (moves) { setBusy(action); Sound.lock(); }
    try {
      await api('/api/host', { pin, token, action, ...extra });
      refreshGame(); // don't wait for the realtime ping to show our own move
      if (action === 'pause' || action === 'resume') setBusy(''); // the game stays on the same step
    } catch (e) { setErr((e as Error).message); setBusy(''); }
  };

  const endGame = async () => {
    if (await ask({ title: 'End this game?', message: 'Everyone will be sent out of the game and the scores will be lost.', confirm: 'End game', cancel: 'Keep playing', danger: true })) act('end');
  };
  const setPaused = (on: boolean) => {
    // Held as well, so a round that ends just before the pause reaches it still waits on the reveal.
    setHeld(on);
    if (h.state === 'question') act(on ? 'pause' : 'resume');
  };

  return (
    <div className="stage" data-theme={h.theme}>
      <SeasonalEffect effect={h.effect} fall={h.fall} />
      <div className="stage-top">
        {/* eslint-disable-next-line @next/next/no-img-element -- the Buzzline mark is a small static SVG */}
        <img className="stage-mark" src="/brand/buzzline-mark.svg" alt="Buzzline" width={48} height={48} />
        <div className="stage-controls">
          {h.qIndex >= 0 && <span className="pill">{ROUND_NAMES[h.mode ?? 'quiz'].one} {Math.min(h.qIndex + 1, h.total)} / {h.total}</span>}
          <span className="pill">PIN {h.pin}</span>
          <button type="button" className={`pill auto-toggle ${auto ? 'on' : ''}`} aria-pressed={auto} onClick={() => setAuto(!auto)}
            title="Move on automatically after each answer reveal and scoreboard">
            <span className="switch" aria-hidden />Auto
          </button>
          {auto && (
            <QuizSelect size="sm" icon="⏱" className="auto-secs" label="Seconds before auto mode moves on" value={autoSecs}
              onChange={setAutoSecs} options={AUTO_CHOICES.map(n => ({ value: n, label: `${n}s` }))} />
          )}
          {h.state !== 'end' && (
            <button type="button" className={`pill lock-toggle ${h.locked ? 'on' : ''}`} aria-pressed={h.locked} onClick={() => act('lock')}
              title={h.locked ? 'Locked: nobody else can join. Click to unlock' : 'Lock the game so nobody else can join'}>
              <span aria-hidden>{h.locked ? '🔒' : '🔓'}</span>{h.locked ? 'Locked' : 'Lock'}
            </button>
          )}
          {['question', 'reveal', 'leaderboard'].includes(h.state) && (
            <button type="button" className="pill lock-toggle" onClick={() => setPaused(true)} title="Pause the game (P)">
              <span className="pause-icon" aria-hidden><i /><i /></span>Pause
            </button>
          )}
          <FullscreenToggle />
          <CalmToggle />
          <SoundToggle />
          {/* On the podium the game is over: no "End game", the report instead. */}
          {h.state === 'end'
            ? <button className="btn small" onClick={() => setReport(true)}>Analytics</button>
            : <button className="btn ghost small" onClick={endGame}>End game</button>}
        </div>
      </div>
      {dialog}
      {err && <div className="error" style={{ textAlign: 'center' }}>{err}</div>}
      {h.state === 'lobby' && <Lobby h={h} act={act} busy={busy} />}
      {h.state === 'question' && <QuestionScreen key={h.qIndex} h={h} act={act} busy={busy} />}
      {h.state === 'reveal' && <Reveal h={h} act={act} busy={busy} auto={auto && !paused} autoSecs={autoSecs} />}
      {h.state === 'leaderboard' && <Leaderboard h={h} act={act} busy={busy} auto={auto && !paused} autoSecs={autoSecs} />}
      {/* Leaving the podium keeps the game, so phones keep their results; idle games are cleaned up after 6 hours. */}
      {h.state === 'end' && <Podium h={h} onLeave={onLeave} onReport={() => setReport(true)} />}
      {!['lobby', 'end'].includes(h.state) && <PauseKey paused={paused} onPause={setPaused} />}
      {paused && <PausedScreen h={h} busy={busy} onResume={() => setPaused(false)} onEnd={endGame} />}
      {report && <Analytics pin={session.pin} token={session.token} onClose={() => setReport(false)} />}
    </div>
  );
}

/** P pauses and carries on, also during the countdowns, which cover the top bar. */
function PauseKey({ paused, onPause }: { paused: boolean; onPause: (on: boolean) => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'p' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable], dialog, [role=dialog], [role=alertdialog], [role=listbox]')) return;
      onPause(!paused);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return null;
}

/** Covers the big screen while the game is paused, so nobody gets extra time to think about the question. */
function PausedScreen({ h, busy, onResume, onEnd }: { h: HostView; busy: string; onResume: () => void; onEnd: () => void }) {
  useEffect(() => { Music.hold(true); return () => Music.hold(false); }, []);
  const secs = h.state === 'question' && !h.startsIn ? Math.ceil((h.remaining || h.extraLeft || 0) / 1000) : 0;
  return (
    <div className="countdown-overlay paused" role="status">
      <div className="paused-in">
        <span className="paused-mark" aria-hidden><i /><i /></span>
        <h1>Game <em>paused</em></h1>
        <p className="intro-sub">{secs ? `The clock is stopped with ${secs} second${secs === 1 ? '' : 's'} to go.` : 'Take a breather. Nobody loses any time.'}</p>
        <div className="paused-btns">
          <button className="btn" autoFocus onClick={onResume} aria-busy={busy === 'resume'}>Resume game <span aria-hidden>→</span></button>
          <button className="btn ghost small" onClick={onEnd}>End game</button>
        </div>
        <span className="pill">PIN {h.pin}</span>
      </div>
    </div>
  );
}

/** What each game calls a round. */
const ROUND_NAMES: Record<GameMode, { one: string; next: string; intro: string }> = {
  quiz: { one: 'Question', next: 'Next question →', intro: 'Phones ready? The first question is coming in…' },
  draw: { one: 'Drawing', next: 'Next drawing →', intro: 'Phones ready? The first drawing is coming up…' },
  who: { one: 'Round', next: 'Next round →', intro: 'Phones ready? Time to find out who said what…' },
  act: { one: 'Turn', next: 'Next turn →', intro: 'Clear some space: the first actor is about to go up…' },
  most: { one: 'Round', next: 'Next round →', intro: 'Phones ready? Time to find out what everyone really thinks…' },
};

/** Whether the lobby has what this game needs to start. */
function canStart(h: HostView) {
  const n = h.players.length;
  if (h.mode === 'who') return n >= 3 && (h.who?.written?.length ?? 0) >= 2;
  if (h.mode === 'act') return n >= actMinPlayers(h.teams ?? 0);
  if (h.mode === 'most') return n >= MOST_MIN_PLAYERS;
  return n > 0;
}

type ScreenProps = { h: Stamped<HostView>; act: (a: string, extra?: object) => void; busy: string; auto?: boolean; autoSecs?: number };

/** Seconds the reveal and scoreboard stay up in auto mode before moving on: the host's choice, 3 by default. */
const AUTO_CHOICES = [3, 5, 6, 8, 10, 15, 20, 30];
const DEFAULT_AUTO_SECS = 3;

/**
 * The "move on" button. In auto mode it fills up over `secs` and presses itself; clicking still works,
 * and switching auto off part-way cancels it (switching back on restarts the countdown).
 */
function NextButton({ label, act, busy, auto, secs }: { label: string; act: ScreenProps['act']; busy: string; auto?: boolean; secs: number }) {
  // The timer must call the latest act: the one from the first render still thinks the previous move is pending.
  const latest = useRef(act);
  useEffect(() => { latest.current = act; });
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(() => latest.current('next'), secs * 1000);
    return () => clearTimeout(t);
  }, [auto, secs]);
  return (
    <button className={`btn ${auto ? 'auto-next' : ''}`} onClick={() => act('next')} aria-busy={busy === 'next'}
      style={auto ? ({ '--auto': `${secs}s` } as React.CSSProperties) : undefined}>
      {auto && <span key={secs} className="auto-fill" aria-hidden />}
      {label}{auto && <span className="sr-only"> (moves on automatically in {secs} seconds)</span>}
    </button>
  );
}

function Lobby({ h, act, busy }: ScreenProps) {
  const [urls, setUrls] = useState<string[] | null>(null);
  const crowd = h.players.length > 60; // a big class or hall: smaller chips in a scrolling box
  const [qr, setQr] = useState('');
  useEffect(() => { Music.play('lobby'); }, []);
  // Pop for every new player.
  const seen = useRef(h.players.length);
  useEffect(() => {
    if (h.players.length > seen.current) Sound.pop();
    seen.current = h.players.length;
  }, [h.players.length]);
  // Only a host page opened on this machine (localhost) needs the LAN address so phones can reach it.
  // Anywhere else (a deployed site, or a LAN IP) the address in the browser bar is already the right one.
  useEffect(() => {
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    if (!local) { setUrls([]); return; }
    fetch('/api/info').then(r => r.json()).then(d => setUrls(d.urls)).catch(() => setUrls([]));
  }, []);
  const bare = (u: string) => u.replace(/^https?:\/\//, '') + '/join';
  const joinUrl = urls?.[0] ?? (typeof location !== 'undefined' ? location.origin : '');

  // QR opens the join page with the PIN filled in. Waits for the address so it never encodes the wrong one.
  useEffect(() => {
    if (!urls) return;
    QRCode.toString(`${joinUrl}/join?pin=${h.pin}`, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: themeInk(h.theme), light: '#ffffff' } })
      .then(setQr).catch(() => setQr(''));
  }, [urls, joinUrl, h.pin, h.theme]);

  return (
    <>
      <Blob color="var(--olive)" size={260} style={{ position: 'absolute', top: 90, left: -90 }} />
      <Scallop color="var(--pink)" size={240} rotate={18} style={{ position: 'absolute', bottom: -70, right: -60 }} />
      {h.theme !== 'classic' && <>
        <Doodle theme={h.theme} name="mascot" size={220} className="float bob" style={{ bottom: 40, left: 40 }} />
        <Doodle theme={h.theme} name="arrow" size={150} rotate={-6} className="float" style={{ top: 150, right: '6%' }} />
        <Doodle theme={h.theme} name="bulb" size={100} rotate={12} className="float" style={{ bottom: 36, right: 48 }} />
      </>}
      <div className="pinbox" style={{ alignSelf: 'center' }}>
        {h.theme !== 'classic' && <Doodle theme={h.theme} name="sparkles" size={84} className="float" style={{ top: -42, left: -46 }} />}
        <Sticker text="fastest finger first · buzz in · " icon="bolt" bg="var(--sage)" ink="var(--sage-ink)" size={120} rotate={-14}
          style={{ position: 'absolute', top: -44, left: -56 }} />
        <div className="qr">
          {qr ? <div className="qr-code" role="img" aria-label="QR code to join this game" dangerouslySetInnerHTML={{ __html: qr }} /> : <div className="qr-code" />}
          <span>Scan to join</span>
        </div>
        <div>
          <div className="label">Join at</div>
          <div className="url">{bare(joinUrl)}</div>
          {urls && urls.length > 1 && <div className="label" style={{ marginTop: 4 }}>or {urls.slice(1).map(bare).join(', ')}</div>}
          <ShareInvite link={urls ? `${joinUrl}/join?pin=${h.pin}` : ''} title={h.title} pin={h.pin} />
        </div>
        <div>
          <div className="label">Game PIN</div>
          <div className="pin">{h.pin.slice(0, 3)} {h.pin.slice(3)}</div>
        </div>
      </div>
      <div style={{ textAlign: 'center', position: 'relative' }}><h2 className="lobby-title">{h.title}</h2></div>
      <div className="stage-top lobby-row">
        <div className="stat"><b>{h.players.length}</b><span>player{h.players.length === 1 ? '' : 's'}</span></div>
        <button type="button" className={`pill auto-toggle names-toggle ${h.randomNames ? 'on' : ''}`} aria-pressed={h.randomNames} onClick={() => act('names')}
          title="Give everyone who joins from now on a random, friendly nickname instead of choosing their own">
          <span className="switch" aria-hidden />🎲 Random names
        </button>
        <button className="btn lobby-start" onClick={() => act('start')} aria-busy={busy === 'start'}
          disabled={!canStart(h)}>Start game <span aria-hidden>→</span></button>
      </div>
      {h.mode === 'who' && <WhoLobbyStatus h={h} />}
      {(h.mode === 'act' || h.mode === 'most') && !canStart(h) && (
        <div className="who-lobby" role="status">Needs at least <b>{h.mode === 'act' ? actMinPlayers(h.teams ?? 0) : MOST_MIN_PLAYERS}</b> players{h.mode === 'act' && h.teams ? ', two in each team' : ''}</div>
      )}
      {h.teams ? (
        <div className="team-lobby" style={{ flex: 1 }}>
          {TEAMS.slice(0, h.teams).map((t, ti) => {
            const ps = h.players.filter(p => h.playerTeams?.[p.id] === ti);
            return (
              <div key={ti} className="team-col" style={{ background: t.color }}>
                <h3><span aria-hidden>{t.emoji}</span> Team {t.name} <small>{ps.length}</small></h3>
                <div className={`chips ${crowd ? 'crowd' : ''}`}>
                  {ps.map(p => <PlayerChip key={p.id} p={p} size={crowd ? 20 : 30} act={act} />)}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className={`chips ${crowd ? 'crowd' : ''}`} style={{ flex: 1, position: 'relative' }}>
          {h.players.length === 0 && <p className="muted">Waiting for players…</p>}
          {h.players.map(p => <PlayerChip key={p.id} p={p} size={crowd ? 22 : 36} act={act} />)}
        </div>
      )}
    </>
  );
}

/** A player in the lobby. Click for a menu: give them extra time, or remove them. */
function PlayerChip({ p, size, act }: { p: HostView['players'][number]; size: number; act: ScreenProps['act'] }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState('');
  const box = useRef<HTMLDivElement>(null);
  // In a scrolling crowd of chips, a menu on the top row would be cut off above: open it downward there, and line it
  // up with the box's edge at either end of a row.
  const toggle = () => {
    const el = box.current, list = el?.closest('.chips');
    if (el && list) {
      const a = el.getBoundingClientRect(), b = list.getBoundingClientRect();
      setPlace([a.top - b.top < 120 && list.scrollHeight > list.clientHeight ? 'below' : '',
        a.left + a.width / 2 - b.left < 120 ? 'start' : b.right - (a.left + a.width / 2) < 120 ? 'end' : ''].join(' '));
    }
    setOpen(!open);
  };
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="chip-wrap" ref={box}>
      <button className="chip pop" aria-haspopup="menu" aria-expanded={open} onClick={toggle}
        title={`${p.name}${p.extra ? ' · extra time' : ''}`}>
        <Avatar i={p.avatar} size={size} />{p.name}
        {p.extra && <span className="chip-extra" aria-label="has extra time">⏱</span>}
      </button>
      {open && (
        <div className={`chip-menu ${place}`} role="menu">
          <button role="menuitemcheckbox" aria-checked={!!p.extra} onClick={() => { act('extra', { playerId: p.id }); setOpen(false); }}>
            ⏱ {p.extra ? 'Remove extra time' : 'Give extra time (1.5×)'}
          </button>
          <button role="menuitem" className="danger" onClick={() => { act('kick', { playerId: p.id }); setOpen(false); }}>✕ Remove from game</button>
        </div>
      )}
    </div>
  );
}

function Ring({ left, total, label }: { left: number; total: number; label?: string }) {
  const r = 58, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, left / total));
  return (
    <div className={`ring ${label ? 'ring-extra' : ''}`}>
      {label && <small className="ring-label">{label}</small>}
      <svg width="140" height="140">
        <circle cx="70" cy="70" r={r} stroke="var(--line)" strokeWidth="12" fill="none" />
        <circle cx="70" cy="70" r={r} stroke={f < 0.25 ? 'var(--bad)' : 'var(--ink)'} strokeWidth="12" fill="none"
          strokeDasharray={c} strokeDashoffset={c * (1 - f)} strokeLinecap="round" />
      </svg>
      <span>{Math.ceil(left / 1000)}</span>
    </div>
  );
}

function QuestionScreen({ h, act, busy }: ScreenProps) {
  const now = useNow(true);
  const q = h.question!;
  const times = useSteadyTimes(`${h.pin}:${h.qIndex}`, h.at, now, { startsIn: h.startsIn, remaining: h.remaining, extraLeft: h.extraLeft }, h.paused);
  const startsIn = times.startsIn;
  const left = Math.max(0, times.remaining);
  // Players with extra time may still be answering after the normal buzzer.
  const extraLeft = Math.max(0, times.extraLeft);
  const secs = Math.ceil(left / 1000);
  const lastTick = useRef(0);
  const ready = Math.ceil(startsIn / 1000);
  const open = startsIn <= 0;
  // Before the first question: a 10-second "get ready" countdown (lobby music keeps playing), then the usual 3-2-1.
  const intro = h.qIndex === 0 && startsIn > READY_MS;
  const introLeft = Math.ceil((startsIn - READY_MS) / 1000);

  // Get ready: whoosh in, beep on 3-2-1. Open: "go" and the question loop, faster for the last 5 seconds.
  useEffect(() => { if (!intro) { Music.stop(); Sound.whoosh(); } }, [intro]);
  useEffect(() => { if (intro && introLeft > 0) (introLeft <= 3 ? Sound.count : Sound.tick)(); }, [intro, introLeft]);
  useEffect(() => { if (!intro && !open && ready > 0 && ready <= 3) Sound.count(); }, [intro, open, ready]);
  useEffect(() => { if (open && left > 0) { Sound.go(); Music.play('question'); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (open && secs <= 5 && secs > 0 && secs !== lastTick.current) { lastTick.current = secs; Sound.tick(); Music.play('hurry'); }
    if (open && secs === 0) Music.stop();
  }, [secs, open]);

  if (intro) {
    return (
      <div className="countdown-overlay intro">
        <Blob color="var(--pink)" size={340} style={{ position: 'absolute', top: -90, left: -70 }} />
        <Scallop color="var(--butter)" size={280} rotate={14} style={{ position: 'absolute', bottom: -70, right: -50 }} />
        <Sticker text="get ready · get ready · get ready · " icon="bolt" bg="var(--sage)" ink="var(--sage-ink)" size={150} rotate={-10}
          className="intro-sticker" style={{ position: 'absolute', top: '5%', right: '4%' }} />
        {h.theme !== 'classic' && <>
          <Doodle theme={h.theme} name="stopwatch" size={170} rotate={10} className="float wiggle" style={{ top: '7%', right: '6%' }} />
          <Doodle theme={h.theme} name="mascot" size={240} className="float bob" style={{ bottom: '6%', left: '4%' }} />
          <Doodle theme={h.theme} name="sparkles" size={90} className="float" style={{ top: '10%', left: '9%' }} />
        </>}
        <div style={{ display: 'grid', gap: 18, justifyItems: 'center', padding: 24, position: 'relative' }}>
          <span className="pill">{h.total} {ROUND_NAMES[h.mode ?? 'quiz'].one.toLowerCase()}{h.total === 1 ? '' : 's'} · {h.players.length} player{h.players.length === 1 ? '' : 's'}</span>
          <h1 style={{ fontSize: 'clamp(36px, 6vw, 84px)', maxWidth: 1100 }}>{h.title}</h1>
          <p className="intro-sub">{ROUND_NAMES[h.mode ?? 'quiz'].intro}</p>
          <Scallop color="var(--paper)" size={210} key={introLeft} className="pop" aria-live="off">
            <span className="bignum" style={{ fontSize: 110 }}>{introLeft}</span>
          </Scallop>
          <div className="intro-avatars" aria-label={`${h.players.length} players`}>
            {h.players.slice(0, 24).map((p, i) => <Avatar key={p.id} i={p.avatar} size={44} style={{ animationDelay: `${(i % 12) * 60}ms` }} className="bob" />)}
          </div>
        </div>
      </div>
    );
  }

  const ring = left <= 0 && extraLeft > 0 ? <Ring left={extraLeft} total={q.time * 500} label="Extra time" /> : <Ring left={left} total={q.time * 1000} />;
  if (h.act && startsIn > 0) return <ActGetReady h={h} n={Math.ceil(startsIn / 1000)} />;
  if (h.act) return <ActRound h={h} onSkip={() => act('skip')} skipping={busy === 'skip'} ring={ring} />;
  if (h.draw && startsIn > 0) return <DrawGetReady h={h} n={Math.ceil(startsIn / 1000)} />;
  if (h.draw) {
    return <DrawRound h={h} onSkip={() => act('skip')} skipping={busy === 'skip'} ring={ring} />;
  }

  if (startsIn > 0) {
    return (
      <div className="countdown-overlay">
        <Blob color="var(--butter)" size={300} style={{ position: 'absolute', top: -80, right: -60 }} />
        <Scallop color="var(--lilac)" size={260} rotate={-12} style={{ position: 'absolute', bottom: -60, left: -40 }} />
        {h.theme !== 'classic' && <>
          <Doodle theme={h.theme} name="question" size={170} rotate={-8} className="float wiggle" style={{ top: '8%', left: '7%' }} />
          <Doodle theme={h.theme} name="bulb" size={110} rotate={10} className="float" style={{ bottom: '8%', right: '8%' }} />
        </>}
        <div style={{ display: 'grid', gap: 22, justifyItems: 'center', padding: 24, position: 'relative' }}>
          <span className="pill">{ROUND_NAMES[h.mode ?? 'quiz'].one} {h.qIndex + 1} of {h.total}</span>
          {q.double && <span className="pill dark">2× double points</span>}
          <h1 style={{ fontSize: 'clamp(32px, 5vw, 72px)', maxWidth: 1100 }}>{q.q}</h1>
          <Scallop color="var(--paper)" size={170} key={Math.ceil(startsIn / 1000)} className="pop">
            <span className="bignum" style={{ fontSize: 84 }}>{Math.ceil(startsIn / 1000)}</span>
          </Scallop>
        </div>
      </div>
    );
  }

  if (h.who) {
    return <WhoRound h={h} onSkip={() => act('skip')} skipping={busy === 'skip'} ring={ring} />;
  }
  if (h.most) return <MostRound h={h} onSkip={() => act('skip')} skipping={busy === 'skip'} ring={ring} />;

  return (
    <>
      <div className="stage-q">{q.q}</div>
      <div className="stage-mid">
        {left <= 0 && extraLeft > 0
          ? <Ring left={extraLeft} total={q.time * 500} label="Extra time" />
          : <Ring left={left} total={q.time * 1000} />}
        {q.image && q.reveal
          ? <GridReveal src={q.image} size="stage" seed={revealSeed(h.pin, h.qIndex)} cleared={clearedAt(1 - left / (q.time * 1000))} />
          : q.image
          ? <img className="stage-img" src={q.image} alt="" decoding="async" fetchPriority="high" />
          : <Doodle theme={h.theme} name="mascot" size={190} className="bob" />}
        {q.double && <span className="pill dark">2× points</span>}
        {q.kind === 'poll' && <span className="pill dark">📊 Poll</span>}
        <div className="stat"><b>{h.answered}</b><span>of {h.players.length} answered</span></div>
      </div>
      {q.kind === 'type'
        ? <div className="type-prompt"><span aria-hidden>⌨️</span> Type your answer on your phone</div>
        : q.kind === 'order'
        ? <div className="order-prompt"><p>Put these in order on your phone</p><div className="answers">{q.answers.map((a, i) => <div key={i} className={`tile c${i}`}><span>{a}</span></div>)}</div></div>
        : <div className="answers">{q.answers.map((a, i) => <div key={i} className={`tile c${i}`}><Shape i={i} /><span>{a}</span></div>)}</div>}
      <div style={{ textAlign: 'right' }}><button className="btn ghost small" onClick={() => act('skip')} aria-busy={busy === 'skip'}>Skip timer →</button></div>
    </>
  );
}

function Reveal({ h, act, busy, auto, autoSecs = DEFAULT_AUTO_SECS }: ScreenProps) {
  const q = h.question!;
  useEffect(() => { Music.stop(); Sound.reveal(); }, []);
  const dist = h.distribution ?? [];
  const max = Math.max(1, ...dist);
  const [grow, setGrow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setGrow(true), 50); return () => clearTimeout(t); }, []);

  const poll = q.kind === 'poll';
  if (h.who || h.draw || h.act || h.most) {
    const Screen = h.who ? WhoReveal : h.draw ? DrawReveal : h.act ? ActReveal : MostReveal;
    return <Screen h={h} next={<NextButton label={h.qIndex + 1 >= h.total ? 'Final results →' : 'Scoreboard →'} act={act} busy={busy} auto={auto} secs={autoSecs} />} />;
  }
  if (h.solution) {
    // Type and order questions: how many got it, and the answer itself.
    const [right = 0, wrong = 0] = dist;
    return (
      <>
        <div className="stage-q">{q.q}</div>
        <div className="stage-mid">
          {q.image && q.reveal && <img className="stage-img reveal-answer pop" src={q.image} alt="" />}
          <div className="bars">
            {[{ n: right, label: '✓', c: 'c2' }, { n: wrong, label: '✕', c: 'c1' }].map((b, i) => (
              <div key={i}>
                <span>{b.n}</span>
                <div className={`col ${b.c}`} style={{ height: grow ? `${(b.n / max) * 80}%` : 0, opacity: i === 0 ? 1 : 0.45 }}>{b.label}</div>
                <small className="bar-label">{i === 0 ? 'Right' : 'Wrong'}</small>
              </div>
            ))}
          </div>
        </div>
        {q.kind === 'order'
          ? <ol className="solution-order big">{h.solution.map((a, i) => <li key={i} className={`c${i}`}><b>{i + 1}</b>{a}</li>)}</ol>
          : <div className="type-answer pop"><span className="label">The answer</span><b>{h.solution[0]}</b>
              {h.solution.length > 1 && <span className="muted">also accepted: {h.solution.slice(1).join(', ')}</span>}</div>}
        <div style={{ textAlign: 'right' }}>
          <NextButton label={h.qIndex + 1 >= h.total ? 'Final results →' : 'Scoreboard →'} act={act} busy={busy} auto={auto} secs={autoSecs} />
        </div>
      </>
    );
  }

  return (
    <>
      <div className="stage-q">{q.q}</div>
      <div className="stage-mid">
        {q.image && q.reveal && <img className="stage-img reveal-answer pop" src={q.image} alt="" />}
        {poll && <span className="pill dark">📊 Poll results</span>}
        <div className="bars">
          {dist.map((n, i) => (
            <div key={i}>
              <span>{n}</span>
              <div className={`col c${i}`} style={{ height: grow ? `${(n / max) * 80}%` : 0, opacity: poll || i === h.correct ? 1 : 0.35 }}>
                {i === h.correct && '✓'}
              </div>
              <Shape i={i} />
            </div>
          ))}
        </div>
      </div>
      <div className="answers">
        {q.answers.map((a, i) => (
          <div key={i} className={`tile c${i} ${poll ? '' : i === h.correct ? 'right' : 'dim'}`}>
            <Shape i={i} /><span>{a}</span>{i === h.correct && <span className="tick">✓</span>}
          </div>
        ))}
      </div>
      <div style={{ textAlign: 'right' }}>
        <NextButton label={h.qIndex + 1 >= h.total ? 'Final results →' : 'Scoreboard →'} act={act} busy={busy} auto={auto} secs={autoSecs} />
      </div>
    </>
  );
}

function Leaderboard({ h, act, busy, auto, autoSecs = DEFAULT_AUTO_SECS }: ScreenProps) {
  useEffect(() => {
    Music.stop(); Sound.drumroll();
    const t = setTimeout(() => Music.play('scoreboard'), 1500);
    return () => clearTimeout(t);
  }, []);
  return (
    <>
      {h.theme !== 'classic' && <>
        <Doodle theme={h.theme} name="trophy" size={130} rotate={-8} className="float" style={{ top: 90, left: '9%' }} />
        <Doodle theme={h.theme} name="star" size={100} rotate={10} className="float wiggle" style={{ top: 110, right: '10%' }} />
      </>}
      <h1 style={{ textAlign: 'center', fontSize: 64, position: 'relative' }}>Score<em>board</em></h1>
      {h.teamBoard && <TeamStrip board={h.teamBoard} />}
      <div className="board" style={{ flex: 1, alignContent: 'start' }}>
        {h.leaderboard!.map((p, i) => (
          <div key={p.name} className="row rise" style={{ animationDelay: `${i * 80}ms` }}>
            <span className="r">{i + 1}</span>
            <Avatar i={p.avatar} size={42} />
            <span className="n">{p.name} {p.streak >= 2 && <span className="pill" title="streak" style={{ color: 'var(--pink-ink)', verticalAlign: 'middle' }}><Icon name="flame" size={14} stroke={8} />{p.streak}</span>}</span>
            {p.up > 0 && <span className="up">▲{p.up}</span>}
            {p.gained > 0 && <span className="g">+{p.gained.toLocaleString()}</span>}
            <b>{p.score.toLocaleString()}</b>
          </div>
        ))}
      </div>
      <div style={{ textAlign: 'right' }}><NextButton label={ROUND_NAMES[h.mode ?? 'quiz'].next} act={act} busy={busy} auto={auto} secs={autoSecs} /></div>
    </>
  );
}

/** Team standings (team mode): each team's average score, the leader first. */
function TeamStrip({ board, final }: { board: TeamScore[]; final?: boolean }) {
  const top = Math.max(1, ...board.map(t => t.score));
  return (
    <div className={`team-strip rise ${final ? 'final' : ''}`}>
      {final && board[0] && <h2>{board[0].emoji} Team {board[0].name} <em>wins!</em></h2>}
      <div className="team-bars">
        {board.map((t, i) => (
          <div key={t.team} className="team-bar">
            <span className="tn"><span aria-hidden>{t.emoji}</span> {t.name} <small>{t.players} player{t.players === 1 ? '' : 's'}</small></span>
            <span className="tb"><i style={{ width: `${Math.max(4, (t.score / top) * 100)}%`, background: TEAMS[t.team].color }} /></span>
            <b>{t.score.toLocaleString()}</b>
            {i === 0 && <span className="sr-only">leading</span>}
          </div>
        ))}
      </div>
      <p className="muted team-note">Team score = the average of its players&apos; scores</p>
    </div>
  );
}

const ORD = ['', '1st', '2nd', '3rd'];

/** End of game: 3rd, then 2nd, then a longer drumroll and 1st with confetti. Timing shared with phones (lib/podium). */
type Light = 'off' | 'sweep' | 'land' | 'fade';

function Crown() {
  return (
    <svg className="crown" viewBox="0 0 72 50" width="76" height="53" aria-hidden>
      <path d="M8 42 5 15l15 13L36 7l16 21 15-13-3 27z" fill="#f6c945" stroke="#161616" strokeWidth="3.5" strokeLinejoin="round" />
      <rect x="8" y="39" width="56" height="8" rx="4" fill="#f6c945" stroke="#161616" strokeWidth="3.5" />
      <circle cx="5" cy="13" r="4.5" fill="#f7bddf" stroke="#161616" strokeWidth="3" />
      <circle cx="36" cy="6" r="4.5" fill="#d4cdf8" stroke="#161616" strokeWidth="3" />
      <circle cx="67" cy="13" r="4.5" fill="#bfdc94" stroke="#161616" strokeWidth="3" />
    </svg>
  );
}

function Podium({ h, onLeave, onReport }: { h: Stamped<HostView>; onLeave: () => void; onReport: () => void }) {
  const lb = h.leaderboard ?? [];
  const { steps, done } = useMemo(() => podiumTimeline(h.players.length), [h.players.length]);
  const [shown, setShown] = useState<number[]>([]); // ranks revealed so far
  const [rolling, setRolling] = useState(0);        // rank whose drumroll is playing
  const [finished, setFinished] = useState(false);
  const [boom, setBoom] = useState(0);
  const [light, setLight] = useState<Light>('off'); // spotlight for 1st place
  const timers = useRef<number[]>([]);
  const spot = useRef<HTMLDivElement>(null);
  const firstSpot = useRef<HTMLDivElement>(null);

  const skip = () => {
    timers.current.forEach(clearTimeout);
    Sound.cutRoll();
    setLight('off');
    setRolling(0); setShown([1, 2, 3]); setFinished(true); setBoom(b => b + 1);
    Music.play('podium');
  };

  useEffect(() => {
    Music.stop();
    const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
    for (const st of steps) {
      at(st.rollAt, () => {
        setRolling(st.rank); Sound.roll(st.roll / 1000);
        if (st.rank === 1) { setLight('sweep'); Sound.lightsOut(); } // lights down, spotlight searches the stage
      });
      at(st.at, () => {
        setRolling(0);
        setShown(x => [...x, st.rank]);
        if (st.rank === 1) { Sound.fanfare(); setBoom(b => b + 1); setLight('land'); } else Sound.place();
      });
    }
    const first = steps.find(st => st.rank === 1);
    if (first) {
      at(first.at + 2600, () => setLight('fade')); // lights back up
      at(first.at + 3400, () => setLight('off'));
    }
    at(done + 1000, () => setFinished(true));
    at(done + 2600, () => Music.play('podium'));
    const ts = timers.current;
    return () => ts.forEach(clearTimeout);
  }, [steps, done]);

  // The spotlight lands on the winner: freeze it where the sweep left it, then glide onto 1st place.
  useLayoutEffect(() => {
    const el = spot.current, target = firstSpot.current;
    if (light !== 'land' || !el || !target) return;
    const cs = getComputedStyle(el);
    el.style.left = cs.left; el.style.top = cs.top;
    el.style.animation = 'none';
    void el.offsetWidth; // apply the frozen position before transitioning away from it
    const r = target.getBoundingClientRect();
    el.style.left = `${r.left + r.width / 2}px`;
    el.style.top = `${r.bottom - 330}px`; // around the crown, avatar and name once the pedestal has grown
  }, [light]);

  const last = [3, 2, 1].filter(r => shown.includes(r)).pop();
  const headline = shown.includes(1) && lb[0] ? <>{lb[0].name} <em>wins!</em></>
    : rolling === 1 ? <>And the winner <em>is…</em></>
    : rolling ? <>In {ORD[rolling]} <em>place…</em></>
    : last && lb[last - 1] ? <>{ORD[last]}: <em>{lb[last - 1].name}</em></>
    : <>And the podium <em>goes to…</em></>;

  // Display order: 2nd, 1st, 3rd.
  const spots = [
    { rank: 2, height: 190, color: 'var(--lilac)' },
    { rank: 1, height: 270, color: 'var(--butter)' },
    { rank: 3, height: 140, color: 'var(--pink)' },
  ];
  return (
    <>
      <Confetti fire={boom} colors={CONFETTI[h.theme]} />
      {light !== 'off' && <div ref={spot} className={`spot ${light}`} aria-hidden />}
      {finished && h.theme !== 'classic' && <>
        <Doodle theme={h.theme} name="trophy" size={150} rotate={-10} className="float pop" style={{ top: 100, left: '7%' }} />
        <Doodle theme={h.theme} name="mascot" size={190} className="float bob" style={{ top: 110, right: '6%' }} />
      </>}
      {finished && <>
        <Sticker text="good game · well played · " icon="trophy" bg="var(--sage)" ink="var(--sage-ink)" size={150} rotate={-12}
          className="pop" style={{ position: 'absolute', top: 90, left: '8%' }} />
        <Sticker text="quiz is my superpower · " icon="flame" bg="var(--pink)" ink="var(--pink-ink)" size={130} rotate={10}
          className="pop" style={{ position: 'absolute', top: 120, right: '8%' }} />
      </>}
      <div style={{ textAlign: 'center', position: 'relative' }}>
        <div className="label">{h.title}</div>
        <h1 key={String(rolling) + shown.join()} className={`podium-title pop ${light === 'sweep' || light === 'land' ? 'lit' : ''}`}>{headline}</h1>
      </div>
      <div className="podium">
        {spots.map(sp => {
          const p = lb[sp.rank - 1];
          if (!p) return <div key={sp.rank} />;
          const on = shown.includes(sp.rank);
          return (
            <div key={sp.rank} ref={sp.rank === 1 ? firstSpot : undefined}
              className={`${on ? 'in' : ''} ${rolling === sp.rank ? 'suspense' : ''} ${sp.rank === 1 ? 'first' : ''}`}>
              {on && <div className="who">
                {sp.rank === 1 && <Crown />}
                <Avatar i={p.avatar} size={sp.rank === 1 ? 104 : 80} className="bob" />
                <div className="name">{p.name}</div>
              </div>}
              <div className="block" style={{ height: on ? sp.height : 44, background: sp.color }}>
                {on ? <><span className="m">{ORD[sp.rank]}</span><span>{p.score.toLocaleString()}</span></> : <span className="m q">?</span>}
              </div>
            </div>
          );
        })}
      </div>
      {finished && h.teamBoard && h.teamBoard.length > 0 && <TeamStrip board={h.teamBoard} final />}
      {finished && lb.length > 3 && (
        <div className="board">
          {lb.slice(3).map((p, i) => (
            <div key={p.name} className="row rise" style={{ fontSize: 18, padding: '10px 18px', animationDelay: `${i * 60}ms` }}>
              <span className="r">{i + 4}</span><Avatar i={p.avatar} size={32} /><span className="n">{p.name}</span><b>{p.score.toLocaleString()}</b>
            </div>
          ))}
        </div>
      )}
      {/* Skip sits bottom-right, never where "Back" appears, so a late click can't end the game by accident. */}
      <div style={{ textAlign: finished ? 'center' : 'right', minHeight: 52 }}>
        {finished
          ? <span style={{ display: 'inline-flex', gap: 10 }}>
              <button className="btn light rise" onClick={onReport}>See analytics</button>
              <button className="btn rise" onClick={onLeave}>{h.mode ? 'Play again' : 'Back to my quizzes'}</button>
            </span>
          : <button className="btn ghost small" onClick={skip}>Skip reveal →</button>}
      </div>
    </>
  );
}
