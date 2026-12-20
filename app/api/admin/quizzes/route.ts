import { requireAdmin } from '@/lib/admin';
import { respond } from '@/lib/route';
import { db } from '@/lib/supabase-server';
import { GameError } from '@/lib/game';

const LIST_MAX = 500;
const HOUR = 3_600_000;

type Event = { at: string; meta: Record<string, unknown> };
const text = (v: unknown) => (typeof v === 'string' && v ? v : null);

/**
 * GET /api/admin/quizzes?from=ISO&to=ISO → the quizzes added to a studio in that time, newest first. A quiz lives in its
 * maker's browser, so this has what was counted when it was made (title and size), plus the games it was hosted in since.
 * Those games' records hold the questions. Quizzes made before titles were counted have only a time and a source.
 */
export async function GET(req: Request) {
  return respond(async () => {
    await requireAdmin();
    const q = new URL(req.url).searchParams;
    const from = Date.parse(q.get('from') ?? ''), to = Date.parse(q.get('to') ?? '');
    if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to) throw new GameError('Bad dates', 400);
    const start = new Date(from).toISOString();

    const events = (kind: string, end?: number) => {
      const e = db().from('buzz_events').select('at, meta').eq('kind', kind).gte('at', start);
      return (end ? e.lt('at', new Date(end).toISOString()) : e).order('at', { ascending: false }).limit(5000);
    };
    // A quiz can be hosted long after the period it was made in, so games are looked up until now.
    const [made, hosted, logs] = await Promise.all([
      events('quiz_created', to), events('game_hosted'),
      db().from('buzz_game_log').select('id, pin, title, started_at').gte('started_at', start).order('started_at', { ascending: false }).limit(5000),
    ]);
    for (const r of [made, hosted, logs]) if (r.error) throw new Error(r.error.message);
    const records = (logs.data ?? []) as { id: number; pin: string; title: string; started_at: string }[];

    const games = new Map<string, { id: number; title: string }[]>();
    for (const h of (hosted.data ?? []) as Event[]) {
      const quiz = text(h.meta.quiz);
      if (!quiz) continue;
      // The game played from this lobby: same PIN, started within hours of it being set up.
      const at = Date.parse(h.at);
      const rec = records.find(r => r.pin === String(h.meta.pin) && Date.parse(r.started_at) >= at - 60_000 && Date.parse(r.started_at) - at < 12 * HOUR);
      if (rec) games.set(quiz, [...(games.get(quiz) ?? []), { id: rec.id, title: rec.title }]);
    }

    const quizzes = ((made.data ?? []) as Event[]).map(e => {
      const played = games.get(text(e.meta.quiz) ?? '') ?? [];
      return {
        at: e.at, source: text(e.meta.source) ?? 'blank',
        // A quiz started blank gets its name later: the game it was hosted in has it.
        title: played[0]?.title || text(e.meta.title),
        questions: typeof e.meta.questions === 'number' ? e.meta.questions : null,
        plays: played.length, game: played[0]?.id ?? null,
      };
    });
    return { quizzes: quizzes.slice(0, LIST_MAX), total: quizzes.length };
  }, { 'Cache-Control': 'no-store' });
}
