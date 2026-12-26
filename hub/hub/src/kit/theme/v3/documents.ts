// FULL and SIMPLE as v3 documents, generated from the catalogue (FULL: every block at its default place, the nav
// from shell/nav.ts NAV_PLACE, the shell as AppShell draws it, written out), and the built-in shells. A leaf
// "default" in FULL (variant, detail, columns, density, size, params) means the kit template's own value; a
// structural "default" anywhere else means FULL's subtree (normalize expands only those). Neither document says
// "account": it is a user's own choice, expanded at resolve.
import { CURRENT, EDGES, GROUP_LABEL_KEYS, hubBlocks, NAV_ENTRIES, NAV_GROUPS, TEMPLATES, TOKENS, type Catalogue, type NestSpec, type TemplateId } from './catalogue';
import { copyJson, type Json } from './walk';

type O = Record<string, Json>;
const ALL_ZONES = ['brand', 'context', 'palette', 'actions', 'account'];
const WIDE_AREAS = [['notice', 'notice', 'notice'], ['side', 'top', 'top'], ['side', 'line', 'line'], ['side', 'main', 'dock']];
const WIDE_COLS = [{ runtime: 'sidebar' }, 'fr', { runtime: 'dock' }];
const ROWS = ['auto', { token: 'topbar-h' }, 'auto', 'fr'];

/** FULL's shell: AppShell's grid in every tier and state, written out. {runtime: sidebar} resolves to the collapsed width while the
 *  rail applies (so states.rail is "inherit"); {runtime: dock} is var(--dock-cur) only while Ask is open AND the tier's
 *  ask is push AND no focus state is on, else 0. */
export const FULL_SHELL: Json = {
  edges: Object.fromEntries(Object.entries(EDGES).map(([n, r]) => [n, r.def])),
  tiers: {
    phone: { areas: [['notice'], ['top'], ['line'], ['main']], cols: ['fr'], rows: ROWS, ask: 'sheet', navAt: 'drawer', railDefault: 'default', nav: 'list', tabbar: 'tabs', topbar: ALL_ZONES, sticky: [] },
    tablet: { areas: WIDE_AREAS, cols: WIDE_COLS, rows: ROWS, ask: 'overlay', navAt: 'inline', railDefault: 'collapsed', nav: 'list', tabbar: 'none', topbar: ALL_ZONES, sticky: [] },
    desktop: { areas: WIDE_AREAS, cols: WIDE_COLS, rows: ROWS, ask: 'push', navAt: 'inline', railDefault: 'expanded', nav: 'list', tabbar: 'none', topbar: ALL_ZONES, sticky: [] },
    wide: 'inherit',
  },
  states: {
    rail: 'inherit',
    focus: { areas: [['main']], cols: ['fr'], rows: ['fr'] },
    focusPinned: { areas: [['notice'], ['main']], cols: ['fr'], rows: ['auto', 'fr'] },
  },
};

/** The `simple` shell is Full's grid. The sidebar starts folded on tablets as in Full: open, it leaves the AI panel under
 *  its own minimum width on an upright tablet. */
export const BUILTIN_SHELLS: Readonly<Record<string, Json>> = { sidebar: FULL_SHELL, simple: FULL_SHELL };

export const FULL_TOKENS: Json = Object.fromEntries(Object.entries(TOKENS).map(([n, r]) => [n, r.def]));

/** A template arrangement with every block of `address` at its slot there, in catalogue order (no tile: they are a
 *  person's own). */
function templateArr(cat: Catalogue, page: string, address: string, template: TemplateId, nested: Readonly<Record<string, NestSpec>>): Json {
  const t = TEMPLATES[template];
  const here = (hubBlocks(cat)[page] ?? []).filter((b) => b.at.includes(address));
  const slotOf = (b: (typeof here)[number]) => (address === b.defaultAt ? b.defaultSlot : b.slots.find((x) => (t.slots as readonly string[]).includes(x)));
  const slots: O = {};
  for (const s of t.slots) slots[s] = here.filter((b) => slotOf(b) === s).map((b) => ({ block: b.id, size: 'default', params: 'default' }));
  return {
    variant: 'default',
    detail: 'default',
    columns: 'default',
    density: 'default',
    slots,
    nested: Object.fromEntries(Object.entries(nested).map(([n, s]) => [n, s.template === 'hand' ? 'default' : templateArr(cat, page, `${address}/${n}`, s.template, {})])),
  };
}

/** FULL's arrangement of one page ("default": a page the catalogue does not arrange). */
export function fullPage(cat: Catalogue, id: string): Json {
  const spec = cat.pages[id];
  if (!spec) return 'default';
  const views: O = {};
  for (const [v, screens] of Object.entries(spec.views)) {
    const sc: O = {};
    for (const [s, ss] of Object.entries(screens)) sc[s] = ss.template === 'hand' ? 'default' : templateArr(cat, id, `${v}/${s}`, ss.template, ss.nested);
    views[v] = sc;
  }
  return { view: spec.defaultView, views };
}

export function fullPages(cat: Catalogue): O {
  return Object.fromEntries(cat.pageIds.map((id) => [id, fullPage(cat, id)]));
}

export function fullNav(): Json {
  return {
    groups: NAV_GROUPS.map((g) => ({ label: { key: GROUP_LABEL_KEYS[g] }, entries: NAV_ENTRIES.filter((e) => e.group === g).map((e) => ({ id: e.id, label: 'default', icon: 'default' })) })).filter(
      (g) => g.entries.length > 0,
    ),
    more: 'drawer',
    drawerCols: 'auto',
    // The phone tab bar as BottomNav.tsx BOTTOM_TABS draws it (v3.test.ts pins the two equal); Bots' waiting mark in
    // its own row as today (the waiting chip is new, so FULL does not draw it).
    tabs: ['home', 'ai', 'computers', 'bots'],
    marks: { bots: 'row', counts: 'number' },
  };
}

/** The document's own part of a dashboard, empty: neither ready-made document has a tile. */
const noTiles = (cat: Catalogue): O => (cat.tiles ? { tiles: [], own: [] } : {});

export function buildFull(cat: Catalogue = CURRENT): Json {
  return {
    v: 3,
    cv: cat.cv,
    name: 'Full',
    reason: 'The Hub as it is drawn today.',
    look: { builtin: 'hoody' },
    nav: fullNav(),
    // density "default", not "normal": a global "normal" would beat every table's unmarked stored density (an entry a
    // mount wrote before the chosen mark existed: DataTable tableDensity), so FULL would redraw a person's compact table
    // normal. "default" leaves each table as it is without a theme.
    layout: { shell: FULL_SHELL, tokens: FULL_TOKENS, density: 'default', pages: fullPages(cat) },
    ...noTiles(cat),
  };
}

/** SIMPLE: the simple shell, a short nav, Home's dashboard with fewer cards; every other page as Full. */
export function buildSimple(cat: Catalogue = CURRENT): Json {
  const pages: O = Object.fromEntries(cat.pageIds.map((p) => [p, 'default']));
  const home = copyJson(fullPages(cat).home!) as unknown as { views: { main: { dashboard: { variant: string; slots: { cards: { block: string }[] } }; setup: Json } } };
  home.views.main.setup = 'default';
  const main = home.views.main.dashboard;
  main.variant = 'centered';
  main.slots.cards = main.slots.cards.filter((p) => ['home.install', 'home.w-computers-your-computer', 'home.w-bots-bots', 'home.w-mail-mail', 'home.url-widgets'].includes(p.block));
  pages.home = home as unknown as Json;
  const entry = (id: string) => ({ id, label: 'default', icon: 'default' });
  return {
    v: 3,
    cv: cat.cv,
    name: 'Simple',
    reason: 'A short menu and a calm Home for everyday use.',
    look: { builtin: 'hoody' },
    nav: {
      groups: [
        { label: { key: GROUP_LABEL_KEYS.main }, entries: ['home', 'ai', 'computers', 'files', 'bots', 'mail'].map(entry) },
        { label: { key: GROUP_LABEL_KEYS.account }, entries: ['billing', 'account'].map(entry) },
        { label: { key: GROUP_LABEL_KEYS.help }, entries: ['guide', 'support'].map(entry) },
      ],
      more: 'menu',
      drawerCols: 'auto',
      tabs: ['home', 'ai', 'computers', 'bots'],
      marks: { bots: 'row', counts: 'dot' },
    },
    layout: { shell: 'simple', tokens: 'default', density: 'default', pages },
    ...noTiles(cat),
  };
}
