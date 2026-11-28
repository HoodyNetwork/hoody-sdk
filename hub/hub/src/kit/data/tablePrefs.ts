// A table's remembered view (`hub.v3.table.<storageKey>`): one decoder for the web table and its terminal sibling, so
// both read the same entry the same way. It fails closed: malformed JSON or a field of the wrong type reads as not
// stored, and a write starts again from what decoded (a broken entry never blocks the next write).

export interface TablePrefs {
  density?: 'normal' | 'compact';
  hidden?: string[];
  shown?: string[];
  collapsed?: string[];
}

export const tablePrefsKey = (key: string): string => `hub.v3.table.${key}`;

/** The stored entry's valid fields; anything else (no entry, bad JSON, a wrong type) is left out. */
export function decodeTablePrefs(raw: string | null | undefined): TablePrefs {
  if (raw === null || raw === undefined) return {};
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const o = v as Record<string, unknown>;
  const ids = (x: unknown) => (Array.isArray(x) ? x.filter((i): i is string => typeof i === 'string') : undefined);
  const out: TablePrefs = {};
  if (o.density === 'compact' || o.density === 'normal') out.density = o.density;
  const hidden = ids(o.hidden);
  if (hidden) out.hidden = hidden;
  const shown = ids(o.shown);
  if (shown) out.shown = shown;
  const collapsed = ids(o.collapsed);
  if (collapsed) out.collapsed = collapsed;
  return out;
}

/** The text to store when `next` changes some fields: the old entry's valid fields (the web's density among them, which
 *  the terminal never sets), overwritten by `next`. */
export function mergeTablePrefs(raw: string | null | undefined, next: TablePrefs): string {
  return JSON.stringify({ ...decodeTablePrefs(raw), ...next });
}
