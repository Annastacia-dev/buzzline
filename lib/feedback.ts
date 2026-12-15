// Feedback, feature requests and bug reports (table buzz_feedback). Server-only.
import { db } from './supabase-server';
import { GameError } from './game';

export const FEEDBACK_KINDS = ['feedback', 'idea', 'bug'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];
export type FeedbackStatus = 'new' | 'done';
export type FeedbackItem = {
  id: number; at: string; kind: FeedbackKind; message: string; email: string | null; page: string | null; device: string | null; status: FeedbackStatus;
};

// A small per-instance limit so one visitor can't flood the inbox. Resets every hour.
const hits = new Map<string, { n: number; since: number }>();
function rateLimit(key: string) {
  const now = Date.now(), h = hits.get(key);
  if (!h || now - h.since > 3600e3) { hits.set(key, { n: 1, since: now }); return; }
  if (++h.n > 10) throw new GameError('Thanks! That’s a lot of messages for one hour — try again a bit later', 429);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A short "Chrome on Android" style description of a user agent, for bug reports. */
export function deviceOf(ua: string) {
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
    : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Another browser';
  const os = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'another system';
  return `${browser} on ${os}`;
}

export async function sendFeedback(body: Record<string, unknown>, ip: string, ua: string) {
  if (body.website) return; // the hidden field only bots fill in: pretend it worked
  const kind = FEEDBACK_KINDS.includes(body.kind as FeedbackKind) ? (body.kind as FeedbackKind) : 'feedback';
  const message = String(body.message ?? '').trim();
  if (message.length < 3) throw new GameError('Write a few words first', 400);
  if (message.length > 4000) throw new GameError('That’s a bit long: keep it under 4,000 characters', 400);
  const email = String(body.email ?? '').trim() || null;
  if (email && (email.length > 200 || !EMAIL.test(email))) throw new GameError('That email address doesn’t look right', 400);
  const rawPage = String(body.page ?? '').split(/[?#]/)[0];
  const page = rawPage.startsWith('/') && !rawPage.startsWith('//') ? rawPage.slice(0, 200) : null;
  rateLimit(ip);
  const { error } = await db().from('buzz_feedback').insert({ kind, message, email, page, device: kind === 'bug' ? deviceOf(ua) : null });
  if (error) throw new Error(error.message);
}

export async function listFeedback() {
  const { data, error } = await db().from('buzz_feedback').select('*').order('at', { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  return data as FeedbackItem[];
}

export async function updateFeedback(id: unknown, status: unknown) {
  if (!Number.isInteger(id) || (status !== 'new' && status !== 'done')) throw new GameError('Bad request', 400);
  const { error } = await db().from('buzz_feedback').update({ status }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteFeedback(id: unknown) {
  if (!Number.isInteger(id)) throw new GameError('Bad request', 400);
  const { error } = await db().from('buzz_feedback').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
