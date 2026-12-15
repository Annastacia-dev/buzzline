import { sendFeedback } from '@/lib/feedback';
import { ipOf, respond } from '@/lib/route';

// POST /api/feedback { kind: 'feedback' | 'idea' | 'bug', message, email?, page? }: sends a message to the admin.
export async function POST(req: Request) {
  return respond(async () => {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    await sendFeedback(body, ipOf(req), req.headers.get('user-agent') ?? '');
    return { ok: true };
  });
}
