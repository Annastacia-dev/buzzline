'use client';
// A phone in Most Likely To: the question and a button for everyone in the room (yourself included), then how the vote went.
import { Avatar } from '@/lib/avatars';
import { gapTo } from '@/lib/client';
import { Scallop } from '@/lib/deco';
import type { PlayerView } from '@/lib/types';

export function MostVote({ v, left, total, err, onPick }: {
  v: PlayerView; left: number; total: number; err: string; onPick: (choice: number, label: string) => void;
}) {
  const q = v.question!;
  return (
    <div className="who-phone">
      <div className="bar"><div style={{ width: `${Math.max(0, left / total) * 100}%` }} /></div>
      <div className="qtext">{q.q}</div>
      {err && <div className="error" style={{ textAlign: 'center' }}>{err}</div>}
      <div className="who-suspects">
        {q.answers.map((name, i) => (
          <button key={i} type="button" className="who-suspect" disabled={left <= 0} onClick={() => onPick(i, name)}>
            <Avatar i={v.most!.faces[i] ?? 0} size={34} /><span>{name}{name === v.name ? ' (you)' : ''}</span>
          </button>
        ))}
      </div>
      <p className="muted who-tip">Pick who you think the room will pick: voting with the crowd scores.</p>
    </div>
  );
}

export function MostResult({ v }: { v: PlayerView }) {
  const l = v.last!, crown = (l.crown ?? []).map(i => v.answers?.[i]).filter(Boolean);
  const votes = l.votes ?? 0;
  return (
    <div className="msg">
      <Scallop color="var(--paper)" size={130} className="pop"><span className="result">{l.crowned ? '👑' : l.agreed ? '✓' : crown.length ? '🤔' : '🤷'}</span></Scallop>
      <h1>{l.crowned ? <>It&apos;s <em>you!</em></> : l.agreed ? <>The room <em>agrees!</em></> : l.missed ? <>No vote <em>this time</em></> : crown.length ? <>Not what they <em>said</em></> : <>No <em>agreement!</em></>}</h1>
      {!l.crowned && crown.length > 0 && <p>The room picked <b>{crown.length > 3 ? `${crown.length} people` : crown.join(' and ')}</b></p>}
      {votes > 0 && <p>{votes} vote{votes === 1 ? '' : 's'} for you</p>}
      {l.points > 0 && <div className="bignum rise">+{l.points.toLocaleString()}</div>}
      <p>You&apos;re <b>#{v.rank}</b>{v.behind && <> · {gapTo(v.behind)}</>}</p>
    </div>
  );
}
