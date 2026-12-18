'use client';
// The big screen during a Draw & Guess round: the drawing live, who's drawing, the word as blanks, a timer, who has
// guessed it and a feed of wrong guesses. Then the reveal: the word, the drawing and who got it.
import { useRef, useState } from 'react';
import { Avatar } from '@/lib/avatars';
import { LiveSketch, type Guess } from '@/lib/sketch';
import { Sound } from '@/lib/sound';
import type { HostView } from '@/lib/types';

type Props = { h: HostView; ring: React.ReactNode; onSkip: () => void; skipping: boolean };

/** The 3-2-1 before a round: whose turn it is. */
export function DrawGetReady({ h, n }: { h: HostView; n: number }) {
  const d = h.draw?.drawer;
  return (
    <div className="countdown-overlay draw-ready">
      <span className="pill">Drawing {h.qIndex + 1} of {h.total}</span>
      {d && <Avatar i={d.avatar} size={120} className="pop bob" />}
      <h1 style={{ fontSize: 'clamp(34px, 5vw, 72px)' }}>{d ? <><b>{d.name}</b> is drawing</> : 'Get ready to draw'}</h1>
      <p className="intro-sub">{d ? `${d.name}, check your phone for the word. Everyone else: guess on yours!` : ''}</p>
      <span className="bignum pop" key={n} style={{ fontSize: 96 }}>{n}</span>
    </div>
  );
}

export function DrawRound({ h, ring, onSkip, skipping }: Props) {
  const draw = h.draw!;
  const [feed, setFeed] = useState<(Guess & { k: number })[]>([]);
  const k = useRef(0);
  const onGuess = (g: Guess) => {
    if (g.got) Sound.good(); else Sound.pop();
    setFeed(f => [{ ...g, k: k.current++ }, ...f].slice(0, 7));
  };
  const guessers = h.players.filter(p => p.id !== draw.drawer?.id);
  const got = new Set(draw.guessed);

  return (
    <div className="draw-stage">
      <div className="draw-main">
        <div className="draw-head">
          {draw.drawer && <span className="draw-who"><Avatar i={draw.drawer.avatar} size={44} /><span><b>{draw.drawer.name}</b> is drawing</span></span>}
          <span className="draw-hint" aria-label={`${draw.letters} letters`}>{draw.hint}</span>
          <span className="draw-letters">{draw.letters} letters</span>
        </div>
        <div className="draw-board"><LiveSketch pin={h.pin} q={h.qIndex} onGuess={onGuess} /></div>
      </div>
      <aside className="draw-side">
        {ring}
        <div className="stat"><b>{h.answered ?? 0}</b><span>of {guessers.length} guessed it</span></div>
        <ul className="draw-players" aria-label="Who has guessed it">
          {guessers.map(p => (
            <li key={p.id} className={got.has(p.id) ? 'got' : ''}>
              <Avatar i={p.avatar} size={28} /><span className="nm">{p.name}</span>{got.has(p.id) && <b aria-label="guessed it">✓</b>}
            </li>
          ))}
        </ul>
        {feed.length > 0 && (
          <ul className="draw-feed" aria-label="Guesses" aria-live="polite">
            {feed.map(g => (
              <li key={g.k} className={g.got ? 'got' : ''}>
                <b>{g.name}</b> {g.got ? 'got it!' : <span>{g.text}</span>}
              </li>
            ))}
          </ul>
        )}
        <button className="btn ghost small" onClick={onSkip} aria-busy={skipping}>End round →</button>
      </aside>
    </div>
  );
}

export function DrawReveal({ h, next }: { h: HostView; next: React.ReactNode }) {
  const draw = h.draw!;
  const [right = 0, wrong = 0] = h.distribution ?? [];
  const winners = h.players.filter(p => draw.guessed.includes(p.id));
  return (
    <div className="draw-stage draw-done">
      <div className="draw-main">
        <div className="draw-head">
          <span className="draw-who">{draw.drawer && <><Avatar i={draw.drawer.avatar} size={44} /><span><b>{draw.drawer.name}</b> drew</span></>}</span>
        </div>
        <div className="draw-board"><LiveSketch pin={h.pin} q={h.qIndex} /></div>
      </div>
      <aside className="draw-side">
        <div className="type-answer pop"><span className="label">The word was</span><b>{draw.word}</b></div>
        <div className="stat"><b>{right}</b><span>of {right + wrong} guessed it</span></div>
        {winners.length > 0
          ? <ul className="draw-players">{winners.map(p => <li key={p.id} className="got"><Avatar i={p.avatar} size={28} /><span className="nm">{p.name}</span><b>✓</b></li>)}</ul>
          : <p className="muted">Nobody got this one!</p>}
        <div>{next}</div>
      </aside>
    </div>
  );
}
