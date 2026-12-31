// Playwright: Settings > Helpers at 1350 and 390, light and dark. The rail heads its sections with "The Bot itself" and
// "The helpers it starts"; Helpers has everything in view: whose model they use, a model each for easy and hard
// tasks, a second model, the agents a helper may work as, the limits. Nothing scrolls sideways and no field overlaps another; the
// keyboard reaches every field.
import { expect, type Locator, type Page } from '@playwright/test';
import { gotoHub, noSideScroll, test } from '@app/e2e';
import strings from './strings.en.json';

const URL = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&settings=workers';

/** The boxes of the drawer's form fields that overlap another one (by more than a pixel). */
const overlaps = (page: Page) =>
  page.getByRole('dialog').evaluate((d) => {
    const boxes = Array.from(d.querySelectorAll('[role=combobox], [role=radiogroup], [role=switch], [role=group], button[aria-haspopup]'))
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0);
    let n = 0;
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i] as DOMRect;
        const b = boxes[j] as DOMRect;
        const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        const inside = (p: DOMRect, q: DOMRect) => p.left >= q.left - 1 && p.right <= q.right + 1 && p.top >= q.top - 1 && p.bottom <= q.bottom + 1;
        if (x > 1 && y > 1 && !inside(a, b) && !inside(b, a)) n++;
      }
    return n;
  });

/** A field: a Select is a button named by its value and its label, a list of models is a combobox. */
const field = (dialog: Locator, label: string) => dialog.getByRole('button', { name: new RegExp(`${label}$`) });
const models = (dialog: Locator, label: string) => dialog.getByRole('combobox', { name: new RegExp(`^${label}`) });

for (const width of [1350, 390]) {
  for (const theme of ['light', 'dark'] as const) {
    test.describe(`at ${width}px, ${theme}`, () => {
      test.beforeEach(async ({ hubPage }) => {
        await hubPage.setViewportSize({ width, height: 900 });
      });

      test('Helpers has all its fields in view; nothing overlaps or scrolls sideways',async ({ hubPage: page }) => {
        await gotoHub(page, URL, { state: 'workersRouting', theme });
        await expect(page.locator('html')).toHaveAttribute('data-hx-theme', theme);
        const dialog = page.getByRole('dialog');
        const rail = dialog.getByRole('navigation', { name: strings['settings.rail'] });
        await expect(rail.getByRole('button', { name: strings['workers.title'] })).toBeAttached();
        await expect(dialog.getByText(strings['workers.desc'])).toBeVisible();
        await expect(field(dialog, strings['helpers.whose'])).toBeVisible();
        await expect(models(dialog, strings['routing.light'])).toHaveValue('Hoody Free');
        await expect(models(dialog, strings['routing.heavy'])).toHaveValue('GPT-5');
        await expect(field(dialog, strings['routing.heavy.thinking'])).toBeVisible();
        await expect(field(dialog, strings['helpers.second'])).toBeVisible();
        await expect(dialog.getByRole('group', { name: strings['agents.label'] })).toBeVisible();
        expect(await overlaps(page)).toBe(0);
        await noSideScroll(page);
      });
    });
  }
}

test.describe('keyboard', () => {
  test.beforeEach(async ({ hubPage }) => {
    await hubPage.setViewportSize({ width: 1350, height: 900 });
  });

  test('Tab reaches every field, from whose model they use to the limits', async ({ hubPage: page }) => {
    await gotoHub(page, URL, { state: 'workersRouting' });
    const dialog = page.getByRole('dialog');
    await expect(field(dialog, strings['helpers.whose'])).toBeVisible();
    await field(dialog, strings['helpers.whose']).focus();
    const want = [
      field(dialog, strings['routing.mode']),
      models(dialog, strings['routing.light']),
      models(dialog, strings['routing.heavy']),
      field(dialog, strings['routing.heavy.thinking']),
      field(dialog, strings['helpers.second']),
      dialog.getByRole('switch', { name: new RegExp(strings['agents.any']) }),
      field(dialog, strings['workers.parallel.mode']),
      field(dialog, strings['workers.parallel.max']),
    ];
    for (const [k, l] of want.entries()) await l.evaluate((e, n) => e.setAttribute('data-want', String(n)), k);
    const reached = new Set<number>();
    for (let i = 0; i < 60 && reached.size < want.length; i++) {
      await page.keyboard.press('Tab');
      const at = await page.evaluate(() => (document.activeElement?.closest('[data-want]') as HTMLElement | null)?.dataset.want);
      if (at !== undefined) reached.add(Number(at));
    }
    expect([...reached].sort()).toEqual(want.map((_, k) => k));
  });
});
