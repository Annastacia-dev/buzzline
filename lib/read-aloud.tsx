'use client';
// "Read it to me": the phone speaks the question and its answers, using the browser's own voice (no network).
import { useEffect, useState } from 'react';
import type { QuestionKind } from './types';

const SHAPES = ['Star', 'Heart', 'Bolt', 'Moon'];

/** What gets read out: the question, then each answer with the shape on its tile. */
export function spokenText(q: { q: string; answers: string[]; kind?: QuestionKind }) {
  const kind = q.kind ?? 'choice';
  if (kind === 'type') return `${q.q}. Type your answer.`;
  if (kind === 'order') return `${q.q}. Put these in order: ${q.answers.join(', ')}.`;
  return `${q.q}. ${q.answers.map((a, i) => `${SHAPES[i] ?? i + 1}: ${a}.`).join(' ')}`;
}

export function ReadAloud({ q }: { q: { q: string; answers: string[]; kind?: QuestionKind } }) {
  const [speaking, setSpeaking] = useState(false);
  const [ok, setOk] = useState(false);
  const text = spokenText(q);

  useEffect(() => { setOk('speechSynthesis' in window); }, []);
  // Stop talking when the question changes or the screen moves on.
  useEffect(() => () => { if ('speechSynthesis' in window) speechSynthesis.cancel(); setSpeaking(false); }, [text]);

  if (!ok) return null;
  const toggle = () => {
    speechSynthesis.cancel();
    if (speaking) { setSpeaking(false); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.95;
    u.onend = u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    speechSynthesis.speak(u);
  };
  return (
    <button type="button" className="pill read-aloud" onClick={toggle} aria-pressed={speaking}
      aria-label={speaking ? 'Stop reading' : 'Read the question aloud'}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" />
        {speaking ? <path d="M16 9v6m4-6v6" /> : <><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.5 5.5a9 9 0 0 1 0 13" /></>}
      </svg>
      {speaking ? 'Stop' : 'Read aloud'}
    </button>
  );
}
