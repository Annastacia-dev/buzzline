import { actWord } from '@/lib/game';
import { respond } from '@/lib/route';

/** POST /api/act { pin, id, token, n, ok, by? } → { ok }: the actor in Act It Out marks word `n` guessed (by whom) or skipped. */
export async function POST(req: Request) {
  return respond(async () => {
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    return actWord(b.pin, b.id, b.token, b.n, b.ok, b.by);
  });
}
