// Server-only Supabase access. Uses the secret key, so never import this from a client component.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { after } from 'next/server';

let client: SupabaseClient | undefined;

export function db(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Supabase is not configured: set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY');
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

/** What changed, so screens know whether to refetch. 'host' = only the host screen cares (e.g. answer counts, joins). */
export type Ping = { to: 'all' | 'host'; players?: number };

/**
 * Tells every screen in a game that its view changed. Sent over REST, so it works from serverless functions.
 * Runs after the response is sent (next/server `after`), so the person who clicked isn't kept waiting for it.
 */
export async function notify(pin: string, ping: Ping) {
  try { after(() => send(pin, ping)); }
  catch { await send(pin, ping); } // outside a request (scripts): just send it now
}

/** Phones only need the lobby head count now and then: every join while it's small, then every 10th. */
const countWorthSending = (n: number) => n <= 50 || n % 10 === 0;

/**
 * 'all' pings go to every screen; 'host' pings (answer counts, joins) go to a channel only the host screen listens
 * to, so 500 answers don't become 500 x 500 messages to phones. Each message counts once per listener against the
 * Realtime quota.
 */
async function send(pin: string, ping: Ping) {
  const base = `buzzline:game:${pin}`;
  const jobs: [string, Ping | { to: 'count'; players: number }][] = ping.to === 'all' ? [[base, ping]] : [[`${base}:host`, ping]];
  if (ping.to === 'host' && typeof ping.players === 'number' && countWorthSending(ping.players))
    jobs.push([base, { to: 'count', players: ping.players }]);
  await Promise.all(jobs.map(([name, body]) => broadcast(name, body)));
}

/** Sends one event on a game channel after the response, e.g. a Draw & Guess guess for the big screen's feed. */
export function sendEvent(name: string, event: string, body: object) {
  const go = () => broadcast(name, body, event);
  try { after(go); } catch { void go(); }
}

async function broadcast(name: string, body: object, event = 'update') {
  const channel = db().channel(name);
  try {
    const res = await channel.httpSend(event, body);
    if (!res.success) console.error('Realtime broadcast failed', res.status, res.error);
  } catch (e) {
    console.error('Realtime broadcast failed', e);
  } finally {
    await db().removeChannel(channel);
  }
}
