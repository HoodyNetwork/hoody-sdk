// Playwright: the focus ring of every control shows whole: fields, buttons, choices and cards, on the pages and in the windows a
// link opens. A box that cuts what stands out of it (overflow, contain, clip-path) needs room for the ring inside.
// It names boxes by their classes, so it runs on the development server (hub:check) or a build that keeps the names; a build
// that shortens them says so at once.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import { type RingReading, ringsOf } from '@app/e2e-ring';
import { LOOKS } from './looks';

const A = 'atlas.0000000000a1';
const PAGES = [
  '/', '/ai', '/ai/new', '/ai/settings/connections', '/ai/settings/rules', '/ai/knowledge/memory', '/ai/knowledge/skills', '/ai/models', '/bots', '/feed', '/schedules',
  '/computers', `/computers?sel=${A}`, `/computers?sel=${A}&tab=settings`, `/computers?sel=${A}&tab=access`, `/computers?sel=${A}&tab=storage`, '/vms', '/programs', '/scripts', '/scripts/new', '/logs', '/board',
  '/apps', '/browsers', '/files', '/notes', '/mail', '/mail/addresses', '/mail/new', '/domains', '/domains/new', '/tunnels',
  '/account', '/account?section=profile', '/keys', '/keys/ssh', '/realms', '/vault', '/billing', '/billing/plans', '/billing/usage', '/notifications', '/referrals', '/support', '/support/new', '/guide', '/api', '/tools', '/onboarding',
];
const WINDOWS = ['/bots?drawer=new', '/browsers?win=start', '/computers?new=1', '/keys?new=1', '/programs?new=1', '/realms/new', '/schedules?edit=new', '/tunnels?setup=new', '/vms?new=1'];

/**
 * Boxes that still cut a ring on a page, "Sheet.class: control" (how the control's name begins): only that one is let through.
 * A repaired one goes out of the list; none comes in.
 */
const DOCK = ['Agent roles', 'Automations', 'Chats', 'Knowledge', 'Settings'].flatMap((name) => [`crew.dock: ${name}`, `AppShell.main: ${name}`]);
const inBox = (box: string, ...names: readonly string[]) => names.map((name) => `${box}: ${name}`);
const TABS = [...DOCK, 'SectionMenu.list: Models & keys', ...inBox('look.tabs', 'Models & keys', 'BUTTON')];
const MAIL = inBox('Inbox.scroll', 'Archive', 'Mark read', 'Mark unread', 'Move to Trash', 'Remove star', 'Select: Can we get the staging link', 'Select: Preview is ready');
const PAYERS = inBox('Statement.who', 'ada.dev', 'acme-staging.com', 'granite-labs.net');
/** On a phone the title of a page opens the menu; its box holds that one button and cuts its ring on every page. */
const EVERY = ['look.title'];
const STILL: Readonly<Record<string, readonly string[]>> = {
  '/': [...inBox('Widgets.label', 'Computer failed', 'Notice about one of your servers', 'Hoody SDK and CLI', 'API token created', '1 email held'), ...inBox('Layouts.panel', 'Start my programs', 'What is running here')],
  '/ai': [...inBox('desk.places', 'Terminal', 'Desktop', 'Actions for atlas'), ...inBox('pane.pane', 'Actions for atlas', 'More actions'), ...inBox('pane.thread', 'Archive', 'Hide task updates')],
  '/ai/settings/connections': TABS,
  '/ai/settings/rules': TABS,
  '/ai/models': TABS,
  '/ai/knowledge/memory': DOCK,
  '/ai/knowledge/skills': [...DOCK, ...['broken', 'deploy-check', 'pdf-tools', 'release-notes', 'sql-review'].map((name) => `DataTable.scroll: ${name}`)],
  '/feed': ['look.why: BETA', ...inBox('Run.card', 'Installs are flat', 'In my words', 'Later'), 'Run.cards: Installs are flat'],
  '/schedules': ['look.why: 5 went wrong'],
  '/computers': ['look.why: Check ember', 'all.where: New version', 'AppShell.main: More for these computers', 'AppShell.shell: More for these computers'],
  [`/computers?sel=${A}`]: ['programTags.dots: Options of ', 'overview.glass: Use the desktop of atlas here', 'overview.monitor: Look again', 'CountryFlag.text: Swift Otter'],
  '/programs': ['look.why: 1 needs a look', 'ListDetailPage.listBody: Use with your agent', ...inBox('DataTable.scroll', 'Row actions', 'At a web address', 'System programs')],
  '/scripts': ['DataTable.scroll: harbor', 'ListDetailPage.listBody: harbor'],
  '/board': ['ready.surface: Open atlas in Computers', 'board.emptyBody: Open atlas in Computers'],
  '/browsers': ['look.why: When do they stop?', 'span: Open the chat'],
  '/browsers?win=start': inBox('wall.counts', 'Decrease', 'Increase', 'Browsers on '),
  '/files': ['DataTable.scroll: Row actions'],
  '/vms': ['look.tabs: VMs', 'DataTable.scroll: Row actions'],
  '/notifications': ['DataTable.scroll: Row actions'],
  '/mail': MAIL,
  '/mail/new': MAIL,
  '/domains': ['DataTable.thLabel: Who can open it'],
  '/billing': PAYERS,
  '/billing/plans': PAYERS,
  '/billing/usage': PAYERS,
  '/referrals': ['look.line: https://'],
  '/guide': ['look.why: What is Hoody?'],
};

/** The page is read once it is drawn: the number of its controls stays the same for a while. */
async function read(page: Page, root: string, skip?: string): Promise<RingReading> {
  await expect(page.locator(root).first()).toBeVisible({ timeout: 20_000 });
  let last = -1, same = 0;
  await expect.poll(async () => {
    const n = await page.locator(`${root} :is(a, button, input, textarea)`).count();
    same = n > 0 && n === last ? same + 1 : 0;
    last = n;
    return same;
  }, { timeout: 30_000, intervals: [600] }).toBeGreaterThan(2);
  expect(await page.locator('[class*="-module_"]').count(), 'boxes with a readable class: this build shortens the names, use the development server').toBeGreaterThan(0);
  const got = await ringsOf(page, root, skip);
  expect(got.read, 'controls that drew a ring').toBeGreaterThan(0);
  return got;
}

const cutOf = (got: RingReading, known: readonly string[] = []): string[] => got.cut.flatMap(({ control, cut }) => cut
  .filter(({ by }) => !known.some((k) => k === by || (k.startsWith(`${by}: `) && control.startsWith(k.slice(by.length + 2)))))
  .map(({ side, px, by }) => `${by}: ${control} (${side} ${px}px)`));

for (const width of [1440, 390]) {
  test.describe(`at ${width}`, () => {
    test.use({ viewport: { width, height: 900 } });
    for (const path of PAGES) {
      test(`${path}: no focus ring is cut (${width})`, async ({ page }) => {
        test.slow();
        await gotoHub(page, path);
        expect(cutOf(await read(page, '#hub-main'), [...EVERY, ...(STILL[path] ?? [])])).toEqual([]);
      });
    }
    for (const path of WINDOWS) {
      test(`the window of ${path}: no focus ring is cut (${width})`, async ({ page }) => {
        test.slow();
        await gotoHub(page, path);
        expect(cutOf(await read(page, '[role="dialog"]'), STILL[path])).toEqual([]);
      });
    }
  });
}

test('the menu and the top bar: no focus ring is cut', async ({ page }) => {
  await gotoHub(page, '/tools');
  expect(cutOf(await read(page, 'body', '#hub-main'), STILL.frame)).toEqual([]);
});

for (const look of LOOKS) {
  test(`${look}: every ring on Find a domain shows whole`, async ({ page }) => {
    await gotoHub(page, '/domains/new', { look });
    expect(cutOf(await read(page, '#hub-main'))).toEqual([]);
  });
}
