// The VMs page's wire readers, one copy for every parser of the page (logic, images-logic, snap-logic, create-logic,
// kvm-logic, logs) and every read that throws on an answer it cannot read (data, images, snapshots, create). Pure: no
// React, no I/O.
//
// Contract, in plain words:
//   - Each reader returns the value or null; it never coerces (a string "3" is no count).
//   - opt() reads an optional field: absent (or undefined) reads as null, present and unreadable is BAD, so a parser can
//     refuse the whole answer rather than drop a field it was sent.
//   - An answer a read cannot use fails the read with one structured error (unavailable, code BAD_ANSWER): core's error
//     mapping reads its code, and isBadAnswer tells it from a failed request.

export const rec = (v: unknown): Record<string, unknown> | null => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
/** A whole number from 0 up that JavaScript holds exactly. */
export const count = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null);
export const text = (v: unknown, max = 4096): string | null => (typeof v === 'string' && v.length <= max ? v : null);
export const flag = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);
export const oneOf = <T extends string>(v: unknown, all: readonly T[]): T | null => (typeof v === 'string' && (all as readonly string[]).includes(v) ? (v as T) : null);

/** An optional field that is present and unreadable. */
export const BAD: unique symbol = Symbol('bad');
/** An optional field: absent reads as null; present and unreadable is BAD. */
export function opt<T>(o: Record<string, unknown>, key: string, read: (v: unknown) => T | null): T | null | typeof BAD {
  if (!Object.hasOwn(o, key) || o[key] === undefined) return null;
  const v = read(o[key]);
  return v === null ? BAD : v;
}

/** The code of a read whose answer the page cannot read (the program did answer). */
export const BAD_ANSWER = 'BAD_ANSWER';
/** The error such a read fails with: core's shape (kind, status, code), so it maps like every other VM read's. */
export const badAnswer = (): { readonly kind: 'unavailable'; readonly status: 0; readonly code: typeof BAD_ANSWER } => ({ kind: 'unavailable', status: 0, code: BAD_ANSWER });
export const unreadable = (): never => { throw badAnswer(); };
/** The read failed because the answer could not be read. */
export const isBadAnswer = (e: unknown): boolean => e !== null && typeof e === 'object' && (e as { code?: unknown }).code === BAD_ANSWER;
/** A parser's value, or the read's BAD_ANSWER failure for its null: nothing downstream takes it for "none". */
export const must = <T,>(v: T | null): T => (v === null ? unreadable() : v);
