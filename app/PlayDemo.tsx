'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Shape } from '@/lib/client';
import { Avatar } from '@/lib/avatars';
import styles from './landing.module.css';

// Each game in miniature, playable in the hero: the big screen on the left, your "phone" on the right, and the clock
// and points working like the real game's. Three made-up players play along.
const BOTS = [{ name: 'Maya', avatar: 3 }, { name: 'Theo', avatar: 9 }, { name: 'Priya', avatar: 13 }];
const ord = (n: number) => n + (['th', 'st', 'nd', 'rd'][n] ?? 'th');
const points = (left: number, total: number) => Math.round((500 + 500 * left / total) / 10) * 10;

type Game = 'quiz' | 'draw' | 'who';
const GAMES: { id: Game; name: string }[] = [{ id: 'quiz', name: 'Buzzquiz' }, { id: 'draw', name: 'Draw & Guess' }, { id: 'who', name: 'Who Said It' }];

export default function PlayDemo() {
  const [game, setGame] = useState<Game>('quiz');
  const [seen, setSeen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // The clock only starts once the demo is on screen.
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { threshold: 0.5 });
    io.observe(box.current!);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={box}>
      <div className={styles.demoTabs} role="tablist" aria-label="Try a game">
        {GAMES.map(g => (
          <button key={g.id} type="button" role="tab" aria-selected={game === g.id} onClick={() => setGame(g.id)}>{g.name}</button>
        ))}
      </div>
      {game === 'quiz' && <QuizDemo seen={seen} />}
      {game === 'draw' && <DrawDemo seen={seen} />}
      {game === 'who' && <WhoDemo seen={seen} />}
    </div>
  );
}

/** A clock that counts down once a second while `running`; `reset` sets it back to `total`. */
function useClock(total: number, running: boolean) {
  const [left, setLeft] = useState(total);
  useEffect(() => {
    if (!running || left === 0) return;
    const t = setTimeout(() => setLeft(s => s - 1), 1000);
    return () => clearTimeout(t);
  }, [running, left]);
  return [left, () => setLeft(total)] as const;
}

/** Your total and your place against the made-up players after `mine.length` rounds. */
function standing(mine: number[], gains: number[][]) {
  const n = mine.length, you = mine.reduce((s, x) => s + x, 0);
  const ahead = gains.filter(g => g.slice(0, n).reduce((s, x) => s + x, 0) > you).length;
  return { you, rank: ahead + 1 };
}

function Clock({ left, total }: { left: number; total: number }) {
  return <span className={styles.clock} style={{ ['--t' as string]: left / total }} aria-label={`${left} seconds left`}>{left}</span>;
}

function Verdict({ right, slow, gained, answer, rank, last }: { right: boolean; slow: boolean; gained: number; answer: string; rank: number; last: boolean }) {
  return (
    <div className={`${styles.verdict} ${right ? styles.yes : styles.no}`}>
      <b>{right ? 'Correct!' : slow ? 'Too slow!' : 'Not quite'}</b>
      <span>{right ? `+${gained}` : `It was ${answer}`}</span>
      <em>{last ? `You finished ${ord(rank)} of 4` : `You’re ${ord(rank)} of 4`}</em>
    </div>
  );
}

function Foot({ done, last, next, label, href, make, hint }: { done: boolean; last: boolean; next: () => void; label: string; href: string; make: string; hint: string }) {
  return (
    <div className={styles.demoFoot}>
      {done ? (
        last ? <><Link href={href} className={styles.inkBtn}>{make}</Link><button type="button" className={styles.textBtn} onClick={next}>Play again</button></>
          : <button type="button" className={styles.inkBtn} onClick={next}>{label} <span aria-hidden>→</span></button>
      ) : <span>{hint}</span>}
    </div>
  );
}

/* ---------------------------------------------------------------- Buzzquiz */

const QUIZ = [
  { q: 'Which planet is known as the Red Planet?', a: ['Venus', 'Mars', 'Jupiter', 'Mercury'], r: 1 },
  { q: 'How many hearts does an octopus have?', a: ['One', 'Two', 'Three', 'Eight'], r: 2 },
  { q: 'What colour is a polar bear’s skin?', a: ['White', 'Pink', 'Black', 'Grey'], r: 2 },
  { q: 'In which city was the margherita pizza first made?', a: ['Naples', 'Rome', 'Milan', 'Turin'], r: 0 },
];
const QUIZ_GAINS = [[910, 0, 760, 880], [700, 820, 0, 940], [0, 950, 640, 610]];
const QUIZ_SECONDS = 15;

function QuizDemo({ seen }: { seen: boolean }) {
  const [round, setRound] = useState(0);
  const [picked, setPicked] = useState<number | null>(null); // -1: the clock ran out
  const [mine, setMine] = useState<number[]>([]);
  const [left, reset] = useClock(QUIZ_SECONDS, seen && picked === null);
  const R = QUIZ[round], done = picked !== null, last = round === QUIZ.length - 1;

  useEffect(() => { if (left === 0 && picked === null) { setPicked(-1); setMine(m => [...m, 0]); } }, [left, picked]);
  const answer = (i: number) => {
    if (done) return;
    setPicked(i);
    setMine(m => [...m, i === R.r ? points(left, QUIZ_SECONDS) : 0]);
  };
  const next = () => {
    if (last) { setRound(0); setMine([]); } else setRound(n => n + 1);
    setPicked(null); reset();
  };
  const { you, rank } = standing(mine, QUIZ_GAINS);

  return (
    <div className={styles.demo}>
      <div className={styles.tv} data-theme="classic">
        <div className={styles.tvBar}><span>buzzline.click</span><span>PIN <b>482 913</b></span></div>
        <div className={styles.tvBody}>
          <div className={styles.tvTop}>
            <span className="pill dark">Question {round + 1} of {QUIZ.length}</span>
            <Clock left={left} total={QUIZ_SECONDS} />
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
        <div className={styles.phoneTop}><Avatar i={6} size={26} /><b>You</b><span>{you.toLocaleString('en')} pts</span></div>
        <div className={styles.phoneBody} aria-live="polite">
          {!done ? (
            <div className={styles.pads}>
              {R.a.map((a, i) => <button key={a} type="button" className={`c${i}`} onClick={() => answer(i)} aria-label={a}><Shape i={i} /></button>)}
            </div>
          ) : <Verdict right={picked === R.r} slow={picked === -1} gained={mine[mine.length - 1] ?? 0} answer={R.a[R.r]} rank={rank} last={last} />}
        </div>
      </div>

      <Foot done={done} last={last} next={next} label="Next question" href="/host?ai" make="Make your own"
        hint="Answer before the clock runs out. Faster is worth more." />
    </div>
  );
}

/* ---------------------------------------------------------------- Draw & Guess */

// Each word is drawn stroke by stroke, a stroke a second or so; the others guess along in the feed.
const DRAW = [
  {
    word: 'house', by: 'Maya',
    strokes: ['M60 62h80v52H60z', 'M50 64 100 24l50 40', 'M92 114V88h16v26', 'M70 74h14v12H70z', 'M116 74h14v12h-14z', 'M124 40V26h10v22'],
    feed: [{ at: 4, who: 'Theo', text: 'a tent?' }, { at: 8, who: 'Priya', text: 'barn' }, { at: 12, who: 'Theo', ok: true }],
  },
  {
    word: 'fish', by: 'Theo',
    strokes: ['M46 66C66 34 116 34 138 66 116 98 66 98 46 66z', 'M138 66l28-20v40z', 'M70 60h1', 'M90 46c6 12 6 28 0 40', 'M30 40c4-6 10-6 14 0M24 54c4-6 10-6 14 0'],
    feed: [{ at: 3, who: 'Maya', text: 'a leaf' }, { at: 6, who: 'Priya', ok: true }, { at: 10, who: 'Maya', text: 'shark?' }],
  },
  {
    word: 'sun', by: 'Priya',
    strokes: ['M78 64a22 22 0 1 0 44 0 22 22 0 1 0-44 0', 'M100 20v14M100 94v14M56 64h14M130 64h14', 'M70 34l10 10M120 84l10 10M130 34l-10 10M80 84l-10 10', 'M92 60h1M108 60h1', 'M92 72c4 4 12 4 16 0'],
    feed: [{ at: 4, who: 'Theo', ok: true }, { at: 7, who: 'Maya', ok: true }],
  },
];
const DRAW_GAINS = [[0, 0, 1000], [830, 1000, 0], [0, 900, 1000]];
const DRAW_SECONDS = 25;
const plain = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '').replace(/^(a|an|the)(?=[a-z]{3})/, '');

function DrawDemo({ seen }: { seen: boolean }) {
  const [round, setRound] = useState(0);
  const [got, setGot] = useState<boolean | null>(null); // null while guessing; false: the clock ran out
  const [guess, setGuess] = useState('');
  const [miss, setMiss] = useState('');
  const [mine, setMine] = useState<number[]>([]);
  const [left, reset] = useClock(DRAW_SECONDS, seen && got === null);
  const R = DRAW[round], done = got !== null, last = round === DRAW.length - 1, gone = DRAW_SECONDS - left;

  useEffect(() => { if (left === 0 && got === null) { setGot(false); setMine(m => [...m, 0]); } }, [left, got]);
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (done || !guess.trim()) return;
    if (plain(guess) === R.word || plain(guess) === `${R.word}s`) { setGot(true); setMine(m => [...m, points(left, DRAW_SECONDS)]); }
    else setMiss(guess.trim());
    setGuess('');
  };
  const next = () => {
    if (last) { setRound(0); setMine([]); } else setRound(n => n + 1);
    setGot(null); setMiss(''); setGuess(''); reset();
  };
  // A letter of the word shows at half time, like the real game.
  const blanks = R.word.split('').map((c, i) => (done || (i === 0 && left <= DRAW_SECONDS / 2) ? c.toUpperCase() : '_'));
  const feed = R.feed.filter(f => done || f.at <= gone).slice(-3);
  const { you, rank } = standing(mine, DRAW_GAINS);

  return (
    <div className={styles.demo}>
      <div className={styles.tv} data-theme="classic">
        <div className={styles.tvBar}><span>buzzline.click</span><span>PIN <b>482 913</b></span></div>
        <div className={styles.tvBody}>
          <div className={styles.tvTop}>
            <span className="pill dark">{R.by} is drawing · {round + 1} of {DRAW.length}</span>
            <Clock left={left} total={DRAW_SECONDS} />
          </div>
          <p className={styles.blanks} aria-label={done ? R.word : `${R.word.length} letters`}>{blanks.join(' ')}</p>
          <div className={styles.sketch}>
            {seen && (
              <svg key={round} viewBox="0 0 200 130" aria-hidden>
                {R.strokes.map((d, i) => (
                  <path key={d} d={d} pathLength={1} className={styles.stroke} style={{ animationDelay: `${0.3 + i * 1.3}s` }}
                    stroke={i === 0 ? '#1b1b1b' : ['#e5432d', '#2d6fe0', '#1b1b1b', '#3aa35b'][i % 4]} />
                ))}
              </svg>
            )}
            <ul className={styles.feed} aria-live="polite">
              {feed.map(f => <li key={f.at} className={f.ok ? styles.feedOk : ''}><b>{f.who}</b> {f.ok ? 'got it!' : f.text}</li>)}
            </ul>
          </div>
        </div>
      </div>

      <div className={styles.phone}>
        <div className={styles.phoneTop}><Avatar i={6} size={26} /><b>You</b><span>{you.toLocaleString('en')} pts</span></div>
        <div className={styles.phoneBody} aria-live="polite">
          {!done ? (
            <form className={styles.guessForm} onSubmit={send}>
              <label htmlFor="demo-guess">What is it?</label>
              <input id="demo-guess" value={guess} onChange={e => setGuess(e.target.value)} maxLength={30} autoComplete="off" placeholder="Type a guess" />
              <button type="submit">Guess</button>
              {miss && <small>Not “{miss}”. Keep guessing!</small>}
            </form>
          ) : <Verdict right={got} slow gained={mine[mine.length - 1] ?? 0} answer={`a ${R.word}`} rank={rank} last={last} />}
        </div>
      </div>

      <Foot done={done} last={last} next={next} label="Next drawing" href="/draw" make="Host Draw & Guess"
        hint="Guess as often as you like. Quicker guesses score more." />
    </div>
  );
}

/* ---------------------------------------------------------------- Who Said It */

const WHO = [
  { q: 'Your hidden talent?', said: 'I can peel an orange in one go with my eyes shut', by: 1 },
  { q: 'Your worst holiday ever?', said: 'We got stuck on a ferry with forty goats for a day', by: 2 },
  { q: 'Your first ever job?', said: 'Waving at cars dressed as a giant carrot', by: 0 },
];
const WHO_GAINS = [[880, 333, 0], [0, 910, 940], [700, 0, 870]];
const WHO_SECONDS = 20;

function WhoDemo({ seen }: { seen: boolean }) {
  const [round, setRound] = useState(0);
  const [picked, setPicked] = useState<number | null>(null); // -1: the clock ran out
  const [mine, setMine] = useState<number[]>([]);
  const [left, reset] = useClock(WHO_SECONDS, seen && picked === null);
  const R = WHO[round], done = picked !== null, last = round === WHO.length - 1;

  useEffect(() => { if (left === 0 && picked === null) { setPicked(-1); setMine(m => [...m, 0]); } }, [left, picked]);
  const pick = (i: number) => {
    if (done) return;
    setPicked(i);
    setMine(m => [...m, i === R.by ? points(left, WHO_SECONDS) : 0]);
  };
  const next = () => {
    if (last) { setRound(0); setMine([]); } else setRound(n => n + 1);
    setPicked(null); reset();
  };
  const { you, rank } = standing(mine, WHO_GAINS);

  return (
    <div className={styles.demo}>
      <div className={styles.tv} data-theme="classic">
        <div className={styles.tvBar}><span>buzzline.click</span><span>PIN <b>482 913</b></span></div>
        <div className={`${styles.tvBody} ${styles.whoBody}`}>
          <div className={styles.tvTop}>
            <span className="pill dark">Round {round + 1} of {WHO.length}</span>
            <Clock left={left} total={WHO_SECONDS} />
          </div>
          <div>
            <p className={styles.whoQ}>{R.q}</p>
            <p className={styles.quote}>“{R.said}”</p>
          </div>
          <ul className={styles.suspects}>
            {BOTS.map((b, i) => (
              <li key={b.name} className={done ? (i === R.by ? styles.writer : styles.notWriter) : ''}>
                <Avatar i={b.avatar} size={48} /><span>{b.name}</span>{done && i === R.by && <em>wrote it!</em>}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className={styles.phone}>
        <div className={styles.phoneTop}><Avatar i={6} size={26} /><b>You</b><span>{you.toLocaleString('en')} pts</span></div>
        <div className={styles.phoneBody} aria-live="polite">
          {!done ? (
            <div className={styles.whoPads}>
              <span>Who said it?</span>
              {BOTS.map((b, i) => <button key={b.name} type="button" onClick={() => pick(i)}><Avatar i={b.avatar} size={22} />{b.name}</button>)}
            </div>
          ) : <Verdict right={picked === R.by} slow={picked === -1} gained={mine[mine.length - 1] ?? 0} answer={BOTS[R.by].name} rank={rank} last={last} />}
        </div>
      </div>

      <Foot done={done} last={last} next={next} label="Next answer" href="/who" make="Host Who Said It"
        hint="Your friends wrote these. Guess who before the clock runs out." />
    </div>
  );
}
