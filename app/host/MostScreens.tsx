'use client';
// The big screen in Most Likely To: the question, everyone who can be voted for and a timer; then who the room picked.
import { useEffect, useState } from 'react';
import { Avatar } from '@/lib/avatars';
import type { HostView } from '@/lib/types';

/** "Ada", "Ada and Ben", "Ada, Ben and Cleo". */
const names = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export function MostRound({ h, ring, onSkip, skipping }: { h: HostView; ring: React.ReactNode; onSkip: () => void; skipping: boolean }) {
  const q = h.question!, crowd = q.answers.length > 24;
  return (
    <div className="who-stage">
      <div className="who-main">
        <h1 className="most-q pop">{q.q}</h1>
        <p className="who-ask">Vote on your phone</p>
        <ul className={`who-lineup ${crowd ? 'crowd' : ''}`} aria-label="Players">
          {q.answers.map((name, i) => (
            <li key={i}><Avatar i={h.most!.faces[i] ?? 0} size={crowd ? 34 : 60} className="bob" style={{ animationDelay: `${(i % 8) * 90}ms` }} /><span>{name}</span></li>
          ))}
        </ul>
      </div>
      <aside className="who-side">
        {ring}
        <div className="stat"><b>{h.answered ?? 0}</b><span>of {h.players.length} voted</span></div>
        <button className="btn ghost small" onClick={onSkip} aria-busy={skipping}>End round →</button>
      </aside>
    </div>
  );
}

export function MostReveal({ h, next }: { h: HostView; next: React.ReactNode }) {
  const q = h.question!, { faces, crown = [] } = h.most!;
  const dist = h.distribution ?? [], votes = dist.reduce((a, b) => a + b, 0);
  const [show, setShow] = useState(false);
  // A beat before the name, for suspense (the reveal sound has already played).
  useEffect(() => { const t = setTimeout(() => setShow(true), 900); return () => clearTimeout(t); }, []);
  const rows = q.answers.map((name, i) => ({ name, i, n: dist[i] ?? 0 })).filter(r => r.n > 0).sort((a, b) => b.n - a.n).slice(0, 8);
  const max = Math.max(1, ...rows.map(r => r.n));
  const few = crown.slice(0, 4);
  return (
    <div className="who-stage">
      <div className="who-main">
        <h1 className="most-q">{q.q}</h1>
        <div className={`who-reveal ${show ? 'on' : ''}`}>
          <span className="label">{crown.length ? 'The room says' : 'The room says…'}</span>
          <div className="most-crowned">
            {crown.length
              ? few.map(i => <span key={i} className={show ? 'pop' : ''}>{show && <i aria-hidden>👑</i>}<Avatar i={show ? faces[i] ?? 0 : 0} size={few.length > 1 ? 92 : 130} style={show ? undefined : { visibility: 'hidden' }} /></span>)
              : <span className="most-none" aria-hidden>🤷</span>}
          </div>
          <b>{!show ? '…' : crown.length ? (crown.length > 4 ? `A ${crown.length}-way tie!` : names(crown.map(i => q.answers[i]))) : votes ? 'No agreement at all!' : 'Nobody voted!'}</b>
        </div>
      </div>
      <aside className="who-side">
        <div className="stat"><b>{votes}</b><span>vote{votes === 1 ? '' : 's'} in</span></div>
        <ul className="who-votes" aria-label="Votes">
          {show && rows.map(r => (
            <li key={r.i} className={crown.includes(r.i) ? 'right' : ''}>
              <Avatar i={faces[r.i] ?? 0} size={30} /><span className="nm">{r.name}</span>
              <span className="bar" style={{ width: `${(r.n / max) * 100}%` }} aria-hidden /><b>{r.n}</b>
            </li>
          ))}
        </ul>
        <div>{next}</div>
      </aside>
    </div>
  );
}
