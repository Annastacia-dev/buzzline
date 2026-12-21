import { soloAnswer, soloDraw, soloGuess, soloInfo, soloNext, soloView, startSolo } from '@/lib/solo';
import { reportDrawing } from '@/lib/solo-draw';
import { GameError } from '@/lib/game';
import { ipOf, respond } from '@/lib/route';

// Five questions on a typed topic are written by AI, which can take a while.
export const maxDuration = 120;

// One person can't empty the pile by reporting everything. Per instance, like the other limits.
// Nor run up the bill for AI checks by sending drawing after drawing.
function hourly(max: number, message: string) {
  const hits = new Map<string, { n: number; since: number }>();
  return (ip: string) => {
    const now = Date.now(), h = hits.get(ip);
    if (!h || now - h.since > 3600e3) hits.set(ip, { n: 1, since: now });
    else if (++h.n > max) throw new GameError(message, 429);
  };
}
const limitReports = hourly(15, 'Thanks, that’s a lot of reports. Try again later');
const limitDrawings = hourly(60, 'That’s a lot of drawings. Try again in a while');

/**
 * POST /api/solo { action, ... }
 *   start  { pack | topic | friend | game: 'draw', rival?, seen?, mine?, drawings? } → { run, token, set, view }
 *   view   { run, token }                                  → the game's current screen
 *   answer { run, token, choice | text | order }
 *   next   { run, token }
 *   guess  { run, token, text | pass: true }               → { view } once it's over, else { close }
 *   draw   { run, token, word, strokes }                   → adds a drawing to the pile: { id, left }
 *   report { id }                                          → takes a drawing out of play until an admin looks
 */
export async function POST(req: Request) {
  return respond(async () => {
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    switch (b.action) {
      case 'start': return startSolo(b, ipOf(req));
      case 'view': return soloView(b.run, b.token);
      case 'answer': return soloAnswer(b.run, b.token, { choice: b.choice, text: b.text, order: b.order });
      case 'guess': return soloGuess(b.run, b.token, b.text, b.pass === true);
      case 'draw': limitDrawings(ipOf(req)); return soloDraw(b.run, b.token, b.word, b.strokes);
      case 'report': limitReports(ipOf(req)); return reportDrawing(b.id);
      case 'next': return soloNext(b.run, b.token);
    }
    throw new GameError('Unknown action', 400);
  }, { 'Cache-Control': 'no-store' });
}

/** GET /api/solo?id= → the score to beat on a link sent to a friend. */
export async function GET(req: Request) {
  return respond(() => soloInfo(new URL(req.url).searchParams.get('id')), { 'Cache-Control': 'no-store' });
}
