'use client';
// The admin's feedback inbox: messages sent from /feedback, newest first, filtered by type and status.
import { useState } from 'react';
import { FeedbackSkeleton } from './Skeletons';

export type Item = {
  id: number; at: string; kind: 'feedback' | 'idea' | 'bug'; message: string; email: string | null; page: string | null; device: string | null; status: 'new' | 'done';
};

const KIND_NAMES = { feedback: 'Feedback', idea: 'Feature request', bug: 'Bug' } as const;
const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function Feedback({ items, error, onChange, onRetry }: {
  items: Item[] | null; error: string; onChange: (items: Item[]) => void; onRetry: () => void;
}) {
  const [kind, setKind] = useState<'all' | Item['kind']>('all');
  const [status, setStatus] = useState<'new' | 'done' | 'all'>('new');
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState('');

  if (error) return <p className="error" role="alert">{error} <button type="button" className="adm-link" onClick={onRetry}>Try again</button></p>;
  if (!items) return <FeedbackSkeleton />;

  const count = (k: typeof kind, s: typeof status) => items.filter(i => (k === 'all' || i.kind === k) && (s === 'all' || i.status === s)).length;
  const shown = items.filter(i => (kind === 'all' || i.kind === kind) && (status === 'all' || i.status === status));

  const act = async (item: Item, method: 'PATCH' | 'DELETE', status?: Item['status']) => {
    if (method === 'DELETE' && !confirm('Delete this message? This can’t be undone.')) return;
    setBusy(item.id); setErr('');
    try {
      const r = await fetch('/api/admin/feedback', {
        method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: item.id, status }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Something went wrong');
      onChange(method === 'DELETE' ? items.filter(i => i.id !== item.id) : items.map(i => (i.id === item.id ? { ...i, status: status! } : i)));
    } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };

  return (
    <div className="adm-fb">
      <div className="adm-fb-filters">
        <div className="adm-seg" role="group" aria-label="Type">
          {(['all', 'feedback', 'idea', 'bug'] as const).map(k => (
            <button key={k} type="button" className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === 'all' ? 'Everything' : KIND_NAMES[k]} <small>{count(k, status)}</small>
            </button>
          ))}
        </div>
        <div className="adm-seg" role="group" aria-label="Status">
          {(['new', 'done', 'all'] as const).map(s => (
            <button key={s} type="button" className={status === s ? 'on' : ''} aria-pressed={status === s} onClick={() => setStatus(s)}>
              {s === 'new' ? 'To read' : s === 'done' ? 'Done' : 'All'} <small>{count(kind, s)}</small>
            </button>
          ))}
        </div>
      </div>
      {err && <p className="error" role="alert">{err}</p>}
      {shown.length === 0 ? (
        <p className="adm-empty">{items.length === 0 ? 'No feedback yet. Messages sent from /feedback land here.' : 'Nothing here with these filters.'}</p>
      ) : (
        <ul className="adm-fb-list">
          {shown.map(i => (
            <li key={i.id} className={`adm-card adm-fb-item ${i.status}`}>
              <div className="adm-fb-meta">
                <span className={`adm-fb-kind ${i.kind}`}>{KIND_NAMES[i.kind]}</span>
                <time dateTime={i.at}>{when(i.at)}</time>
                {i.page && <code>{i.page}</code>}
                {i.device && <span>{i.device}</span>}
              </div>
              <p className="adm-fb-msg">{i.message}</p>
              <div className="adm-fb-actions">
                {i.email ? <a href={`mailto:${i.email}?subject=${encodeURIComponent('Your Buzzline feedback')}`}>Reply to {i.email}</a> : <span className="adm-fb-anon">No email left</span>}
                <span className="adm-fb-btns">
                  <button type="button" className="btn small" disabled={busy === i.id} onClick={() => act(i, 'PATCH', i.status === 'new' ? 'done' : 'new')}>
                    {i.status === 'new' ? 'Mark done' : 'Mark to read'}
                  </button>
                  <button type="button" className="adm-link danger" disabled={busy === i.id} onClick={() => act(i, 'DELETE')}>Delete</button>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
