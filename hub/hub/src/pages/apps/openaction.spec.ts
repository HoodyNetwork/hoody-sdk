// The list of opened apps in a real browser (`/apps?app=opened`): each row's next step (Show, Start again, Check again, See open
// apps) stands whole inside its row and clear of its 32 px menu, at every width from a wide window to a phone, and axe's
// target-size check finds nothing. Which step a state gets is written out here, so a row that lost its step fails.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import apps from './strings.en.json';
import shelf from './shelf/strings.en.json';

const say = (text: string, name: string) => text.replace('{{name}}', name);
const show = (name: string) => say(shelf.showName, name);
const again = (name: string) => say(shelf.againName, name);

/** The apps of the sample state 'many' and the step each offers; null: one that is still starting offers none. */
const STEP: Readonly<Record<string, string | null>> = {
  JupyterLab: show('JupyterLab'),
  htop: show('htop'),
  Firefox: show('Firefox'),
  'VS Code': null,
  'Shared folder': again('Shared folder'),
  btop: again('btop'),
  'sqlite-web': apps['act.check'],
  'Open WebUI': apps['act.apps'],
};

async function openList(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await gotoHub(page, '/apps?app=opened', { state: 'many' });
  const rows = page.locator('#hub-main li').filter({ has: page.getByRole('button', { name: /^More for / }) });
  await expect(rows).toHaveCount(Object.keys(STEP).length, { timeout: 30_000 });
  return rows;
}

/** What is wrong with the rows as drawn now. */
function problems(page: Page) {
  return page.evaluate((step) => {
    const out: string[] = [];
    const seen = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getBoundingClientRect().width > 0;
    const said = (el: Element) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim();
    for (const [name, want] of Object.entries(step)) {
      const menu = document.querySelector(`#hub-main li button[aria-label="More for ${name}"]`);
      const row = menu?.closest('li');
      if (!menu || !row) { out.push(`${name}: no row with its menu`); continue; }
      const r = row.getBoundingClientRect();
      const m = menu.getBoundingClientRect();
      if (m.width < 31.5 || m.height < 31.5) out.push(`${name}: menu ${m.width}x${m.height}`);
      if (m.right > r.right + 0.5) out.push(`${name}: menu past its row`);
      const acts = [...(menu.parentElement?.querySelectorAll('a, button') ?? [])].filter((el) => el !== menu);
      const words = acts.map(said);
      if (words.join('|') !== (want ?? '')) { out.push(`${name}: offers "${words.join('|')}", not "${want ?? ''}"`); continue; }
      const act = acts[0];
      if (!act) continue;
      const a = act.getBoundingClientRect();
      if (!seen(act)) out.push(`${name}: "${words[0]}" not visible`);
      if (a.left < r.left - 0.5 || a.top < r.top - 0.5 || a.bottom > r.bottom + 0.5) out.push(`${name}: "${words[0]}" outside its row`);
      if (a.right > m.left + 0.5) out.push(`${name}: "${words[0]}" runs ${(a.right - m.left).toFixed(1)} px under the menu`);
      if (act.scrollWidth > act.clientWidth + 1) out.push(`${name}: "${words[0]}" is cut`);
    }
    return out;
  }, STEP);
}

for (const width of [1440, 1100, 390]) {
  test(`the opened apps at ${width}: every row's step fits its row and clears its 32 px menu (axe target-size)`, async ({ page }) => {
    await openList(page, width);
    expect(await problems(page)).toEqual([]);
    const found = await new AxeBuilder({ page }).include('#hub-main').withRules(['target-size']).analyze();
    expect(found.violations.flatMap((v) => v.nodes.map((n) => n.html.slice(0, 120)))).toEqual([]);
  });
}

test('the opened apps from 1440 down to 400: no row loses its step, and none runs out of its row or under its menu', async ({ page }) => {
  test.setTimeout(90_000);
  await openList(page, 1440);
  for (let width = 1400; width >= 400; width -= 40) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.clientWidth)).toBe(width);
    await expect.poll(() => problems(page), { message: `at ${width}` }).toEqual([]);
  }
});
