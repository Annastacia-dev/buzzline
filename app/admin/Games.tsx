'use client';
// Admin: the games played in a period, and each game's record (its questions and the results report).
import { useCallback, useEffect, useState } from 'react';
import { Report, downloadCsv } from '../host/Analytics';
import type { GameAnalytics, Question } from '@/lib/types';
import type { Range } from './RangePicker';
import { GAME_NAMES, type Game } from './Admin';
import { GameRecordSkeleton, GamesSkeleton } from './Skeletons';

type ListGame = {
  id: number | null; pin: string; at: string; game: string; title: string | null; players: number; questions: number; teams: number;
  finished: boolean; endedAt: string | null; accuracy: number | null;
};
type Record = {
  id: number; pin: string; game: string; title: string; teams: number; players: number; questions: Question[]; report: GameAnalytics | null;
  started_at: string; ended_at: string | null; updated_at: string; finished: boolean;
};

const FILTERS: { id: Game; name: string }[] = [{ id: 'all', name: 'All games' }, { id: 'quiz', name: 'Buzzquiz' }, { id: 'draw', name: 'Draw & Guess' }, { id: 'who', name: 'Who Said It' },
  { id: 'act', name: 'Act It Out' }, { id: 'most', name: 'Most Likely To' }];
export const when = (iso: string) => new Date(iso).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const minutes = (from: string, to: string | null) => {
  if (!to) return null;
  const m = Math.round((Date.parse(to) - Date.parse(from)) / 60_000);
  return m < 1 ? 'under a minute' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};
/** A day picked in the range, as the start of that day in this browser's time zone. */
export const dayStart = (date: string, plus = 0) => { const d = new Date(`${date}T00:00:00`); d.setDate(d.getDate() + plus); return d; };

export async function get<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: 'no-store' });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'Something went wrong'), { status: r.status });
  return d as T;
}

export default function Games({ range, game, onGame, onExpired }: { range: Range; game: Game; onGame: (g: Game) => void; onExpired: () => void }) {
  const [list, setList] = useState<{ games: ListGame[]; total: number } | null>(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<number | null>(null);

  const load = useCallback(async () => {
    setErr(''); setList(null);
    try {
      const to = Math.min(dayStart(range.to, 1).getTime(), Date.now() + 60_000);
      setList(await get(`/api/admin/games?from=${dayStart(range.from).toISOString()}&to=${new Date(to).toISOString()}&game=${game}`));
    } catch (e) {
      if ((e as { status?: number }).status === 401) onExpired();
      else setErr((e as Error).message);
    }
  }, [range, game, onExpired]);
  useEffect(() => { void load(); }, [load]);

  if (open != null) return <GameRecord id={open} onBack={() => setOpen(null)} onExpired={onExpired} />;

  return (
    <div className="adm-body">
      <div className="adm-seg adm-games-filter" role="group" aria-label="Game">
        {FILTERS.map(f => <button key={f.id} type="button" className={game === f.id ? 'on' : ''} aria-pressed={game === f.id} onClick={() => onGame(f.id)}>{f.name}</button>)}
      </div>
      {err && <p className="error" role="alert">{err} <button type="button" className="adm-link" onClick={load}>Try again</button></p>}
      {!list && !err && <GamesSkeleton />}
      {list && (
        <section className="adm-card">
          <header className="adm-card-head">
            <div>
              <h2>{list.total === 1 ? '1 game' : `${list.total.toLocaleString('en-US')} games`}</h2>
              <p>Newest first. Pick a game to see its questions, players and results.</p>
            </div>
          </header>
          {list.games.length === 0 ? <p className="adm-empty">No games were played in this period.</p> : (
            <div className="adm-table-wrap">
              <table className="adm-table adm-games">
                <thead><tr><th>Started</th><th>Game</th><th>Title</th><th>Players</th><th>Questions</th><th>Correct</th><th>Ended</th></tr></thead>
                <tbody>
                  {list.games.map(g => (
                    <tr key={`${g.pin}-${g.at}`} className={g.id ? 'adm-row-link' : ''} onClick={g.id ? () => setOpen(g.id) : undefined}>
                      <td>{when(g.at)}</td>
                      <td><span className={`adm-nav-dot ${g.game}`} aria-hidden /> {GAME_NAMES[g.game] ?? g.game}</td>
                      <td>
                        {g.id
                          ? <button type="button" className="adm-link" onClick={e => { e.stopPropagation(); setOpen(g.id); }}>{g.title || 'Untitled'}</button>
                          : <span className="adm-muted" title="Played before game details were saved">No details saved</span>}
                      </td>
                      <td>{g.players}</td>
                      <td>{g.questions || '–'}</td>
                      <td>{g.accuracy == null ? '–' : `${Math.round(g.accuracy * 100)}%`}</td>
                      <td>{g.finished ? 'Played to the end' : <span className="adm-muted">Stopped early</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {list.total > list.games.length && <p className="adm-empty">Showing the newest {list.games.length}. Pick a shorter period to see the rest.</p>}
        </section>
      )}
      <p className="adm-foot">
        Titles, questions, nicknames and results are saved for games started since this list was added, and kept for 90 days.
        Older games show only what was counted for the usage numbers.
      </p>
    </div>
  );
}

/** One game's record: what was played, who played, and how it went. */
export function GameRecord({ id, back: backTo = 'All games', onBack, onExpired }: { id: number; back?: string; onBack: () => void; onExpired: () => void }) {
  const [rec, setRec] = useState<Record | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    get<{ game: Record }>(`/api/admin/games?id=${id}`).then(d => setRec(d.game), e => {
      if ((e as { status?: number }).status === 401) onExpired();
      else setErr((e as Error).message);
    });
  }, [id, onExpired]);

  const back = <button type="button" className="adm-link adm-back" onClick={onBack}><span aria-hidden>←</span> {backTo}</button>;
  if (err) return <div className="adm-body">{back}<p className="error" role="alert">{err}</p></div>;
  if (!rec) return <div className="adm-body">{back}<GameRecordSkeleton /></div>;

  const length = minutes(rec.started_at, rec.ended_at);
  const facts = [
    GAME_NAMES[rec.game] ?? rec.game, when(rec.started_at), length && `lasted ${length}`, `PIN ${rec.pin}`,
    `${rec.players} player${rec.players === 1 ? '' : 's'} at the start`, rec.teams ? `${rec.teams} teams` : null,
  ].filter(Boolean);

  return (
    <div className="adm-body">
      {back}
      <section className="adm-card adm-record-head">
        <div>
          <span className={`adm-pill ${rec.finished ? 'ok' : ''}`}>{rec.finished ? 'Played to the end' : rec.ended_at ? 'Ended early' : 'Stopped early'}</span>
          <h2>{rec.title || 'Untitled'}</h2>
          <p>{facts.join(' · ')}</p>
        </div>
        {rec.report && <button type="button" className="adm-out" onClick={() => downloadCsv(rec.report!)}>Download CSV</button>}
      </section>

      {rec.report
        ? <div className="report adm-report"><div className="report-body"><Report a={rec.report} /></div></div>
        : <p className="adm-empty">No results were saved: the game stopped before its first question was scored.</p>}

      <section className="adm-card">
        <header className="adm-card-head"><div><h2>The questions</h2><p>As they were hosted{rec.report ? ', including any not reached' : ''}</p></div></header>
        <ol className="adm-qlist">
          {rec.questions.map((q, i) => <li key={i}><QuestionText q={q} /></li>)}
        </ol>
      </section>
    </div>
  );
}

function QuestionText({ q }: { q: Question }) {
  if (q.kind === 'draw') return <><b>Draw:</b> {q.answers[0]}</>;
  if (q.kind === 'who') return <><b>{q.q}</b> “{q.said}” <span className="adm-muted">— written by {q.answers[q.correct]}</span></>;
  if (q.kind === 'act') {
    const done = q.tally ?? [];
    return (
      <>
        <b>{q.actor ? `${q.actor} acted` : 'Not reached'}</b>
        {done.length > 0 && <span className="adm-answers">{done.map((t, j) => <span key={j} className={t.ok ? 'right' : ''}>{q.answers[j]}</span>)}</span>}
      </>
    );
  }
  if (q.kind === 'most') return <b>{q.q}</b>;
  const shown = q.kind === 'order' ? q.answers.join(' → ') : q.kind === 'type' ? `Answer: ${q.answers.join(' / ')}` : null;
  return (
    <>
      <b>{q.q}</b>
      {shown ? <span className="adm-muted"> {shown}</span> : (
        <span className="adm-answers">
          {q.answers.map((a, j) => <span key={j} className={q.kind !== 'poll' && j === q.correct ? 'right' : ''}>{a}</span>)}
        </span>
      )}
    </>
  );
}
