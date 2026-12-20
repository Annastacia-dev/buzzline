'use client';
// The big screen in Act It Out: whose turn it is, then the timer, the score and the words guessed so far (never the one
// being acted), then how the turn went.
import { useEffect, useRef } from 'react';
import { Avatar } from '@/lib/avatars';
import { ACT_POINTS } from '@/lib/act';
import { Sound } from '@/lib/sound';
import { TEAMS } from '@/lib/teams';
import type { HostView } from '@/lib/types';

type Act = NonNullable<HostView['act']>;

/** Whose turn it is, in their team's colour. */
function TeamTag({ team }: { team: number | null }) {
  const t = team == null ? null : TEAMS[team];
  return t ? <span className="pill team-pill" style={{ background: t.color, color: 'var(--ink)' }}>{t.emoji} Team {t.name}</span> : null;
}

/** The 3-2-1 before a turn. */
export function ActGetReady({ h, n }: { h: HostView; n: number }) {
  const { actor, team } = h.act!;
  return (
    <div className="countdown-overlay draw-ready">
      <span className="pill">Turn {h.qIndex + 1} of {h.total}</span>
      {actor && <Avatar i={actor.avatar} size={120} className="pop bob" />}
      <h1 style={{ fontSize: 'clamp(34px, 5vw, 72px)' }}><b>{actor?.name ?? 'Someone'}</b>, you&apos;re up!</h1>
      <TeamTag team={team} />
      <p className="intro-sub">Take your phone and stand where everyone can see you. {team == null ? 'Everyone else' : `Team ${TEAMS[team].name}`}, shout out your guesses!</p>
      <span className="bignum pop" key={n} style={{ fontSize: 96 }}>{n}</span>
    </div>
  );
}

function Words({ got }: { got: Act['got'] }) {
  return (
    <ul className="act-words" aria-label="Guessed so far">
      {got.map((g, i) => <li key={i} className="pop"><b>{g.word}</b>{g.by && <span>{g.by}</span>}</li>)}
    </ul>
  );
}

export function ActRound({ h, ring, onSkip, skipping }: { h: HostView; ring: React.ReactNode; onSkip: () => void; skipping: boolean }) {
  const act = h.act!, n = act.got.length;
  // A chime for every word guessed.
  const heard = useRef(n);
  useEffect(() => { if (n > heard.current) Sound.good(); heard.current = n; }, [n]);
  return (
    <div className="who-stage">
      <div className="who-main">
        <div className="act-actor">
          {act.actor && <Avatar i={act.actor.avatar} size={130} className="bob" />}
          <h1><b>{act.actor?.name ?? 'Someone'}</b> is acting</h1>
          {act.team != null && <TeamTag team={act.team} />}
        </div>
        {n ? <Words got={act.got} /> : <p className="who-ask">{act.team == null ? 'Shout out your guesses!' : `Team ${TEAMS[act.team].name}, shout out your guesses!`}</p>}
        <p className="muted act-rule">No talking, no pointing at things, no mouthing the words.</p>
      </div>
      <aside className="who-side">
        {ring}
        <div className="stat"><b key={n} className="pop">{n}</b><span>guessed</span></div>
        <button className="btn ghost small" onClick={onSkip} aria-busy={skipping}>End turn →</button>
      </aside>
    </div>
  );
}

export function ActReveal({ h, next }: { h: HostView; next: React.ReactNode }) {
  const act = h.act!, n = act.got.length;
  return (
    <div className="who-stage">
      <div className="who-main">
        <div className="act-actor">
          {act.actor && <Avatar i={act.actor.avatar} size={110} className="pop" />}
          <h1>{n ? <><b>{n}</b> word{n === 1 ? '' : 's'} <em>guessed!</em></> : <>Tough <em>one!</em></>}</h1>
          <TeamTag team={act.team} />
        </div>
        {n ? <Words got={act.got} /> : <p className="who-ask">No words this time. Give {act.actor?.name ?? 'them'} a clap anyway!</p>}
      </div>
      <aside className="who-side">
        {n > 0 && <div className="stat"><b>+{(n * ACT_POINTS).toLocaleString()}</b><span>{act.team == null ? `for ${act.actor?.name ?? 'the actor'}` : `for Team ${TEAMS[act.team].name}`}</span></div>}
        {act.skipped > 0 && <p className="muted act-rule">{act.skipped} skipped</p>}
        <div>{next}</div>
      </aside>
    </div>
  );
}
