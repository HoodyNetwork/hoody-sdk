// The catalogues a v3 document is checked against, by catalogue version (cv). The current catalogue (cv 3) is built
// from catalogue.gen.json (measured from the page manifests, shell/nav.ts and kit/icons.tsx by measure.test.ts;
// runtime data only, 10,894 B: the false-positive corpus is built by text.test.ts from the strings files and never
// shipped) plus the page specs and blocks below (from home/view.tsx, programs/view.tsx, apps/launch/AppsSection.tsx,
// computers/view.tsx, computers/parts/DetailView.tsx) and the tiles (tiles.ts). cv 2 is the same without tiles and own
// data; both ship (SHIPPED), with the step from 2 to 3. The tests hand the reader a cv 1 fixture through its
// catalogue-set argument (cv1.fixture.ts).
import gen from './catalogue.gen.json';
import { TILE_IDS } from './tiles';

export const LOCALES = ['en', 'ar', 'de', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'pt-BR', 'tr', 'zh-Hans'] as const;
export const SIZE_CLASSES = ['xs', 's', 'm', 'l', 'xl', 'full'] as const;
export type SizeClass = (typeof SIZE_CLASSES)[number];
export const DENSITIES = ['normal', 'compact'] as const;
export const SPACINGS = ['regular', 'roomy'] as const;
export const HINTS = ['none', 'notice', 'approval', 'payment', 'identity'] as const;

/** A region id IS its CSS grid-area name (AppShell.module.css:8-17). `skip`, the tab bar, the drawer and the
 *  overlay/sheet dock are outside the grid. */
export const REGION_IDS = ['notice', 'side', 'top', 'line', 'main', 'dock'] as const;
/** The top bar's zones; `account` is a zone (TopBar.tsx:153-154), not a region. */
export const ZONE_IDS = ['brand', 'context', 'palette', 'actions', 'account'] as const;
export const SHELL_IDS = ['sidebar', 'simple'] as const;
/** `strip`: the nav drawn as a horizontal bar of entries; the bottom tab bar is not a nav mode but the per-tier
 *  `tabbar`. */
export const NAV_MODES = ['list', 'rail', 'strip', 'menu', 'tabs', 'none'] as const;
export const TABBAR_MODES = ['tabs', 'none'] as const;
export const ASK_MODES = ['sheet', 'overlay', 'push', 'page', 'none'] as const;
export const TIER_IDS = ['phone', 'tablet', 'desktop', 'wide'] as const;
export const STATE_IDS = ['rail', 'focus', 'focusPinned'] as const;
/** Tier edges in px (AppShell.tsx:160-162 and the 768 phone media). The contract fixes each edge at `def` (FULL's
 *  value), so a document can't move them while the CSS and the useMedia calls key on these fixed widths.
 *  `min`/`max`/`step` are the ranges a movable edge would take once those key on the resolved tier; nothing reads
 *  them yet and they are estimates. */
export const EDGES = {
  tablet: { def: 768, min: 600, max: 1024, step: 8 },
  desktop: { def: 1280, min: 1024, max: 1440, step: 8 },
  wide: { def: 1560, min: 1360, max: 1920, step: 8 },
} as const;
/** Geometry tokens (tokens.css:681-746) with ranges and steps (px). */
export const TOKENS = {
  'sidebar-w': { def: 240, min: 200, max: 360, step: 4 },
  'sidebar-w-collapsed': { def: 56, min: 48, max: 72, step: 4 },
  'topbar-h': { def: 56, min: 44, max: 80, step: 4 },
  'rail-w': { def: 280, min: 240, max: 360, step: 4 },
  'content-max': { def: 1600, min: 960, max: 2400, step: 40 },
  'content-max-centered': { def: 1440, min: 960, max: 2400, step: 40 },
} as const;

/** Kit templates: real slot names from the kit props (Layouts.tsx DashboardPage :871, TablePage :192 incl. `stats`
 *  :181, DetailPage :318; ListDetailPage.tsx:42-70 incl. `banner` and `detailFooter`, the pane's sticky footer that
 *  replaces a nested DetailPage's `footer`), plus Dashboard `lead` (Home's state blocks, chooser, held setup, Needs
 *  you and Welcome keep their place before the cards). ListDetail's `toolbar` and `views` are
 *  not slots here: no block fills `toolbar` today and `views` is navigation the page draws (route precedence). */
export const TEMPLATES = {
  dashboard: { slots: ['header', 'notice', 'lead', 'cards', 'faq'], variants: ['grid', 'ordered', 'centered'], detail: false, columns: true },
  'list-detail': { slots: ['header', 'banner', 'list', 'detailFooter', 'faq'], variants: ['side', 'fill'], detail: true, columns: false },
  table: { slots: ['header', 'notice', 'stats', 'table', 'faq'], variants: ['plain'], detail: false, columns: false },
  detail: { slots: ['header', 'banner', 'notice', 'tabs', 'main', 'aside', 'footer', 'faq'], variants: ['aside', 'plain'], detail: false, columns: false },
  // The templates no page arranges yet (each page names one in PAGE_SPECS when it is made composable). SettingsPage
  // (Layouts.tsx SettingsPage: `sections` each a block, its list beside them as a rail or a strip above them),
  // WizardPage (`main` = its children; `stepped` = the page's steps, `flow` = one column with the aside beside it),
  // CanvasPage (Board: the tiles' preset, board/model/geom.ts Preset) and RailPane (the left rail of Mail and AI:
  // the nav under the head or at the bottom; the full-screen strip is the page's, by width).
  settings: { slots: ['header', 'notice', 'sections', 'summary', 'faq', 'footer'], variants: ['rail', 'strip'], detail: false, columns: false },
  wizard: { slots: ['header', 'notice', 'summary', 'main', 'footNote', 'footer', 'faq', 'aside'], variants: ['stepped', 'flow'], detail: false, columns: false },
  canvas: { slots: ['tiles'], variants: ['one', 'two-side', 'one-two', 'grid'], detail: false, columns: false },
  'rail-pane': { slots: ['head', 'nav', 'main', 'foot'], variants: ['nav-top', 'nav-bottom'], detail: false, columns: false },
} as const;
export type TemplateId = keyof typeof TEMPLATES;

/** `hand`: a hand-written screen, so the document can only say "default" there (Programs' Ports screen;
 *  the Apps Inspector nested in Apps' ListDetail, AppsSection.tsx:374). A catalogue marker only: the contract writes
 *  it as const "default". */
export type Hand = { template: 'hand' };
export type NestSpec = { template: TemplateId } | Hand;
/** One screen of one view: its template and the templates nested in it, or `hand`. */
export type ScreenSpec = { template: TemplateId; nested: Readonly<Record<string, NestSpec>> } | Hand;
/** How a page's route names its view (the route wins over the theme). `implicit`: one-shot deep-link keys that imply a
 *  view (consumed by the page: route.ts consumeKey keeps the view they implied). Only keys a page reads to pick or
 *  open something in that view; Apps' `appsel`/`launch` are not here (apps links carry tab=apps,
 *  apps/links.pure.ts:21-25, so a leftover one never reopens Apps). */
export interface RouteSpec {
  /** `param`: the view is a query parameter (Programs `tab`); `subpath`: the first segment below the page path
   *  (Computers `/computers/servers`, view.tsx:51,328). */
  by: { param: string } | { subpath: true };
  values: Readonly<Record<string, string | null>>;
  /** Written when the person chooses (or a consumed key implied) the page's default view while the theme's default
   *  view is another one (Programs tab=running; Computers view=computers), so the choice survives a reload. */
  explicitDefault: { param: string; value: string };
  implicit: readonly { key: string; view: string }[];
}
/** Which screen of a view is drawn, by the page's facts, first match wins (`when: null` always matches). Home:
 *  setup mode draws the setup screen; Computers: no computers draws the table screen (its zero state) even with a
 *  selection (view.tsx:493 before :538), a selection draws the item screen. */
export type ScreenRules = Readonly<Record<string, readonly { when: string | null; screen: string }[]>>;
export interface PageSpec {
  defaultView: string;
  views: Readonly<Record<string, Readonly<Record<string, ScreenSpec>>>>;
  route: RouteSpec | null;
  screens: ScreenRules;
}

export interface BlockSpec {
  id: string;
  page: string;
  /** "<view>/<screen>[/<nest>]" addresses the block may sit in. */
  at: readonly string[];
  slots: readonly string[];
  sizes: readonly SizeClass[];
  defaultAt: string;
  defaultSlot: string;
  defaultSize: SizeClass;
  nameKey: string;
  hint: (typeof HINTS)[number];
  /** Error visibility: the block may be moved (to another of its `slots`) or resized (to another of its `sizes`) but
   *  never left out of a template the document writes out at one of its `at` addresses (read.ts checkRequired:
   *  proposal `required`, stored put back at FULL's place). */
  required: boolean;
  /** The place of this tile of the document (`tile-1`). FULL never holds one, and no migration places one: only a
   *  document with the tile in its `tiles` does (tilesRead.ts). */
  tile?: string;
}

export interface Catalogue {
  cv: number;
  /** Whether a document of this cv has `tiles` and `own` (from cv 3). */
  tiles: boolean;
  /** The shell's region ids at this cv (a region a later cv removes is migrated: MIGRATIONS removedRegions). */
  regionIds: readonly string[];
  pageIds: readonly string[];
  destinationIds: readonly string[];
  labelKeys: readonly string[];
  iconIds: readonly string[];
  pages: Readonly<Record<string, PageSpec>>;
  blocksByPage: Readonly<Record<string, readonly BlockSpec[]>>;
  /** The Hub's own blocks alone, where `blocksByPage` has the tiles' places too (hubBlocks). */
  hubBlocksByPage?: Readonly<Record<string, readonly BlockSpec[]>>;
}

const HAND: Hand = { template: 'hand' };
const LD: ScreenSpec = { template: 'list-detail', nested: { detail: { template: 'detail' } } };
/** Apps: ListDetail `side` whose detail is the Inspector, one hand-written component (AppsSection.tsx:374-396), and
 *  whose `detailFooter` is InspectorFooter (:372). */
const LD_APPS: ScreenSpec = { template: 'list-detail', nested: { detail: HAND } };
const TABLE: ScreenSpec = { template: 'table', nested: {} };
const DASH: ScreenSpec = { template: 'dashboard', nested: {} };
const ALWAYS = (screen: string) => ({ when: null, screen });
export const PAGE_SPECS: Readonly<Record<string, PageSpec>> = {
  // Home's setup mode and its dashboard are two screens of one view: the setup screen leads with Setup, then
  // Needs you (home/view.tsx:417-439); the dashboard screen with the chooser, held setup, Needs you and the bands.
  home: {
    defaultView: 'main',
    views: { main: { dashboard: DASH, setup: DASH } },
    route: null,
    screens: { main: [{ when: 'setup', screen: 'setup' }, ALWAYS('dashboard')] },
  },
  programs: {
    defaultView: 'running',
    views: { running: { main: LD }, apps: { main: LD_APPS }, ports: { main: HAND } },
    route: {
      by: { param: 'tab' },
      values: { running: null, apps: 'apps', ports: 'ports' },
      explicitDefault: { param: 'tab', value: 'running' },
      // programs/view.tsx: ?sel= opens a program, ?new= (the address before ?win=keep) opens Keep a program running and is consumed (keep/Keep.tsx).
      implicit: [
        { key: 'sel', view: 'running' },
        { key: 'new', view: 'running' },
      ],
    },
    screens: {},
  },
  computers: {
    defaultView: 'computers',
    views: { computers: { table: TABLE, item: LD }, servers: { main: TABLE }, projects: { main: TABLE } },
    route: {
      by: { subpath: true },
      values: { computers: null, servers: 'servers', projects: 'projects' },
      explicitDefault: { param: 'view', value: 'computers' },
      // ?sel= selects, ?new= / ?get= open Get a computer (consumed, view.tsx:279-288), ?alias= opens an alias.
      implicit: [
        { key: 'sel', view: 'computers' },
        { key: 'new', view: 'computers' },
        { key: 'get', view: 'computers' },
        { key: 'alias', view: 'computers' },
      ],
    },
    screens: { computers: [{ when: 'empty', screen: 'table' }, { when: 'sel', screen: 'item' }, ALWAYS('table')] },
  },
};

export type B = [id: string, at: string | string[], slot: string | string[], size?: SizeClass, sizes?: SizeClass[], hint?: BlockSpec['hint'], required?: 'required'];
/** Every card size, xs (the compact form, kit/layouts/footprint.ts FOOTPRINT_XS_MAX) to the whole row. */
export const ALL: SizeClass[] = [...SIZE_CLASSES];
export const blocks = (page: string, rows: B[]): BlockSpec[] =>
  rows.map(([id, at, slot, size = 'full', sizes, hint = 'none', required]) => {
    const ats = Array.isArray(at) ? at : [at];
    const slots = Array.isArray(slot) ? slot : [slot];
    return { id: `${page}.${id}`, page, at: ats, slots, sizes: sizes ?? [size], defaultAt: ats[0]!, defaultSlot: slots[0]!, defaultSize: size, nameKey: `${page}:block.${id}`, hint, required: required === 'required' };
  });
/** A required state block: today in `lead` at full width; it may move to `cards` and take any size from `m` up, so
 *  a theme can rearrange it but it stays readable. */
const STATE_SLOTS = ['lead', 'cards'];
const STATE_SIZES: SizeClass[] = ['m', 'l', 'xl', 'full'];

/** A Widget size as a size class: `l` spans the whole row (home/parts/footprints.ts footprintOfSize). */
const sizeOf = (s: string): SizeClass => (s === 'l' ? 'full' : s === 'm' ? 'm' : 's');
export const D = 'main/dashboard';
const S = 'main/setup';
/** Home's own cards' places among the page cards (home/parts/contributions.tsx ORDER, browser page) and the web
 *  widgets' (home/widgets/store.ts ORDER); v3.test.ts pins both against the code. */
export const HOME_CARD_ORDER: Readonly<Record<string, number>> = { actions: 15, realms: 60, keys: 70, 'url-widgets': 200 };
/** The cards slot in today's draw order (home/logic.ts arrange: by `order`, then by `<page>:<id>` key; measure.test.ts
 *  pins that no two share an order): the install
 *  offer first (view.tsx displayCards), then the page cards and Home's own cards interleaved. */
const cardRows: B[] = [
  ...gen.widgets.map((w): [B, number, string] => [[`w-${w.page}-${w.id}`, D, 'cards', sizeOf(w.size), ALL], w.order, `${w.page}:${w.id}`]),
  ...(['actions', 'realms', 'keys'] as const).map((id): [B, number, string] => [[id, D, 'cards', 's', ALL], HOME_CARD_ORDER[id]!, `home:${id}`]),
  [['url-widgets', D, 'cards', 's', ALL] as B, HOME_CARD_ORDER['url-widgets']!, 'home:url-widgets'] as [B, number, string],
]
  // A machine key: compared by code unit (no two cards share an order today, so the tie order is never drawn).
  .sort((a, b) => a[1] - b[1] || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0))
  .map(([row]) => row);
/** The places of a document's tiles on one page: a card of any size, wherever its cards go. */
const tilePlaces = (page: string, at: string): BlockSpec[] => blocks(page, TILE_IDS.map((id): B => [id, at, 'cards', 's', ALL])).map((b, i) => ({ ...b, tile: TILE_IDS[i]! }));
// Catalogue order is FULL's order in each slot (documents.ts templateArr), so it is today's draw order on both screens.
const BLOCKS: Record<string, BlockSpec[]> = {
  home: blocks('home', [
    // Every page header is required: it is the page's h1 and its primary action.
    ['header', [D, S], 'header', 'full', undefined, 'none', 'required'],
    ['bands', [D, S], 'notice', 'full', undefined, 'notice'],
    // The dashboard screen's states before a mode is known or when nothing else can be said (view.tsx:244-255,
    // 329): the skeleton (with the checking availability and held setup), the unreadable list (held setup + the
    // error), and a shared session's empty realm. Each draws alone; the rest of the screen stays empty then.
    // Required (never left out): loading, error, setup-error, empty-realm.
    ['loading', D, STATE_SLOTS, 'full', STATE_SIZES, 'none', 'required'],
    ['error', D, STATE_SLOTS, 'full', STATE_SIZES, 'notice', 'required'],
    ['shared-empty', D, 'lead'],
    ['chooser', D, 'lead'],
    // Required too: a setup send that may have gone through keeps its band and its warned Stop tracking (HeldSetup),
    // and the setup panel carries the setup read error.
    ['held-setup', D, 'lead', 'full', undefined, 'notice', 'required'],
    // Setup mode (view.tsx:333-334, Setup :363-439): its panel with the redeemed receipt, the availability band or the
    // setup read error, then Needs you, then Welcome and How Hoody fits together.
    ['setup', S, 'lead', 'full', undefined, 'none', 'required'],
    ['needs-you', [D, S], 'lead', 'full', undefined, 'approval'],
    // Ready / pick-one / empty-realm (Body, view.tsx:337-354): after Needs you, in today's order.
    ['setup-error', D, STATE_SLOTS, 'full', STATE_SIZES, 'notice', 'required'],
    ['availability-replacing', D, 'lead', 'full', undefined, 'notice'],
    ['availability-reserved', D, 'lead', 'full', undefined, 'payment'],
    ['empty-realm', D, STATE_SLOTS, 'full', STATE_SIZES, 'none', 'required'],
    // Start here: a new account's three steps, above the Welcome (on the setup screen it stands inside `setup`).
    ['start', D, 'lead'],
    ['welcome', [D, S], 'lead'],
    // The Ask strip: drawn where the Welcome would be once it is hidden (view.tsx Dashboard), before the cards.
    ['ask', D, 'lead'],
    ['fits', S, 'cards', 'full', ALL],
    ['install', D, 'cards', 'full', ALL],
    ...cardRows,
    ['faq', [D, S], 'faq'],
  ]),
  // The Ports screen and the Apps Inspector are hand-written (`hand`), so neither has blocks here. The pane's footers
  // are `detailFooter`.
  programs: blocks('programs', [
    ['header', ['running/main', 'apps/main'], 'header', 'full', undefined, 'none', 'required'],
    ['running-list', 'running/main', 'list'],
    ['program-footer', 'running/main', 'detailFooter'],
    ['faq', 'running/main', 'faq'],
    ['program-header', 'running/main/detail', 'header', 'full', undefined, 'none', 'required'],
    // Today both lines open the detail body, the sandbox wait before the problem (parts/Detail.tsx:218-233); a theme
    // may move them to the banner / notice slots, never leave them out (why the actions wait; why the program stopped).
    ['program-wait', 'running/main/detail', ['main', 'notice'], 'full', undefined, 'notice', 'required'],
    ['program-problem', 'running/main/detail', ['main', 'banner'], 'full', undefined, 'notice', 'required'],
    ['program-main', 'running/main/detail', 'main'],
    // The DetailPage's own footer: drawn only by a host with no pane (parts/Detail.tsx:213-214).
    ['program-actions', 'running/main/detail', 'footer'],
    ['apps-list', 'apps/main', 'list'],
    ['apps-footer', 'apps/main', 'detailFooter'],
  ]),
  computers: blocks('computers', [
    ['header', ['computers/table', 'computers/item', 'servers/main', 'projects/main'], 'header', 'full', undefined, 'none', 'required'],
    ['held', ['computers/table', 'computers/item'], ['notice', 'banner'], 'full', undefined, 'notice'],
    ['stats', 'computers/table', 'stats'],
    // With no computers the table screen is drawn even under ?sel= (screens rule `empty`), and this block draws the
    // zero state in the table's place (view.tsx:493-499: ZeroState, no stats strip).
    ['table', 'computers/table', 'table'],
    ['faq', ['computers/table', 'computers/item', 'servers/main', 'projects/main'], 'faq'],
    ['list', 'computers/item', 'list'],
    ['detail-header', 'computers/item/detail', 'header', 'full', undefined, 'none', 'required'],
    // The computer's lifecycle notice (parts/DetailView.tsx `notice={banner}`): a sent change whose outcome is not known
    // yet with its Check and Dismiss, or a failed / not sent one. Required, as Home's held setup.
    ['detail-notice', 'computers/item/detail', 'notice', 'full', undefined, 'notice', 'required'],
    ['tab-overview', 'computers/item/detail', 'tabs'],
    ['tab-connect', 'computers/item/detail', 'tabs'],
    ['tab-permissions', 'computers/item/detail', 'tabs'],
    ['tab-ports', 'computers/item/detail', 'tabs'],
    ['tab-desktop', 'computers/item/detail', 'tabs'],
    ['tab-network', 'computers/item/detail', 'tabs'],
    ['tab-run', 'computers/item/detail', 'tabs'],
    ['tab-programs', 'computers/item/detail', 'tabs'],
    ['tab-backups', 'computers/item/detail', 'tabs'],
    ['tab-storage', 'computers/item/detail', 'tabs'],
    ['servers-table', 'servers/main', 'table'],
    ['projects-note', 'projects/main', 'notice', 'full', undefined, 'notice'],
    ['projects-table', 'projects/main', 'table'],
  ]),
};

export const NAV_GROUPS = ['main', 'build', 'account', 'help'] as const;
export type NavGroupId = (typeof NAV_GROUPS)[number];
/** The four group labels as the sidebar draws them (Sidebar.tsx:241-243,348): `main` and `help` come from
 *  shell/navigation/strings.*.json (`workspace`, `help`); `account` from shell/strings (`nav.group.account`); `build` is
 *  dynamic (`nav.group.buildOn` with the computer's name, or `nav.group.buildNone`), so its key names that rule. */
export const GROUP_LABEL_KEYS: Readonly<Record<NavGroupId, string>> = {
  main: 'shell-navigation:workspace',
  build: 'shell:nav.group.build',
  account: 'shell:nav.group.account',
  help: 'shell-navigation:help',
};
export interface NavEntry {
  id: string;
  icon: string;
  labelKey: string;
  group: string;
}
export const NAV_ENTRIES: readonly NavEntry[] = gen.nav;

/** cv 2: the Hub's own blocks alone. */
export const CV2: Catalogue = {
  cv: 2,
  tiles: false,
  regionIds: REGION_IDS,
  pageIds: gen.pageIds,
  destinationIds: [...gen.destinations.nav, ...gen.destinations.commands],
  labelKeys: gen.labelKeys,
  iconIds: gen.iconNames,
  pages: PAGE_SPECS,
  blocksByPage: BLOCKS,
};
let withTiles: Catalogue['blocksByPage'] | undefined;
/** cv 3: the same, with tiles and own data; Home's dashboard has a place for each tile. The places are made when they are
 *  first asked for: drawing Full reads the Hub's own blocks alone, so its start does not pay for them (bootCost.test.ts). */
export const CURRENT: Catalogue = {
  ...CV2,
  cv: 3,
  tiles: true,
  hubBlocksByPage: BLOCKS,
  get blocksByPage() {
    return (withTiles ??= { ...BLOCKS, home: [...BLOCKS.home!, ...tilePlaces('home', D)] });
  },
};
export type BlocksOf = (cat: Catalogue) => Catalogue['blocksByPage'];
/** The Hub's own blocks of a catalogue, by page: every block but the tiles' places. */
export const hubBlocks: BlocksOf = (cat) => cat.hubBlocksByPage ?? cat.blocksByPage;
/** Every block, with the tiles' places. */
export const allBlocks: BlocksOf = (cat) => cat.blocksByPage;

export const CATALOGUE_VERSION = CURRENT.cv;

/** Migration steps, cv n -> n+1: block renames and removals (removed: refused `id` in proposal mode, skipped
 *  `removed` in stored mode), and removed shell regions (the only shell fallback; a tier or state
 *  naming one is refused `id` in proposal mode and falls back to "inherit" in stored mode). Keys added since n get
 *  their sentinel (fillToContract). */
export interface Migration {
  from: number;
  renameBlocks: Readonly<Record<string, string>>;
  removedBlocks: readonly string[];
  removedRegions: readonly string[];
}

/** The catalogue versions a reader accepts and the migration chain between them; the last version is the current
 *  one. */
export interface CatalogueSet {
  catalogues: Readonly<Record<number, Catalogue>>;
  migrations: readonly Migration[];
}
/** From cv 2 to 3 nothing is renamed or removed: the document gets an empty `tiles` and `own` (fillToContract). */
export const FROM_CV2: Migration = { from: 2, renameBlocks: {}, removedBlocks: [], removedRegions: [] };
/** What ships. A later cv adds its predecessor here with the migration from it. */
export const SHIPPED: CatalogueSet = { catalogues: { [CV2.cv]: CV2, [CURRENT.cv]: CURRENT }, migrations: [FROM_CV2] };

/** The catalogue of `cv` in `set` (own keys only: a cv is a number from a document). */
export const catalogueAt = (set: CatalogueSet, cv: number): Catalogue | undefined => (Object.hasOwn(set.catalogues, cv) ? set.catalogues[cv] : undefined);
/** A migration's new name for `id` (own keys only: a block id is a document's text). */
export const renamed = (m: Migration, id: string): string => (Object.hasOwn(m.renameBlocks, id) ? m.renameBlocks[id]! : id);

export function blockIds(cat: Catalogue, blocksOf: BlocksOf = allBlocks): Set<string> {
  return new Set(Object.values(blocksOf(cat)).flatMap((l) => l.map((b) => b.id)));
}

/** The Hub's own block ids a document of `cv` knew, under their CURRENT names: renamed through the migration chain,
 *  removed ones dropped. A current block outside this set is new since `cv` (normalize gives it FULL's place); one
 *  inside it that the document left out stays hidden, whatever it is called now. */
export function knownBlocksAsCurrent(cv: number, set: CatalogueSet = SHIPPED): Set<string> {
  let ids = blockIds(catalogueAt(set, cv) ?? CURRENT, hubBlocks);
  for (let c = cv; c < CURRENT.cv; c++) {
    const m = set.migrations.find((x) => x.from === c);
    if (!m) break;
    ids = new Set([...ids].map((id) => renamed(m, id)).filter((id) => !m.removedBlocks.includes(id)));
  }
  return ids;
}
/** The blocks a document may move or resize but never leave out (BlockSpec.required). */
export function requiredBlocks(cat: Catalogue): BlockSpec[] {
  return Object.values(hubBlocks(cat)).flatMap((l) => l.filter((b) => b.required));
}
export function blockOf(cat: Catalogue, id: string): BlockSpec | undefined {
  for (const l of Object.values(hubBlocks(cat))) for (const b of l) if (b.id === id) return b;
  // Not one of the Hub's own: the place of a tile, or none.
  return cat.hubBlocksByPage && Object.values(cat.blocksByPage).flat().find((b) => b.tile && b.id === id);
}

/** A family of per-item blocks: a person's own items that a page draws one block each (Home's web widgets). A theme
 *  document never names an item: it places the family's `anchor` (a catalogue block), which stands for all of them, so
 *  the contract and the reader are unchanged. A page's own arrangement (Composed `arrangement`: the theme's with the
 *  person's choices on it) may name items as `<prefix><item>`; each is checked here: `item` must match, and the
 *  instance sits only where its anchor may (the anchor's addresses, slots and sizes). */
export interface BlockFamily {
  anchor: string;
  prefix: string;
  item: RegExp;
}
export const BLOCK_FAMILIES: readonly BlockFamily[] = [
  // Home's web widgets (pages/home/widgets/model.ts ID: 8 of [0-9a-z]; pinned in annotate's family test).
  { anchor: 'home.url-widgets', prefix: 'home.url-widget:', item: /^[0-9a-z]{8}$/ },
];

/** A block of `cat`, or an instance of a family (its anchor's spec under the instance id, never required); undefined
 *  for any other id, an item that does not match, or a family whose anchor `cat` lacks. */
export function pageBlockOf(cat: Catalogue, id: string): BlockSpec | undefined {
  const own = blockOf(cat, id);
  if (own) return own;
  for (const f of BLOCK_FAMILIES) {
    if (!id.startsWith(f.prefix)) continue;
    const anchor = blockOf(cat, f.anchor);
    return anchor && f.item.test(id.slice(f.prefix.length)) ? { ...anchor, id, required: false } : undefined;
  }
  return undefined;
}
