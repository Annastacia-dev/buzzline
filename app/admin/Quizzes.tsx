'use client';
// Admin: the quizzes added to a studio in a period. One that has been hosted opens its latest game, questions and all.
import { useCallback, useEffect, useState } from 'react';
import type { Range } from './RangePicker';
import { SOURCE_NAMES } from './Admin';
import { GameRecord, dayStart, get, when } from './Games';
import { GamesSkeleton } from './Skeletons';

type ListQuiz = { at: string; source: string; title: string | null; questions: number | null; plays: number; game: number | null };

export default function Quizzes({ range, onExpired }: { range: Range; onExpired: () => void }) {
  const [list, setList] = useState<{ quizzes: ListQuiz[]; total: number } | null>(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<number | null>(null);

  const load = useCallback(async () => {
    setErr(''); setList(null);
    try {
      const to = Math.min(dayStart(range.to, 1).getTime(), Date.now() + 60_000);
      setList(await get(`/api/admin/quizzes?from=${dayStart(range.from).toISOString()}&to=${new Date(to).toISOString()}`));
    } catch (e) {
      if ((e as { status?: number }).status === 401) onExpired();
      else setErr((e as Error).message);
    }
  }, [range, onExpired]);
  useEffect(() => { void load(); }, [load]);

  if (open != null) return <GameRecord id={open} back="All quizzes" onBack={() => setOpen(null)} onExpired={onExpired} />;

  return (
    <div className="adm-body">
      {err && <p className="error" role="alert">{err} <button type="button" className="adm-link" onClick={load}>Try again</button></p>}
      {!list && !err && <GamesSkeleton what="the quizzes" />}
      {list && (
        <section className="adm-card">
          <header className="adm-card-head">
            <div>
              <h2>{list.total === 1 ? '1 quiz' : `${list.total.toLocaleString('en-US')} quizzes`}</h2>
              <p>Newest first. Pick a quiz that has been played to see its questions and results.</p>
            </div>
          </header>
          {list.quizzes.length === 0 ? <p className="adm-empty">No quizzes were created in this period.</p> : (
            <div className="adm-table-wrap">
              <table className="adm-table adm-games">
                <thead><tr><th>Created</th><th>How</th><th>Title</th><th>Questions</th><th>Games</th></tr></thead>
                <tbody>
                  {list.quizzes.map((q, i) => (
                    <tr key={`${q.at}-${i}`} className={q.game ? 'adm-row-link' : ''} onClick={q.game ? () => setOpen(q.game) : undefined}>
                      <td>{when(q.at)}</td>
                      <td>{SOURCE_NAMES[q.source] ?? q.source}</td>
                      <td>
                        {q.game
                          ? <button type="button" className="adm-link" onClick={e => { e.stopPropagation(); setOpen(q.game); }}>{q.title || 'Untitled'}</button>
                          : q.title ?? <span className="adm-muted" title="Made before titles were saved">No title saved</span>}
                      </td>
                      <td>{q.questions ?? '–'}</td>
                      <td>{q.plays || <span className="adm-muted">{q.title ? 'Not played' : '–'}</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {list.total > list.quizzes.length && <p className="adm-empty">Showing the newest {list.quizzes.length}. Pick a shorter period to see the rest.</p>}
        </section>
      )}
      <p className="adm-foot">
        Quizzes are kept in the browser of the person who made them, so this shows the title and number of questions each one had when it was
        created. Its questions appear once it has been played, for the 90 days game records are kept. Titles are saved from when this list was added.
      </p>
    </div>
  );
}
