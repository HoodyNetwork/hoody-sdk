// Playwright: the AI tab's Agents and Settings screens: Connections (GitHub accounts,
// from its notes) and Rules & safety (Pause all and Stop everything). Fixtures: the ai page's states.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import { links } from './links';
import strings from './strings.en.json';
import agentStrings from './agents/strings.en.json';
import ghStrings from './settings/connections/strings.en.json';

// The kit's own words (kit/agent/Pause.strings.en.json, StopAll.strings.en.json): pages never import kit internals.
const pauseStrings = { 'pause.pause': 'Pause agents', 'pause.resume': 'Resume', 'pause.strip': 'Paused · turns wait at their next step' };
const stopStrings = { 'stop.open': 'Stop everything in this realm…', 'stop.confirm': 'Stop everything' };

// The Agents list is a DataTable: a table named for the list; a group is a toggle row, an agent a row.
const index = (page: Page) => page.getByRole('table', { name: agentStrings['list.label'] });
/** The page's own Pause all row, in its Emergency controls section: the AI pane foot shows a second
 *  Pause control for the same store. */
const pauseSection = (page: Page) => page.locator('section', { has: page.getByRole('heading', { name: strings['rules.emergency.title'] }) });

test('Agents: the index is grouped; choosing an agent marks it, puts it in the URL; reload and Back keep the route', async ({ page }) => {
  test.slow(); // two page loads (open, reload) and a Back in one test
  await gotoHub(page, links.agents);
  await expect(index(page).getByRole('button', { name: new RegExp(`^${agentStrings['group.core']}\\s\\d+$`) })).toBeVisible();
  await expect(index(page).getByRole('button', { name: new RegExp(`^${agentStrings['group.yours']}\\s\\d+$`) })).toBeVisible();
  const reviewer = index(page).getByRole('row', { name: /reviewer/ });
  // The row's middle: every cell's words are row text, so a plain row click opens the agent.
  await reviewer.click();
  await expect(reviewer).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/#\/ai\/agents\/reviewer$/);
  await expect(page.getByRole('article', { name: /reviewer/ })).toBeVisible();
  await page.reload();
  // A reload loads the whole Hub again and the lazy Agents screen with it: on a busy machine that is past 7 s.
  await expect(page.getByRole('article', { name: /reviewer/ })).toBeVisible({ timeout: 20_000 });
  await page.goBack();
  await expect(page).toHaveURL(/#\/ai\/agents$/);
  await expect(page.getByRole('article', { name: /reviewer/ })).toBeHidden();
});

// Every word of a row opens the agent: no row holds a button of its own. What an agent is good for stands on the very next
// line under its name and starts where the name starts, in the table and in the narrow list, for a mouse, for a finger and
// right to left. The agents Hoody starts itself are in a group that is closed at first.
const rowCases = [
  { at: '1440', width: 1440, touch: false, rtl: false },
  { at: '390', width: 390, touch: false, rtl: false },
  { at: '390 touch', width: 390, touch: true, rtl: false },
  { at: '390 touch rtl', width: 390, touch: true, rtl: true },
];
for (const c of rowCases) {
  test.describe(`Agents row at ${c.at}`, () => {
    test.use({ viewport: { width: c.width, height: 900 }, hasTouch: c.touch, isMobile: c.touch });
    test(`Agents: every word of a row opens the agent, and what it is good for stands under its name, at ${c.at}`, async ({ page }) => {
      await gotoHub(page, links.agents);
      if (c.rtl) await page.evaluate(() => void (document.documentElement.dir = 'rtl'));
      const reviewer = index(page).getByRole('row', { name: /reviewer/ });
      // A table's cell and a narrow list's line hold the same words; the one drawn is the visible one.
      const words = reviewer.getByText('Reviews a change before it ships', { exact: true }).filter({ visible: true });
      // The first visit loads the lazy Agents screen: on a busy machine that is past 7 s (as the reload above).
      await expect(words).toHaveCount(1, { timeout: 20_000 });
      await expect(reviewer.getByRole('button')).toHaveCount(0);
      await expect(index(page).getByRole('row', { name: /^bot/ })).toHaveCount(0);
      await expect(index(page).getByRole('button', { name: new RegExp(`^${agentStrings['group.owned']}`) })).toHaveAttribute('aria-expanded', 'false');
      const line = await words.evaluate((el) => {
        const r = document.createRange();
        r.selectNodeContents(el);
        const t = r.getBoundingClientRect();
        // The words themselves keep their own direction (a bdi: an agent's line may be English); the line they stand in has the page's.
        return { lines: r.getClientRects().length, rtl: getComputedStyle(el.parentElement!).direction === 'rtl', x: t.left + t.width / 2, y: t.top + t.height / 2, l: t.left, r: t.right, top: t.top, rail: !!el.closest('[data-rail]') };
      });
      expect(line.rtl, 'the page direction applied').toBe(c.rtl);
      expect(line.lines, 'the words on one line').toBe(1);
      expect(line.rail, 'a rail at a phone width only').toBe(c.width < 600);
      // On the very next line, no line between them, and starting where the name starts.
      const name = (await reviewer.locator('bdi', { hasText: 'reviewer' }).boundingBox())!;
      const gap = line.top - (name.y + name.height);
      expect(gap, 'the words on the line under the name').toBeGreaterThanOrEqual(-3);
      expect(gap, 'the words on the very next line').toBeLessThan(name.height);
      const startGap = c.rtl ? Math.abs(name.x + name.width - line.r) : Math.abs(name.x - line.l);
      expect(startGap, 'the words start where the name starts').toBeLessThan(4);
      await page.screenshot({ path: test.info().outputPath(`agents-row-${c.at.replace(/ /g, '-')}.png`) });
      if (c.touch) await page.touchscreen.tap(line.x, line.y);
      else await page.mouse.click(line.x, line.y);
      // The agent opens (at 390 its detail takes the place of the list).
      await expect(page).toHaveURL(/#\/ai\/agents\/reviewer$/);
      await expect(page.getByRole('article', { name: /reviewer/ })).toBeVisible();
    });
  });
}

test('Agents: an agent the list no longer has says so', async ({ page }) => {
  await gotoHub(page, links.agent('gone-agent'));
  await expect(page.getByText(agentStrings['state.gone'].replace('{{name}}', 'gone-agent'))).toBeVisible();
});

/** An account's row of the GitHub accounts table: the row holding its login. */
const ghRow = (page: Page, login: string) =>
  page.getByRole('table', { name: ghStrings.title }).getByRole('row').filter({ has: page.getByText(login, { exact: true }) });

test('Connections: the accounts list; Use this account moves In use; Log out… names what stays and the row goes', async ({ page }) => {
  await gotoHub(page, links.connections);
  await expect(page.getByRole('heading', { level: 1, name: strings['connections.title'] })).toBeVisible();
  await expect(ghRow(page, 'ada')).toContainText(ghStrings.active);
  await expect(ghRow(page, 'ada')).toContainText(ghStrings['health.help.ok']);
  await ghRow(page, 'ada-work').getByRole('button', { name: ghStrings['action.use'] }).click();
  await expect(ghRow(page, 'ada-work')).toContainText(ghStrings.active);
  await expect(ghRow(page, 'ada')).not.toContainText(ghStrings.active);
  await expect(page).toHaveURL(/#\/ai\/connections$/);
  // Log out… sits under the row's ⋯ (the kit's "Row actions"); Use this account is the one inline action.
  await ghRow(page, 'ada').getByRole('button', { name: 'Row actions', exact: true }).click();
  await page.getByRole('menuitem', { name: ghStrings['action.logout'] }).click();
  // The confirm is an alertdialog (the Row actions menu's popover may still be closing beside it).
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('revoke the token on GitHub');
  await dialog.getByRole('button', { name: ghStrings['logout.confirm'], exact: true }).click();
  await expect(ghRow(page, 'ada')).toHaveCount(0);
  await expect(ghRow(page, 'ada-work')).toBeVisible();
});

test('Connections: Add a GitHub account shows the code and the GitHub link, then "Linked as ada-lab"', async ({ page }) => {
  // Each poll answers 2.5 s late (fixture state githubSlowLink), so the code and the link are on screen, not a flash.
  await gotoHub(page, links.connections, { state: 'githubSlowLink' });
  await page.getByRole('button', { name: ghStrings['add.start'] }).click();
  // The add flow is a dialog: nothing is asked of GitHub until Get a code.
  const add = page.getByRole('dialog', { name: ghStrings['add.title'] });
  await add.getByRole('button', { name: ghStrings['add.go'], exact: true }).click();
  await expect(add.getByText('WDJB-MJHT')).toBeVisible();
  const link = page.locator('a[href="https://github.com/login/device"]');
  await expect(link).toBeVisible();
  await expect(link).toContainText(ghStrings['add.open']);
  await expect(page.getByText('Linked as ada-lab')).toBeVisible();
  await expect(ghRow(page, 'ada-lab')).toBeVisible();
});

for (const [state, press, kept] of [
  ['pauseRefused', 'pause.pause', 'pause.pause'],
  ['resumeRefused', 'pause.resume', 'pause.resume'],
] as const) {
  test(`Rules & safety: a refused ${press === 'pause.pause' ? 'Pause' : 'Resume'} says so and keeps the action`, async ({ page }) => {
    await gotoHub(page, links.rules, { state });
    await pauseSection(page).getByRole('button', { name: pauseStrings[press] }).click();
    const alert = pauseSection(page).getByRole('alert');
    await expect(alert).toContainText(strings['rules.pause.refused'].replace('{{code}}', 'pause_busy'));
    // The refusal's facts sit behind Details, with Copy details for support (conformance.errors E1).
    await alert.getByRole('button', { name: /details/i }).click();
    await expect(page.getByText('pause_busy').last()).toBeVisible();
    await expect(pauseSection(page).getByRole('button', { name: pauseStrings[kept] })).toBeEnabled();
    if (state === 'resumeRefused') await expect(pauseSection(page).getByText(pauseStrings['pause.strip'])).toBeVisible();
  });
}

test('Rules & safety: Pause agents pauses this computer and Resume ends it', async ({ page }) => {
  await gotoHub(page, links.rules);
  await expect(page.getByRole('heading', { level: 1, name: strings['rules.title'] })).toBeVisible();
  const own = pauseSection(page);
  // What pausing does is in view beside the button (the kit's one description), not only for screen readers.
  await expect(own.getByText(/Nothing is cancelled\./)).toBeVisible();
  await own.getByRole('button', { name: pauseStrings['pause.pause'] }).click();
  await expect(own.getByText(pauseStrings['pause.strip'])).toBeVisible();
  // One store: the pane foot's control says Paused too.
  await expect(page.getByText(pauseStrings['pause.strip'])).toHaveCount(2);
  await own.getByRole('button', { name: pauseStrings['pause.resume'] }).click();
  await expect(own.getByRole('button', { name: pauseStrings['pause.pause'] })).toBeVisible();
  await expect(page.getByText(pauseStrings['pause.strip'])).toHaveCount(0);
});

test('Rules & safety: Stop everything asks first, then says what it stopped', async ({ page }) => {
  await gotoHub(page, links.rules);
  await page.getByRole('button', { name: stopStrings['stop.open'] }).click();
  // The confirm is an alertdialog (the Row actions menu's popover may still be closing beside it).
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText(/Stop everything in realm .+\?/);
  await dialog.getByRole('button', { name: stopStrings['stop.confirm'], exact: true }).click();
  await expect(page.getByText(/[1-9]\d* stopped/)).toBeVisible();
});
