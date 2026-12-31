// The stored records of unsent files the program can't read (GET /api/v1/pending-uploads/unreadable).
import type { Listed } from './logic';

/** `damaged` never reads again; `unreadable` may, later. `size`: of the record itself, null when it can't be seen. */
export interface Unreadable { readonly id: string; readonly reason: 'unreadable' | 'damaged'; readonly size: number | null }

const RECORD_ID = /^[0-9a-f]{32}$/;
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

export function unreadableOf(raw: unknown): Listed<Unreadable> {
  const rows = obj(raw)?.data;
  if (!Array.isArray(rows)) return { listed: false, complete: false, items: [] };
  const items = rows.flatMap((x): Unreadable[] => {
    const r = obj(x);
    if (!r || typeof r.id !== 'string' || !RECORD_ID.test(r.id) || (r.reason !== 'unreadable' && r.reason !== 'damaged')) return [];
    return [{ id: r.id, reason: r.reason, size: typeof r.size === 'number' && Number.isSafeInteger(r.size) && r.size >= 0 ? r.size : null }];
  });
  return { listed: true, complete: items.length === rows.length, items };
}

/** A delete is proved by a whole list of its computer without the record. One that reads again leaves this list too and was not
 *  deleted; either way it is no longer here to delete. */
export function clearProved(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  const i = obj(identity);
  if (typeof i?.record !== 'string' || !i.record) return undefined;
  const fresh = (answers[0] ?? []).filter((a) => obj(a)?.computer === i.computer) as Listed<Unreadable>[];
  return fresh.some((l) => l.complete && !l.items.some((r) => r.id === i.record)) ? 'applied' : undefined;
}
