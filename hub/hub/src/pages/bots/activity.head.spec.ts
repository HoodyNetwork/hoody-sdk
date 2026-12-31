// Playwright, wide and at 390 px: the head of a Bot's messages (the task filter, the Archive) in a long thread. Wide, it
// stands on the panel's upper edge for good. On a phone it stands at the thread's start; further down it comes as soon as the reader moves back up, goes as they move down, and moves no row.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';

const URL = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

/** The head's place in the thread's box, whether it is drawn and takes a press, and where the rows stand. */
const look = (page: Page) =>
  page.evaluate(() => {
    const head = document.querySelector<HTMLElement>('#hub-main [data-log-head]')!;
    let sc = head.parentElement!;
    while (getComputedStyle(sc).overflowY !== 'auto') sc = sc.parentElement!;
    const h = head.getBoundingClientRect();
    const t = sc.getBoundingClientRect();
    const c = head.querySelector('button')!.getBoundingClientRect();
    const at = document.elementFromPoint(c.left + 8, c.top + c.height / 2);
    const rows = [...document.querySelectorAll<HTMLElement>('#hub-main li[data-seq]')].map((li) => ({ seq: li.dataset.seq!, box: li.getBoundingClientRect() }));
    return {
      shown: getComputedStyle(head).opacity === '1',
      pressable: !!at && head.contains(at),
      fromTop: Math.round(h.top - t.top),
      height: h.height,
      top: sc.scrollTop,
      left: sc.scrollHeight - sc.clientHeight - sc.scrollTop,
      rows: Object.fromEntries(rows.map((r) => [r.seq, Math.round(r.box.top)])) as Record<string, number>,
      ends: Object.fromEntries(rows.map((r) => [r.seq, Math.round(r.box.bottom)])) as Record<string, number>,
    };
  });

/** The wheel over the thread, and the thread's place once it stands still. */
async function wheel(page: Page, by: number) {
  await page.mouse.wheel(0, by);
  let was = -1;
  await expect
    .poll(async () => {
      const { top } = await look(page);
      const still = top === was;
      was = top;
      return still;
    })
    .toBe(true);
}

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test.describe(`at ${width} px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width, height });
      // Nothing waits, no task either: the thread opens at its end, not at a card.
      await gotoHub(page, URL, { state: 'quietNoTasks' });
      await expect(page.getByRole('textbox', { name: 'Message the Bot' })).toBeVisible();
      await expect.poll(async () => (await look(page)).left, 'opens at its end').toBeLessThanOrEqual(1);
      const dock = (await page.locator('#hub-main [data-say-dock]').boundingBox())!;
      await page.mouse.move(dock.x + dock.width / 2, dock.y - 80);
    });

    // Wide, it stands on the panel's upper edge for good, over the panel's whole width, and no message shows above it.
    if (width > 1000) test('stays on the upper edge of the panel while the thread moves', async ({ page }) => {
      const plate = (await page.locator('[data-chat-ground]').boundingBox())!;
      for (const by of [0, -80, 40, -9000, 60]) {
        await wheel(page, by);
        expect(await look(page), `after ${by}`).toMatchObject({ shown: true, pressable: true, fromTop: 0 });
        expect(Math.abs((await page.locator('#hub-main [data-log-head]').boundingBox())!.y - plate.y), 'nothing above it').toBeLessThanOrEqual(2);
      }
    });
    else test('comes as the reader moves up, goes as they move down, and is in its place at the start', async ({ page }) => {
      expect(await look(page), 'away at the end').toMatchObject({ shown: false, pressable: false });
      await wheel(page, -80);
      await expect.poll(async () => (await look(page)).shown, 'shown after a move up').toBe(true);
      expect(await look(page)).toMatchObject({ pressable: true, fromTop: 0 });
      await wheel(page, 40);
      await expect.poll(async () => (await look(page)).shown, 'gone after a move down').toBe(false);
      expect((await look(page)).pressable, 'takes no press while it is away').toBe(false);
      await wheel(page, -9000);
      await expect.poll(async () => (await look(page)).shown, 'shown at the start').toBe(true);
      const start = await look(page);
      expect(start).toMatchObject({ shown: true, pressable: true, fromTop: 0, top: 0 });
      const first = Math.min(...Object.values(start.rows));
      const head = (await page.locator('#hub-main [data-log-head]').boundingBox())!;
      expect(first, 'over no row at the start').toBeGreaterThanOrEqual(head.y + head.height);
    });

    test('the task filter pressed halfway up leaves the row the reader reads where it is', async ({ page }) => {
      await wheel(page, -400);
      await expect.poll(async () => (await look(page)).shown).toBe(true);
      const before = await look(page);
      const seen = (await page.locator('#hub-main [data-log-head]').boundingBox())!;
      await page.getByText('Hide task updates').click();
      await expect(page.getByRole('button', { name: 'Hide task updates' })).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(async () => Object.keys((await look(page)).rows).length, 'task updates are gone').toBeLessThan(Object.keys(before.rows).length);
      const after = await look(page);
      expect(after.top, 'still inside the thread').toBeGreaterThan(seen.height);
      expect(after.shown, 'the head stays under the pointer').toBe(true);
      // The first row that stays and showed below the head: the one the reader reads on from.
      const kept = Object.keys(before.rows).find((seq) => seq in after.rows && before.ends[seq]! > seen.y + seen.height);
      expect(kept, 'a row below the head').toBeDefined();
      expect(Math.abs(after.rows[kept!]! - before.rows[kept!]!), `row ${kept} stays`).toBeLessThanOrEqual(2);
    });

    test('reached with the keyboard it shows without a scroll', async ({ page }) => {
      const before = await look(page);
      expect(before.shown).toBe(width > 1000);
      await page.getByRole('tab', { selected: true }).focus();
      const box = page.getByRole('button', { name: 'Hide task updates' });
      for (let i = 0; i < 6 && !(await box.evaluate((el) => el === document.activeElement)); i += 1) await page.keyboard.press('Tab');
      await expect(box).toBeFocused();
      await expect.poll(async () => (await look(page)).shown).toBe(true);
      expect(Math.abs((await look(page)).top - before.top), 'the thread did not move').toBeLessThanOrEqual(1);
    });
  });
}
