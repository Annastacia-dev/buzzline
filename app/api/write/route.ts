import { saveWrites } from '@/lib/game';
import { respond } from '@/lib/route';

/** POST /api/write { pin, id, token, answers: string[] } → { ok }: a Who Said It player's answers, in the lobby. */
export async function POST(req: Request) {
  return respond(async () => {
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    return saveWrites(b.pin, b.id, b.token, b.answers);
  });
}
