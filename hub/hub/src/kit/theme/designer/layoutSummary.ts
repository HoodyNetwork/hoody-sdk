// What a proposal changes in the page layouts, compared with a base document: read from
// the two NORMALIZED documents (the reader expands a "default" page or screen to the Full Hub's arrangement), never from
// the model's reason. One line per change kind per screen, in catalogue order: the view a page opens on, the screen's
// variant, open-item place, columns and density, then its blocks moved, added, left out, resized and reordered.
// The base is the document the person starts from: the last accepted one, else the Full Hub's (wiring.live.ts), and the
// card says which.
//
// Names, not ids: a var whose value starts with "#" names a key of strings.en.json (the page, the screen, the value),
// which the panel looks up in the person's language (Panel.tsx `line`; refOf); layoutSummary.test.ts holds every name
// the catalogue can produce to a string. Counts go out as `count` (plural keys).
import type { Json } from '../v3/walk';
import type { Line } from './session';

type O = Record<string, Json>;
const isObj = (v: unknown): v is O => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The name keys (without "#"). Exported for the test that holds them to strings.en.json. */
export const nameKey = {
  page: (page: string): string => `page.${page}`,
  where: (page: string, at: string): string => `where.${page}.${at.replace(/\//g, '-')}`,
  view: (page: string, view: string): string => `view.${page}.${view}`,
  variant: (v: string): string => `variant.${v}`,
  detail: (v: string): string => `detail.${v}`,
  density: (v: string): string => `density.${v}`,
  shell: (v: string): string => `shell.${v}`,
};
const ref = (key: string): string => `#${key}`;

/** A var value as the panel shows it: "#<key>" is looked up (`lookup(key)`; a key the table lacks shows its last id
 *  part, never the key), anything else as it is. */
export function refOf(value: string, lookup: (key: string) => string | undefined): string {
  if (!value.startsWith('#')) return value;
  const key = value.slice(1);
  const found = lookup(key);
  return found ?? key.slice(key.lastIndexOf('.') + 1);
}

interface Entry { block: string; size: string }
/** Every block of a screen: slot -> its entries in order. */
const slotsOf = (screen: O): Map<string, Entry[]> => {
  const out = new Map<string, Entry[]>();
  if (!isObj(screen.slots)) return out;
  for (const [slot, list] of Object.entries(screen.slots)) {
    out.set(slot, Array.isArray(list) ? list.filter(isObj).map((e) => ({ block: String(e.block), size: String(e.size) })) : []);
  }
  return out;
};
const where = (slots: Map<string, Entry[]>): Map<string, { slot: string; size: string }> => {
  const out = new Map<string, { slot: string; size: string }>();
  for (const [slot, list] of slots) for (const e of list) out.set(e.block, { slot, size: e.size });
  return out;
};

function screenLines(page: string, at: string, next: Json, base: Json, out: Line[]): void {
  const w = ref(nameKey.where(page, at));
  if (!isObj(next) || !isObj(base)) {
    if (JSON.stringify(next) !== JSON.stringify(base)) out.push({ key: 'summary.screenOther', vars: { where: w } });
    return;
  }
  if (next.variant !== base.variant) out.push({ key: 'summary.variant', vars: { where: w, value: ref(nameKey.variant(String(next.variant))) } });
  if (next.detail !== base.detail) out.push({ key: 'summary.detail', vars: { where: w, value: ref(nameKey.detail(String(next.detail))) } });
  if (next.columns !== base.columns) {
    // A number of columns, or back to the standard number (a whole line: a sentence fragment does not translate).
    out.push(typeof next.columns === 'number'
      ? { key: 'summary.columns', vars: { where: w, count: String(next.columns) } }
      : { key: 'summary.columnsDefault', vars: { where: w } });
  }
  if (next.density !== base.density) out.push({ key: 'summary.density', vars: { where: w, value: ref(nameKey.density(String(next.density))) } });
  const ns = slotsOf(next);
  const bs = slotsOf(base);
  const nw = where(ns);
  const bw = where(bs);
  let moved = 0;
  let added = 0;
  let resized = 0;
  for (const [block, n] of nw) {
    const b = bw.get(block);
    if (!b) added++;
    else {
      if (b.slot !== n.slot) moved++;
      if (b.size !== n.size) resized++;
    }
  }
  const left = [...bw.keys()].filter((b) => !nw.has(b)).length;
  // Reordered: in some slot, the blocks both documents keep there stand in another order.
  let reordered = false;
  for (const [slot, list] of ns) {
    const keep = (l: Entry[]) => l.filter((e) => nw.get(e.block)?.slot === slot && bw.get(e.block)?.slot === slot).map((e) => e.block);
    if (JSON.stringify(keep(list)) !== JSON.stringify(keep(bs.get(slot) ?? []))) reordered = true;
  }
  if (moved) out.push({ key: 'summary.moved', vars: { where: w, count: String(moved) } });
  if (added) out.push({ key: 'summary.added', vars: { where: w, count: String(added) } });
  if (left) out.push({ key: 'summary.left', vars: { where: w, count: String(left) } });
  if (resized) out.push({ key: 'summary.resized', vars: { where: w, count: String(resized) } });
  if (reordered) out.push({ key: 'summary.reordered', vars: { where: w } });
  const nn = isObj(next.nested) ? next.nested : {};
  const bn = isObj(base.nested) ? base.nested : {};
  for (const nest of Object.keys(nn)) screenLines(page, `${at}/${nest}`, nn[nest]!, bn[nest]!, out);
}

/** The change lines of the page layouts of `next` against `base` (both normalized documents). A layout that is not an
 *  object on either side ("account"), or pages that are not objects, give no page lines (the card's layout line says
 *  what it is). */
export function layoutChanges(next: Json, base: Json): Line[] {
  const out: Line[] = [];
  const nl = isObj(next) && isObj(next.layout) ? next.layout : null;
  const bl = isObj(base) && isObj(base.layout) ? base.layout : null;
  if (!nl || !bl || !isObj(nl.pages) || !isObj(bl.pages)) return out;
  if (nl.density !== bl.density) out.push({ key: 'summary.layoutDensity', vars: { value: ref(nameKey.density(String(nl.density))) } });
  for (const [page, np] of Object.entries(nl.pages)) {
    const bp = bl.pages[page];
    if (JSON.stringify(np) === JSON.stringify(bp)) continue;
    if (!isObj(np) || !isObj(bp)) { out.push({ key: 'summary.pageOther', vars: { page: ref(nameKey.page(page)) } }); continue; }
    if (np.view !== bp.view) out.push({ key: 'summary.view', vars: { page: ref(nameKey.page(page)), value: ref(nameKey.view(page, String(np.view))) } });
    const nv = isObj(np.views) ? np.views : {};
    const bv = isObj(bp.views) ? bp.views : {};
    for (const [view, screens] of Object.entries(nv)) {
      if (!isObj(screens)) continue;
      const bscreens = isObj(bv[view]) ? (bv[view] as O) : {};
      for (const [screen, s] of Object.entries(screens)) screenLines(page, `${view}/${screen}`, s, bscreens[screen] ?? 'default', out);
    }
  }
  return out;
}
