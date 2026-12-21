// Playwright, wide and at 390 px: the Bot pane's scroll ends at the thread's end. A long thread whose last reply holds a
// page on the computer itself (its Copy carries a visually hidden status line, an absolute box) is scrolled to its very
// end, every scroll box included: the chat box is then the last thing on screen, followed only by the designed gap (the
// paddings and borders of the boxes it sits in). The content area never scrolls past the page into an empty block.
// On a phone the strip the bottom bar covers is kept once: the space between the chat box and the bar is smaller than
// the bar's own strip, never a second, empty copy of it.
// Opened on a long thread with absolute boxes past its first screen (queuedGone: an earlier reply names two pages on the
// computer, then three messages queued and three ended tasks), the pane beside the list is exactly as tall as its box: the
// header and the tab strip on screen, nothing but the thread to scroll, the chat box at the pane's end
// (pane.scrollbox.test.ts pins why).
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

const URL = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

for (const [width, height] of [[2000, 1400], [1440, 900]] as const) {
  test(`opened on a long thread with ended tasks, the Bot pane keeps its header, tabs and chat box on screen at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await gotoHub(page, URL, { state: 'queuedGone' });
    await expect(page.getByRole('textbox', { name: 'Message the Bot' })).toBeVisible();
    await expect(page.locator('#hub-main ol').getByText('ebad576c-7734-4108-aae7-1b8e0d53f728', { exact: false })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Chief', level: 2 })).toBeInViewport();
    await expect(page.getByRole('tab', { name: 'Messages' })).toBeInViewport();
    const g = await page.evaluate(() => {
      const main = document.querySelector<HTMLElement>('#hub-main')!;
      const dock = document.querySelector<HTMLElement>('#hub-main [data-say-dock]')!;
      const thread = document.querySelector<HTMLElement>('#hub-main ol')!.closest<HTMLElement>('[data-activity] > *')!;
      // Every box from the chat box up to the content area, as the page opened (nothing scrolled by the reader): which of
      // them has anything to scroll (the thread is the dock's sibling, not on this path), and the designed gap under the
      // chat box (their end paddings, borders and margins, as above).
      const over: string[] = [];
      let gap = 0;
      for (let el = dock.parentElement; el; el = el.parentElement) {
        const cs = getComputedStyle(el);
        if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) over.push(`${el.className.split(' ')[0]}: ${el.scrollHeight - el.clientHeight} px`);
        gap += parseFloat(cs.paddingBlockEnd) + parseFloat(cs.borderBlockEndWidth) + (el === main ? 0 : parseFloat(cs.marginBlockEnd));
        if (el === main) break;
      }
      return { over, threadScrolls: thread.scrollHeight > thread.clientHeight + 1, below: main.getBoundingClientRect().bottom - dock.getBoundingClientRect().bottom, gap };
    });
    expect(g.threadScrolls, 'the long thread scrolls in its own box').toBe(true);
    expect(g.over, 'nothing but the thread has anything to scroll').toEqual([]);
    expect(Math.abs(g.below - g.gap), `under the chat box: ${g.below} px, designed ${g.gap} px`).toBeLessThanOrEqual(2);
  });
}

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`scrolled to the very end, the chat box ends the Bot pane with only its designed gap under it at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await gotoHub(page, URL, { state: 'localLinkEnd' });
    await expect(page.getByRole('textbox', { name: 'Message the Bot' })).toBeVisible();
    await expect(page.locator('#hub-main ol').getByText('All 8 pages answer on', { exact: false })).toBeVisible();
    const g = await page.evaluate(() => {
      const main = document.querySelector<HTMLElement>('#hub-main')!;
      const dock = document.querySelector<HTMLElement>('#hub-main [data-say-dock]')!;
      // The thread's own scroll box (the chat box's sibling), then every scroll box from the chat box up to the content
      // area, innermost first, scrolled to its end (twice: an outer box's end can only be read once the inner one is at its
      // own).
      const thread = document.querySelector<HTMLElement>('#hub-main ol')!.closest<HTMLElement>('[data-activity] > *')!;
      const boxes: HTMLElement[] = /(auto|scroll)/.test(getComputedStyle(thread).overflowY) ? [thread] : [];
      for (let el = dock.parentElement; el; el = el.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(el).overflowY)) boxes.push(el);
        if (el === main) break;
      }
      for (let i = 0; i < 2; i += 1) for (const b of boxes) b.scrollTop = b.scrollHeight;
      // The designed gap: the end padding, border and margin of every box between the chat box and the content area's
      // edge (a negative end margin takes back room that an outer box keeps as well).
      let gap = 0;
      for (let el = dock.parentElement; el; el = el.parentElement) {
        const cs = getComputedStyle(el);
        gap += parseFloat(cs.paddingBlockEnd) + parseFloat(cs.borderBlockEndWidth) + (el === main ? 0 : parseFloat(cs.marginBlockEnd));
        if (el === main) break;
      }
      // The strip the shell's chrome covers at the content area's end (the phone's bottom bar; nothing on a wide screen).
      const strip = parseFloat(getComputedStyle(main).paddingBlockEnd);
      const inner = boxes[0] === thread && thread.scrollHeight > thread.clientHeight + 1;
      // The case the test is about: the thread's last row holds an absolute box (Copy's hidden status line).
      const rows = document.querySelectorAll('#hub-main ol > li');
      const last = rows[rows.length - 1];
      const absInLast = !!last && Array.from(last.querySelectorAll('*')).some((el) => getComputedStyle(el).position === 'absolute');
      return {
        below: main.getBoundingClientRect().bottom - dock.getBoundingClientRect().bottom,
        gap,
        strip,
        inner,
        absInLast,
        mainOver: main.scrollHeight - main.clientHeight,
      };
    });
    expect(g.absInLast, 'the last row holds an absolute box (the case under test)').toBe(true);
    if (width >= 1000) {
      // A wide screen: the long thread scrolls in its own box, so the content area itself has nothing to scroll.
      expect(g.inner, 'the long thread scrolls in its own box').toBe(true);
      expect(g.mainOver, 'the content area does not scroll past the page').toBeLessThanOrEqual(1);
    }
    expect(Math.abs(g.below - g.gap), `under the chat box: ${g.below} px, designed ${g.gap} px`).toBeLessThanOrEqual(2);
    if (width < 600) {
      // A phone: the bottom bar covers a strip, and the page keeps it clear once. Counted twice, an empty band as tall as
      // the bar would sit between the chat box and the bar.
      expect(g.strip, 'the bottom bar covers a strip of the content area').toBeGreaterThan(0);
      expect(g.below - g.strip, `between the chat box and the bottom bar: ${g.below - g.strip} px (the bar's strip is ${g.strip} px)`).toBeLessThan(g.strip);
      expect(g.below - g.strip, 'the chat box ends above the bottom bar, never under it').toBeGreaterThanOrEqual(0);
    }
  });
}
