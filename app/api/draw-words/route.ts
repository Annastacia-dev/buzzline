import { drawWords } from '@/lib/draw-ai';
import { ipOf, respond } from '@/lib/route';
import { track } from '@/lib/track';

export const maxDuration = 60;

/** POST /api/draw-words { topic, count, game? } → { words }: things to draw (Draw & Guess) or act out (game: 'act'), picked by Claude. */
export async function POST(req: Request) {
  return respond(async () => {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const out = await drawWords(body, ipOf(req));
    track('ai_quiz', req, { meta: { ...(body.game === 'act' ? { game: 'act' } : { draw: true, game: 'draw' }), words: out.words.length } });
    return out;
  });
}
