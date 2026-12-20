'use client';
// One question answered at your own pace: a 3-2-1, then the answers against the clock. Used by challenge links (app/c)
// and Play solo (app/solo).
import { useEffect, useRef } from 'react';
import { useNow } from '@/lib/client';
import { Scallop } from '@/lib/deco';
import { Sound } from '@/lib/sound';
import { AnswerPad } from '@/lib/answer-pad';
import { ReadAloud } from '@/lib/read-aloud';
import type { Submission } from '@/lib/kinds';
import type { ShownQuestion } from '@/lib/self-paced';

export default function QuestionView({ v, answered, err, onSubmit, onTimeUp }: {
  v: { qIndex: number; question?: ShownQuestion; startsIn?: number; remaining?: number; at: number }; answered: string | null; err: string;
  onSubmit: (s: Submission & { label: string }) => void; onTimeUp: () => void;
}) {
  const now = useNow(true);
  const q = v.question!;
  // The ticking clock can lag a fresh view by up to a tick: never let time run backwards.
  const elapsed = Math.max(0, now - v.at);
  const startsIn = (v.startsIn ?? 0) - elapsed;
  const left = (v.remaining ?? 0) - elapsed;
  const total = q.time * 1000;
  // When the clock runs out, ask the server: it marks the question missed and sends the result.
  const asked = useRef(false);
  useEffect(() => {
    if (left <= -400 && !asked.current) { asked.current = true; onTimeUp(); }
  }, [left, onTimeUp]);
  const ready = Math.ceil(startsIn / 1000);
  useEffect(() => { if (ready > 0 && ready <= 3) Sound.count(); }, [ready]);

  if (startsIn > 0) {
    return (
      <div className="msg">
        <span className="pill">Question {v.qIndex + 1}{q.double && <> · <b>2× points</b></>}</span>
        <div className="qtext" style={{ fontSize: 26 }}>{q.q}</div>
        <Scallop color="var(--paper)" size={140} key={ready} className="pop"><span className="bignum">{ready}</span></Scallop>
      </div>
    );
  }
  if (answered) {
    return (
      <div className="msg">
        <div className="locked-text pop">{answered}</div>
        <h1>Checking<em>…</em></h1>
      </div>
    );
  }
  return (
    <>
      <div className="bar"><div style={{ width: `${Math.max(0, left / total) * 100}%` }} /></div>
      <div className="q-tools"><ReadAloud q={q} /></div>
      <div className="qtext">{q.q}</div>
      {q.image && <img className="challenge-img" src={q.image} alt="" decoding="async" fetchPriority="high" />}
      {q.kind === 'poll' && <div style={{ textAlign: 'center' }}><span className="pill">📊 Poll · no wrong answers</span></div>}
      {err && <div className="error" style={{ textAlign: 'center' }}>{err}</div>}
      <AnswerPad key={v.qIndex} q={q} disabled={left <= 0} onSubmit={onSubmit} />
    </>
  );
}
