// The areas of the left menu: which page stands under which question. One table for the strip, the panel and the
// phone's bar. A page the table does not name still gets a place (areaOf), so a new page is never without a link.
import type { PixelSignName } from '@kit';
import { FIRST_PAGE } from '@kit/firstPage';
import type { PageManifest } from '@kit/page';

export type AreaId = 'apps' | 'board' | 'work' | 'computers' | 'browsers' | 'files' | 'notes' | 'mail' | 'web' | 'account';

export interface AreaGroup {
  /** Its heading; the first group of an area may go without one. */
  readonly title?: 'on' | 'you' | 'help' | 'ways';
  /** It stands without a heading. */
  readonly bare?: boolean;
  readonly ids: readonly string[];
}
export interface Area {
  readonly id: AreaId;
  readonly sign: PixelSignName;
  readonly groups: readonly AreaGroup[];
  /** Pages the area's own things stand for: they belong here and can be pinned, but have no row. */
  readonly own?: readonly string[];
  /** Which of its rows go under "More in ..." first, only in a window too low for all of them (menuRoom.ts). In any other window
   *  every row stands open, in its group. */
  readonly fold?: readonly string[];
}

/** Rows that are no page of their own: a view of a page, or a second name of one. */
export const SERVERS = 'servers';
/** The Domains page hands over all addresses in one list: its own page is that list then. */
export const ONE_ADDRESS_LIST = Object.keys(import.meta.glob('../pages/domains/menuRows.ts')).length > 0;
export const BOARD_TOO = 'board-browsers';
/** A way to Notifications, Get notified: people look for it in their account. The place itself opens at the bell, which has the mark. */
export const NOTICE_SETTINGS = 'notice-settings';
/** The first steps of a new account, to be opened again: its page has no row of its own. */
export const TOUR = 'tour';
export const AGENTS = 'ai-agents';
/** "Workflows", with the loops beside them on its page; the to-dos of that page have a row of their own. */
export const AUTOMATIONS = 'ai-automations';
export const TODOS = 'ai-todos';
export const KNOWLEDGE = 'ai-knowledge';
export const AI_SETTINGS = 'ai-settings';
/** The list of all pages. What a person has hidden from the menu is found and shown again there. */
export const ALL_TOOLS = 'all-tools';

export const AREAS: readonly Area[] = [
  // The first page is the overview of AI & Bots (kit/firstPage.ts).
  { id: 'work', sign: 'bot', own: [FIRST_PAGE, 'ai', 'bots'], groups: [{ ids: ['feed', 'schedules', AUTOMATIONS, TODOS, AGENTS, KNOWLEDGE, AI_SETTINGS] }] },
  { id: 'computers', sign: 'computer', own: ['computers'], groups: [
    { bare: true, ids: [SERVERS] },
    { title: 'on', ids: ['programs', 'vms', 'scripts', 'logs'] },
  ] },
  { id: 'apps', sign: 'apps', own: ['apps'], groups: [] },
  { id: 'browsers', sign: 'window', own: ['browsers'], groups: [{ bare: true, ids: [BOARD_TOO] }] },
  { id: 'files', sign: 'folder', own: ['files'], groups: [] },
  { id: 'notes', sign: 'book', own: ['notes'], groups: [] },
  { id: 'mail', sign: 'mail', own: ['mail'], groups: [] },
  { id: 'web', sign: 'web', groups: [{ title: 'ways', ids: ['domains', 'tunnels'] }] },
  { id: 'account', sign: 'account', groups: [
    { title: 'you', ids: ['billing', 'account', 'keys', 'api', 'vault', NOTICE_SETTINGS, 'referrals'] },
    { title: 'help', ids: ['guide', TOUR, 'support', ALL_TOOLS] },
  ], fold: ['api', 'referrals', TOUR, ALL_TOOLS] },
  // No sign in the strip: the Board stands beside the logo (AreasStrip BoardLink), Notifications opens at the bell, Plans at its tile. None of these
  // has a list (standsAlone).
  { id: 'board', sign: 'board', own: ['board', 'notifications', 'plans'], groups: [] },
];

/** At most this many things stand below a page, and this many pins. */
export const THINGS_MAX = 5;
export const PINS_MAX = 5;

const PLACE = new Map<string, AreaId>(AREAS.flatMap((a) =>
  [...a.groups.flatMap((g) => g.ids), ...(a.own ?? [])].map((id) => [id, a.id] as const)));

const UNDER: Readonly<Record<string, AreaId>> = {
  tools: 'account', realms: 'account', dashboards: 'board', onboarding: 'account', market: 'computers',
};

/** The area a page belongs to. */
export function areaOf(page: PageManifest | undefined): AreaId {
  if (!page) return 'work';
  const place = PLACE.get(page.id) ?? UNDER[page.id];
  if (place) return place;
  return page.nav?.group === 'build' ? 'computers' : page.nav && page.nav.group !== 'main' ? 'account' : 'work';
}

/** The area with only the strip beside its pages: the Board and Notifications (its tabs) show themselves what a list would say
 *  again. */
export const standsAlone = (area: AreaId): boolean => area === 'board';

export const inTable =(id: string): boolean => PLACE.has(id);

/** The strip's width, and the open menu's: the strip and the panel. */
export const STRIP_W = 96;
export const AREAS_W = 386;
/** How much wider the strip is than when the menu's own width was first remembered (80): a remembered width is kept in that measure,
 *  so a wider strip never takes from the panel beside it. */
export const STRIP_GREW = STRIP_W - 80;
/** Below this window width the menu starts as the strip alone. */
export const AREAS_WIDE = '(min-width: 1001px)';
