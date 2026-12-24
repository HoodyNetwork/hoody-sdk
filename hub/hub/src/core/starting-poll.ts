// How often a computer that is on its way is asked about: one rule for Home (a first computer that is being prepared) and
// for the shell (a listed computer that is starting, shell/startingWatch.ts). Often at first, then slowly, then no more.

/** Every `ms` for the first `max` checks (3 minutes), then every `slowMs`, until `untilMs` after the wait was first seen.
 *  Tests shorten it. */
export const startingPoll = { ms: 5000, max: 36, slowMs: 60_000, untilMs: 3_600_000 };

/** The wait before the next check, after `asked` checks. */
export function startingWaitMs(asked: number): number {
  return asked < startingPoll.max ? startingPoll.ms : startingPoll.slowMs;
}

/** The wait a refusal asks for (Retry-After) in ms, 0 when it names none: an agent's comes in ms, the platform's in seconds. */
export function askedToWaitMs(error: unknown): number {
  const e = error as { retryAfterMs?: unknown; retryAfter?: unknown } | null | undefined;
  const ms = typeof e?.retryAfterMs === 'number' ? e.retryAfterMs : typeof e?.retryAfter === 'number' ? e.retryAfter * 1000 : 0;
  return Number.isFinite(ms) && ms > 0 ? ms : 0;
}

/** When the next check is due (ms since the epoch): `asked` checks so far, the last answer at `answeredAt`, whoever asked for
 *  it, and the last failure at `failedAt`. After a failure the slow pace counts, and never sooner than the server asked. */
export function startingDueAt(o: { asked: number; answeredAt: number; failedAt: number; error: unknown }): number {
  if (!o.error) return Math.max(o.answeredAt, o.failedAt) + startingWaitMs(o.asked);
  return o.failedAt + Math.max(startingPoll.slowMs, askedToWaitMs(o.error));
}
