import { requireAdmin } from '@/lib/admin';
import { respond } from '@/lib/route';
import { deleteDrawing, keepDrawing, listDrawings } from '@/lib/solo-draw';

// The drawings players added to solo Draw & Guess.
//   GET             → the latest 200, and every reported one
//   PATCH  { id }   → keep it: back in play, and later reports no longer hide it
//   DELETE { id }   → delete it
const idIn = async (req: Request) => ((await req.json().catch(() => ({}))) as { id?: unknown }).id;

export async function GET() {
  return respond(async () => { await requireAdmin(); return { items: await listDrawings() }; }, { 'Cache-Control': 'no-store' });
}
export async function PATCH(req: Request) {
  return respond(async () => { await requireAdmin(); await keepDrawing(await idIn(req)); return { ok: true }; });
}
export async function DELETE(req: Request) {
  return respond(async () => { await requireAdmin(); await deleteDrawing(await idIn(req)); return { ok: true }; });
}
