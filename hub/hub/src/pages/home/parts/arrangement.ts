// Home's blocks under a theme's arrangement. Pure.
//
// The theme's resolved Home arrangement (kit/theme/v3 resolve: `pages.home`, two screens of the view `main`,
// `dashboard` and `setup`, each a Dashboard template with the slots header / notice / lead / cards / faq) says which
// blocks Home draws, in which slot, in which order and at which size. No arrangement (the default Hub, FULL, a reset
// load) means Home draws exactly as it always has: view.tsx keeps its own order then, and nothing here runs.
//
// What a theme decides, and what it does not:
// - lead: the order of the state and lead blocks, and which of them show; the required ones (REQUIRED_BLOCKS) and the
//   held setup and Start here (ALWAYS_DRAWN) are put back at FULL's place when a theme leaves them out.
// - cards: the default order and visibility of the cards, and their sizes. The person's Customize (hub_home_v1) beats
//   it: an explicit show or hide wins over the theme, and the person's order for the keys it names comes first (the
//   effective order). A web widget keeps the size the person gave it.
// - Every other block that sits in cards (the install offer, a state block moved there, How Hoody fits together on the
//   setup screen) keeps its place among the cards: right after the cards of the nearest card block before it.

import type { GivenArr, SlotEntry } from '@kit';

/** One placement of a resolved template slot (kit/theme/v3 documents.ts templateArr: `{block, size, params}`). */
export interface Placement {
  block: string;
  /** A size class (`xs s m l xl full`) or "default" (the block's own size). */
  size: string;
}
export const HOME_SLOTS = ['header', 'notice', 'lead', 'cards', 'faq'] as const;
export type HomeSlot = (typeof HOME_SLOTS)[number];
export type HomeTemplate = Readonly<Record<HomeSlot, readonly Placement[]>>;
/** The two screens of Home's one view (catalogue PAGE_SPECS.home): setup mode draws `setup`, everything else `dashboard`. */
export interface HomeArrangement {
  dashboard?: HomeTemplate;
  setup?: HomeTemplate;
}
export type HomeScreen = keyof HomeArrangement;

const SIZE = /^(default|xs|s|m|l|xl|full)$/;
const BLOCK = /^home\.[a-z0-9-]{1,80}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** One resolved Dashboard template, or undefined when it is not one (then that screen draws as the default Hub). */
function templateOf(raw: unknown): HomeTemplate | undefined {
  if (!isObj(raw) || !isObj(raw.slots)) return undefined;
  const out = {} as Record<HomeSlot, Placement[]>;
  for (const slot of HOME_SLOTS) {
    const list = raw.slots[slot];
    if (list === undefined) {
      out[slot] = [];
      continue;
    }
    if (!Array.isArray(list)) return undefined;
    const seen = new Set<string>();
    const rows: Placement[] = [];
    for (const p of list) {
      if (!isObj(p) || typeof p.block !== 'string' || !BLOCK.test(p.block) || typeof p.size !== 'string' || !SIZE.test(p.size)) return undefined;
      if (seen.has(p.block)) continue;
      seen.add(p.block);
      rows.push({ block: p.block, size: p.size });
    }
    out[slot] = rows;
  }
  return out;
}

/** Home's arrangement from a resolved page arrangement (`resolve(...).pages.home`: `{view, views: {main: {dashboard,
 *  setup}}}`). Parsed at the boundary: a screen whose template is not well formed draws as the default Hub; nothing
 *  else of the value is read. */
export function homeArrangementOf(raw: unknown): HomeArrangement | undefined {
  if (!isObj(raw) || !isObj(raw.views) || !isObj(raw.views.main)) return undefined;
  const main = raw.views.main;
  const dashboard = templateOf(main.dashboard);
  const setup = templateOf(main.setup);
  if (!dashboard && !setup) return undefined;
  return { ...(dashboard ? { dashboard } : {}), ...(setup ? { setup } : {}) };
}

// ---- block ids and card keys

/** The web widgets (`home-web:<id>`) are one block: the theme places them together; the person orders each. */
export const URL_WIDGETS_BLOCK = 'home.url-widgets';
const URL_PAGE = 'home-web';

/** The block a card is drawn as: a page's card `<page>:<id>` is `home.w-<page>-<id>`, Home's own `home:<id>` is
 *  `home.<id>`, every web widget is `home.url-widgets` (catalogue BLOCKS_CV2.home). */
export function blockOfCard(key: string): string {
  const at = key.indexOf(':');
  const page = key.slice(0, at);
  const id = key.slice(at + 1);
  if (page === URL_PAGE) return URL_WIDGETS_BLOCK;
  if (page === 'home') return `home.${id}`;
  return `home.w-${page}-${id}`;
}

/** Whether a block of the cards slot is a card (Customize lists it) rather than a block pinned among the cards. */
export const isCardBlock = (block: string): boolean => block.startsWith('home.w-') || ['home.actions', 'home.realms', 'home.keys', URL_WIDGETS_BLOCK].includes(block);

/** Blocks that may be moved or resized but never left out (catalogue `required`): a state the person must see. */
export const REQUIRED_BLOCKS: ReadonlySet<string> = new Set(['home.loading', 'home.error', 'home.setup-error', 'home.empty-realm']);
/** Drawn whatever the theme says, at FULL's place when it is left out: the required blocks, the held setup on the
 *  dashboard and the setup panel on the setup screen (which holds the held setup there, and the setup read error). A
 *  setup send that may have gone through keeps its band and its warned Stop tracking (Hub AGENTS.md "Unknown outcome");
 *  the catalogue does not mark these two required, so Home keeps them itself. So does Start here: a theme saved before
 *  it existed does not name it, and the rest of Home (the Welcome's Open, which button leads) counts on the card. The
 *  person's own Hide still takes it away. */
export const ALWAYS_DRAWN: ReadonlySet<string> = new Set([...REQUIRED_BLOCKS, 'home.held-setup', 'home.setup', 'home.start']);

/** FULL's order of the lead slot on each screen: the order view.tsx Body and Setup draw in the default Hub. */
export const FULL_LEAD: Readonly<Record<HomeScreen, readonly string[]>> = {
  dashboard: ['home.loading', 'home.error', 'home.shared-empty', 'home.chooser', 'home.held-setup', 'home.needs-you', 'home.setup-error', 'home.availability-replacing', 'home.availability-reserved', 'home.empty-realm', 'home.start', 'home.welcome', 'home.ask'],
  setup: ['home.setup', 'home.needs-you', 'home.welcome'],
};

/** Insert `id` into `list` at FULL's place: right after the nearest block before it in `full` that `list` holds (at
 *  the start when `list` holds none of them). */
function atFullPlace(list: string[], id: string, full: readonly string[]): void {
  for (let i = full.indexOf(id) - 1; i >= 0; i--) {
    const j = list.indexOf(full[i]!);
    if (j >= 0) {
      list.splice(j + 1, 0, id);
      return;
    }
  }
  list.unshift(id);
}

/** Where a block of the screen is drawn: its slot and size, or null (the theme leaves it out). */
export interface Spot {
  slot: HomeSlot;
  size: string;
}
export function spotOf(t: HomeTemplate, block: string): Spot | null {
  for (const slot of HOME_SLOTS) {
    const p = t[slot].find((x) => x.block === block);
    if (p) return { slot, size: p.size };
  }
  return null;
}

/** The lead slot's blocks in the theme's order, with each always-drawn block of this screen the theme left out of
 *  every slot put back at FULL's place in the lead. */
export function leadOrder(t: HomeTemplate, screen: HomeScreen): string[] {
  const full = FULL_LEAD[screen];
  const list = t.lead.map((p) => p.block).filter((b) => full.includes(b));
  for (const id of full) if (ALWAYS_DRAWN.has(id) && !spotOf(t, id)) atFullPlace(list, id, full);
  return list;
}

// ---- cards: the theme's default, then the person's Customize on top

/** The theme's part in Home's card arrangement: its order of the card keys (cards it leaves out at their default place,
 *  so Customize can list them), and the keys it leaves out (hidden unless the person shows them). */
export interface ThemeCards {
  order: readonly string[];
  off: ReadonlySet<string>;
}

/** The theme's card order over the cards that exist now (`keys`, in the default order). */
export function themeCards(t: HomeTemplate, keys: readonly string[]): ThemeCards {
  const order: string[] = [];
  for (const p of t.cards) for (const k of keys) if (blockOfCard(k) === p.block && !order.includes(k)) order.push(k);
  const off = new Set(keys.filter((k) => !order.includes(k)));
  for (const k of keys) if (off.has(k)) atFullPlace(order, k, keys);
  return { order, off };
}

/** A card's size from the theme (undefined: its own size). A web widget keeps the size the person gave it. */
export function themeSize(t: HomeTemplate, key: string): string | undefined {
  if (blockOfCard(key) === URL_WIDGETS_BLOCK) return undefined;
  const p = t.cards.find((x) => x.block === blockOfCard(key));
  return p && p.size !== 'default' ? p.size : undefined;
}

/** A block of the cards slot that is not a card (install offer, a state block moved there, How Hoody fits together),
 *  and the card blocks the theme puts before it, nearest first: Home draws it right after the card of the nearest of
 *  them that exists now (wherever the person moved that card), else first. */
export interface Pinned {
  block: string;
  size: string;
  after: readonly string[];
}
export function pinnedInCards(t: HomeTemplate, cardBlock: (block: string) => boolean = isCardBlock): Pinned[] {
  const out: Pinned[] = [];
  const before: string[] = [];
  for (const p of t.cards) {
    if (cardBlock(p.block)) before.unshift(p.block);
    else out.push({ block: p.block, size: p.size, after: [...before] });
  }
  return out;
}

/** The cards slot as drawn: the shown cards in their effective order, each pinned block right after the last card of
 *  its anchor block in that order (a hidden card still anchors, so hiding a card does not move the block), pins in the
 *  theme's order among themselves. */
export function cardsSequence<C extends { key: string }>(all: readonly C[], visible: (key: string) => boolean, pinned: readonly Pinned[]): (C | Pinned)[] {
  const lastOf = new Map<string, number>();
  all.forEach((c, i) => lastOf.set(blockOfCard(c.key), i));
  const at = (p: Pinned): number => {
    for (const b of p.after) {
      const i = lastOf.get(b);
      if (i !== undefined) return i;
    }
    return -1;
  };
  const pins = pinned.map((p) => ({ p, i: at(p) }));
  const out: (C | Pinned)[] = pins.filter((x) => x.i < 0).map((x) => x.p);
  all.forEach((c, i) => {
    if (visible(c.key)) out.push(c);
    for (const x of pins) if (x.i === i) out.push(x.p);
  });
  return out;
}
export const isPinned = (x: { key: string } | Pinned): x is Pinned => 'after' in x && 'block' in x;

// ---- the screen handed back to the kit (<Composed>)

/** Each web widget as a card of its own, an instance of the kit's family (catalogue BLOCK_FAMILIES: `home.url-widget:`
 *  + the widget's 8-character id, widgets/model.ts): the person orders each, and none remounts when another goes. The
 *  theme places the family's anchor (URL_WIDGETS_BLOCK); only Home's own arrangement names instances. */
export const URL_WIDGET_PREFIX = 'home.url-widget:';
export const urlWidgetBlock = (id: string): string => `${URL_WIDGET_PREFIX}${id}`;

/** One entry of a slot as the kit reads it. */
export interface Entry {
  block: string;
  size: string;
}

/** The lead and cards of a screen that draws only `ids` (the skeleton, the read error, a shared empty realm): each where
 *  the theme put it, an always-drawn one it left out in the lead at FULL's place, any other it left out not at all. */
export function stateEntries(t: HomeTemplate, screen: HomeScreen, ids: readonly string[]): { lead: Entry[]; cards: Entry[] } {
  return {
    lead: leadOrder(t, screen)
      .filter((block) => ids.includes(block))
      .map((block) => ({ block, size: 'default' })),
    cards: t.cards.filter((p) => ids.includes(p.block)).map((p) => ({ block: p.block, size: p.size })),
  };
}

/** Home's own arrangement of one screen, as handed to the kit (Composed `arrangement`, which checks it against the
 *  catalogue): the theme's screen (variant, columns, density, the header, notice and faq slots) with its lead and cards
 *  replaced by what Home draws (the theme's order with the person's Customize on top, the always-drawn blocks put
 *  back). Read leniently: a value the kit would not take reads "default". Home's screens hold no nests. */
export function givenScreen(raw: Readonly<Record<string, unknown>>, screen: HomeScreen, lead: readonly Entry[], cards: readonly Entry[]): GivenArr {
  const views = isObj(raw.views) ? raw.views : {};
  const main = isObj(views.main) ? views.main : {};
  const sc = isObj(main[screen]) ? main[screen] : {};
  const pick = <T,>(v: unknown, allowed: readonly T[]): T => (allowed.includes(v as T) ? (v as T) : allowed[0]!);
  const entry = (e: Entry): SlotEntry => ({ block: e.block, size: e.size as SlotEntry['size'], params: 'default' });
  const slots: Record<string, SlotEntry[]> = {};
  if (isObj(sc.slots)) for (const [k, list] of Object.entries(sc.slots)) if (Array.isArray(list)) slots[k] = list.filter((p): p is Placement => isObj(p) && typeof p.block === 'string' && typeof p.size === 'string' && SIZE.test(p.size)).map(entry);
  return {
    variant: typeof sc.variant === 'string' ? sc.variant : 'default',
    detail: pick(sc.detail, ['default', 'side', 'replace'] as const),
    columns: pick(sc.columns, ['default', 1, 2, 3, 4] as const),
    density: pick(sc.density, ['default', 'normal', 'compact'] as const),
    slots: { ...slots, lead: lead.map(entry), cards: cards.map(entry) },
    nested: {},
  };
}
