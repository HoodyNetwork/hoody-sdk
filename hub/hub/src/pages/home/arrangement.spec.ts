// Home under a theme's arrangement (the fixture seam ?fxhome, parts/useHomeArrangement.ts), in a real browser:
// - without ?fxhome nothing changes: no state span, no footprint, Reset says "Reset to default";
// - the theme's card order is the order on screen and the Tab order, the cards it leaves out are not drawn;
// - the person's Customize beats it: a card shown in Customize is drawn, stays after a reload (stored as an explicit
//   show), and "Use the theme's arrangement" takes it away again;
// - the theme's sizes are K's footprints, and every row is whole;
// - a required state block is never left out: an empty realm is drawn where the theme moved it (at m: two tracks),
//   and put back when the theme leaves it out; the list read error takes the theme's size.
import { expect, type Page } from '@playwright/test';
import { hubUrl, test } from '@app/e2e';
import strings from './strings.en.json';

type Slots = Partial<Record<'header' | 'notice' | 'lead' | 'cards' | 'faq', [string, string?][]>>;
const LEAD: [string][] = ['loading', 'error', 'shared-empty', 'chooser', 'held-setup', 'needs-you', 'setup-error', 'availability-replacing', 'availability-reserved', 'empty-realm', 'welcome'].map((b) => [`home.${b}`]);
/** A resolved Home page arrangement (kit/theme/v3 resolve `pages.home`) with these dashboard slots. */
const arrangement = (s: Slots) => {
  const slot = (rows: [string, string?][] = []) => rows.map(([block, size = 'default']) => ({ block, size, params: 'default' }));
  const dashboard = { variant: 'default', detail: 'default', columns: 'default', density: 'default', nested: {}, slots: { header: slot([['home.header']]), notice: slot([['home.bands']]), faq: slot([['home.faq']]), lead: slot(s.lead ?? LEAD), cards: slot(s.cards) } };
  return JSON.stringify({ view: 'main', views: { main: { dashboard } } });
};
const withArrangement = (s: Slots, opts: { state?: string; customize?: boolean } = {}) =>
  hubUrl(opts.customize ? '/home?customize=1' : '/home', { state: opts.state }).replace('/?', `/?fxhome=${encodeURIComponent(arrangement(s))}&`);

async function open(page: Page, url: string, width = 1440) {
  await page.setViewportSize({ width, height: 1000 });
  await page.goto(url);
  await page.locator('#hub-main').waitFor();
}
/** The card titles on the page, in DOM order (= reading and Tab order). */
const titles = (page: Page) => page.locator('#hub-main [data-flow] section > header h2').allTextContents();

test.describe('Home under a theme arrangement (?fxhome)', () => {
  test('without ?fxhome: the default Home (no state span, no footprint, Reset to default)', async ({ hubPage: page }) => {
    await open(page, hubUrl('/home?customize=1'));
    const drawer = page.getByRole('dialog', { name: strings['customize.title'] });
    await expect(drawer.getByRole('button', { name: strings['customize.reset'] })).toBeVisible();
    await expect(page.locator('#hub-main [data-span]')).toHaveCount(0);
    await expect(page.locator('#hub-main [data-footprint]')).toHaveCount(0);
    // The page cards the next test's theme leaves out are on the default Home.
    await expect(page.locator('#hub-main').getByRole('heading', { level: 2, name: /^Bots\b/ })).toBeVisible();
    expect((await titles(page)).some((x) => /^Email\b/.test(x))).toBe(true);
  });

  test("the theme's order is the order on screen; the cards it leaves out are not drawn", async ({ hubPage: page }) => {
    await open(page, withArrangement({ cards: [['home.keys'], ['home.w-computers-your-computer'], ['home.actions']] }));
    await expect(page.getByRole('heading', { level: 2, name: strings['keys.title'] })).toBeVisible();
    const shown = await titles(page);
    const at = (name: string) => shown.findIndex((x) => x.startsWith(name));
    expect(at(strings['keys.title'])).toBeGreaterThanOrEqual(0);
    expect(at(strings['keys.title'])).toBeLessThan(at(strings['actions.title']));
    // The page cards the theme leaves out are not drawn.
    expect(shown.some((x) => /^(Bots|Email|Billing|Notifications)\b/.test(x))).toBe(false);
    // Visual order = DOM order: each card starts at or after the one before it (rows top to bottom, then inline).
    const boxes = await page.locator('#hub-main [data-flow] section:has(> header h2)').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
    for (let i = 1; i < boxes.length; i++) expect(boxes[i]!).toBeGreaterThanOrEqual(boxes[i - 1]! - 1);
  });

  test("the person's show beats the theme, survives a reload, and the theme's arrangement takes it back", async ({ hubPage: page }) => {
    const url = withArrangement({ cards: [['home.keys']] }, { customize: true });
    await open(page, url);
    const drawer = page.getByRole('dialog', { name: strings['customize.title'] });
    const actions = drawer.getByRole('switch', { name: strings['actions.title'] });
    await expect(actions).not.toBeChecked();
    await expect(drawer.getByRole('button', { name: strings['customize.resetTheme'] })).toBeDisabled();
    // The switch's input sits under its drawn track (which takes the pointer): turn it on from the keyboard.
    await actions.press('Space');
    await expect(actions).toBeChecked();
    await expect(page.locator('#hub-main').getByRole('heading', { level: 2, name: strings['actions.title'] })).toBeVisible();
    await page.reload();
    await page.locator('#hub-main').waitFor();
    await expect(page.locator('#hub-main').getByRole('heading', { level: 2, name: strings['actions.title'] })).toBeVisible();
    const again = page.getByRole('dialog', { name: strings['customize.title'] });
    await again.getByRole('button', { name: strings['customize.resetTheme'] }).click();
    await expect(again.getByRole('switch', { name: strings['actions.title'] })).not.toBeChecked();
    await expect(page.locator('#hub-main').getByRole('heading', { level: 2, name: strings['actions.title'] })).toHaveCount(0);
  });

  test("the theme's sizes are footprints, and every row is whole", async ({ hubPage: page }) => {
    await open(page, withArrangement({ cards: [['home.w-computers-your-computer', 'm'], ['home.actions', 's'], ['home.w-bots-bots', 'm'], ['home.w-mail-mail', 'xs'], ['home.keys', 'l']] }));
    await expect(page.locator('#hub-main section[data-footprint="m"]')).toHaveCount(2);
    await expect(page.locator('#hub-main section[data-footprint="xs"]')).toHaveCount(1);
    const rows = await page.locator('#hub-main [data-flow]').evaluate((grid) => {
      const g = grid.getBoundingClientRect();
      const cards = [...grid.querySelectorAll<HTMLElement>('section[data-footprint]')].map((el) => el.getBoundingClientRect());
      const byTop = new Map<number, { l: number; r: number }>();
      for (const c of cards) {
        const top = Math.round(c.top);
        const row = byTop.get(top) ?? { l: c.left, r: c.right };
        byTop.set(top, { l: Math.min(row.l, c.left), r: Math.max(row.r, c.right) });
      }
      return { left: g.left, right: g.right, rows: [...byTop.values()] };
    });
    // Each row reaches both edges of the grid (no hole at a row's end).
    for (const r of rows.rows) {
      expect(Math.abs(r.l - rows.left)).toBeLessThan(2);
      expect(Math.abs(r.r - rows.right)).toBeLessThan(2);
    }
  });

  test('an empty realm the theme moved into the cards at m: drawn there, two tracks wide', async ({ hubPage: page }) => {
    await open(page, withArrangement({ lead: [['home.needs-you']], cards: [['home.keys'], ['home.empty-realm', 'm']] }, { state: 'emptyRealm' }));
    const span = page.locator('#hub-main [data-span="m"]');
    await expect(span).toBeVisible();
    await expect(span.getByText(/has no computers yet/)).toBeVisible();
    const w = await page.locator('#hub-main [data-flow]').evaluate((grid) => {
      const cs = getComputedStyle(grid);
      const tracks = cs.gridTemplateColumns.split(' ').filter(Boolean).map(parseFloat);
      const gap = parseFloat(cs.columnGap) || 0;
      const box = (grid.querySelector('[data-span="m"]') as HTMLElement).getBoundingClientRect();
      return { tracks: tracks.length, two: tracks[0]! * 2 + gap, got: box.width };
    });
    expect(w.tracks).toBeGreaterThanOrEqual(2);
    expect(Math.abs(w.got - w.two)).toBeLessThan(2);
  });

  test("the lead's blocks stand above the cards grid (the kit's lead slot), the cards inside it", async ({ hubPage: page }) => {
    await open(page, withArrangement({ lead: [['home.empty-realm'], ['home.needs-you']], cards: [['home.keys']] }, { state: 'emptyRealm' }));
    const text = page.locator('#hub-main').getByText(/has no computers yet/);
    await expect(text).toBeVisible();
    expect(await text.evaluate((el) => el.closest('[data-flow]') === null)).toBe(true);
    const keys = page.locator('#hub-main [data-flow]').getByRole('heading', { level: 2, name: strings['keys.title'] });
    await expect(keys).toBeVisible();
    expect((await text.boundingBox())!.y).toBeLessThan((await keys.boundingBox())!.y);
  });

  test('an empty realm the theme left out of every slot is put back (a required block)', async ({ hubPage: page }) => {
    await open(page, withArrangement({ lead: [['home.needs-you']], cards: [['home.keys']] }, { state: 'emptyRealm' }));
    await expect(page.locator('#hub-main').getByText(/has no computers yet/)).toBeVisible();
    await expect(page.locator('#hub-main [data-span]')).toHaveCount(0);
  });

  test("the list read error takes the theme's size (l: three tracks at 1440)", async ({ hubPage: page }) => {
    await open(page, withArrangement({ lead: [], cards: [['home.error', 'l']] }, { state: 'failed' }));
    const span = page.locator('#hub-main [data-span="l"]');
    await expect(span.getByText(strings['failed.title'])).toBeVisible();
  });

  test('on a phone a sized card is as high as its content (no empty band); at 1440 it keeps the theme height', async ({ hubPage: page }) => {
    const url = withArrangement({ cards: [['home.w-computers-your-computer', 'l'], ['home.keys', 's']] });
    // Body height and what its content needs: from its top to the lowest drawn leaf, plus its bottom padding.
    const measure = () =>
      page.locator('#hub-main [data-flow] section[data-footprint="l"] > [class*="widgetBody"]').evaluate((body) => {
        const top = body.getBoundingClientRect().top - body.scrollTop;
        const leaves = [...body.querySelectorAll('*')].filter((e) => e.childElementCount === 0).map((e) => e.getBoundingClientRect()).filter((b) => b.height > 0);
        return { h: body.clientHeight, drawn: Math.max(0, ...leaves.map((b) => b.bottom - top)) + parseFloat(getComputedStyle(body).paddingBottom) };
      });
    await open(page, url, 390);
    await expect(page.locator('#hub-main [data-flow] section[data-footprint="l"]')).toBeVisible();
    await expect(page.locator('#hub-main [data-flow] [data-skeleton]')).toHaveCount(0);
    const phone = await measure();
    expect(phone.h, 'no empty band under the content').toBeLessThanOrEqual(phone.drawn + 16);
    await open(page, url, 1440);
    await expect(page.locator('#hub-main [data-flow] [data-skeleton]')).toHaveCount(0);
    expect(Math.abs((await measure()).h - 360), "the theme's l body height (360)").toBeLessThanOrEqual(2);
  });
});
