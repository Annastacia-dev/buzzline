'use client';
// The big screen in Who Said It: the round (the prompt, what someone said, the suspects and a timer) and the reveal
// (who wrote it, and who everyone pointed at). The lobby's "who has written" line is here too.
import { useEffect, useState } from 'react';
import { Avatar } from '@/lib/avatars';
import type { HostView } from '@/lib/types';

/** Lobby: how many players have answered the prompts (the game builds its rounds from them). */
export function WhoLobbyStatus({ h }: { h: HostView }) {
  const n = h.who?.written?.length ?? 0, of = h.players.length;
  return (
    <div className="who-lobby" role="status">
      <b>{n}</b> of {of} player{of === 1 ? ' has' : 's have'} written their answers
      {of < 3 ? <span> · needs at least 3 players</span> : n < 2 ? <span> · waiting for answers</span> : null}
    </div>
  );
}

export function WhoRound({ h, ring, onSkip, skipping }: { h: HostView; ring: React.ReactNode; onSkip: () => void; skipping: boolean }) {
  const q = h.question!, who = h.who!;
  const guessers = Math.max(0, h.players.length - 1); // everyone but the writer
  return (
    <div className="who-stage">
      <div className="who-main">
        <p className="who-q">{q.q}</p>
        <blockquote className="who-said big pop">“{who.said}”</blockquote>
        <p className="who-ask">Who said it?</p>
        <ul className="who-lineup" aria-label="Suspects">
          {q.answers.map((name, i) => (
            <li key={i}><Avatar i={who.faces?.[i] ?? 0} size={52} className="bob" style={{ animationDelay: `${(i % 8) * 90}ms` }} /><span>{name}</span></li>
          ))}
        </ul>
      </div>
      <aside className="who-side">
        {ring}
        <div className="stat"><b>{h.answered ?? 0}</b><span>of {guessers} locked in</span></div>
        <button className="btn ghost small" onClick={onSkip} aria-busy={skipping}>End round →</button>
      </aside>
    </div>
  );
}

export function WhoReveal({ h, next }: { h: HostView; next: React.ReactNode }) {
  const q = h.question!, who = h.who!, at = h.correct ?? -1;
  const dist = h.distribution ?? [];
  const votes = dist.reduce((a, b) => a + b, 0), right = dist[at] ?? 0;
  const [show, setShow] = useState(false);
  // A beat before the name, for suspense (the reveal sound has already played).
  useEffect(() => { const t = setTimeout(() => setShow(true), 900); return () => clearTimeout(t); }, []);
  // Everyone who got a vote, most votes first, with the writer always shown.
  const rows = q.answers.map((name, i) => ({ name, i, n: dist[i] ?? 0 })).filter(r => r.n > 0 || r.i === at).sort((a, b) => b.n - a.n);
  const max = Math.max(1, ...rows.map(r => r.n));
  return (
    <div className="who-stage who-done">
      <div className="who-main">
        <p className="who-q">{q.q}</p>
        <blockquote className="who-said big">“{who.said}”</blockquote>
        <div className={`who-reveal ${show ? 'on' : ''}`}>
          <span className="label">It was</span>
          <Avatar i={who.faces?.[at] ?? 0} size={96} className={show ? 'pop' : ''} />
          <b>{show ? q.answers[at] : '…'}</b>
        </div>
      </div>
      <aside className="who-side">
        <div className="stat"><b>{right}</b><span>of {votes} guessed right</span></div>
        <ul className="who-votes" aria-label="Who people picked">
          {rows.map(r => (
            <li key={r.i} className={show && r.i === at ? 'right' : ''}>
              <Avatar i={who.faces?.[r.i] ?? 0} size={30} /><span className="nm">{r.name}</span>
              <span className="bar" style={{ width: `${(r.n / max) * 100}%` }} aria-hidden /><b>{r.n}</b>
            </li>
          ))}
        </ul>
        <div>{next}</div>
      </aside>
    </div>
  );
}
