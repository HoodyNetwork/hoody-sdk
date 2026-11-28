// Pure functions of the __ID__ page (no React, no I/O): easy to unit-test.
import type { RecordStatus } from './data';

export const STATUSES: readonly RecordStatus[] = ['active', 'paused', 'failed'];

/** A rename is worth sending only when the trimmed name changed and is not blank. */
export function canRename(current: string, next: string): boolean {
  const name = next.trim();
  return name.length > 0 && name !== current;
}

/** A rename as it was sent: the record it was for and the name sent. */
export interface SentRename {
  id: string;
  name: string;
}

/**
 * Whether a record read back is what this rename sent: the one proof a rename whose answer never came went through. It
 * compares what the API STORES for what was sent. A copied page whose API changes a name as it stores it (folds case,
 * trims, normalises) puts that same canonical form here, as the API documents it, or proves the rename by a version or
 * receipt its answer names. It never loosens the match beyond that: a looser match proves a rename that did not happen.
 */
export function sameAsSent(sent: SentRename, read: { id: string; name: string }): boolean {
  return read.id === sent.id && read.name === sent.name;
}
