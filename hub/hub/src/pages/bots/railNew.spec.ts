// Playwright, 1440 px, a Bot open. New Bot stays in the page header, quiet (the Bot's pane owns the one accent), on screen
// whether the list beside the Bot shows or not and with Details open, and the keyboard reaches and presses it. The list
// keeps no room for a scrollbar it does not show: with nothing to scroll, its group bands and rows reach the rail's end
// edge (a scrollbar, when one shows, takes its own room there).
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

const URL = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

for (const [what, extra] of [['the list beside it', ''], ['the list hidden', '&list=0'], ['Details open', '&details=1']] as const) {
  test(`with a Bot open and ${what}, one quiet New Bot is on screen in the page header and opens New Bot, at 1440 px`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoHub(page, `${URL}${extra}`, { state: 'idle' });
    await expect(page.getByRole('tab', { name: 'Messages' })).toBeVisible();
    const newBot = page.getByRole('button', { name: 'New Bot' });
    await expect(newBot).toHaveCount(1);
    await expect(newBot).toBeInViewport();
    expect(await newBot.evaluate((b) => b.closest('header') !== null && b.closest('section') === null), 'in the page header').toBe(true);
    await expect(newBot).not.toHaveAttribute('data-variant', 'primary');
    // The keyboard: focus it, Enter presses it.
    await newBot.focus();
    await expect(newBot).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'New Bot' })).toBeVisible();
  });
}

test('beside an open Bot the list\'s rows reach the rail edge when it has nothing to scroll, at 1440 px', async ({ page }) => {
  // Tall enough that the rail's rows (the idle helpers folded) need no scroll.
  await page.setViewportSize({ width: 1440, height: 1400 });
  await gotoHub(page, URL, { state: 'idle' });
  await expect(page.getByRole('tab', { name: 'Messages' })).toBeVisible();
  const table = page.getByRole('table', { name: 'Bots' });
  await expect(table).toBeVisible();
  const g = await table.evaluate((t) => {
    const rows = Array.from(t.querySelectorAll<HTMLElement>('tbody tr'));
    // The rows' scroll box, and where its content ends (a shown scrollbar excluded) and its frame ends.
    let box: HTMLElement | null = t.parentElement;
    while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    const r = box!.getBoundingClientRect();
    const contentEnd = r.left + box!.clientLeft + box!.clientWidth;
    const frameEnd = r.right - parseFloat(getComputedStyle(box!).borderRightWidth);
    return {
      rows: rows.length,
      scrolls: box!.scrollHeight > box!.clientHeight + 1,
      gutter: Math.round(frameEnd - contentEnd),
      short: Math.max(...rows.map((row) => Math.round(contentEnd - row.getBoundingClientRect().right))),
    };
  });
  expect(g.rows, 'the rail lists its group bands and rows').toBeGreaterThan(2);
  expect(g.scrolls, 'the rail has nothing to scroll at this height (the case under test)').toBe(false);
  expect(g.gutter, 'nothing to scroll: no room is kept for a scrollbar').toBeLessThanOrEqual(0);
  expect(g.short, 'every group band and row reaches the end of the rail').toBeLessThanOrEqual(1);
});
