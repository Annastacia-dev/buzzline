'use client';
// A phone in Act It Out. The actor sees one word at a time with "Got it" and "Skip" (without teams, they tap whoever
// guessed it); everyone else is told to look up and shout.
import { useEffect, useState } from 'react';
import { api, gapTo, refreshGame } from '@/lib/client';
import { Avatar } from '@/lib/avatars';
import { Scallop } from '@/lib/deco';
import { Sound } from '@/lib/sound';
import { TEAMS } from '@/lib/teams';
import type { PlayerView } from '@/lib/types';

type Session = { id: string; token: string; pin: string };

/** The 3-2-1: your turn, your team's turn, or the other team's. */
export function ActReady({ v, n }: { v: PlayerView; n: number }) {
  const a = v.act!;
  return (
    <div className="msg">
      <span className="pill">Turn {v.qIndex + 1} of {v.total}</span>
      {a.me
        ? <><h1>Your turn to <em>act!</em></h1><p>Stand up where everyone can see you. Words come up here, one at a time.</p><p className="muted">No talking, no pointing, no mouthing the words.</p></>
        : <>{a.actor && <Avatar i={a.actor.avatar} size={92} className="pop bob" />}<h1><b>{a.actor?.name ?? 'Someone'}</b> is <em>up!</em></h1>
            <p>{a.side ? 'Get ready to shout out your guesses.' : `Team ${TEAMS[a.team!]?.name} is guessing this one.`}</p></>}
      <span className="bignum pop" key={n}>{n}</span>
    </div>
  );
}

/** The actor's screen. Taps count straight away; the next one waits until the server has the last. */
export function ActorScreen({ v, session, left, total }: { v: PlayerView; session: Session; left: number; total: number }) {
  const a = v.act!, words = a.words ?? [];
  const [n, setN] = useState(a.n ?? 0);
  const [got, setGot] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // After a reload or a missed reply, the server's count wins.
  useEffect(() => { if (!busy) setN(a.n ?? 0); }, [a.n]); // eslint-disable-line react-hooks/exhaustive-deps

  async function mark(ok: boolean, by?: string) {
    if (busy || left <= 0 || n >= words.length) return;
    setBusy(true); setErr('');
    setN(n + 1);
    if (ok) { setGot(g => g + 1); Sound.good(); navigator.vibrate?.([30, 40, 30]); } else { Sound.pop(); navigator.vibrate?.(20); }
    try { await api('/api/act', { ...session, n, ok, ...(by ? { by } : {}) }); }
    catch (e) { setN(n); if (ok) setGot(g => g - 1); setErr((e as Error).message); refreshGame(); }
    finally { setBusy(false); }
  }

  const off = busy || left <= 0;
  return (
    <div className="act-phone">
      <div className="bar"><div style={{ width: `${Math.max(0, left / total) * 100}%` }} /></div>
      <p className="act-top"><span className="pill">{Math.max(0, Math.ceil(left / 1000))}s</span><b>{got} guessed</b></p>
      <div className="act-card" aria-live="polite">
        <span className="label">{left <= 0 ? 'Time’s up!' : 'Act out'}</span>
        <b key={n} className="pop">{words[n] ?? 'That’s every word!'}</b>
      </div>
      {err && <div className="error" role="alert" style={{ textAlign: 'center' }}>{err}</div>}
      {a.guessers ? (
        <>
          <p className="who-ask">Who got it?</p>
          <div className="who-suspects">
            {a.guessers.map(g => (
              <button key={g.id} type="button" className="who-suspect" disabled={off} onClick={() => mark(true, g.id)}>
                <Avatar i={g.avatar} size={34} /><span>{g.name}</span>
              </button>
            ))}
          </div>
          <button type="button" className="btn ghost act-skip" disabled={off} onClick={() => mark(false)}>Skip this word →</button>
        </>
      ) : (
        <div className="act-btns">
          <button type="button" className="act-got" disabled={off} onClick={() => mark(true)}><span aria-hidden>✓</span>Got it</button>
          <button type="button" className="act-pass" disabled={off} onClick={() => mark(false)}>Skip <span aria-hidden>→</span></button>
        </div>
      )}
    </div>
  );
}

/** Everyone who isn't acting: eyes up. */
export function ActWatch({ v }: { v: PlayerView }) {
  const a = v.act!;
  return (
    <div className="msg">
      {a.actor && <Avatar i={a.actor.avatar} size={104} className="bob" />}
      <h1>{a.side ? <>Shout it <em>out!</em></> : <>Sit this one <em>out</em></>}</h1>
      <p>{a.side
        ? <>Eyes on <b>{a.actor?.name}</b>, not your phone. Guess out loud, as often as you like.</>
        : <>Team {TEAMS[a.team!]?.emoji} {TEAMS[a.team!]?.name} is guessing. Keep <b>{a.actor?.name}</b> honest: no talking!</>}</p>
    </div>
  );
}

/** After a turn: what it was worth to this player. */
export function ActResult({ v }: { v: PlayerView }) {
  const l = v.last!, n = l.words ?? 0, sat = v.act?.team != null && !l.side;
  return (
    <div className="msg">
      <Scallop color="var(--paper)" size={130} className="pop"><span className="result">{n ? '🎭' : sat ? '👀' : '🙈'}</span></Scallop>
      <h1>{n ? (l.actor ? <>Great <em>acting!</em></> : <>Good <em>guessing!</em></>) : sat ? <>That was Team <em>{TEAMS[v.act!.team!]?.name}</em></> : <>Nothing <em>this time</em></>}</h1>
      {n > 0 && <><p>{n} word{n === 1 ? '' : 's'}{l.actor ? ' guessed' : v.act?.team != null ? ' for your team' : ' guessed by you'}</p><div className="bignum rise">+{l.points.toLocaleString()}</div></>}
      <p>You&apos;re <b>#{v.rank}</b>{v.behind && <> · {gapTo(v.behind)}</>}</p>
    </div>
  );
}
