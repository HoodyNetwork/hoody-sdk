// The engine's pure half: reading a resolved page arrangement (kit/theme/v3 resolve().pages) at
// "<view>/<screen>[/<nest>]" and turning a template arrangement's leaf keys into the kit template props they stand for.
// A leaf "default" is the template's own value: it maps to "leave the prop as the page set it", so FULL (every leaf
// "default") draws exactly what the page draws without a theme.
import { CURRENT, PAGE_SPECS, pageBlockOf, type PageSpec, type ScreenSpec, type SizeClass, type TemplateId } from '../../theme/v3/catalogue';
import { fullPage, fullPages } from '../../theme/v3/documents';
import type { Json } from '../../theme/v3/walk';
import type { CardFootprint } from '../footprint';

type O = Record<string, Json>;
const isObj = (v: unknown): v is O => typeof v === 'object' && v !== null && !Array.isArray(v);

/** One placed block of a slot, as the reader leaves it (read.ts: every key present). */
export interface SlotEntry {
  block: string;
  size: SizeClass | 'default';
  params: Json;
}

/** A template arrangement (the document's TemplateArr), read leniently: a key the reader would refuse reads as its "default". */
export interface TemplateArr {
  variant: string;
  detail: 'default' | 'side' | 'replace';
  columns: 'default' | 1 | 2 | 3 | 4;
  density: 'default' | 'normal' | 'compact';
  slots: Readonly<Record<string, readonly SlotEntry[]>>;
  nested: Readonly<Record<string, TemplateArr | 'default'>>;
}

const DETAILS = ['default', 'side', 'replace'] as const;
const DENSITIES = ['default', 'normal', 'compact'] as const;
const COLUMNS = ['default', 1, 2, 3, 4] as const;

function entries(v: Json | undefined): SlotEntry[] {
  if (!Array.isArray(v)) return [];
  const out: SlotEntry[] = [];
  for (const x of v) if (isObj(x) && typeof x.block === 'string') out.push({ block: x.block, size: (typeof x.size === 'string' ? x.size : 'default') as SlotEntry['size'], params: x.params ?? 'default' });
  return out;
}

/** The arrangement object as a TemplateArr ("default" or anything not an object: null, the template's FULL one). */
export function asTemplateArr(v: Json | undefined): TemplateArr | null {
  if (!isObj(v)) return null;
  const pick = <T extends Json>(x: Json | undefined, allowed: readonly T[]): T => (allowed.includes(x as T) ? (x as T) : allowed[0]!);
  const slots: Record<string, SlotEntry[]> = {};
  if (isObj(v.slots)) for (const [k, list] of Object.entries(v.slots)) slots[k] = entries(list);
  const nested: Record<string, TemplateArr | 'default'> = {};
  if (isObj(v.nested)) for (const [k, n] of Object.entries(v.nested)) nested[k] = asTemplateArr(n) ?? 'default';
  return {
    variant: typeof v.variant === 'string' ? v.variant : 'default',
    detail: pick(v.detail, DETAILS),
    columns: pick(v.columns, COLUMNS),
    density: pick(v.density, DENSITIES),
    slots,
    nested,
  };
}

const fullCache: O = {};
/** FULL's arrangement of one page (the catalogue's defaults), built once, when that page is first drawn. */
const fullOf = (page: string): O => ({ [page]: (fullCache[page] ??= fullPage(CURRENT, page)) });
/** FULL's page arrangements, every page. */
export const fullArrangements = (): O => fullPages(CURRENT);

/** The page's spec in the current catalogue (undefined: a page the catalogue does not arrange yet). */
export function pageSpec(page: string): PageSpec | undefined {
  return PAGE_SPECS[page];
}

/** The screen's spec: its template and nests (`hand`: drawn by the page itself). */
export function screenSpec(page: string, view: string, screen: string): ScreenSpec | undefined {
  return PAGE_SPECS[page]?.views[view]?.[screen];
}

/** The template arrangement drawn at `view`/`screen` of `page`: the resolved pages' when they hold one there, else
 *  FULL's. Null when the screen is hand-written or unknown (the page draws it as it always did). */
export function screenArrangement(pages: O | null, page: string, view: string, screen: string): TemplateArr | null {
  const spec = screenSpec(page, view, screen);
  if (!spec || spec.template === 'hand') return null;
  const at = (src: O | null): TemplateArr | null => {
    const p = src?.[page];
    if (!isObj(p) || !isObj(p.views)) return null;
    const sc = (p.views as O)[view];
    return isObj(sc) ? asTemplateArr(sc[screen]) : null;
  };
  return at(pages) ?? at(fullOf(page));
}

/** The theme's default view of `page` (route precedence step 4: kit/theme/v3/route.ts shownView), else the page's own. */
export function themeView(pages: O | null, page: string): string {
  const own = PAGE_SPECS[page]?.defaultView ?? 'main';
  const p = pages?.[page];
  return isObj(p) && typeof p.view === 'string' && p.view !== 'default' && PAGE_SPECS[page]?.views[p.view] ? p.view : own;
}

/** A nest's arrangement inside a template arrangement (FULL's when the theme left it "default"). */
export function nestArrangement(arr: TemplateArr, fullArr: TemplateArr | null, nest: string): TemplateArr | null {
  const own = arr.nested[nest];
  if (own && own !== 'default') return own;
  const f = fullArr?.nested[nest];
  return f && f !== 'default' ? f : null;
}

/** The nest's template (`hand` or unknown: the page draws it). */
export function nestTemplate(page: string, view: string, screen: string, nest: string): TemplateId | 'hand' | undefined {
  const spec = screenSpec(page, view, screen);
  if (!spec || spec.template === 'hand') return undefined;
  return spec.nested[nest]?.template;
}

/** The blocks of one slot, in the arrangement's order. */
export function slotEntries(arr: TemplateArr, slot: string): readonly SlotEntry[] {
  return arr.slots[slot] ?? [];
}

/** The density a template's tables default to: the template's own, else the theme's `layout.density`; "default" on both
 *  is no theme default (DataTable keeps today's start). */
export function templateDensity(arr: TemplateArr | null, layoutDensity: string | undefined): 'normal' | 'compact' | undefined {
  if (arr && arr.density !== 'default') return arr.density;
  return layoutDensity === 'normal' || layoutDensity === 'compact' ? layoutDensity : undefined;
}

/** A card's footprint from its size class ("default": none, the card is drawn as the page sizes it). */
export function footprintOf(size: SlotEntry['size']): CardFootprint | undefined {
  return size === 'default' ? undefined : size;
}

/** Dashboard `variant`: grid = dense flow, ordered = the order given, centered = the centred column (the page's flow
 *  kept). "default": the page's own props. */
export function dashboardVariant(variant: string): { flow?: 'dense' | 'ordered'; centered?: boolean } {
  if (variant === 'grid') return { flow: 'dense', centered: false };
  if (variant === 'ordered') return { flow: 'ordered', centered: false };
  if (variant === 'centered') return { centered: true };
  return {};
}

/** ListDetail `variant` (side = the inspector beside a full table, fill = the list narrows beside a rich detail) and
 *  `detail` (side = beside the list, replace = in its place). "default": the page's own. */
export function listDetailProps(arr: TemplateArr): { mode?: 'fill' | 'side'; detailAt?: 'side' | 'replace' } {
  const out: { mode?: 'fill' | 'side'; detailAt?: 'side' | 'replace' } = {};
  if (arr.variant === 'side' || arr.variant === 'fill') out.mode = arr.variant;
  if (arr.detail !== 'default') out.detailAt = arr.detail;
  return out;
}

/** Dashboard `columns` ("default": the grid's own count). */
export function dashboardColumns(arr: TemplateArr): 1 | 2 | 3 | 4 | undefined {
  return arr.columns === 'default' ? undefined : arr.columns;
}

/** A page's own arrangement of a screen (Composed `arrangement`), as a page may hand it: the template arrangement, its
 *  nests resolved (usePageArrangement's ScreenArr: null = a hand-written nest) or not. */
export type GivenArr = Omit<TemplateArr, 'nested'> & { nested: Readonly<Record<string, TemplateArr | 'default' | null>> };

/** A page's own arrangement checked against the catalogue as the reader checks a document's: an entry whose block is
 *  not one of the page's (a catalogue block or a family instance: catalogue BLOCK_FAMILIES), or that may not sit at
 *  this address and slot, is dropped, and so is a block's second entry in the template; a size the block does not take
 *  reads "default". Each nest is checked at its own address; a null nest reads "default". */
export function checkedArrangement(page: string, address: string, arr: GivenArr): TemplateArr {
  const seen = new Set<string>();
  const slots: Record<string, SlotEntry[]> = {};
  for (const [slot, list] of Object.entries(arr.slots)) {
    slots[slot] = list.filter((e) => {
      const b = pageBlockOf(CURRENT, e.block);
      if (!b || b.page !== page || !b.at.includes(address) || !b.slots.includes(slot) || seen.has(e.block)) return false;
      seen.add(e.block);
      return true;
    }).map((e) => {
      const b = pageBlockOf(CURRENT, e.block)!;
      return e.size === 'default' || b.sizes.includes(e.size) ? e : { ...e, size: 'default' as const };
    });
  }
  const nested: Record<string, TemplateArr | 'default'> = {};
  for (const [n, v] of Object.entries(arr.nested)) nested[n] = v && v !== 'default' ? checkedArrangement(page, `${address}/${n}`, v) : 'default';
  return { ...arr, slots, nested };
}

/** A stable key for an arrangement (the composed boundary starts over when it changes). */
export function arrangementKey(arr: TemplateArr | null): string {
  return arr ? JSON.stringify(arr) : 'full';
}
