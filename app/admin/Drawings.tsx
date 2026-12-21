'use client';
// Drawings players added to solo Draw & Guess. Reported ones come first: they're out of play until kept or deleted here.
import { useState } from 'react';
import { Replay, type Stroke } from '@/lib/sketch';
import { DrawingsSkeleton } from './Skeletons';

export type Drawing = { id: string; word: string; strokes: Stroke[]; name: string; avatar: number; status: 'live' | 'reported' | 'kept'; reports: number; created_at: string };
const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function Drawings({ items, error, onChange, onRetry }: {
  items: Drawing[] | null; error: string; onChange: (items: Drawing[]) => void; onRetry: () => void;
}) {
  const [only, setOnly] = useState<'all' | 'reported'>('all');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  if (error) return <p className="error" role="alert">{error} <button type="button" className="adm-link" onClick={onRetry}>Try again</button></p>;
  if (!items) return <DrawingsSkeleton />;
  const reported = items.filter(i => i.status === 'reported');
  const shown = only === 'reported' ? reported : [...reported, ...items.filter(i => i.status !== 'reported')];

  const act = async (d: Drawing, method: 'PATCH' | 'DELETE') => {
    if (method === 'DELETE' && !confirm(`Delete this drawing of “${d.word}”? This can’t be undone.`)) return;
    setBusy(d.id); setErr('');
    try {
      const r = await fetch('/api/admin/drawings', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: d.id }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Something went wrong');
      onChange(method === 'DELETE' ? items.filter(i => i.id !== d.id) : items.map(i => (i.id === d.id ? { ...i, status: 'kept' } : i)));
    } catch (e) { setErr((e as Error).message); } finally { setBusy(''); }
  };

  return (
    <div className="adm-fb">
      <div className="adm-fb-filters">
        <div className="adm-seg" role="group" aria-label="Show">
          {(['all', 'reported'] as const).map(o => (
            <button key={o} type="button" className={only === o ? 'on' : ''} aria-pressed={only === o} onClick={() => setOnly(o)}>
              {o === 'all' ? 'All' : 'Reported'} <small>{o === 'all' ? items.length : reported.length}</small>
            </button>
          ))}
        </div>
      </div>
      {err && <p className="error" role="alert">{err}</p>}
      {shown.length === 0 ? (
        <p className="adm-empty">{only === 'reported' ? 'Nothing reported. Reported drawings wait here until you keep or delete them.' : 'No drawings yet. Ones people make after a solo Draw & Guess game show up here.'}</p>
      ) : (
        <ul className="adm-drawings">
          {shown.map(d => (
            <li key={d.id} className={`adm-card ${d.status}`}>
              <Replay strokes={d.strokes} label={`A drawing of ${d.word}`} />
              <div className="adm-drawing-word"><b>{d.word}</b>{d.status === 'reported' && <span className="adm-fb-kind bug">Reported</span>}</div>
              <small>{d.name} · {when(d.created_at)}{d.reports > 0 && ` · ${d.reports} ${d.reports === 1 ? 'report' : 'reports'}`}{d.status === 'kept' && ' · kept'}</small>
              <span className="adm-fb-btns">
                {d.status === 'reported' && <button type="button" className="btn small" disabled={busy === d.id} onClick={() => act(d, 'PATCH')}>Keep it</button>}
                <button type="button" className="adm-link danger" disabled={busy === d.id} onClick={() => act(d, 'DELETE')}>Delete</button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
