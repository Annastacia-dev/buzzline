import { gameStamp } from '@/lib/game';

// A few bytes that change whenever a game moves on. Phones without a live Realtime connection (a big game can have
// more phones than the plan's connection limit) check this instead of the full view, and the CDN answers most of
// those checks: one database read per game per second, however many phones ask.
export async function GET(req: Request) {
  try {
    const stamp = await gameStamp(new URL(req.url).searchParams.get('pin'));
    return Response.json(stamp, {
      headers: { 'Cache-Control': 'public, max-age=0, s-maxage=1', 'CDN-Cache-Control': 'max-age=1', 'Vercel-CDN-Cache-Control': 'max-age=1' },
    });
  } catch (e) {
    console.error(e);
    return Response.json({ error: 'Server error' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
