// The live past moment of When (`live="past"`), shared by the web and terminal parts: what it reads at a given time
// and how often that may change. Pure: no React, no clock of its own (the caller passes `now`).
import { formatRelative } from '../format';

/** How far ahead of this device's clock a past moment may be and still read as now: clock skew between the device and
 *  the server that stamped it. Five minutes. */
export const PAST_SKEW_MS = 5 * 60_000;

/**
 * How old a past moment is at `now`, in ms. A moment up to PAST_SKEW_MS ahead is 0 (it just happened, on a clock
 * a little ahead of this one). One further ahead, or a value that is not a moment, is null: no relative words (When
 * shows the date instead), never "in 3 minutes".
 */
export function pastAge(at: Date | string | number, now: number): number | null {
  const ms = at instanceof Date ? at.getTime() : new Date(at).getTime();
  if (!Number.isFinite(ms) || !Number.isFinite(now)) return null;
  const age = now - ms;
  if (age >= 0) return age;
  return -age <= PAST_SKEW_MS ? 0 : null;
}

/** The relative words of a past moment at `now` ("now", "3 minutes ago", "2 months ago"): the kit's formatRelative of
 *  its age, so the words are the Hub's one standard. Null when pastAge is null. */
export function pastWords(at: Date | string | number, now: number): string | null {
  const age = pastAge(at, now);
  return age === null ? null : formatRelative(now - age, now);
}

// Number literals: the build marks kit modules side-effect free, so loading this one may only define things, and
// kit/kitpure.conformance.test.ts allows arithmetic at load only over number literals (and consts set to one).
const SECOND = 1_000;
const MINUTE = 60_000;
const HOUR = 3_600_000;

/**
 * How often the words of a past moment this old may change, in ms: every second while they count seconds (under a
 * minute, formatRelative's seconds), every minute while they count minutes, hours or days (under 30 days: a page must
 * not say "23 hours ago" for an hour beside a list that says "1d"), then every hour. A moment that does not show yet
 * (too far ahead) is looked at again each minute.
 */
export function pastCadence(age: number | null): number {
  if (age === null) return MINUTE;
  if (age < MINUTE) return SECOND;
  if (age < 720 * HOUR) return MINUTE;
  return HOUR;
}
