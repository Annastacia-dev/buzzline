'use client';
// Solo Draw & Guess: guessing another player's drawing as it plays back, and making one for the next players.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, useNow } from '@/lib/client';
import { Avatar } from '@/lib/avatars';
import { Scallop } from '@/lib/deco';
import { Sound } from '@/lib/sound';
import { DrawPad, Replay, type Stroke } from '@/lib/sketch';
import { WORD_PACKS, pickWords } from '@/lib/draw-words';
import type { SoloView } from '@/lib/solo';
import { sawDrawing, type SoloRun } from '@/lib/solo-client';

type Timed = SoloView & { at: number };

/** A drawing on screen: it plays back while you type guesses, as many as you like, until you get it or the time is up. */
export function GuessDrawing({ v, run, onView, onTimeUp }: { v: Timed; run: SoloRun; onView: (v: SoloView) => void; onTimeUp: () => void }) {
  const now = useNow(true);
  const d = v.drawing!, total = v.question!.time * 1000;
  const elapsed = Math.max(0, now - v.at);
  const startsIn = (v.startsIn ?? 0) - elapsed, left = (v.remaining ?? 0) - elapsed;
  const [text, setText] = useState('');
  const [note, setNote] = useState<{ kind: 'close' | 'wrong' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const open = startsIn <= 0;
  useEffect(() => { sawDrawing(d.id); }, [d.id]);
  useEffect(() => { if (open) input.current?.focus({ preventScroll: true }); }, [open]);
  // When the clock runs out, ask the server: it marks the drawing missed and sends the result.
  const asked = useRef(false);
  useEffect(() => { if (left <= -400 && !asked.current) { asked.current = true; onTimeUp(); } }, [left, onTimeUp]);
  const ready = Math.ceil(startsIn / 1000);
  useEffect(() => { if (ready > 0 && ready <= 3) Sound.count(); }, [ready]);

  async function send(body: { text: string } | { pass: true }) {
    if (busy) return;
    setBusy(true);
    try {
      const r = await api<{ view?: SoloView; close?: boolean }>('/api/solo', { action: 'guess', ...run, ...body });
      if (r.view) { onView(r.view); return; }
      const t = 'text' in body ? body.text : '';
      setNote(r.close ? { kind: 'close', text: `“${t}” is close!` } : { kind: 'wrong', text: `Not “${t}”` });
      setText(''); navigator.vibrate?.(20);
    } catch (e) { setNote({ kind: 'err', text: (e as Error).message }); }
    setBusy(false);
    input.current?.focus({ preventScroll: true });
  }
  const submit = (e: FormEvent) => { e.preventDefault(); if (text.trim()) void send({ text: text.trim() }); };

  if (!d.strokes) {
    return (
      <div className="msg">
        <h1>This one is <em>gone</em></h1>
        <p>The drawing was taken down after your game started.</p>
        <button className="btn" onClick={() => send({ pass: true })} disabled={busy || !open}>Skip it <span aria-hidden>→</span></button>
        {note && <p className="draw-note err" role="alert">{note.text}</p>}
      </div>
    );
  }
  if (!open) {
    return (
      <div className="msg">
        <span className="pill">Drawing {v.qIndex + 1} of {v.total}</span>
        <Avatar i={d.avatar} size={84} className="pop" />
        <h1>Drawn by <em>{d.name}</em></h1>
        <Scallop color="var(--paper)" size={120} key={ready} className="pop"><span className="bignum">{ready}</span></Scallop>
      </div>
    );
  }
  const gone = 1 - left / total;
  return (
    <div className="draw-phone solo-draw">
      <div className="bar"><div style={{ width: `${Math.max(0, left / total) * 100}%` }} /></div>
      {/* The drawing sits right above the guess box, so both stay in view over a phone's keyboard. */}
      <div className="draw-phone-hint" aria-label={`${d.letters} letters`}>{d.hints[gone >= .75 ? 2 : gone >= .5 ? 1 : 0]}</div>
      <Replay key={d.id} strokes={d.strokes} startAt={v.at + (v.remaining ?? 0) - total} label={`A drawing by ${d.name}`} />
      <form className="draw-guess" onSubmit={submit}>
        <input ref={input} value={text} onChange={e => { setText(e.target.value); if (note?.kind !== 'close') setNote(null); }} maxLength={40}
          placeholder="What is it?" aria-label="Your guess" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} disabled={left <= 0} />
        <button className="btn" type="submit" disabled={busy || !text.trim() || left <= 0}>Guess</button>
      </form>
      <p className={`draw-note ${note?.kind ?? 'wrong'}`} role="status">{note?.text ?? 'Guess as often as you like.'}</p>
      <div className="solo-draw-links">
        <button type="button" onClick={() => send({ pass: true })} disabled={busy || left <= 0}>Give up on this one</button>
        {!d.ours && <Report id={d.id} onDone={() => send({ pass: true })} />}
      </div>
    </div>
  );
}

/** Takes someone's drawing out of play until an admin has looked at it. */
export function Report({ id, onDone }: { id: string; onDone?: () => void }) {
  const [state, setState] = useState<'' | 'busy' | 'done' | string>('');
  async function report() {
    if (!confirm('Report this drawing? Nobody else will see it until we’ve checked it.')) return;
    setState('busy');
    try { await api('/api/solo', { action: 'report', id }); setState('done'); onDone?.(); }
    catch (e) { setState((e as Error).message); }
  }
  if (state === 'done') return <span role="status">Reported, thank you</span>;
  return <button type="button" onClick={report} disabled={state === 'busy'}>{state && state !== 'busy' ? state : 'Report this drawing'}</button>;
}

/** Three words to choose from: none from the game just played, and nothing festive out of season. */
function threeWords(not: string[]) {
  const winter = [10, 11].includes(new Date().getMonth());
  return pickWords([...new Set(WORD_PACKS.filter(p => winter || p.id !== 'christmas').flatMap(p => p.words))].filter(w => !not.includes(w)), 3);
}

/** After a game: pick a word, draw it, and it joins the pile other players guess from. */
export function MakeDrawing({ v, run, onClose, onAgain }: { v: SoloView; run: SoloRun; onClose: () => void; onAgain: () => void }) {
  const played = v.rounds?.map(r => r.answer) ?? [];
  const [words, setWords] = useState(() => threeWords(played));
  const [word, setWord] = useState('');
  const [n, setN] = useState(1);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [left, setLeft] = useState<number | null>(null); // after sending: how many more this game can add

  async function send() {
    if (busy) return;
    setBusy(true); setErr('');
    try {
      const r = await api<{ id: string; left: number }>('/api/solo', { action: 'draw', ...run, word, strokes });
      sawDrawing(r.id); setLeft(r.left); Sound.good();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  function another() { setWords(threeWords([...played, word])); setWord(''); setStrokes([]); setLeft(null); setErr(''); setN(n + 1); }

  if (left !== null) {
    return (
      <div className="msg">
        <div className="solo-draw-sent pop"><Replay strokes={strokes} label={`Your drawing of ${word}`} /></div>
        <h1>It&apos;s in the <em>pile!</em></h1>
        <p>Other players will get your {word} to guess, drawn by {v.name}.</p>
        <button className="btn" onClick={onAgain}>Play again</button>
        <div className="duel-more">
          {left > 0 && <button className="btn light" onClick={another}>Draw another</button>}
          <button className="btn light" onClick={onClose}>Back to results</button>
        </div>
      </div>
    );
  }
  if (!word) {
    return (
      <div className="msg">
        <h1>Pick a word to <em>draw</em></h1>
        <p>Your drawing goes to other players to guess, under your made-up name, {v.name}. It&apos;s checked first, so keep it friendly.</p>
        <div className="solo-words">{words.map(w => <button key={w} className="btn" onClick={() => { setWord(w); setErr(''); }}>{w}</button>)}</div>
        <div className="duel-more">
          <button className="btn light" onClick={() => setWords(threeWords([...played, ...words]))}>Other words</button>
          <button className="btn light" onClick={onClose}>Back to results</button>
        </div>
      </div>
    );
  }
  return (
    <div className="draw-phone solo-draw">
      <div className="draw-phone-word"><span>Draw</span><b>{word}</b></div>
      <DrawPad key={n} name={`solo.${v.id}.${word}`} disabled={busy} onStrokes={setStrokes} />
      {err && <div className="error" role="alert">{err}</div>}
      <button className="btn" onClick={send} disabled={busy || !strokes.length} aria-busy={busy}>{busy ? 'Checking your drawing…' : 'Send it to the pile'}</button>
      <div className="solo-draw-links"><button type="button" onClick={() => { setWord(''); setStrokes([]); setErr(''); }} disabled={busy}>Pick a different word</button><span>No letters or numbers, please</span></div>
    </div>
  );
}
