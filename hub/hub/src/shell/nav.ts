// The sidebar's groups and order. This table fixes these numbers; a manifest's own
// nav.group/order only places pages this table does not know yet (a new page lands where it says
// until its row is added here).
import type { NavGroup, PageManifest } from '@kit/page';
import type { PixelSignName } from '@kit';

export const pageSign: Readonly<Partial<Record<string, PixelSignName>>> = {
  // The first page is the overview of AI & Bots; its id is still 'home' (kit/firstPage.ts).
  home: 'bot', plans: 'plans', ai: 'chat', bots: 'bot', feed: 'feed', schedules: 'schedule',
  files: 'folder', notes: 'book', mail: 'mail', domains: 'web', vault: 'lock',
  browsers: 'window', servers: 'server', computers: 'computer', apps: 'apps', programs: 'program', board: 'board',
  scripts: 'scripts', logs: 'logs', tunnels: 'tunnel', vms: 'vm',
  billing: 'wallet', support: 'headset', account: 'account', keys: 'key',
  api: 'api', notifications: 'bell', referrals: 'referrals', guide: 'guide',
};

export const PLANS_TAIL = '?view=plans#plans';

// Full uses four visible groups. The remaining rows belong to More tools, the
// account menu and the fixed foot. Only served manifests create links.
export const FULL_ROWS = [
  ['home', 'board'],
  ['ai', 'bots', 'feed', 'schedules'],
  ['files', 'notes', 'mail', 'vault'],
  ['computers', 'browsers', 'programs', 'domains'],
] as const;
export const TOOL_ROWS = ['scripts', 'logs', 'tunnels', 'vms'];
export const ACCOUNT_ROWS = ['account', 'keys', 'api', 'notifications', 'referrals'];
export const FOOT_ROWS = ['billing', 'guide', 'support'];
type Placement = Readonly<Record<string, { group: NavGroup; order: number }>>;
const place = (group: NavGroup, ids: readonly string[]): Placement =>
  Object.fromEntries(ids.map((id, i) => [id, { group, order: (i + 1) * 10 }]));

export const NAV_PLACE: Placement = {
  ...place('main', FULL_ROWS.flat()),
  ...place('build', TOOL_ROWS),
  ...place('account', ACCOUNT_ROWS),
  ...place('help', FOOT_ROWS),
};

// Other documents keep their fallback order for unlisted tools. The terminal
// also has its own four-section menu with no account popover.
const CLASSIC_PLACE: Placement = {
  home: { group: 'main', order: 10 },
  computers: { group: 'main', order: 20 },
  files: { group: 'main', order: 25 },
  bots: { group: 'main', order: 30 },
  mail: { group: 'main', order: 35 },
  apps: { group: 'main', order: 40 },
  board: { group: 'main', order: 50 },
  programs: { group: 'build', order: 10 },
  schedules: { group: 'build', order: 20 },
  scripts: { group: 'build', order: 30 },
  logs: { group: 'build', order: 40 },
  tunnels: { group: 'build', order: 45 },
  notes: { group: 'build', order: 50 },
  ai: { group: 'build', order: 60 },
  vms: { group: 'build', order: 70 },
  market: { group: 'account', order: 10 },
  billing: { group: 'account', order: 20 },
  referrals: { group: 'account', order: 25 },
  keys: { group: 'account', order: 30 },
  // In the account group, right after Keys. The one line to change if it belongs elsewhere.
  api: { group: 'account', order: 35 },
  notifications: { group: 'account', order: 40 },
  account: { group: 'account', order: 50 },
  guide: { group: 'help', order: 10 },
  support: { group: 'help', order: 20 },
};

export interface NavEntry {
  page: PageManifest;
  group: NavGroup;
  order: number;
}

/** Pages with a nav entry, placed by NAV_PLACE, sorted by order then id. */
export function navEntries(pages: readonly PageManifest[], placement = NAV_PLACE): NavEntry[] {
  return pages
    .flatMap((page) => {
      if (!page.nav) return [];
      const place = placement[page.id] ?? { group: page.nav.group, order: page.nav.order };
      return [{ page, ...place }];
    })
    .sort((a, b) => a.order - b.order || a.page.id.localeCompare(b.page.id));
}

/** The entries of the terminal's menu: without the pages that work on the web alone. */
export const classicEntries = (pages: readonly PageManifest[]) => navEntries(pages, CLASSIC_PLACE);
export const termNavEntries = (pages: readonly PageManifest[]): NavEntry[] => classicEntries(pages).filter(({ page }) => !page.nav?.webOnly);
