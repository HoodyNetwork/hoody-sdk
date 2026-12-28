// Playwright: a box that scrolls down keeps its bar's room, whatever bar this browser draws. Each box is drawn from its own
// stylesheet (source class names) with a short and a long content, left to right and right to left, and read from its real
// child: the child's edges are the same with a bar and without one, and a gap stands between the child and the bar on the
// side where this browser puts it. A box that scrolls both ways is read with lines wider than it as well.
// The bar is the browser's own: high contrast shows the system's wide one, so it is read too. A bar that lies over the page
// takes no room: the edges are read the same, how far it paints over the box is not (look at it in that browser).
// A table's header runs on over that room, its fill and the line under it: read from the pixels, beside the header's own.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { startBarRoom } from './barRoom';

// Run from the API tree or from hub (Playwright's cwd), as the other kit specs that read sources.
const SRC = [resolve('hub/src'), resolve('src')].find((d) => existsSync(join(d, 'kit/tokens.css'))) ?? resolve('hub/src');
const read = (f: string): string => readFileSync(join(SRC, f), 'utf8');

/** kit/tokens.css --sp-2: the least room between what a box holds and its bar. */
const GAP = 8;

/** A box: its stylesheets and its markup around CONTENT. `#box` scrolls, `#child` is the block it holds, `#near` (if any)
 *  stands above or below the box and ends on the child's edge. `wide`: it scrolls sideways too when a line is wider than it. */
interface Surface { name: string; css: string | readonly string[]; html: string; wide?: boolean }
const KID = '<div id="child" style="background:#ddd">CONTENT</div>';
const SURFACES: readonly Surface[] = [
  { name: 'a scrolling region', css: 'kit/layouts/ScrollRegion.module.css', html: `<div id="box" class="region block" style="max-height:200px">${KID}</div>` },
  { name: 'a region of both axes', css: 'kit/layouts/ScrollRegion.module.css', html: `<div id="box" class="region both" style="max-height:200px">${KID}</div>`, wide: true },
  { name: 'a box beside its padding', css: [], html: `<div style="padding:16px"><p id="near">Near</p><div id="box" data-bar-beside="" style="max-height:200px;overflow-y:auto">${KID}</div></div>` },
  { name: "a popover's body", css: ['kit/overlays/PopoverParts.module.css', 'kit/layouts/ScrollRegion.module.css'], html: `<div style="padding:var(--pad-surface);width:320px"><div id="box" class="region block body" style="max-height:200px">${KID}</div><div id="near" class="footer">Near</div></div>` },
  { name: "a drawer's body", css: 'kit/overlays/Drawer.module.css', html: `<div style="display:contents" role="dialog"><section class="drawer" style="height:300px;flex-direction:column"><div id="box" class="body" data-drawer-body="">${KID}</div><footer class="foot"><div id="near" style="flex:1">Near</div></footer></section></div>` },
  { name: "a panel frame's body", css: 'kit/layouts/PanelFrame.module.css', html: `<section class="frame" style="height:300px;width:330px"><div id="box" class="body">${KID}</div><footer class="footer"><div id="near" style="flex:1">Near</div></footer></section>` },
  { name: 'a capped code block, lines wrapped', css: 'kit/data/Ids.module.css', html: `<pre id="box" class="pre wrap maxMd" style="--viewer-h-md:200px">${KID}</pre>` },
  { name: 'a capped code block, lines as they are', css: 'kit/data/Ids.module.css', html: `<pre id="box" class="pre maxMd" style="--viewer-h-md:200px">${KID}</pre>`, wide: true },
  { name: "a program's capped output", css: 'pages/logs/parts/Logs.module.css', html: `<div style="display:flex;flex-direction:column"><pre id="box" class="out outCap" style="max-height:200px">${KID}</pre></div>`, wide: true },
  { name: 'a table that fills its place', css: 'kit/data/DataTable.module.css', html: `<div class="wrap fill" data-fill="" style="display:flex;flex-direction:column;max-height:200px"><div id="box" class="scroll"><table class="table"><thead class="thead"><tr><th class="th">Name</th></tr></thead><tbody><tr class="tr"><td class="td"><div id="child">CONTENT</div></td></tr></tbody></table></div></div>` },
  { name: 'a table with a height of its own', css: 'kit/data/DataTable.module.css', html: `<div class="wrap"><div id="box" class="scroll capped" style="--dt-cap:200px"><table class="table"><tbody><tr class="tr"><td class="td"><div id="child">CONTENT</div></td></tr></tbody></table></div></div>` },
];

const SHORT = 'one line';
const LONG = Array.from({ length: 60 }, (_, i) => `<div>line ${i + 1}</div>`).join('');
const WIDE = `<div style="inline-size:1200px">one long line</div>`;

interface Read { down: boolean; sideways: boolean; bar: number; start: number; end: number; gap: number; near: number | null }

/** In the page: the box, its bar and its child. `start` and `end` are measured from the box's own edges on the logical
 *  side, so they read the same in both directions. `gap` stands on the side where the bar is: left or right, as drawn. */
const measure = (): Read => {
  const box = document.querySelector<HTMLElement>('#box');
  const child = document.querySelector<HTMLElement>('#child');
  if (!box || !child) throw new Error('the box and its child are drawn');
  const cs = getComputedStyle(box);
  const b = box.getBoundingClientRect();
  const c = child.getBoundingClientRect();
  const [left, right] = [parseFloat(cs.borderLeftWidth), parseFloat(cs.borderRightWidth)];
  const barLeft = box.clientLeft - left;
  const barRight = b.width - left - right - barLeft - box.clientWidth;
  const rtl = cs.direction === 'rtl';
  const gapLeft = c.left - b.left - left - barLeft;
  const gapRight = b.right - right - barRight - c.right;
  const n = document.querySelector('#near')?.getBoundingClientRect();
  return {
    // How much further than its neighbour the child reaches at its end.
    near: n ? (rtl ? n.left - c.left : c.right - n.right) : null,
    down: box.scrollHeight > box.clientHeight + 1,
    sideways: box.scrollWidth > box.clientWidth + 1,
    bar: barLeft + barRight,
    start: rtl ? b.right - c.right : c.left - b.left,
    end: rtl ? c.left - b.left : b.right - c.right,
    gap: barLeft > 0.5 ? gapLeft : barRight > 0.5 ? gapRight : rtl ? gapLeft : gapRight,
  };
};

async function draw(page: Page, s: Pick<Surface, 'css' | 'html'>, dir: 'ltr' | 'rtl', content: string): Promise<Read> {
  const sheets = ['kit/tokens.css', 'kit/base.css', ...[s.css].flat()].map(read).join('\n');
  await page.setContent(`<!doctype html><html lang="en" dir="${dir}"><head><style>${sheets}</style></head><body style="margin:0;width:640px">${s.html.replace('CONTENT', content)}</body></html>`);
  await page.evaluate(startBarRoom);
  return page.evaluate(measure);
}

// Headless Chromium hides scrollbars by default (--hide-scrollbars): without that the bar takes the room a person sees.
test.use({ launchOptions: [async ({ launchOptions }, use) => { await use({ ...launchOptions, ignoreDefaultArgs: ['--hide-scrollbars'] }); }, { scope: 'worker' }] });

for (const contrast of [false, true]) {
  test(`every box that scrolls down keeps its bar's room, both directions${contrast ? ', in high contrast' : ''}`, async ({ page }) => {
    if (contrast) {
      await page.emulateMedia({ forcedColors: 'active' });
      // A driver that does not know the setting leaves it off without a word.
      test.skip(!(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)), 'this browser cannot be asked for high contrast: look at it by hand');
    }
    for (const s of SURFACES) {
      for (const dir of ['ltr', 'rtl'] as const) {
        await test.step(`${s.name}, ${dir}`, async () => {
          const short = await draw(page, s, dir, SHORT);
          const long = await draw(page, s, dir, LONG);
          const is = JSON.stringify({ short, long });
          expect.soft(short.down, `a short content needs no bar: ${s.name}, ${dir} ${is}`).toBe(false);
          expect.soft(long.down, `a long one scrolls: ${s.name}, ${dir} ${is}`).toBe(true);
          expect.soft(long.sideways, `nothing is wider than the box: ${s.name}, ${dir} ${is}`).toBe(false);
          expect.soft(Math.abs(long.start - short.start), `the start edge stands still: ${s.name}, ${dir} ${is}`).toBeLessThanOrEqual(0.5);
          expect.soft(Math.abs(long.end - short.end), `the end edge stands still: ${s.name}, ${dir} ${is}`).toBeLessThanOrEqual(0.5);
          expect.soft(long.gap, `clear of the bar: ${s.name}, ${dir} ${is}`).toBeGreaterThanOrEqual(GAP - 0.5);
          // A wide system bar and its gap may need more than the padding they stand in: the child then ends sooner.
          if (long.near !== null) expect.soft(long.near, `never past its neighbour: ${s.name}, ${dir} ${is}`).toBeLessThanOrEqual(0.5);
          if (long.near !== null && long.bar <= GAP) expect.soft(long.near, `it ends where its neighbour does: ${s.name}, ${dir} ${is}`).toBeGreaterThanOrEqual(-0.5);
          if (!s.wide) return;
          // Lines wider than the box, few and many: the sideways bar comes, and the room beside the box's own bar is the same.
          const few = await draw(page, s, dir, WIDE);
          const many = await draw(page, s, dir, WIDE + LONG);
          const wide = JSON.stringify({ few, many });
          expect.soft(few.sideways && many.sideways, `a wide line scrolls sideways: ${s.name}, ${dir} ${wide}`).toBe(true);
          expect.soft([few.down, many.down], `only the many lines scroll down: ${s.name}, ${dir} ${wide}`).toEqual([false, true]);
          expect.soft([few.bar, many.bar], `the same room for the bar as with short lines: ${s.name}, ${dir} ${wide}`).toEqual([short.bar, short.bar]);
        });
      }
    }
  });
}

/** A table's header, its words and its classes. `drawn`: false for the header kept for a screen reader alone. */
interface Head { name: string; table: string; thead: string; words: string; drawn: boolean; root?: string }
const HEADS: readonly Head[] = [
  { name: 'a header', table: 'table', thead: 'thead', words: 'Name', drawn: true },
  { name: 'a header in the ledger colours', table: 'table ledger', thead: 'thead', words: 'Name', drawn: true },
  { name: 'a header holding a tip, under a finger', table: 'table', thead: 'thead', words: '<span class="thTip">Name</span>', drawn: true, root: '--touch-min:44px' },
  { name: 'no header drawn (a table with a state in place of its rows)', table: 'table', thead: 'thead srOnlyHead', words: 'Name', drawn: false },
];
const headed = (h: Head): Pick<Surface, 'css' | 'html'> => ({
  css: 'kit/data/DataTable.module.css',
  html: `<div class="wrap fill" data-fill="" style="display:flex;flex-direction:column;max-height:200px;${h.root ?? ''}"><div id="box" class="scroll"><table class="${h.table}"><thead class="${h.thead}"><tr><th class="th">${h.words}</th></tr></thead><tbody><tr class="tr"><td class="td"><div id="child">CONTENT</div></td></tr></tbody></table></div></div>`,
});

/** In the page: where to read from its screenshot, down the middle of the bar's room and down what lies just beside it: as tall as
 *  the drawn header, else a little taller than the usual one. Scrolled to the end first, so the thumb stands clear of it. */
const headEdge = () => {
  const box = document.querySelector<HTMLElement>('#box')!;
  const b = box.getBoundingClientRect();
  const room = b.width - box.clientWidth;
  // The header itself, not its cell: one kept for a screen reader is a pixel tall around cells of the usual height.
  const h = document.querySelector('thead')?.getBoundingClientRect().height ?? 0;
  // The bar's side: where the room is.
  const left = box.clientLeft > 0;
  return { room, height: h > 2 ? h : 40, top: b.top, inRoom: left ? b.left + room / 2 : b.right - room / 2, inHead: left ? b.left + room + 3 : b.right - room - 3 };
};
const columns = async ({ b64, at }: { b64: string; at: ReturnType<typeof headEdge> }) => {
  const img = new Image();
  img.src = `data:image/png;base64,${b64}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [img.naturalWidth, img.naturalHeight];
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  const down = (x: number) => Array.from({ length: Math.round(at.height) }, (_, y) => ctx.getImageData(Math.floor(x), Math.floor(at.top + y), 1, 1).data.slice(0, 3).join());
  return { room: down(at.inRoom), head: down(at.inHead) };
};

test("a table's header runs on over the bar's room, its fill and the line under it", async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'none' });
  test.skip(await page.evaluate(() => matchMedia('(forced-colors: active)').matches), "high contrast has no fill there: the header's line ends where the rows' lines end");
  for (const h of HEADS) {
    for (const dir of ['ltr', 'rtl'] as const) {
      for (const [rows, content] of [['few rows', SHORT], ['many rows', LONG]] as const) {
        await test.step(`${h.name}, ${dir}, ${rows}`, async () => {
          await draw(page, headed(h), dir, content);
          await page.locator('#box').evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
          const at = await page.evaluate(headEdge);
          test.skip(at.room === 0, 'this browser lays its bar over the page: the header itself runs to the edge');
          const got = await page.evaluate(columns, { b64: (await page.screenshot({ animations: 'disabled' })).toString('base64'), at });
          if (h.drawn) {
            expect.soft(got.head.at(-1), `the line under the header is seen: ${h.name}, ${dir}, ${rows}`).not.toBe(got.head[0]);
            expect.soft(got.room, `the room has the header's colours, line for line: ${h.name}, ${dir}, ${rows}`).toEqual(got.head);
          } else {
            expect.soft([...new Set(got.room)], `nothing is drawn in the room: ${h.name}, ${dir}, ${rows}`).toHaveLength(1);
          }
        });
      }
    }
  }
});

test("the ground cards lie on runs on over the bar's room", async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'none' });
  test.skip(await page.evaluate(() => matchMedia('(forced-colors: active)').matches), "high contrast has one ground everywhere, and the system's own bar covers the room");
  // The frame is painted in a colour of its own, so a room that shows it is seen.
  const cards = { css: 'kit/data/DataTable.module.css', html: '<div class="wrap fill" data-fill="" style="display:flex;flex-direction:column;max-height:200px;background:CanvasText"><div id="box" class="scroll"><table class="table list cards"><tbody><tr class="tr"><td class="td cardCell"><div id="child">CONTENT</div></td></tr></tbody></table></div></div>' };
  for (const dir of ['ltr', 'rtl'] as const) {
    for (const [rows, content] of [['few cards', SHORT], ['many cards', LONG]] as const) {
      await test.step(`${dir}, ${rows}`, async () => {
        await draw(page, cards, dir, content);
        await page.locator('#box').evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
        const at = await page.evaluate(headEdge);
        const got = await page.evaluate(columns, { b64: (await page.screenshot({ animations: 'disabled' })).toString('base64'), at });
        expect.soft(got.room, `one ground to the frame: ${dir}, ${rows}`).toEqual(got.head);
      });
    }
  }
});

/** A filling table with a group's shaded head and a selected row. `rest`: DataTable's mark for nothing to scroll,
 *  whose last column is wider by the bar's room. `place`: around it. */
const shaded = (rest: boolean, place = ['', '']): Pick<Surface, 'css' | 'html'> => ({
  css: ['kit/data/DataTable.module.css', 'kit/layouts/Layouts.module.css'],
  html: `${place[0]}<div class="wrap" data-fill="" data-table-cut="" style="display:flex;flex-direction:column;max-height:200px"><div id="box" class="scroll"${rest ? ' data-rest=""' : ''}><table class="table"><colgroup><col><col style="width:${rest ? 'calc(100px + var(--bar-room))' : '100px'}"></colgroup><thead class="thead"><tr><th class="th">Name</th><th class="thActions"></th></tr></thead><tbody><tr class="groupRow" id="group"><td colspan="2">Group</td></tr><tr class="tr selected"><td class="td">Name</td><td class="tdActions"><div id="child">CONTENT</div></td></tr></tbody></table></div></div>${place[1]}`,
});

test('with nothing to scroll the rows run to the frame, and what they hold keeps its place when the bar comes', async ({ page }) => {
  for (const dir of ['ltr', 'rtl'] as const) {
    await test.step(dir, async () => {
      const short = await draw(page, shaded(true), dir, SHORT);
      const row = await page.evaluate(() => { const g = document.querySelector('#group td')!.getBoundingClientRect(); const b = document.querySelector('#box')!.getBoundingClientRect(); return [g.left - b.left, b.right - g.right]; });
      const long = await draw(page, shaded(false), dir, LONG);
      const is = JSON.stringify({ short, long });
      expect.soft(row, `a group's head is as wide as the frame: ${dir}`).toEqual([0, 0]);
      expect.soft(short.bar, `no room beside the rows: ${dir} ${is}`).toBe(0);
      expect.soft(Math.abs(long.start - short.start), `the start edge stands still: ${dir} ${is}`).toBeLessThanOrEqual(0.5);
      expect.soft(Math.abs(long.end - short.end), `the end edge stands still: ${dir} ${is}`).toBeLessThanOrEqual(0.5);
    });
  }
});

/** Cards in a filling table, as DataTable draws them; `place` as in shaded. */
const tiles = (custom: boolean, place = ['', '']): Pick<Surface, 'css' | 'html'> => ({
  css: ['kit/data/DataTable.module.css', 'kit/layouts/Layouts.module.css'],
  html: `${place[0]}<div class="wrap" data-fill="" style="display:flex;flex-direction:column;max-height:200px"><div id="box" class="scroll"><table class="table list cards${custom ? ' cardsCustom' : ''}"><tbody><tr id="child" class="tr"><td class="td cardCell">CONTENT</td></tr></tbody></table></div></div>${place[1]}`,
});

test('cards stand as far from the frame at their end as at their start, with a bar and without one, and where the page scrolls', async ({ page }) => {
  for (const custom of [false, true]) {
    for (const dir of ['ltr', 'rtl'] as const) {
      const short = await draw(page, tiles(custom), dir, SHORT);
      const long = await draw(page, tiles(custom), dir, LONG);
      const paged = await draw(page, tiles(custom, ['<div class="fill fillFaq"><div class="tableBody">', '</div></div>']), dir, SHORT);
      const is = `${custom ? 'a page\'s own cards' : 'cards'}, ${dir} ${JSON.stringify({ short, long, paged })}`;
      expect.soft([short.down, long.down, paged.bar], is).toEqual([false, true, 0]);
      // A bar wider than the padding it stands in (the system's, in high contrast) takes the rest from the cards.
      for (const at of [short, long, paged]) expect.soft(at.end, `the same at both ends: ${is}`).toBeCloseTo(Math.max(at.start, at.bar), 0);
    }
  }
});

test('where the page scrolls and never the table, no room is kept', async ({ page }) => {
  const ends: number[] = [];
  for (const rest of [false, true]) {
    const at = await draw(page, shaded(rest, ['<div class="fill fillFaq"><div class="tableBody">', '</div></div>']), 'ltr', SHORT);
    expect.soft(at.bar, 'no room beside the rows').toBe(0);
    ends.push(at.end);
  }
  expect(ends[1], 'and none inside them').toBe(ends[0]);
});
