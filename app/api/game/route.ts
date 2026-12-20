import { createGame, gameOf, gameTitle, GameError } from '@/lib/game';
import { post } from '@/lib/http';
import { quizId, track } from '@/lib/track';
import type { Quiz } from '@/lib/types';

export const POST = post(async (b, req) => {
  const r = await createGame(b.quiz as Quiz, b.teams);
  const q = b.quiz as Quiz | undefined;
  // Draw & Guess also says where its words came from (pack, ai or own), for the admin stats.
  const words = ['pack', 'ai', 'own'].includes(String(b.words)) ? String(b.words) : undefined;
  track('game_hosted', req, { meta: { pin: r.pin, questions: q?.questions?.length ?? 0, teams: Number(b.teams) || 0, game: gameOf(q), ...(quizId(q?.id) ? { quiz: quizId(q?.id) } : {}), ...(words ? { words } : {}) } });
  return r;
});

/** GET /api/game?pin= → { title, theme, started } so the join page can show the quiz's name in its theme. */
export async function GET(req: Request) {
  try {
    return Response.json(await gameTitle(new URL(req.url).searchParams.get('pin')), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    const status = e instanceof GameError ? e.status : 500;
    if (status === 500) console.error(e);
    return Response.json({ error: e instanceof Error ? e.message : 'Server error' }, { status });
  }
}
