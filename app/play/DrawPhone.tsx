'use client';
// A phone during a Draw & Guess round. The drawer sees the word and draws; everyone else sees the blanks and types guesses
// until they get it. Guesses go to /api/guess, which checks them (the word never reaches a guesser's phone before the reveal).
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, refreshGame } from '@/lib/client';
import { Avatar } from '@/lib/avatars';
import { DrawPad, type Guess } from '@/lib/sketch';
import { Sound } from '@/lib/sound';
import { Scallop } from '@/lib/deco';
import { saying } from '@/lib/sayings';
import type { PlayerView } from '@/lib/types';

type Session = { id: string; token: string; pin: string };

/** The round's word for the drawer, or "X is drawing" for everyone else, during the 3-2-1. */
export function DrawReady({ v, n }: { v: PlayerView; n: number }) {
  const d = v.draw!;
  return (
    <div className="msg">
      <span className="pill">Drawing {v.qIndex + 1} of {v.total}</span>
      {d.me
        ? <><h1>Your turn to <em>draw!</em></h1><p>Your word is</p><div className="draw-word pop">{d.word}</div><p className="muted">Don&apos;t say it, don&apos;t write it. Just draw!</p></>
        : <>{d.drawer && <Avatar i={d.drawer.avatar} size={92} className="pop bob" />}<h1><b>{d.drawer?.name ?? 'Someone'}</b> is <em>drawing</em></h1><p>Watch the big screen and type your guesses here.</p></>}
      <span className="bignum pop" key={n}>{n}</span>
    </div>
  );
}

/** The drawer's screen: the word, the time left and the canvas, plus the latest guesses coming in. */
export function DrawerScreen({ v, left, total }: { v: PlayerView; left: number; total: number }) {
  const [last, setLast] = useState<Guess | null>(null);
  return (
    <div className="draw-phone">
      <div className="bar"><div style={{ width: `${Math.max(0, left / total) * 100}%` }} /></div>
      <div className="draw-phone-word"><span>Draw</span><b>{v.draw!.word}</b></div>
      <DrawPad pin={v.pin} q={v.qIndex} disabled={left <= 0} onGuess={setLast} />
      <p className="draw-phone-feed" aria-live="polite">
        {last ? (last.got ? <><b>{last.name}</b> got it!</> : <><b>{last.name}</b> guessed “{last.text}”</>) : 'Guesses will show up here.'}
      </p>
    </div>
  );
}

/** A guesser's screen: the blanks, a box to type guesses, and whether the last one was close. */
export function GuessScreen({ v, session, left, total }: { v: PlayerView; session: Session; left: number; total: number }) {
  const d = v.draw!;
  const [text, setText] = useState('');
  const [note, setNote] = useState<{ kind: 'close' | 'wrong' | 'err'; text: string } | null>(null);
  const [got, setGot] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const done = got || v.myAnswer != null;
  useEffect(() => { input.current?.focus(); }, []);

  async function send(e: FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t || busy || done) return;
    setBusy(true);
    try {
      const r = await api<{ correct: boolean; close?: boolean }>('/api/guess', { ...session, text: t });
      if (r.correct) { setGot(true); Sound.good(); navigator.vibrate?.([30, 40, 30]); refreshGame(); }
      else { setNote(r.close ? { kind: 'close', text: `“${t}” is close!` } : { kind: 'wrong', text: `Not “${t}”` }); setText(''); navigator.vibrate?.(20); }
    } catch (err) { setNote({ kind: 'err', text: (err as Error).message }); }
    finally { setBusy(false); input.current?.focus(); }
  }

  if (done) {
    return (
      <div className="msg">
        <Scallop color="var(--paper)" size={130} className="pop"><span className="result">✓</span></Scallop>
        <h1>You got <em>it!</em></h1>
        <p className="saying">{saying('drawn', `${v.pin}:${v.name}`, v.qIndex)}</p>
      </div>
    );
  }
  return (
    <div className="draw-phone">
      <div className="bar"><div style={{ width: `${Math.max(0, left / total) * 100}%` }} /></div>
      <p className="draw-phone-who">{d.drawer && <Avatar i={d.drawer.avatar} size={30} />}<span><b>{d.drawer?.name}</b> is drawing. Watch the big screen!</span></p>
      <div className="draw-phone-hint" aria-label={`${d.letters} letters`}>{d.hint}</div>
      <form className="draw-guess" onSubmit={send}>
        <input ref={input} value={text} onChange={e => { setText(e.target.value); if (note?.kind !== 'close') setNote(null); }} maxLength={40}
          placeholder="Type your guess" aria-label="Your guess" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} disabled={left <= 0} />
        <button className="btn" type="submit" disabled={busy || !text.trim() || left <= 0}>Guess</button>
      </form>
      {note && <p className={`draw-note ${note.kind}`} role="status">{note.text}</p>}
      <p className="muted draw-tip">Guess as often as you like. Close guesses get a hint.</p>
    </div>
  );
}
