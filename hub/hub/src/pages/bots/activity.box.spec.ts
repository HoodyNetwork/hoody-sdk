// Playwright: the whole message box is the field, in a Bot's chat, an open AI chat and a new chat. Pressed on a grid of points: every
// one that is not a button gives the text the focus, and shows the text pointer; under the last line the caret goes to the end; a drag
// that leaves the text keeps its selection.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

const PLACES = [
  ['a Bot chat', '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&list=0', 'rhythm'],
  ['an open AI chat', '/ai/c/s-old?computer=atlas.00a1&realm=f1f1f1f1f1f1f1f1f1f1f1f1', undefined],
  ['a new AI chat', '/ai', undefined],
] as const;
const TEXT = 'first line here\nsecond line';

/** The box now, and a grid of its points: is each a control, the text or the box, and which pointer it shows. */
const grid = (page: Page) => page.locator('#hub-main textarea').first().evaluate((f) => {
  const frame = f.parentElement!;
  const b = frame.getBoundingClientRect();
  const out: { x: number; y: number; on: 'text' | 'control' | 'words' | 'box'; cursor: string }[] = [];
  for (let y = b.top + 3; y < b.bottom - 2; y += 9) {
    for (let x = b.left + 3; x < b.right - 2; x += 23) {
      const el = document.elementFromPoint(x, y);
      if (!el || !frame.contains(el)) continue;
      const control = el.closest('button, a, label, input, textarea');
      out.push({ x, y, on: control === f ? 'text' : control && frame.contains(control) ? 'control' : el.closest('[data-own-words]') ? 'words' : 'box', cursor: getComputedStyle(el).cursor });
    }
  }
  return { points: out, left: b.left, bottom: b.bottom, right: b.right };
});
const caret = (page: Page) => page.locator('#hub-main textarea').first().evaluate((f: HTMLTextAreaElement) => (document.activeElement === f ? [f.selectionStart, f.selectionEnd] : null));
const leave = (page: Page) => page.locator('#hub-main textarea').first().evaluate((f: HTMLTextAreaElement) => { f.setSelectionRange(0, 0); f.blur(); });

for (const [name, url, state] of PLACES) {
  test(`${name}: a press anywhere in the message box that is not a button is a press on the text`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoHub(page, url, state ? { state } : {});
    const field = page.locator('#hub-main textarea').first();
    await field.fill(TEXT);
    const { points, left, right, bottom } = await grid(page);
    const free = points.filter((q) => q.on !== 'control' && q.on !== 'words');
    expect(free.length).toBeGreaterThan(20);
    expect(points.some((q) => q.on === 'control'), 'the box has buttons').toBe(true);
    expect([...new Set(free.map((q) => q.cursor))], 'the text pointer over the whole box').toEqual(['text']);
    // The four parts a person aims at, then the points beside the text (all of them would take a minute).
    const beside = free.filter((q) => q.on === 'box');
    const spots = [{ x: left + 3, y: bottom - 3 }, { x: (left + right) / 2, y: bottom - 3 }, ...beside.filter((_, i) => i % Math.ceil(beside.length / 6) === 0)];
    for (const q of spots) {
      await leave(page);
      await page.mouse.click(q.x, q.y);
      expect(await caret(page), `pressed at ${Math.round(q.x - left)} from the left, ${Math.round(bottom - q.y)} from the bottom`).toEqual([TEXT.length, TEXT.length]);
    }
    const words = (await field.boundingBox())!;
    await page.mouse.move(words.x + 3, words.y + 22);
    await page.mouse.down();
    await page.mouse.move(words.x + 90, words.y + 22, { steps: 4 });
    await page.mouse.move((left + right) / 2, bottom - 3, { steps: 4 });
    await page.mouse.up();
    const [from, to] = (await caret(page))!;
    expect(to! - from!, 'the selection dragged out of the text stays').toBeGreaterThan(0);
  });
}

test('on touch a tap at the bottom of the message box opens the text', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await gotoHub(page, PLACES[0][1], { state: 'rhythm' });
  await page.locator('#hub-main textarea').first().fill(TEXT);
  await leave(page);
  // A request waits in this chat: its card stands whole on the screen, and the message box can start under the bottom bar.
  await page.locator('#hub-main textarea').first().evaluate((f) => f.scrollIntoView({ block: 'center' }));
  const { left, bottom } = await grid(page);
  await page.touchscreen.tap(left + 4, bottom - 4);
  // A finger's press is wide: the browser may count it to the last line's start as well as to its end, never to the first line.
  await expect.poll(async () => (await caret(page))?.[0] ?? -1).toBeGreaterThanOrEqual(TEXT.indexOf('second'));
  await ctx.close();
});
