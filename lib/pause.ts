// Pausing a round. A game keeps one time, `q_start`: when answers open. While it is paused, that time is parked in the
// year 3000, as far from PARKED as it was from the moment the host paused. So the time left is kept to the millisecond,
// and nothing else needs to know: the database functions see a question that hasn't opened and turn answers away, and
// no timer runs out. Server only.
const PARKED = Date.parse('3000-01-01T00:00:00Z');
const YEAR = 365 * 86_400_000;

type Start = string | null | undefined;

export const isPaused = (qStart: Start) => !!qStart && Date.parse(qStart) > PARKED - YEAR;
/** The time on a round's clock: now, or the moment it was paused (to compare with `q_start` and what is worked out from it). */
export const clock = (qStart: Start) => (isPaused(qStart) ? PARKED : Date.now());
/** `q_start` for a round that pauses now. */
export const parked = (qStart: string) => new Date(PARKED + Date.parse(qStart) - Date.now()).toISOString();
/** `q_start` for a paused round that carries on now, with the time it had left. */
export const resumed = (qStart: string) => new Date(Date.now() + Date.parse(qStart) - PARKED).toISOString();
