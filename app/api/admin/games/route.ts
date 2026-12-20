import { requireAdmin } from '@/lib/admin';
import { respond } from '@/lib/route';
import { db } from '@/lib/supabase-server';
import { GameError } from '@/lib/game';

const GAMES = ['quiz', 'draw', 'who', 'act', 'most'];
const LIST_MAX = 500;
const HOUR = 3_600_000;

type Event = { at: string; meta: Record<string, unknown> };
type LogRow = {
  id: number; pin: string; game: string; title: string; teams: number; players: number; started_at: string; ended_at: string | null; finished: boolean;
  report: { summary?: { accuracy?: number; questions?: number; players?: number } } | null; questions: unknown[];
};

/**
 * GET /api/admin/games?from=ISO&to=ISO&game=draw → the games played in that time, newest first. Every started game is
 * listed (from the usage events); those with a saved record (lib/game.ts, game log) also have an id, title and results.
 * GET /api/admin/games?id=12 → one game's full record: its questions and results report.
 */
export async function GET(req: Request) {
  return respond(async () => {
    await requireAdmin();
    const q = new URL(req.url).searchParams;

    if (q.has('id')) {
      const id = Number(q.get('id'));
      if (!Number.isSafeInteger(id) || id < 1) throw new GameError('Bad game id', 400);
      const { data, error } = await db().from('buzz_game_log').select('*').eq('id', id).maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new GameError('That game’s record has gone: records are kept for 90 days', 404);
      return { game: data };
    }

    const from = Date.parse(q.get('from') ?? ''), to = Date.parse(q.get('to') ?? '');
    if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to) throw new GameError('Bad dates', 400);
    const game = GAMES.includes(q.get('game') ?? '') ? q.get('game')! : null;
    const range = [new Date(from).toISOString(), new Date(to).toISOString()];

    // Started games come from the usage events; finishes may land up to a few hours after the period.
    const events = (kind: string, end = range[1]) =>
      db().from('buzz_events').select('at, meta').eq('kind', kind).gte('at', range[0]).lt('at', end).order('at', { ascending: false }).limit(5000);
    const [started, finished, logs] = await Promise.all([
      events('game_started'),
      events('game_finished', new Date(to + 12 * HOUR).toISOString()),
      db().from('buzz_game_log').select('id, pin, game, title, teams, players, started_at, ended_at, finished, report->summary')
        .gte('started_at', new Date(from - HOUR).toISOString()).lt('started_at', new Date(to + HOUR).toISOString()).limit(5000),
    ]);
    for (const r of [started, finished, logs]) if (r.error) throw new Error(r.error.message);
    const records = (logs.data ?? []) as unknown as (Omit<LogRow, 'report'> & { summary: NonNullable<LogRow['report']>['summary'] | null })[];

    const games = ((started.data ?? []) as Event[]).map(e => {
      const pin = String(e.meta.pin ?? ''), at = Date.parse(e.at);
      // The record and the finish for this game: same PIN, close in time (PINs are reused, but not within hours).
      const rec = records.find(r => r.pin === pin && Math.abs(Date.parse(r.started_at) - at) < 10 * 60_000);
      const fin = ((finished.data ?? []) as Event[]).find(f => String(f.meta.pin) === pin && Date.parse(f.at) >= at && Date.parse(f.at) - at < 12 * HOUR);
      return {
        id: rec?.id ?? null, pin, at: e.at,
        game: rec?.game ?? String(e.meta.game ?? 'quiz'),
        title: rec?.title || null,
        players: Number(e.meta.players ?? rec?.players ?? 0),
        questions: Number(e.meta.questions ?? 0),
        teams: Number(e.meta.teams ?? 0),
        finished: Boolean(fin) || Boolean(rec?.finished),
        endedAt: rec?.ended_at ?? fin?.at ?? null,
        accuracy: rec?.summary?.accuracy ?? null,
      };
    }).filter(g => !game || g.game === game);

    return { games: games.slice(0, LIST_MAX), total: games.length };
  }, { 'Cache-Control': 'no-store' });
}
