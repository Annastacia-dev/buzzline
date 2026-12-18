import { drawWords } from '@/lib/draw-ai';
import { ipOf, respond } from '@/lib/route';
import { track } from '@/lib/track';

export const maxDuration = 60;

/** POST /api/draw-words { topic, count } → { words }: things to draw for Draw & Guess, picked by Claude. */
export async function POST(req: Request) {
  return respond(async () => {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const out = await drawWords(body, ipOf(req));
    track('ai_quiz', req, { meta: { draw: true, game: 'draw', words: out.words.length } });
    return out;
  });
}
