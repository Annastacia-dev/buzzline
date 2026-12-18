'use client';
// A phone in Who Said It. In the lobby: answer the game's prompts (they can be changed until the game starts). In a
// round: what was said, and a button per player to guess who wrote it; the writer gets a "keep a straight face" screen.
import { useState, type FormEvent } from 'react';
import { api, refreshGame } from '@/lib/client';
import { Avatar } from '@/lib/avatars';
import { Scallop } from '@/lib/deco';
import { Sound } from '@/lib/sound';
import { WHO_MAX } from '@/lib/who';
import type { PlayerView } from '@/lib/types';

type Session = { id: string; token: string; pin: string };

/** The lobby: a box per prompt. Once saved, `done` shows the usual lobby with an "Edit my answers" link. */
export function WhoWrite({ v, session, onDone }: { v: PlayerView; session: Session; onDone: () => void }) {
  const prompts = v.who?.prompts ?? [];
  const [texts, setTexts] = useState<string[]>(() => prompts.map((_, i) => v.who?.mine?.[i] ?? ''));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ready = texts.length === prompts.length && texts.every(t => t.trim());

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true); setErr('');
    try {
      await api('/api/write', { ...session, answers: texts.map(t => t.trim()) });
      Sound.good(); navigator.vibrate?.(30);
      refreshGame();
      onDone();
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <form className="who-write" onSubmit={save}>
      <div className="who-write-head">
        <h1>Answer <em>honestly</em></h1>
        <p>Later, the big screen shows your answers and everyone guesses who wrote them. Make them sound like you… or don&apos;t.</p>
      </div>
      {prompts.map((p, i) => (
        <label key={i} className="who-prompt">
          <span>{p}</span>
          <textarea value={texts[i] ?? ''} rows={2} maxLength={WHO_MAX} required placeholder="Your answer"
            onChange={e => setTexts(ts => ts.map((t, j) => (j === i ? e.target.value : t)))} />
        </label>
      ))}
      {err && <div className="error" role="alert">{err}</div>}
      <button className="btn" type="submit" disabled={!ready || busy}>{busy ? 'Saving…' : v.who?.mine?.length ? 'Save changes' : 'Done'}</button>
      <p className="muted who-tip">Nobody sees who wrote what until the reveal.</p>
    </form>
  );
}

/** The 3-2-1 before a round: the prompt, and for the writer, a heads-up that it's theirs. */
export function WhoReady({ v, n }: { v: PlayerView; n: number }) {
  return (
    <div className="msg">
      <span className="pill">Round {v.qIndex + 1} of {v.total}</span>
      <div className="qtext" style={{ fontSize: 24 }}>{v.question?.q}</div>
      {v.who?.me && <p><b>This one&apos;s yours.</b> Keep a straight face!</p>}
      <span className="bignum pop" key={n}>{n}</span>
    </div>
  );
}

/** The round: what was said and a button for each suspect (not yourself). The writer just watches. */
export function WhoGuess({ v, left, total, err, onPick }: {
  v: PlayerView; left: number; total: number; err: string; onPick: (choice: number, label: string) => void;
}) {
  const q = v.question!, who = v.who!;
  if (who.me) {
    return (
      <div className="msg">
        <Scallop color="var(--paper)" size={130} className="pop"><span className="result">🤫</span></Scallop>
        <h1>This one&apos;s <em>yours!</em></h1>
        <p>Keep a straight face. You score for everyone you fool.</p>
        <blockquote className="who-said small">“{who.said}”</blockquote>
      </div>
    );
  }
  return (
    <div className="who-phone">
      <div className="bar"><div style={{ width: `${Math.max(0, left / total) * 100}%` }} /></div>
      <p className="who-q">{q.q}</p>
      <blockquote className="who-said">“{who.said}”</blockquote>
      <p className="who-ask">Who said it?</p>
      {err && <div className="error" style={{ textAlign: 'center' }}>{err}</div>}
      <div className="who-suspects">
        {q.answers.map((name, i) => name === v.name ? null : (
          <button key={i} type="button" className="who-suspect" disabled={left <= 0} onClick={() => onPick(i, name)}>
            <Avatar i={who.faces?.[i] ?? 0} size={34} /><span>{name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The writer's result: how many they fooled. */
export function WhoMineResult({ v }: { v: PlayerView }) {
  const l = v.last!;
  return (
    <div className="msg">
      <Scallop color="var(--paper)" size={130} className="pop"><span className="result">{l.fooled ? '😏' : '🙈'}</span></Scallop>
      <h1>{l.fooled ? <>You fooled <em>{l.fooled}!</em></> : <>They knew it was <em>you</em></>}</h1>
      <p>{l.fooled ?? 0} of {l.of ?? 0} guessed someone else</p>
      {l.points > 0 && <div className="bignum rise">+{l.points.toLocaleString()}</div>}
      <p>You&apos;re <b>#{v.rank}</b>{v.behind && <> · {v.behind.by.toLocaleString()} behind {v.behind.name}</>}</p>
    </div>
  );
}
