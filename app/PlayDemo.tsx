'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Shape } from '@/lib/client';
import { Avatar } from '@/lib/avatars';
import styles from './landing.module.css';

// A real round in miniature: the big screen asks, your "phone" answers, and the clock and points work like the game's.
const ROUNDS = [
  { q: 'Which planet is known as the Red Planet?', a: ['Venus', 'Mars', 'Jupiter', 'Mercury'], r: 1 },
  { q: 'How many hearts does an octopus have?', a: ['One', 'Two', 'Three', 'Eight'], r: 2 },
  { q: 'What colour is a polar bear’s skin?', a: ['White', 'Pink', 'Black', 'Grey'], r: 2 },
  { q: 'In which city was the margherita pizza first made?', a: ['Naples', 'Rome', 'Milan', 'Turin'], r: 0 },
];
const BOTS = [
  { name: 'Maya', avatar: 3, gains: [910, 0, 760, 880] },
  { name: 'Theo', avatar: 9, gains: [700, 820, 0, 940] },
  { name: 'Priya', avatar: 13, gains: [0, 950, 640, 610] },
];
const SECONDS = 15;
const ord = (n: number) => n + (['th', 'st', 'nd', 'rd'][n] ?? 'th');

export default function PlayDemo() {
  const [round, setRound] = useState(0);
  const [picked, setPicked] = useState<number | null>(null); // -1: the clock ran out
  const [left, setLeft] = useState(SECONDS);
  const [mine, setMine] = useState<number[]>([]); // your points per round
  const [seen, setSeen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // The clock only starts once the demo is on screen.
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { threshold: 0.6 });
    io.observe(box.current!);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!seen || picked !== null) return;
    if (left === 0) { setPicked(-1); setMine(m => [...m, 0]); return; }
    const t = setTimeout(() => setLeft(s => s - 1), 1000);
    return () => clearTimeout(t);
  }, [seen, picked, left]);

  const R = ROUNDS[round];
  const done = picked !== null;
  const last = round === ROUNDS.length - 1;
  const answer = (i: number) => {
    if (done) return;
    setPicked(i);
    setMine(m => [...m, i === R.r ? Math.round((500 + 500 * left / SECONDS) / 10) * 10 : 0]);
  };
  const next = () => {
    if (last) { setRound(0); setMine([]); } else setRound(n => n + 1);
    setPicked(null); setLeft(SECONDS);
  };

  const played = mine.length;
  const board = [{ name: 'You', avatar: 6, score: mine.reduce((s, n) => s + n, 0), you: true },
    ...BOTS.map(b => ({ name: b.name, avatar: b.avatar, score: b.gains.slice(0, played).reduce((s, n) => s + n, 0), you: false }))]
    .sort((a, b) => b.score - a.score || (a.you ? -1 : 0));
  const rank = board.findIndex(p => p.you) + 1;
  const gained = mine[played - 1] ?? 0;
  const right = done && picked === R.r;

  return (
    <div className={styles.demo} ref={box}>
      <div className={styles.tv} data-theme="classic">
        <div className={styles.tvBar}><span>buzzline.click</span><span>PIN <b>482 913</b></span></div>
        <div className={styles.tvBody}>
          <div className={styles.tvTop}>
            <span className="pill dark">Question {round + 1} of {ROUNDS.length}</span>
            <span className={styles.clock} style={{ ['--t' as string]: left / SECONDS }} aria-label={`${left} seconds left`}>{left}</span>
          </div>
          <p className={styles.tvQ}>{R.q}</p>
          <div className={styles.tvTiles}>
            {R.a.map((a, i) => (
              <button key={a} type="button" onClick={() => answer(i)} disabled={done} aria-pressed={picked === i}
                className={`tile c${i} ${done && i === R.r ? 'right' : ''} ${done && i !== R.r ? 'dim' : ''} ${picked === i ? styles.mine : ''}`}>
                <Shape i={i} /><span>{a}</span>{done && i === R.r && <span className="tick" aria-hidden>✓</span>}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className={styles.phone}>
        <div className={styles.phoneTop}><Avatar i={6} size={26} /><b>You</b><span>{board.find(p => p.you)!.score.toLocaleString('en')} pts</span></div>
        <div className={styles.phoneBody} aria-live="polite">
          {!done ? (
            <div className={styles.pads}>
              {R.a.map((a, i) => <button key={a} type="button" className={`c${i}`} onClick={() => answer(i)} aria-label={a}><Shape i={i} /></button>)}
            </div>
          ) : (
            <div className={`${styles.verdict} ${right ? styles.yes : styles.no}`}>
              <b>{right ? 'Correct!' : picked === -1 ? 'Too slow!' : 'Not quite'}</b>
              <span>{right ? `+${gained}` : `It was ${R.a[R.r]}`}</span>
              <em>{last ? `You finished ${ord(rank)} of 4` : `You’re ${ord(rank)} of 4`}</em>
            </div>
          )}
        </div>
      </div>

      <div className={styles.demoFoot}>
        {done ? (
          last ? <><Link href="/host?ai" className={styles.inkBtn}>Make your own</Link><button type="button" className={styles.textBtn} onClick={next}>Play again</button></>
            : <button type="button" className={styles.inkBtn} onClick={next}>Next question <span aria-hidden>→</span></button>
        ) : <span>Answer before the clock runs out. Faster is worth more.</span>}
      </div>
    </div>
  );
}
