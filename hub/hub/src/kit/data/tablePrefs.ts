// A table's remembered view (`hub.v3.table.<storageKey>`): one decoder for the web table and its terminal sibling, so
// both read the same entry the same way. It fails closed: malformed JSON or a field of the wrong type reads as not
// stored, and a write starts again from what decoded (a broken entry never blocks the next write).

export interface TablePrefs {
  density?: 'normal' | 'compact';
  hidden?: string[];
  shown?: string[];
  collapsed?: string[];
  /** What the person chose in a View menu (never a mount or a theme's default): `density` marks `density` as theirs,
   *  `columns` marks `hidden`/`shown`. An entry without the mark (every entry written before it existed) holds values a
   *  mount wrote, so a theme's density default beats its density. */
  chosen?: TableChosen;
}

export interface TableChosen {
  density?: true;
  columns?: true;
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
  // Only `true` marks count; anything else in the object (or a non-object) marks nothing.
  if (o.chosen && typeof o.chosen === 'object' && !Array.isArray(o.chosen)) {
    const c = o.chosen as Record<string, unknown>;
    const chosen: TableChosen = {};
    if (c.density === true) chosen.density = true;
    if (c.columns === true) chosen.columns = true;
    if (chosen.density || chosen.columns) out.chosen = chosen;
  }
  return out;
}

/** The text to store when `next` changes some fields: the old entry's valid fields (the web's density among them, which
 *  the terminal never sets), overwritten by `next`. The chosen marks are added to, never dropped: a write that marks
 *  columns keeps a density mark the entry had. */
export function mergeTablePrefs(raw: string | null | undefined, next: TablePrefs): string {
  const old = decodeTablePrefs(raw);
  const out: TablePrefs = { ...old, ...next };
  if (old.chosen || next.chosen) out.chosen = { ...old.chosen, ...next.chosen };
  return JSON.stringify(out);
}

/** The density a table draws in. The person's own choice (a stored density marked chosen, or one made in this view)
 *  wins; then the theme's default for this table (`themeDefault`, reactive: a theme switch redraws, nothing is
 *  written); with no theme default, today's order: a stored density (an unmarked entry, written by a mount before the
 *  mark existed), the page's own `density`, normal. */
export function tableDensity(stored: TablePrefs, own: 'normal' | 'compact' | undefined, themeDefault: 'normal' | 'compact' | undefined, pageDensity: 'normal' | 'compact' | undefined): 'normal' | 'compact' {
  if (own) return own;
  if (stored.chosen?.density && stored.density) return stored.density;
  if (themeDefault) return themeDefault;
  return stored.density ?? pageDensity ?? 'normal';
}
