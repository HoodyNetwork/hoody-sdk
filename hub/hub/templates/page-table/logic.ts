// Pure functions of the __ID__ page (no React, no I/O): easy to unit-test. Search, filters and
// sort are NOT here: useDataView owns them.
import type { Item, ItemStatus } from './data';

export const STATUSES: readonly ItemStatus[] = ['active', 'paused', 'failed'];

/** Attention first: failed, then paused, then active (the default order of the list). */
export function attentionRank(status: ItemStatus): number {
  return status === 'failed' ? 0 : status === 'paused' ? 1 : 2;
}

/** The figures of the stat strip: every row, never the filtered view. */
export function summarize(rows: readonly Item[]): { count: number; failed: number; sizeBytes: number } {
  let failed = 0;
  let sizeBytes = 0;
  for (const r of rows) {
    if (r.status === 'failed') failed += 1;
    sizeBytes += r.sizeBytes;
  }
  return { count: rows.length, failed, sizeBytes };
}

/** A save of the drawer: a rename of row `id`, or a create (`id` 'new') carrying its own `createKey`. */
export interface SentSave { readonly id: string; readonly name: string; readonly createKey?: string }

/** A create's own identity, sent with it and stored on the row it makes (Item.createKey): the only thing a later read
 *  can tell THIS create's row by. A live page needs an API that keeps such a key (or names the created id in its
 *  answer); without one a lost create can never be proved, and Stop tracking (warned) is its only way out. */
export function newCreateKey(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

/**
 * Whether a row read back shows what this save sent: the one test every proof below uses. Compare what the API STORES
 * for what was sent, never the raw text alone: when the API folds case, trims, collapses spaces or normalises Unicode,
 * run the sent value through that same documented canonical form here (or prove by a version or receipt the answer
 * names). Never loosen the match beyond what the API itself does: a looser one would read another writer's change as
 * this save's. The template's fixture API stores the name exactly as sent.
 */
export function sameAsSent(sent: SentSave, read: Item): boolean {
  return read.name === sent.name;
}

/**
 * What a fresh read of the rows proves about a save whose answer never came (Check again only reads):
 *   - 'done': the change shows. A rename: the row shows the sent name (sameAsSent). A create: the row the answer named
 *     (`createdId`), or a row carrying the create's own key. A name alone never proves a create (another writer's
 *     create of the same name looks the same).
 *   - 'unknown': anything else, so the outcome stays pending. A row under another name does not prove the rename was
 *     not applied (another writer may have renamed it after ours landed: AGENTS.md "Unknown outcome" proves only
 *     on what the send itself would leave), and no row at all does not mean a create will not land. There is no
 *     "not applied" verdict here: the person's way out is the warned Stop tracking.
 */
export function readBackVerdict(v: SentSave, rows: readonly Item[], createdId?: string): 'done' | 'unknown' {
  if (v.id !== 'new') {
    const row = rows.find((r) => r.id === v.id);
    return row !== undefined && sameAsSent(v, row) ? 'done' : 'unknown';
  }
  if (createdId !== undefined && rows.some((r) => r.id === createdId)) return 'done';
  if (v.createKey !== undefined && rows.some((r) => r.createKey === v.createKey)) return 'done';
  return 'unknown';
}
