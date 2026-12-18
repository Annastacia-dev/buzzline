import { guess } from '@/lib/draw';
import { respond } from '@/lib/route';

/** POST /api/guess { pin, id, token, text } → { correct, close? }: a Draw & Guess guess (lib/draw.ts). */
export async function POST(req: Request) {
  return respond(async () => {
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    return guess(b.pin, b.id, b.token, b.text);
  });
}
