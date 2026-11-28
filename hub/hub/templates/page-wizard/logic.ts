// Pure functions of the __ID__ page (no React, no I/O): easy to unit-test.
import type { Existing } from './data';

/** Why a name can't be used, as a strings key, or undefined when it can. */
export function nameProblem(name: string, existing: readonly Existing[]): 'name.required' | 'name.taken' | undefined {
  const n = name.trim();
  if (n === '') return 'name.required';
  return existing.some((e) => e.name === n) ? 'name.taken' : undefined;
}

/** A create's own identity, sent with it and stored on the row it makes (Existing.createKey): the only thing a later
 *  read can tell THIS create's row by. A live page needs an API that keeps such a key (or names the created id in its
 *  answer); without one a lost create can never be proved, and the warned Stop tracking is its only way out. */
export function newCreateKey(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

/**
 * What a FRESH read of the list proves about a create whose answer never came (Check again only reads; nothing is
 * ever sent again from here):
 *   - 'done': the row the answer named (`createdId`), or a row carrying the create's own key, shows: an identity this
 *     create owns;
 *   - 'unknown': anything else. A new row of the sent name may be another writer's create, and no row of it may be a
 *     create still on its way (it can land after the read), so a name proves neither. The way out is the warned Stop
 *     tracking.
 */
export function createVerdict(rows: readonly Existing[], createKey?: string, createdId?: string): 'done' | 'unknown' {
  if (createdId !== undefined && rows.some((r) => r.id === createdId)) return 'done';
  return createKey !== undefined && rows.some((r) => r.createKey === createKey) ? 'done' : 'unknown';
}

/** "$12.00" for 1200 cents. */
export function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
