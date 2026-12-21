'use client';
// A solo game on one phone: who you're up against, five questions (or drawings to guess, ./SoloDraw.tsx) with their progress beside yours, and who won.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, useNow } from '@/lib/client';
import { Avatar } from '@/lib/avatars';
import { Icon, Scallop } from '@/lib/deco';
import { Sound, SoundToggle } from '@/lib/sound';
import { Solution } from '@/lib/answer-pad';
import { SeasonalEffect } from '@/lib/effects';
import { CalmToggle } from '@/lib/calm';
import QuestionView from '@/app/QuestionView';
import { Replay } from '@/lib/sketch';
import { GuessDrawing, MakeDrawing, Report } from './SoloDraw';
import type { Submission } from '@/lib/kinds';
import type { SoloView } from '@/lib/solo';
import { forgetRun, savedChoice, savedRun, startGame, type SoloRun } from '@/lib/solo-client';

type View = SoloView & { at: number };
const KIND = { recording: 'Recorded game', friend: 'Recorded game', computer: 'Computer' } as const;
const LEVEL = { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as const;

export default function SoloPlay() {
  const router = useRouter();
  const [run, setRun] = useState<SoloRun | null>(null);
  const [v, setV] = useState<View | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<{ q: number; label: string } | null>(null);

  const [drawing, setDrawing] = useState(false); // on the last screen of Draw & Guess: making one for the next players

  const show = useCallback((view: SoloView) => setV({ ...view, at: performance.now() }), []);
  const call = useCallback(async (action: string, extra: object = {}) => { if (run) show(await api<SoloView>('/api/solo', { action, ...run, ...extra })); }, [run, show]);

  // The game this phone started (also after a reload).
  useEffect(() => {
    const saved = savedRun();
    if (!saved) { router.replace('/solo'); return; }
    api<SoloView>('/api/solo', { action: 'view', ...saved })
      .then(view => { setRun(saved); show(view); })
      .catch(e => { if ((e as Error).message.startsWith('That game has ended')) { forgetRun(); router.replace('/solo'); } else setErr((e as Error).message); });
  }, [router, show]);

  useEffect(() => {
    if (v?.phase === 'result') { if (v.result?.correct) Sound.good(); else Sound.bad(); }
    if (v?.phase === 'finished' && v.score >= v.rival.score) Sound.fanfare();
  }, [v?.phase, v?.qIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit({ label, ...sub }: Submission & { label: string }) {
    if (!v || picked?.q === v.qIndex) return;
    setPicked({ q: v.qIndex, label }); setErr('');
    Sound.lock(); navigator.vibrate?.(30);
    try { await call('answer', sub); } catch (e) { setPicked(null); setErr((e as Error).message); }
  }
  async function step(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setErr('');
    try { await fn(); Sound.whoosh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  const next = () => step(() => call('next'));
  /** Five new questions on the same topic, against the same sort of opponent. */
  const again = () => step(async () => {
    const c = savedChoice();
    const g = await startGame({ ...(v?.game === 'draw' ? { game: 'draw' } : c?.topic ? { topic: c.topic } : c?.pack ? { pack: c.pack } : {}), rival: c?.rival ?? 'recording' });
    setPicked(null); setDrawing(false); setRun(g.run); show(g.view);
  });

  if (!v) return <div className="center">{err ? <><div className="error" role="alert">{err}</div><Link className="btn" href="/solo">Back to Play solo</Link></> : <div className="spinner" />}</div>;

  let body: React.ReactNode, mood = 'lobby';
  const r = v.result, theirs = v.rival.result, d = v.drawing;
  const isDraw = v.game === 'draw', five = isDraw ? 'drawings' : 'questions';
  if (v.phase === 'ready') {
    body = (
      <div className="msg">
        <span className="pill">{v.title}</span>
        <div className="duel-card">
          <div><Avatar i={v.avatar} size={84} /><b>{v.name}</b><small>You</small></div>
          <span className="vs" aria-label="against">vs</span>
          <div><Face rival={v.rival} size={84} /><b>{v.rival.name}</b><small>{v.rival.level ? LEVEL[v.rival.level] : KIND[v.rival.kind]}</small></div>
        </div>
        <p className="duel-note">
          {v.rival.kind === 'recording' ? isDraw ? 'This player guessed the same five drawings earlier. You’re playing their real guesses and speed.' : 'This player answered the same five questions earlier. You’re playing their real answers and speed.'
            : v.rival.kind === 'friend' ? `Your friend ${isDraw ? 'guessed' : 'answered'} these five earlier. You’re playing their real ${isDraw ? 'guesses' : 'answers'} and speed.`
            : savedChoice()?.rival === 'recording' ? 'Nobody else has played these five yet, so you’re up against the computer. The next player gets to take you on.'
            : isDraw ? 'Type what you think each drawing is. The faster you get it, the more you score.' : 'Fast right answers score more. Good luck!'}
          {v.again && ` You’ve had some of these ${five} before.`}
        </p>
        <button className="btn" onClick={next} disabled={busy} aria-busy={busy} autoFocus>Start <span aria-hidden>→</span></button>
        {err && <div className="error" role="alert">{err}</div>}
      </div>
    );
  } else if (v.phase === 'question' && d && run) {
    mood = 'play';
    body = <GuessDrawing key={`${v.id}-${v.qIndex}`} v={v} run={run} onView={show} onTimeUp={() => call('view').catch(() => {})} />;
  } else if (v.phase === 'question') {
    mood = 'play';
    body = <QuestionView key={v.id} v={v} answered={picked?.q === v.qIndex ? picked.label : null} err={err} onSubmit={submit} onTimeUp={() => call('view').catch(() => {})} />;
  } else if (v.phase === 'result' && r) {
    mood = r.correct ? 'good' : 'bad';
    body = (
      <div className="msg">
        {d?.strokes ? <div className="solo-draw-sent pop"><Replay strokes={d.strokes} label={`${d.name}’s drawing`} /></div>
          : <Scallop color="var(--paper)" size={110} rotate={r.correct ? 0 : 10} className="pop"><span className="result">{r.correct ? '✓' : '✕'}</span></Scallop>}
        <h1>{r.correct ? d ? <>You got <em>it!</em></> : 'Correct!' : d ? <>Not this <em>time</em></> : r.missed ? <>Time&apos;s <em>up</em></> : <>Not <em>quite</em></>}</h1>
        {d && <p>{d.name} drew <b>{r.answers[0]}</b></p>}
        {r.correct ? <div className="bignum rise">+{r.points.toLocaleString()}</div>
          : r.solution ? <Solution kind={r.kind} solution={r.solution} /> : !d && <p>The answer was <b>{r.answers[r.correctIndex]}</b></p>}
        {r.correct && r.bonus > 0 && <span className="pill"><Icon name="flame" size={16} stroke={8} /> {v.streak} in a row · +{r.bonus}</span>}
        {theirs && <span className="duel-theirs"><Face rival={v.rival} size={26} />{theirs.correct ? <>{v.rival.name} got it{r.correct ? ' too' : ''}: <b>+{theirs.points.toLocaleString()}</b></> : <>{v.rival.name} missed it{r.correct ? '' : ' too'}</>}</span>}
        <button className="btn" onClick={next} disabled={busy} aria-busy={busy} autoFocus>{v.qIndex + 1 >= v.total ? 'See who won' : isDraw ? 'Next drawing' : 'Next question'} <span aria-hidden>→</span></button>
        {d?.strokes && !d.ours && <div className="solo-draw-links"><Report key={d.id} id={d.id} /></div>}
        {err && <div className="error" role="alert">{err}</div>}
      </div>
    );
  } else if (drawing && run) {
    mood = 'play';
    body = <MakeDrawing v={v} run={run} onClose={() => setDrawing(false)} onAgain={again} />;
  } else {
    mood = 'end';
    const gap = v.score - v.rival.score;
    body = (
      <div className="msg">
        <p>{v.title}</p>
        <h1>{gap > 0 ? <>You <em>won!</em></> : gap < 0 ? gap > -400 ? <>So <em>close</em></> : <>Good <em>try</em></> : <>It&apos;s a <em>draw</em></>}</h1>
        <p>{gap > 0 ? `You beat ${v.rival.kind === 'computer' ? 'the computer' : v.rival.name} by ${gap.toLocaleString()}` : gap < 0 ? `${v.rival.kind === 'computer' ? 'The computer' : v.rival.name} won by ${(-gap).toLocaleString()}` : `You and ${v.rival.kind === 'computer' ? 'the computer' : v.rival.name} scored exactly the same`}</p>
        {isDraw && <button className="btn" onClick={() => setDrawing(true)} disabled={busy}>Draw one for the next player</button>}
        <button className={isDraw ? 'btn light' : 'btn'} onClick={again} disabled={busy} aria-busy={busy}>{busy ? `Getting new ${five}…` : 'Play again'}</button>
        <div className="duel-more">
          <ShareSolo v={v} />
          <Link className="btn light" href="/solo">{isDraw ? 'Change game' : 'Change topic'}</Link>
        </div>
        {err && <div className="error" role="alert">{err}</div>}
        <table className="duel-recap">
          <thead><tr><th>{isDraw ? 'Drawing' : 'Question'}</th><th><Avatar i={v.avatar} size={26} /><span className="sr-only">You</span></th><th><Face rival={v.rival} size={26} /><span className="sr-only">{v.rival.name}</span></th></tr></thead>
          <tbody>{v.rounds?.map((x, i) => <tr key={i}><td>{x.q}<b>{x.answer}</b></td><Got ok={x.me} /><Got ok={x.rival} /></tr>)}</tbody>
        </table>
        <p className="end-host">More fun with people: <Link href="/#games">host a game, free →</Link></p>
      </div>
    );
  }

  return (
    <div className="phone challenge solo" data-mood={mood} data-theme={v.theme}>
      <SeasonalEffect effect={v.effect} fall={v.fall} />
      <header>
        <Link href="/" className="logo" style={{ fontSize: 20 }}>Buzzline<span className="dot" /></Link>
        <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <CalmToggle /><SoundToggle />
          {(v.phase === 'question' || v.phase === 'result') && <span className="pill">{isDraw ? '' : 'Q '}{v.qIndex + 1} / {v.total}</span>}
        </span>
      </header>
      {v.phase !== 'ready' && !(drawing && v.phase === 'finished') && <Duel v={v} />}
      <main>{body}</main>
    </div>
  );
}

const Got = ({ ok }: { ok: boolean }) => <td className={ok ? 'ok' : 'no'}>{ok ? '✓' : '✕'}<span className="sr-only">{ok ? 'right' : 'wrong'}</span></td>;

/** The opponent's face: their critter, or a robot for the computer. */
function Face({ rival, size }: { rival: SoloView['rival']; size: number }) {
  if (rival.kind !== 'computer') return <Avatar i={rival.avatar} size={size} />;
  return <span className="duel-bot" style={{ width: size, height: size, fontSize: size * .56 }} aria-hidden>🤖</span>;
}

/** Both scores, and whether the opponent had answered by now. */
function Duel({ v }: { v: View }) {
  const now = useNow(v.phase === 'question', 250);
  const at = v.rival.at;
  const answered = v.phase === 'question' && at != null && Math.max(0, now - v.at) >= (v.startsIn ?? 0) + at - playedFor(v);
  return (
    <div className="duel">
      <div className={v.score >= v.rival.score ? 'up' : ''}><Avatar i={v.avatar} size={34} /><span><small>You</small><b>{v.score.toLocaleString()}</b></span></div>
      <div className={v.rival.score >= v.score ? 'up' : ''}>
        <span><small>{answered ? v.game === 'draw' ? 'Got it ✓' : 'Answered ✓' : KIND[v.rival.kind]}</small><b>{v.rival.score.toLocaleString()}</b></span><Face rival={v.rival} size={34} />
      </div>
    </div>
  );
}
/** How long the question had been open when this view arrived (after a reload). */
const playedFor = (v: View) => Math.max(0, (v.question?.time ?? 0) * 1000 - (v.remaining ?? 0));

function ShareSolo({ v }: { v: SoloView }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = `${location.origin}/solo/${v.id}`;
    const text = v.game === 'draw' ? `I scored ${v.score.toLocaleString()} guessing five drawings on Buzzline. Can you beat me?`
      : `I scored ${v.score.toLocaleString()} on five questions in “${v.title}” on Buzzline. Can you beat me?`;
    try {
      if (navigator.share) await navigator.share({ title: 'Play solo on Buzzline', text, url });
      else { await navigator.clipboard.writeText(`${text} ${url}`); setCopied(true); }
    } catch {}
  }
  return <button className="btn light" onClick={share}>{copied ? 'Link copied ✓' : 'Challenge a friend'}</button>;
}
