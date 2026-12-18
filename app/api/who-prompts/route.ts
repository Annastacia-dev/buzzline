import { whoPrompts } from '@/lib/who-ai';
import { ipOf, respond } from '@/lib/route';
import { track } from '@/lib/track';

export const maxDuration = 60;

/** POST /api/who-prompts { topic } → { questions, topic }: questions for Who Said It, written by Claude. */
export async function POST(req: Request) {
  return respond(async () => {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const out = await whoPrompts(body, ipOf(req));
    track('ai_quiz', req, { meta: { game: 'who', questions: out.questions.length } });
    return out;
  });
}
