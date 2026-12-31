// Playwright: what opens in the page's questions uses the free space first. The questions stand at the bottom edge of a
// short page with the free height above them: "Questions" and each question grow into that height, so the page gets no longer
// and nothing scrolls while it lasts. What no longer fits makes the page longer, and then the page scrolls just far enough
// to show what opened, so a press never opens something below the edge that nobody sees. Closing goes the same way back.
// Short: Vault (a list with room at both heights: much at 1333 and a little at 900), with motion on and off. Without free
// height: Programs and Billing at 1440 x 900 and on a phone. Each step is pressed by the mouse.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

interface Place {
  /** The pressed row's top on the screen. */
  row: number;
  /** The free height above the questions. */
  free: number;
  /** The questions' own height. */
  height: number;
  /** How much longer the scroll area's content is than the area. */
  over: number;
  /** How far it is scrolled. */
  scrolled: number;
  /** How far the section, or the question, ends below the area's lower edge (negative: above it). */
  below: number;
  /** How far it starts below the area's upper edge and its own scroll margin. */
  above: number;
  /** What a scroll may leave under it: its scroll margin and the area's padding. */
  slack: number;
}

const HEAD = '[data-faq-title]';

/** Reads the page once its layout has stood still for a few frames. */
async function place(page: Page, row: string): Promise<Place> {
  return page.evaluate(async (sel) => {
    const read = () => {
      const faq = document.getElementById('faq');
      const button = document.querySelector(sel);
      if (!faq || !button) throw new Error(`no questions, or no ${sel}`);
      let area = faq.parentElement;
      while (area && !/(auto|scroll)/.test(getComputedStyle(area).overflowY)) area = area.parentElement;
      if (!area) throw new Error('no scroll area holds the questions');
      // The free height is the margin of the questions, or of the box a layout wraps around them alone.
      const box = faq.previousElementSibling ? faq : faq.parentElement!;
      const opens = button.closest('[id^="faq-"]') ?? faq;
      const margin = parseFloat(getComputedStyle(opens).scrollMarginTop) || 0;
      const top = area.getBoundingClientRect().top;
      const at = opens.getBoundingClientRect();
      return {
        row: button.getBoundingClientRect().top,
        free: parseFloat(getComputedStyle(box).marginTop) || 0,
        height: faq.getBoundingClientRect().height,
        over: area.scrollHeight - area.clientHeight,
        scrolled: area.scrollTop,
        below: at.bottom - (top + area.clientHeight),
        above: at.top - top - margin,
        slack: margin + (parseFloat(getComputedStyle(area).paddingBottom) || 0),
      };
    };
    let last = '';
    for (let still = 0, frames = 0; still < 12 && frames < 240; frames += 1) {
      await new Promise((r) => requestAnimationFrame(r));
      const now = JSON.stringify(read());
      still = now === last ? still + 1 : 0;
      last = now;
    }
    return read();
  }, row);
}

/** Presses the row in its middle, where it stands: no scrolling into view, which would hide a jump. */
async function press(page: Page, row: string): Promise<{ before: Place; after: Place }> {
  const before = await place(page, row);
  const box = (await page.locator(row).boundingBox())!;
  await page.mouse.click(box.x + Math.min(40, box.width / 2), box.y + box.height / 2);
  return { before, after: await place(page, row) };
}

const near = (a: number, b: number, what: string) => expect(Math.abs(a - b), `${what}: ${a}, expected ${b}`).toBeLessThanOrEqual(1.5);

/** Opens the row and holds what it did to the rule. */
async function open(page: Page, row: string): Promise<{ row: string; before: Place; after: Place }> {
  const { before, after } = await press(page, row);
  await expect(page.locator(row)).toHaveAttribute('aria-expanded', 'true');
  const grown = after.height - before.height;
  expect(grown, `${row} opened`).toBeGreaterThan(20);
  const used = Math.min(before.free, grown);
  near(after.free, before.free - used, `${row}: the free height gives what opened its room`);
  const scrolled = after.scrolled - before.scrolled;
  near(after.row, before.row - used - scrolled, `${row}: the row moves by the free height it used and by the scroll, and no more`);
  if (grown <= before.free) near(scrolled, 0, `${row}: it fits, so nothing scrolls`);
  expect(Math.min(after.below, after.above), `${row}: what opened is on the screen, or starts at its top`).toBeLessThanOrEqual(1.5);
  if (scrolled > 1.5) expect(after.below, `${row}: scrolled just far enough`).toBeGreaterThanOrEqual(-after.slack - 1.5);
  return { row, before, after };
}

const questions = (page: Page) => page.locator('#faq [id^="faq-"]').evaluateAll((els) => els.map((el) => `#${el.id} button[aria-expanded]`));

test.describe.configure({ timeout: 180_000 });

for (const motion of ['no-preference', 'reduce'] as const) {
  for (const height of [1333, 900]) {
    test(`1546 x ${height}, motion ${motion}: what opens takes the free height first, then the page grows`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: motion });
      await page.setViewportSize({ width: 1546, height });
      await gotoHub(page, '/vault');
      await page.locator(HEAD).waitFor();
      // The list is drawn and has taken its height: the row then stands at the pane's bottom edge.
      await expect.poll(async () => (await place(page, HEAD)).free, { message: 'the closed row has free height above it', timeout: 30_000 }).toBeGreaterThan(100);
      expect((await place(page, HEAD)).over, 'closed, nothing scrolls').toBeLessThanOrEqual(1);

      const opened = [await open(page, HEAD)];
      for (const row of (await questions(page)).slice(0, 3)) opened.push(await open(page, row));
      for (const { row, before, after } of opened) {
        near(after.over, before.over + after.height - before.height - Math.min(before.free, after.height - before.height), `${row}: the page gets longer only by what no longer fits`);
      }
      if (height === 1333) expect(opened.at(-1)!.after.over, 'on a tall window all of it fits: still nothing scrolls').toBeLessThanOrEqual(1);
      else expect(opened.at(-1)!.after.over, 'on a low window the free height is used up').toBeGreaterThan(1);

      for (const step of opened.reverse()) {
        const { after } = await press(page, step.row);
        await expect(page.locator(step.row)).toHaveAttribute('aria-expanded', 'false');
        const scrolled = step.after.scrolled - step.before.scrolled;
        expect(Math.abs(after.row - step.before.row), `${step.row}: closed, the row is back where it was, but for what opening scrolled`).toBeLessThanOrEqual(scrolled + 1.5);
        near(after.free, step.before.free, `${step.row}: closed, the free height is back`);
        near(after.over, step.before.over, `${step.row}: closed, the page is as long as before`);
      }
    });
  }
}

// Without free height the closed row can stand at the very edge: what opens below it has to come into view.
for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  for (const path of ['/programs', '/billing']) {
    test(`${width} x ${height}, ${path}, no free height: a press shows what it opened`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await gotoHub(page, path);
      await page.locator(HEAD).waitFor();
      await place(page, HEAD);
      await page.locator(HEAD).scrollIntoViewIfNeeded();
      const head = await open(page, HEAD);
      expect(head.before.free, 'no room to use').toBeLessThan(head.after.height - head.before.height);
      expect(head.after.scrolled, 'the page came along').toBeGreaterThan(head.before.scrolled);
      await open(page, (await questions(page))[0]!);
    });
  }
}
