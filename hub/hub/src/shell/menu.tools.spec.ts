// Playwright: what can be pressed beside a row of a left menu (its pin, its three dots, its arrow, the plus of a group) never lies
// on words. Every row of every area is pointed at and focused in turn, once with its own words and once with words too long for it.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';

const AREAS = ['/bots', '/ai', '/computers', '/files', '/notes', '/mail', '/tunnels', '/apps', '/browsers', '/scripts', '/billing', '/account'];
const ROWS = '[data-column="panel"] :is(li, section) :is(a, button)';

/** The words a tool lies on now, in the whole left menu: "words x tool". */
const covered = (page: Page) => page.evaluate((AIR) => {
  const menu = document.querySelector('[data-column="panel"]')!;
  type Box = { l: number; t: number; r: number; b: number };
  /** Of every element once: how much of it shows, and the box everything around it leaves of it. */
  const known = new Map<Element, { shows: number; hidden: boolean; room: Box }>();
  const of = (el: Element): { shows: number; hidden: boolean; room: Box } => {
    const had = known.get(el);
    if (had) return had;
    const c = getComputedStyle(el);
    const up = el === menu || !el.parentElement ? { shows: 1, room: { l: -1e6, t: -1e6, r: 1e6, b: 1e6 } } : of(el.parentElement);
    let room = up.room;
    if (c.overflowX !== 'visible' || c.clipPath !== 'none') {
      const b = el.getBoundingClientRect();
      room = { l: Math.max(room.l, b.left), t: Math.max(room.t, b.top), r: Math.min(room.r, b.right), b: Math.min(room.b, b.bottom) };
    }
    const now = { shows: up.shows * Number(c.opacity), hidden: c.visibility === 'hidden', room };
    known.set(el, now);
    return now;
  };
  const seen = (el: Element) => !of(el).hidden && of(el).shows > 0.1;
  const cut = (box: DOMRect, from: Element): Box => {
    const { room } = of(from);
    return { l: Math.max(room.l, box.left), t: Math.max(room.t, box.top), r: Math.min(room.r, box.right), b: Math.min(room.b, box.bottom) };
  };
  const tools = [...menu.querySelectorAll<HTMLElement>('button, [role="button"]')].filter((b) => b.querySelector('svg') && seen(b) && !b.textContent!.trim());
  const boxes = tools.map((b) => ({ b, r: cut(b.querySelector('svg')!.getBoundingClientRect(), b) })).filter(({ r }) => r.r - r.l > 2 && r.b - r.t > 2);
  // A little air on both sides: a tool that touches the last letter reads as part of the word.
  for (const { r } of boxes) { r.l -= AIR; r.r += AIR; }
  const out = new Set<string>();
  const walk = document.createTreeWalker(menu, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const at = n.parentElement!;
    const words = n.nodeValue!.trim();
    if (!words || at.closest('style, script') || !seen(at)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    for (const line of range.getClientRects()) {
      const w = cut(line, at);
      if (w.r - w.l < 2 || w.b - w.t < 2) continue;
      for (const { b, r } of boxes) {
        if (b.contains(n)) continue;
        const over = Math.min(w.r, r.r) - Math.max(w.l, r.l) > 1 && Math.min(w.b, r.b) - Math.max(w.t, r.t) > 1;
        if (over) out.add(`${words.slice(0, 40)} x ${b.getAttribute('aria-label') ?? 'a tool'}`);
      }
    }
  }
  return [...out];
}, 3);

/** Where the words of a row stand now, with those of its neighbours in the same line. */
const places = (row: Locator) => row.evaluate((el) => {
  const line = el.closest('[data-head], li') ?? el;
  const walk = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  const out: string[] = [];
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.nodeValue!.trim() || !n.parentElement!.closest('[data-row]')) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    out.push(`${n.nodeValue!.trim().slice(0, 30)} ${Math.round(r.left)} ${Math.round(r.top)}`);
  }
  return out.join(', ');
});

/** Points at every row of the open left menu, and focuses it with the keyboard: what lay on words, and how many rows there were. */
async function sweep(page: Page): Promise<{ rows: number; /** How often the focus showed itself. */ shown: number; bad: string[] }> {
  const rows = page.locator(ROWS);
  await rows.filter({ visible: true }).first().waitFor();
  // Nothing fades while it is measured.
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
  const bad = new Set<string>();
  const count = await rows.count();
  let met = 0;
  let shown = 0;
  for (let i = 0; i < count; i++) {
    const row = rows.nth(i);
    if (!(await row.isVisible())) continue;
    await row.evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
    const box = await row.boundingBox();
    if (!box) continue;
    met++;
    await page.mouse.move(2, 2);
    const before = await places(row);
    await page.mouse.move(box.x + box.width / 3, box.y + box.height / 2);
    for (const x of await covered(page)) bad.add(`hover: ${x}`);
    const under = await places(row);
    if (under !== before) bad.add(`moved: ${before} -> ${under}`);
    await page.mouse.move(2, 2);
    // A key first: only then the focus shows itself as the keyboard's (Shift alone does not count as one).
    await page.keyboard.press('F9');
    await row.focus();
    if (await page.locator('[data-column="panel"] [data-row]:focus-visible').count()) shown++;
    for (const x of await covered(page)) bad.add(`focus: ${x}`);
  }
  return { rows: met, shown, bad: [...bad] };
}

/** Every name and second line of the menu gets longer than its row. */
const lengthen = (page: Page) => page.evaluate((sel) => {
  for (const row of document.querySelectorAll(sel)) {
    const walk = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) if (/\p{L}{3}/u.test(n.nodeValue!)) n.nodeValue += ' and words that go on past the end of every row';
  }
}, ROWS);

for (const area of AREAS)
  test(`${area}: no tool of the left menu lies on words`, async ({ page }) => {
    test.setTimeout(120_000);
    await gotoHub(page, area, { theme: 'dark' });
    // The notes by folder: heads with a plus of their own.
    if (area === '/notes') await page.getByText('Folders', { exact: true }).click();
    const own = await sweep(page);
    expect(own.rows, 'rows were met').toBeGreaterThan(1);
    expect(own.shown, 'the focus showed itself').toBeGreaterThan(0);
    expect(own.bad, 'as it is').toEqual([]);
    const used = page.locator('[data-column="panel"]').getByText('In use', { exact: true });
    if (await used.count()) expect(await used.first().evaluate((el) => el.scrollWidth <= el.clientWidth), '"In use" stands whole').toBe(true);
    await lengthen(page);
    expect((await sweep(page)).bad, 'with long words').toEqual([]);
    await page.evaluate(() => { document.documentElement.dir = 'rtl'; });
    expect((await sweep(page)).bad, 'long words, right to left').toEqual([]);
  });

/** Folds every server: a folded one names who in it needs the person. */
const fold = async (page: Page) => {
  const open = page.locator('[data-column="panel"] [data-head] [data-arrow][aria-expanded="true"]');
  while (await open.count()) await open.first().click();
};

test('folded servers: no tool lies on words', async ({ page }) => {
  test.setTimeout(120_000);
  await gotoHub(page, '/computers', { theme: 'dark' });
  await fold(page);
  expect((await sweep(page)).bad, 'as it is').toEqual([]);
  await lengthen(page);
  expect((await sweep(page)).bad, 'with long words').toEqual([]);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 320, height: 800 }, hasTouch: true, isMobile: true });
  for (const area of ['/computers', '/mail', '/tunnels'])
    test(`${area}: no tool of the left menu lies on words`, async ({ page }) => {
      await gotoHub(page, area, { theme: 'dark' });
      await page.locator('h1 button').first().click();
      await page.locator(ROWS).filter({ visible: true }).first().waitFor();
      expect(await covered(page), 'as it is').toEqual([]);
      await lengthen(page);
      expect(await covered(page), 'with long words').toEqual([]);
      if (area !== '/computers') return;
      await fold(page);
      await lengthen(page);
      expect(await covered(page), 'folded servers').toEqual([]);
    });
});
