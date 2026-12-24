// Playwright, on a phone with touch and on a desktop: the working line of an AI chat while a workflow runs. The line names the
// workflow and its step in one row; a long name ends in "…", and Stop at the end of the line stays whole and keeps its press area.
// The agent's own step count does not stand beside the workflow's, and a waiting card speaks in place of both.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { hubUrl, noSideScroll } from '@app/e2e';
import sv from '@kit/agent/SessionView.strings.en.json';

const CHAT = '/ai/c/s-today?computer=atlas.00a1&realm=f1f1f1f1f1f1f1f1f1f1f1f1';
const open = async (page: Page, fx: string) => {
  await page.goto(hubUrl(CHAT).replace('/?', `/?askfx=${fx}&`));
  await page.locator('#hub-main').waitFor();
};
const line = (page: Page) => page.locator('#hub-main [data-work-bar]');
const PLACES = [['a phone', { width: 390, height: 844 }, true], ['a desktop', { width: 1440, height: 900 }, false]] as const;

const at = async (browser: Browser, viewport: { width: number; height: number }, touch: boolean) =>
  (await browser.newContext({ viewport, isMobile: touch, hasTouch: touch })).newPage();

for (const [name, viewport, touch] of PLACES) test(`a long workflow name on ${name}: the sentence ends in "…" in one row, Stop is whole at the end`, async ({ browser }) => {
  const page = await at(browser, viewport, touch);
  await open(page, 'flowLong');
  const words = line(page).locator('[role="status"]');
  await expect(words).toHaveText(/^Running .+, step \d+ of \d+$/);
  const w = await words.evaluate((el) => {
    const s = getComputedStyle(el);
    return { rows: Math.round(el.getBoundingClientRect().height / parseFloat(s.lineHeight)), cut: el.scrollWidth > el.clientWidth, dots: s.textOverflow, title: el.getAttribute('title'), text: el.textContent };
  });
  expect(w.rows, 'one row').toBe(1);
  expect(w.dots).toBe('ellipsis');
  if (touch) expect(w.cut, 'the name is longer than the line').toBe(true);
  expect(w.title, 'the whole sentence is in the title').toBe(w.text);
  const stop = line(page).getByRole('button', { name: sv['sv.work.stopName'], exact: true });
  const seen = await stop.evaluate((el) => {
    const label = el.querySelector<HTMLElement>('[data-btn-label]') ?? el;
    const r = el.getBoundingClientRect(), bar = el.closest('[data-work-bar]')!.getBoundingClientRect();
    const said = document.querySelector('#hub-main [data-work-bar] [role="status"]')!.getBoundingClientRect();
    return { whole: label.scrollWidth <= label.clientWidth + 1, inside: r.right <= bar.right + 1 && r.left >= bar.left, clear: said.right <= r.left + 1, w: r.width, h: r.height };
  });
  expect(seen).toMatchObject({ whole: true, inside: true, clear: true });
  if (touch) expect(Math.min(seen.w, seen.h)).toBeGreaterThanOrEqual(44);
  await noSideScroll(page);
  await page.context().close();
});

test('a tool runs inside the workflow: only the workflow\'s own step is counted', async ({ page }) => {
  await open(page, 'flowTool');
  await expect(line(page).locator('[role="status"]')).toHaveText(/, step \d+ of \d+$/);
  await expect(line(page).locator('[data-work-steps]')).toHaveCount(0);
});

test('a card waits inside the workflow: the line says so with the same Stop, not the workflow\'s words', async ({ page }) => {
  await open(page, 'flowAsks');
  await expect(page.getByRole('button', { name: /^Allow once/ })).toBeVisible();
  await expect(page.locator('#hub-main').getByRole('button', { name: sv['sv.work.stopName'], exact: true })).toHaveCount(1);
  await expect(page.locator('#hub-main [data-work-bar], #hub-main [data-needs-bar]')).toHaveCount(1);
  await expect(page.locator('#hub-main [data-work-bar], #hub-main [data-needs-bar]')).not.toContainText(/step \d+ of \d+/);
});
