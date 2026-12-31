// The Bots list folds to a strip of pictures by the grip beside it, and Focus mode leaves the conversation alone. What one
// reads stays where it is, the text in the message box stays, and Esc takes one step at a time and never stops the Bot.
import { expect, type Page, test } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

async function open(page: Page, width = 1440, height = 900) {
  await page.setViewportSize({ width, height });
  await gotoHub(page, `/bots?sel=${encodeURIComponent(CHIEF)}`, { state: 'working', theme: 'dark' });
  await expect(page.locator('[data-bot-pane]')).toBeVisible();
  await expect(said(page)).toBeVisible();
}
/** A line of the conversation as it is drawn (the page keeps a second, unseen copy for screen readers). */
const said = (page: Page, words = 'Understood. I will change the limit') => page.getByText(words).filter({ visible: true }).last();
/** Where it stands on the screen. */
const topOf = (page: Page, words: string) => said(page, words).evaluate((el) => el.getBoundingClientRect().top);
const box = (page: Page) => page.locator('[data-bot-pane] textarea').first();
const line = (page: Page) => page.locator('[data-focus-line]');

/** Every place a line of the conversation takes from now on, drawn frame by drawn frame. */
async function watch(page: Page, words: string) {
  await said(page, words).evaluate((el) => {
    const w = window as unknown as { seen: number[]; on: boolean };
    w.seen = [];
    w.on = true;
    const step = () => { w.seen.push(Math.round(el.getBoundingClientRect().top)); if (w.on) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
  return () => page.evaluate(() => { const w = window as unknown as { seen: number[]; on: boolean }; w.on = false; return [...new Set(w.seen)]; });
}

test('the grip folds the list to a strip and shows it again; it is remembered', async ({ page }) => {
  await open(page);
  const hide = page.getByRole('button', { name: 'Hide list' });
  const at = (await hide.boundingBox())!;
  expect(at.width).toBeGreaterThanOrEqual(24);
  await page.mouse.move(at.x + 300, at.y + 20);
  await page.mouse.move(at.x + 8, at.y + 24, { steps: 5 });
  // Its words lie over the list, never over what the Bot asks beside it.
  await expect(page.getByRole('tooltip')).toContainText('Hide list');
  const hint = (await page.getByRole('tooltip').boundingBox())!;
  expect(hint.x + hint.width).toBeLessThanOrEqual(at.x + 1);
  await hide.click();
  const strip = page.locator('[data-list-strip]');
  await expect(strip).toBeVisible();
  await expect(strip.getByRole('button', { name: /^Ledger, Needs you/ })).toBeVisible();
  await expect(strip.getByRole('button', { name: /^Support, Working/ })).toBeVisible();
  await expect(strip.getByRole('button', { name: /^Chief/ })).toHaveAttribute('aria-current', 'true');
  await expect(page.getByRole('button', { name: 'Show list' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(strip).toBeHidden();
  await expect(page.getByRole('button', { name: 'Hide list' })).toBeFocused();
});

test('folding moves nothing one reads, not for one frame', async ({ page }) => {
  await open(page);
  const words = 'Understood. I will change the limit';
  const before = Math.round(await topOf(page, words));
  const seen = await watch(page, words);
  await page.getByRole('button', { name: 'Hide list' }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Show list' }).click();
  await page.waitForTimeout(400);
  const places = await seen();
  expect(places.every((p) => Math.abs(p - before) <= 1), places.join(' ')).toBe(true);
});

test('the panel at the right opens and closes by a grip of its own, and a drag sets its width for the next time', async ({ page }) => {
  await open(page, 1800, 1000);
  const thread = page.locator('[data-bot-pane] [data-scroll-restoration-id]');
  const show = page.getByRole('button', { name: 'Show details' });
  // Beside the thread's scrollbar, never on it; level with the list's grip.
  const at = (await show.boundingBox())!;
  const t = (await thread.boundingBox())!;
  expect(at.width).toBeGreaterThanOrEqual(24);
  expect(at.x).toBeGreaterThanOrEqual(t.x + t.width - 1);
  const list = (await page.getByRole('button', { name: 'Hide list' }).boundingBox())!;
  expect(Math.abs(at.y - list.y)).toBeLessThanOrEqual(6);
  const seen = await watch(page, 'Understood. I will change the limit');
  await show.click();
  const panel = page.locator('[data-details-panel]');
  await expect(panel).toBeVisible();
  const places = await seen();
  expect(Math.max(...places) - Math.min(...places), places.join(' ')).toBeLessThanOrEqual(1);
  const before = (await panel.boundingBox())!.width;
  const g = (await page.locator('[data-panel-edge] button').boundingBox())!;
  await page.mouse.move(g.x + 6, g.y + 20);
  await page.mouse.down();
  await page.mouse.move(g.x - 74, g.y + 20, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await panel.boundingBox())!.width - before)).toBe(80);
  await page.locator('[data-panel-edge] button').click();
  await expect(panel).toHaveCount(0);
  await show.click();
  await expect.poll(async () => Math.round((await panel.boundingBox())!.width - before)).toBe(80);
});

test('Focus mode by f: the slim line and the conversation, no wider lines, and Esc goes back with the text kept', async ({ page }) => {
  await open(page);
  await box(page).fill('half a sentence');
  await box(page).blur();
  await page.keyboard.press('f');
  await expect(line(page)).toBeVisible();
  await expect(page.getByRole('tablist')).toHaveCount(0);
  await expect(page.locator('[data-hub-chrome-restore]')).toHaveCount(0);
  expect((await line(page).boundingBox())!.height).toBeLessThanOrEqual(49);
  expect((await box(page).boundingBox())!.width).toBeLessThanOrEqual(760);
  const ledger = line(page).getByRole('button', { name: /Ledger needs you/ });
  await expect(ledger).toBeVisible();
  // Its letters stand whole in the box that cuts a long name, the tails of "g" and "y" too.
  expect(await ledger.evaluate((el) => {
    const cut = [...el.querySelectorAll('span')].findLast((x) => x.textContent === 'Ledger needs you' && x.children.length === 0)!;
    const range = document.createRange();
    range.selectNodeContents(cut);
    const [letters, room] = [range.getBoundingClientRect(), cut.getBoundingClientRect()];
    return letters.top >= room.top && letters.bottom <= room.bottom;
  })).toBe(true);
  // From the message box: the first Esc leaves, the text stays and nothing asks to stop the Bot.
  await box(page).focus();
  await page.keyboard.press('Escape');
  await expect(line(page)).toHaveCount(0);
  await expect(box(page)).toHaveValue('half a sentence');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('tablist')).toBeVisible();
});

test('f in the message box is a letter; the menu shows the key', async ({ page }) => {
  await open(page);
  await box(page).focus();
  await page.keyboard.type('fff');
  await expect(box(page)).toHaveValue('fff');
  await expect(line(page)).toHaveCount(0);
  await page.locator('[data-bot-pane] header').first().getByRole('button', { name: /more|actions/i }).click();
  await expect(page.getByRole('menuitem', { name: /^Focus mode/ })).toContainText(/f/i);
});

test('a reload keeps Focus mode and the folded list', async ({ page }) => {
  test.slow(); // reason: the page is loaded three times
  await open(page);
  await page.getByRole('button', { name: 'Hide list' }).click();
  await page.keyboard.press('f');
  await expect(line(page)).toBeVisible();
  await page.reload();
  await expect(line(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(line(page)).toHaveCount(0);
  await expect(page.locator('[data-list-strip]')).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-list-strip]')).toBeVisible();
  await expect(line(page)).toHaveCount(0);
});

test('Focus mode is one tab\'s, and ends when the page is left', async ({ page }) => {
  test.slow(); // reason: two tabs, each loads the whole Hub
  await open(page);
  await box(page).blur();
  await page.keyboard.press('f');
  await expect(line(page)).toBeVisible();
  const other = await page.context().newPage();
  await open(other);
  await expect(line(other)).toHaveCount(0);
  await other.close();
  await expect(line(page)).toBeVisible();
  await page.evaluate(() => { window.location.hash = '#/files'; });
  await expect(page.locator('[data-bot-pane]').filter({ visible: true })).toHaveCount(0);
  await page.goBack();
  await expect(said(page)).toBeVisible();
  await expect(line(page)).toHaveCount(0);
  await expect(page.getByRole('tablist').first()).toBeVisible(); // reason: any tab strip says the page's own frame is back, whichever stands first
});

for (const width of [1440, 390]) {
  test(`at ${width} a press on the Bot that waits goes there in Focus mode, and one press goes back`, async ({ page }) => {
    await open(page, width, width < 500 ? 844 : 900);
    await box(page).blur();
    await page.keyboard.press('f');
    const ledger = line(page).getByRole('button', { name: 'Ledger needs you' });
    await expect(ledger).toContainText('Ledger');
    await ledger.click();
    await expect(line(page).getByRole('heading', { name: 'Ledger' })).toBeVisible();
    // Why it waits, and the box to answer in, are both on the screen, the one above the other.
    const why = page.getByText('The Bot waits for you').filter({ visible: true });
    await expect(why).toBeInViewport({ ratio: 1 });
    await expect(box(page)).toBeInViewport({ ratio: 1 });
    expect((await why.boundingBox())!.y).toBeLessThan((await box(page).boundingBox())!.y);
    const back = line(page).getByRole('button', { name: 'Back to Chief' });
    const b = (await back.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0);
    await back.click();
    await expect(line(page).getByRole('heading', { name: 'Chief' })).toBeVisible();
    await expect(back).toHaveCount(0);
    await noSideScroll(page);
  });
}

test('Esc clears marked text first, then leaves',async ({ page }) => {
  await open(page);
  await box(page).blur();
  await page.keyboard.press('f');
  await expect(line(page)).toBeVisible();
  await said(page).dblclick({ position: { x: 20, y: 8 } });
  expect(await page.evaluate(() => getSelection()!.toString())).not.toBe('');
  await page.keyboard.press('Escape');
  await expect(line(page)).toBeVisible();
  expect(await page.evaluate(() => getSelection()!.toString())).toBe('');
  await page.keyboard.press('Escape');
  await expect(line(page)).toHaveCount(0);
});

test('Focus mode is in the menu, and the waiting question stays answerable by keyboard', async ({ page }) => {
  await open(page);
  await page.locator('[data-bot-pane] header').first().getByRole('button', { name: /more|actions/i }).click();
  await page.getByRole('menuitem', { name: /^Focus mode/ }).click();
  await expect(line(page)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Allow once/ })).toBeInViewport();
  // Tab from the slim line goes down into the conversation and reaches the question.
  await line(page).getByRole('button', { name: /^Leave Focus mode/ }).focus();
  const inCard = () => page.evaluate(() => !!document.activeElement?.closest('[data-ask-gate], [data-card-end]'));
  for (let i = 0; i < 40 && !(await inCard()); i++) await page.keyboard.press('Tab');
  expect(await inCard()).toBe(true);
});

test('a phone: the slim line alone at the top, nothing cut off', async ({ page }) => {
  await open(page, 390, 844);
  await box(page).blur();
  await page.keyboard.press('f');
  await expect(line(page)).toBeVisible();
  const l = (await line(page).boundingBox())!;
  expect([l.x, l.y, l.width]).toEqual([0, 0, 390]);
  const leave = (await line(page).getByRole('button', { name: 'Leave Focus mode' }).boundingBox())!;
  expect(leave.x + leave.width).toBeLessThanOrEqual(390);
  await noSideScroll(page);
  // The room the bars had is the conversation's: the message box stands at the screen's end.
  await expect.poll(async () => { const b = (await box(page).boundingBox())!; return 844 - (b.y + b.height); }).toBeLessThan(48);
  await line(page).getByRole('button', { name: 'Leave Focus mode' }).click();
  await expect(line(page)).toHaveCount(0);
});
