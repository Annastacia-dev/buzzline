import { soloAnswer, soloInfo, soloNext, soloView, startSolo } from '@/lib/solo';
import { GameError } from '@/lib/game';
import { ipOf, respond } from '@/lib/route';

// Five questions on a typed topic are written by AI, which can take a while.
export const maxDuration = 120;

/**
 * POST /api/solo { action, ... }
 *   start  { pack | topic | friend, rival?, seen?, mine? } → { run, token, set, view }
 *   view   { run, token }                                  → the game's current screen
 *   answer { run, token, choice | text | order }
 *   next   { run, token }
 */
export async function POST(req: Request) {
  return respond(async () => {
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    switch (b.action) {
      case 'start': return startSolo(b, ipOf(req));
      case 'view': return soloView(b.run, b.token);
      case 'answer': return soloAnswer(b.run, b.token, { choice: b.choice, text: b.text, order: b.order });
      case 'next': return soloNext(b.run, b.token);
    }
    throw new GameError('Unknown action', 400);
  }, { 'Cache-Control': 'no-store' });
}

/** GET /api/solo?id= → the score to beat on a link sent to a friend. */
export async function GET(req: Request) {
  return respond(() => soloInfo(new URL(req.url).searchParams.get('id')), { 'Cache-Control': 'no-store' });
}
