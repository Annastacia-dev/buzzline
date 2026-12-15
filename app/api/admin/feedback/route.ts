import { requireAdmin } from '@/lib/admin';
import { deleteFeedback, listFeedback, updateFeedback } from '@/lib/feedback';
import { respond } from '@/lib/route';

// The admin's feedback inbox.
//   GET                          → the latest 500 messages, newest first
//   PATCH  { id, status }        → mark one 'new' or 'done'
//   DELETE { id }                → delete one
export async function GET() {
  return respond(async () => { await requireAdmin(); return { items: await listFeedback() }; });
}

export async function PATCH(req: Request) {
  return respond(async () => {
    await requireAdmin();
    const b = (await req.json().catch(() => ({}))) as { id?: unknown; status?: unknown };
    await updateFeedback(b.id, b.status);
    return { ok: true };
  });
}

export async function DELETE(req: Request) {
  return respond(async () => {
    await requireAdmin();
    const b = (await req.json().catch(() => ({}))) as { id?: unknown };
    await deleteFeedback(b.id);
    return { ok: true };
  });
}
