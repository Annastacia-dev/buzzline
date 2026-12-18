import { join } from '@/lib/game';
import { post } from '@/lib/http';
import { track } from '@/lib/track';

export const POST = post(async (b, req) => {
  const r = await join(b.pin, b.name, b.before);
  track('player_joined', req, { meta: { pin: r.pin, game: r.game } });
  return r;
});
