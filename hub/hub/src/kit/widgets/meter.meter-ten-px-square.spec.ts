// Playwright: every kit Meter is a ten-block track, 8 px tall, square, with
// 2 px gaps; empty blocks are the track grey, lit blocks the ink, and a toned meter (warn, danger) lights its blocks in
// the switch-on colour (--hx-meter-tone, which is --hx-switch-on) with a 1 px edge of the switch-on line
// (--hx-meter-edge, which is --hx-switch-on-line). Lit blocks are whole blocks: ceil(value / 10), so 10% lights exactly
// one. Counted from the drawn pixels, both themes, fine and coarse pointers; forced colours draws the track and the lit
// blocks in system colours.
//
// The colours are read from the tokens, never written here: a toned meter must draw the switch-on colour and line the
// page resolves (so a colour written into the meter's CSS in their place fails), and a toned block must stand 3:1 from
// an empty one. The switch-on colour and line are both the ink (kit/tokens.css), so a toned block is one
// solid ink block: its edge can't be told from its fill, the edge-on-tone 3:1 has nothing to compare and is skipped with
// that reason, and its blocks are read as whole one-colour blocks. The edge strokes themselves (the mask's own block
// edges, exactly one device pixel) are still checked, on a diagnostic host that sets a tone and an edge far apart.
import { devices, expect, type Locator, type Page } from '@playwright/test';
import { gotoHub, test } from '@app/e2e';
import cs from '../../pages/computers/strings.en.json';
import k3 from '../gallery/kit3.strings.en.json';

/** A diagnostic tone, edge and surface no meter colour is near, set on a host so the stroke mask can be read whatever
 *  the palette (the meter's own CSS reads the two tokens, which the host's values replace for what it holds). */
const DIAG = { tone: 'rgb(255, 214, 0)', edge: 'rgb(0, 0, 160)', under: 'rgb(255, 0, 255)' };

/** Opens every server card's AI use (parts/ServerAi.tsx: a closed disclosure whose lanes, and so their meters, are hidden
 *  until it opens). Returns the opened panels' ids (each toggle's aria-controls). */
async function openServerLanes(page: Page): Promise<string[]> {
  const toggles = page.getByRole('button', { name: new RegExp(`^${cs['srv.col.ai']}`) });
  await toggles.first().waitFor({ timeout: 20_000 }); // any card's toggle: the AI read has answered
  const panels: string[] = [];
  for (const b of await toggles.all()) {
    if ((await b.getAttribute('aria-expanded')) === 'false') await b.click();
    await expect(b).toHaveAttribute('aria-expanded', 'true');
    const id = await b.getAttribute('aria-controls');
    if (id) panels.push(id);
  }
  return panels;
}

const rgbOf = (s: string) => (s.match(/\d+/g) ?? []).map(Number);
const apart = (a: string, b: string) => {
  const [x, y] = [rgbOf(a), rgbOf(b)];
  return Math.abs((x[0] ?? 0) - (y[0] ?? 0)) + Math.abs((x[1] ?? 0) - (y[1] ?? 0)) + Math.abs((x[2] ?? 0) - (y[2] ?? 0));
};

/** The meter colours the page resolves now: the track, the ink, the tone and the edge a toned meter draws, and the
 *  switch-on colour and line they stand for. `edged`: the edge is a colour of its own beside the tone (else a toned
 *  block is one colour and has no edge to see). */
async function colours(page: Page) {
  const names = ['--hx-meter-track', '--hx-meter-fill', '--hx-meter-tone', '--hx-meter-edge', '--hx-switch-on', '--hx-switch-on-line'];
  const [track = '', ink = '', tone = '', edge = '', on = '', onLine = ''] = await Promise.all(names.map((n) => token(page, n)));
  return { track, ink, tone, edge, on, onLine, edged: apart(tone, edge) >= 24 };
}

/** A check that does not apply on this palette, said in the report rather than passed in silence. */
const skipped = (why: string) => test.info().annotations.push({ type: 'check skipped', description: why });

async function token(page: Page, name: string) {
  return page.evaluate((n) => {
    const d = document.createElement('div');
    d.style.color = `var(${n})`;
    document.body.append(d);
    const v = getComputedStyle(d).color;
    d.remove();
    return v;
  }, name);
}

async function look(m: Locator) {
  return m.evaluate((el) => {
    const c = getComputedStyle(el);
    const bar = el.firstElementChild as HTMLElement;
    const b = getComputedStyle(bar);
    // A toned bar is the edge colour with the tone laid over it in its ::before.
    const t = getComputedStyle(bar, '::before');
    const toned = t.content !== 'none' && t.content !== 'normal' && t.display !== 'none';
    const r = el.getBoundingClientRect();
    return {
      toned,
      w: r.width,
      h: Math.round(r.height * 10) / 10,
      radius: c.borderTopLeftRadius,
      mask: c.maskImage || c.webkitMaskImage,
      track: c.backgroundColor,
      fill: toned ? t.backgroundColor : b.backgroundColor,
      edge: toned ? b.backgroundColor : 'none',
      toneMask: toned ? `${t.maskImage} | ${t.maskComposite} | ${t.maskPosition}` : 'none',
      barW: bar.getBoundingClientRect().width,
      lit: bar.style.getPropertyValue('--meter-lit'),
      clip: getComputedStyle(bar).clipPath,
    };
  });
}

type Drawn = { kinds: string; gapsClear: number; edgeSides: number; edgeTop: number; edgeBottom: number; dpr: number };

/** The meter as drawn, read from its screenshot at the places the ten-block geometry puts things: the track's tenth is
 *  one period, a block its first (period - 2 px), the gap the rest. Each block's inside (1 px in from each side, so an
 *  edge stroke is left out) is read on every pixel row between the top and bottom strokes and classed L when 90% of it
 *  is the lit colour, E when 90% is the empty colour, else M (a partly painted or missing block). gapsClear counts gaps
 *  whose every device column (mid row) shows the surface under the meter while the columns just outside them do not.
 *  For lit blocks, edgeSides counts those whose first and last pixel columns are nearer the edge colour than the fill,
 *  edgeTop those whose top pixel row is and edgeBottom those whose bottom pixel row is. */
async function drawn(page: Page, m: Locator, c: { empty: string; fill: string; edge?: string }): Promise<Drawn> {
  const under = await m.evaluate((el) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const bg = getComputedStyle(p).backgroundColor;
      if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return bg;
    }
    return getComputedStyle(document.body).backgroundColor;
  });
  const cssW = (await m.boundingBox())?.width ?? 1;
  const png = (await m.screenshot({ animations: 'disabled' })).toString('base64');
  return page.evaluate(
    async ({ b64, c, under, cssW }) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const cv = new OffscreenCanvas(img.width, img.height);
      const g = cv.getContext('2d');
      if (!g) throw new Error('no 2d');
      g.drawImage(img, 0, 0);
      const data = g.getImageData(0, 0, img.width, img.height).data;
      const dpr = img.width / cssW;
      const rgb = (s: string) => (s.match(/\d+/g) ?? []).map(Number);
      const [E, F, U] = [rgb(c.empty), rgb(c.fill), rgb(under)];
      const EDGE = c.edge ? rgb(c.edge) : null;
      const d = (x: number, y: number, k: number[]) => {
        const i = (y * img.width + x) * 4;
        return Math.abs((data[i] ?? 0) - (k[0] ?? 0)) + Math.abs((data[i + 1] ?? 0) - (k[1] ?? 0)) + Math.abs((data[i + 2] ?? 0) - (k[2] ?? 0));
      };
      const P = cssW / 10;
      const inner = (a: number, b: number) => {
        const out: number[] = [];
        for (let x = Math.ceil(a * dpr); x < Math.floor(b * dpr); x++) out.push(x);
        return out;
      };
      const rows = inner(1, img.height / dpr - 1);
      let kinds = '';
      let gapsClear = 0;
      let edgeSides = 0;
      let edgeTop = 0;
      let edgeBottom = 0;
      const gaps: [number, number, number[]][] = [];
      for (let k = 0; k < 10; k++) {
        const x0 = k * P;
        const x1 = x0 + P - 2;
        let lit = 0;
        let empty = 0;
        let n = 0;
        for (const y of rows)
          for (const x of inner(x0 + 1, x1 - 1)) {
            n++;
            if (d(x, y, F) < 40) lit++;
            else if (d(x, y, E) < 40) empty++;
          }
        const kind = n && lit / n >= 0.9 ? 'L' : n && empty / n >= 0.9 ? 'E' : 'M';
        kinds += kind;
        gaps.push([x1 * dpr, (x1 + 2) * dpr, inner(x1, x1 + 2)]);
        if (EDGE && kind === 'L') {
          const nearer = (x: number, y: number) => d(x, y, EDGE) < d(x, y, F);
          const mid = rows.filter((_, i) => i % 2 === 0);
          const left = Math.floor(x0 * dpr);
          const right = Math.ceil(x1 * dpr) - 1;
          if (mid.every((y) => nearer(left, y)) && mid.every((y) => nearer(right, y))) edgeSides++;
          const top = Math.floor(dpr / 2);
          if (inner(x0, x1).every((x) => nearer(x, top))) edgeTop++;
          const bottom = img.height - 1 - Math.floor(dpr / 2);
          if (inner(x0, x1).every((x) => nearer(x, bottom))) edgeBottom++;
        }
      }
      // The gap is [x1, x1 + 2) css px: every device column in it is clear, and the column just outside it on each
      // side is not (a block), so a gap of any other width or place fails. A lit toned block's outer column is its
      // edge stroke, which in the dark theme is the surface's own near-black: that side alone is not readable.
      const gy = Math.floor(img.height / 2);
      const clear = (x: number) => d(x, gy, U) < 24;
      const blends = !!EDGE && Math.abs((EDGE[0] ?? 0) - (U[0] ?? 0)) + Math.abs((EDGE[1] ?? 0) - (U[1] ?? 0)) + Math.abs((EDGE[2] ?? 0) - (U[2] ?? 0)) < 24;
      const sideOk = (x: number, k: number) => (blends && kinds[k] === 'L') || !clear(x);
      gaps.slice(0, 9).forEach(([ga, gb, span], k) => {
        if (span.length && span.every(clear) && sideOk(Math.floor(ga) - 1, k) && sideOk(Math.ceil(gb), k + 1)) gapsClear++;
      });
      return { kinds, gapsClear, edgeSides, edgeTop, edgeBottom, dpr };
    },
    { b64: png, c, under, cssW },
  );
}

/** Ten whole blocks, `lit` of them lit from inline-start, nine clear gaps each exactly 2 px wide; toned: every lit
 *  block edged on both sides, along the top and along the bottom. */
async function expectBlocks(page: Page, m: Locator, c: { empty: string; fill: string; edge?: string }, lit: number, what: string, rtl = false) {
  const r = await drawn(page, m, c);
  const want = 'L'.repeat(lit) + 'E'.repeat(10 - lit);
  expect(r.kinds, `${what}: ten whole blocks, ${lit} lit from inline-start`).toBe(rtl ? [...want].reverse().join('') : want);
  expect(r.gapsClear, `${what}: nine clear 2 px gaps`).toBe(9);
  if (c.edge) expect([r.edgeSides, r.edgeTop, r.edgeBottom], `${what}: each lit block edged on both sides, top and bottom`).toEqual([lit, lit, lit]);
  return r;
}

/** WCAG contrast of two computed rgb() colours. */
function contrast(a: string, b: string) {
  const lum = (c: string) => {
    const [r = 0, g = 0, bl = 0] = (c.match(/\d+/g) ?? []).map(Number).map((x) => {
      const v = x / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

const meter = (page: Page, i: number) => page.getByRole('meter', { name: k3['meter.diskName'] }).nth(i); // gallery order

for (const theme of ['light', 'dark'] as const) {
  test(`a meter is ten 8 px square blocks, lit as whole blocks, ink or toned (${theme})`, async ({ hubPage: page }) => {
    await gotoHub(page, '/_kit?tab=pieces', { theme });
    await expect(page.locator('html')).toHaveAttribute('data-hx-theme', theme);
    await meter(page, 0).waitFor({ timeout: 15_000 });
    const { track, ink, tone, edge, on, onLine, edged } = await colours(page);
    expect(tone, 'the toned meter draws the switch-on colour').toBe(on);
    expect(edge, 'its edge is the switch-on line').toBe(onLine);
    // 3:1 for graphics (WCAG 1.4.11): lit ink on the empty grey. A toned block tells itself from an empty one by its
    // tone or by its edge, whichever reaches 3:1 on the grey.
    expect(contrast(ink, track), 'ink on the empty grey: 3:1').toBeGreaterThanOrEqual(3);
    expect(Math.max(contrast(edge, track), contrast(tone, track)), 'a toned block on the empty grey: 3:1').toBeGreaterThanOrEqual(3);
    // The edge on its tone: only where the edge is a colour of its own (a tone with an edge drawn round it).
    if (edged) expect(contrast(edge, tone), 'the toned edge on its tone: 3:1').toBeGreaterThanOrEqual(3);
    else skipped(`${theme}: the toned edge is its tone (${tone}): a toned block is one colour, so it has no edge to set apart from its fill`);
    // Gallery: 10, 30, 80 (warn), 95 (danger), 95 neutral, 62 filling its row.
    const want = [
      { v: 10, lit: 1, toned: false },
      { v: 30, lit: 3, toned: false },
      { v: 80, lit: 8, toned: true },
      { v: 95, lit: 10, toned: true },
      { v: 95, lit: 10, toned: false },
      { v: 62, lit: 7, toned: false },
    ];
    for (const [i, w] of want.entries()) {
      const m = meter(page, i);
      await expect(m, `meter ${i}: exact value kept`).toHaveAttribute('aria-valuenow', String(w.v));
      const l = await look(m);
      expect([l.h, l.radius], `meter ${i}: 8 px, square`).toEqual([8, '0px']);
      expect(l.mask, `meter ${i}: the ten-block mask`).toContain('repeating-linear-gradient');
      expect(l.toned, `meter ${i}: ${w.toned ? 'toned' : 'ink'}`).toBe(w.toned);
      expect(l.track, `meter ${i}: the empty grey`).toBe(track);
      expect(l.fill, `meter ${i}: lit colour, the ${w.toned ? 'switch-on colour' : 'ink'} token`).toBe(w.toned ? tone : ink);
      if (w.toned) expect(l.edge, `meter ${i}: the 1 px edge, the switch-on line token`).toContain(edge);
      // the tone is cut by the track's own mask twice, 1 px each way, kept where both hold: the strokes are the mask's
      if (w.toned) expect(l.toneMask, `meter ${i}: the tone cut by the track mask moved 1 px each way`).toMatch(/^repeating-linear-gradient.*, repeating-linear-gradient.* \| intersect(, intersect)? \| 1px 0px, -1px 0px$/);
      // both tone layers are the track's own mask, not gradients of their own
      if (w.toned) expect(l.toneMask.split(' | ')[0], `meter ${i}: both tone layers are the track's mask`).toBe(`${l.mask}, ${l.mask}`);
      else expect(l.edge, `meter ${i}: no edge on an ink meter`).toBe('none');
      // The bar is the track's own box, clipped to whole blocks: its strokes share the mask's period.
      expect(Math.abs(l.barW - l.w), `meter ${i}: the bar spans the whole track`).toBeLessThan(0.01);
      expect(l.lit, `meter ${i}: clipped to whole blocks (${w.lit})`).toBe(`${w.lit * 10}%`);
      expect(l.clip, `meter ${i}: a clip, not a width`).toContain('inset');
      // A toned block's edge is read only where it is a colour of its own; one-colour toned blocks are read whole.
      await expectBlocks(page, m, { empty: track, fill: w.toned ? tone : ink, ...(w.toned && edged ? { edge } : {}) }, w.lit, `meter ${i}`);
    }
    // Ten whole 6 px periods: the small meter is 60 px, each block 4 px.
    expect((await look(meter(page, 0))).w, 'small meter: 60 px').toBe(60);
  });
}

test('the busy meter is the same 8 px square track and still moves', async ({ hubPage: page }) => {
  await gotoHub(page, '/_kit?tab=pieces', { theme: 'light' });
  const busy = page.getByRole('progressbar', { name: k3['meter.busyName'] });
  await busy.waitFor({ timeout: 15_000 });
  const l = await busy.evaluate((el) => {
    const c = getComputedStyle(el);
    return { h: el.getBoundingClientRect().height, radius: c.borderTopLeftRadius, anim: getComputedStyle(el, '::after').animationName };
  });
  expect([l.h, l.radius], 'busy: 8 px, square').toEqual([8, '0px']);
  expect(l.anim, 'busy: still slides').not.toBe('none');
});

test('on a coarse pointer a meter keeps its ten 8 px blocks', async ({ hubPageCoarse: page }) => {
  await gotoHub(page, '/_kit?tab=pieces', { theme: 'light' });
  const m = meter(page, 1);
  await m.waitFor({ timeout: 15_000 });
  const l = await look(m);
  expect(l.h, 'coarse: 8 px').toBe(8);
  const c = await colours(page);
  await expectBlocks(page, m, { empty: c.track, fill: c.ink }, 3, 'coarse');
});

test('in forced colours the track and the lit blocks are system colours', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await gotoHub(page, '/_kit?tab=pieces', { theme: 'light' });
  const m = meter(page, 2);
  await m.waitFor({ timeout: 15_000 });
  const l = await look(m);
  const sys = await page.evaluate(() => {
    const d = document.createElement('div');
    document.body.append(d);
    d.style.color = 'GrayText';
    const gray = getComputedStyle(d).color;
    d.style.color = 'CanvasText';
    const text = getComputedStyle(d).color;
    d.remove();
    return { gray, text };
  });
  expect(l.track, 'forced: empty blocks GrayText').toBe(sys.gray);
  expect(l.fill, 'forced: lit blocks CanvasText').toBe(sys.text);
  // The bar is clipped here too: the clip must leave all eight lit blocks drawn.
  expect(l.clip, 'forced: the bar is still clipped to its lit blocks').toContain('inset');
  await expectBlocks(page, m, { empty: sys.gray, fill: sys.text }, 8, 'forced');
});

// Every server lane at 80 and over (the fixture's three: 100, 90 and 80), in both themes, read in the real palette: the
// toned look (the switch-on colour, its line as the edge where it is a colour of its own), each lane's blocks whole and
// lit from inline-start; the lane at its limit also has its level in its name and its value in words. (The raster test
// below reads the same lanes over DIAG's colours, for the strokes.)
for (const theme of ['light', 'dark'] as const)
  test(`server lanes at 80 and over: the toned look in the real palette, the limit in words (${theme})`, async ({ hubPage: page }) => {
    await gotoHub(page, '/computers/servers', { theme });
    await expect(page.locator('html')).toHaveAttribute('data-hx-theme', theme);
    const panels = await openServerLanes(page);
    const full = page.getByRole('meter', { name: /: Limit reached/ }).first(); // any lane at its limit draws alike
    await full.waitFor({ timeout: 15_000 });
    await expect(full, 'value kept').toHaveAttribute('aria-valuenow', '100');
    await expect(full, 'the level in words').toHaveAttribute('aria-valuetext', '100%, very high');
    const c = await colours(page);
    const read: string[] = [];
    for (const m of await page.locator(panels.map((id) => `[id="${id}"] li [role="meter"]`).join(', ')).all()) {
      const now = Number(await m.getAttribute('aria-valuenow'));
      if (!(now >= 80)) continue;
      await m.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const name = (await m.getAttribute('aria-label')) ?? '';
      const l = await look(m);
      expect(l.toned, `${name} (${theme}): a lane at 80 and over is a toned meter`).toBe(true);
      expect(l.fill, `${name} (${theme}): its blocks the switch-on colour`).toBe(c.on);
      expect(l.edge, `${name} (${theme}): the switch-on line as its edge`).toContain(c.onLine);
      await expectBlocks(page, m, { empty: c.track, fill: c.on, ...(c.edged ? { edge: c.edge } : {}) }, Math.min(10, Math.ceil(now / 10)), `${name} (${theme})`);
      read.push(name);
    }
    expect(read.length, `the fixture's three lanes at 80 and over read (${read.join(' | ')})`).toBe(3);
  });

test('right to left: the blocks light from the right, each toned block still whole (and edged where it has an edge)', async ({ hubPage: page }) => {
  await gotoHub(page, '/_kit?tab=pieces', { theme: 'light' });
  await meter(page, 0).waitFor({ timeout: 15_000 });
  const c = await colours(page);
  await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
  try {
    await expectBlocks(page, meter(page, 1), { empty: c.track, fill: c.ink }, 3, 'rtl ink', true);
    await expectBlocks(page, meter(page, 2), { empty: c.track, fill: c.tone, ...(c.edged ? { edge: c.edge } : {}) }, 8, 'rtl toned', true);
  } finally {
    await page.evaluate(() => document.documentElement.removeAttribute('dir'));
  }
});

// The chalk highlight changes the accent (kit/tokens.css data-hx-hl), not the meter: a toned meter still draws the
// switch-on colour and line it resolves under chalk, and a toned block still stands 3:1 from an empty one.
test('the chalk highlight: a toned meter keeps the switch-on tokens, its blocks told from empty ones on the grey', async ({ hubPage: page }) => {
  await gotoHub(page, '/_kit?tab=pieces', { theme: 'light' });
  await meter(page, 0).waitFor({ timeout: 15_000 });
  await page.evaluate(() => document.documentElement.setAttribute('data-hx-hl', 'chalk'));
  try {
    const c = await colours(page);
    expect([c.tone, c.edge], 'chalk: the tone and edge are the switch-on colour and line').toEqual([c.on, c.onLine]);
    expect(Math.max(contrast(c.edge, c.track), contrast(c.tone, c.track)), 'chalk: a toned block on the empty grey: 3:1').toBeGreaterThanOrEqual(3);
    const l = await look(meter(page, 2));
    expect(l.fill, 'chalk: drawn in the tone').toBe(c.tone);
    await expectBlocks(page, meter(page, 2), { empty: c.track, fill: c.tone, ...(c.edged ? { edge: c.edge } : {}) }, 8, 'chalk toned');
  } finally {
    await page.evaluate(() => document.documentElement.removeAttribute('data-hx-hl'));
  }
});

// The Computers list's Usage cell. No page draws this cell, so this
// mounts its real parts on the real list instead: inside a list
// cell, a 140 px box (the Usage column's `meta.width`) with that cell's own padding and a clip, holding the page's own
// `usageStack` rule (its CSS module class, read from the page's styles) and three real kit meters taken from the gallery.
// Every meter must sit inside the box, one under another.
async function stackedCell(page: Page, theme: 'light' | 'dark') {
  await gotoHub(page, '/_kit?tab=pieces', { theme });
  await meter(page, 0).waitFor({ timeout: 15_000 });
  const html = await Promise.all([1, 2, 3].map((i) => meter(page, i).evaluate((el) => el.outerHTML)));
  await gotoHub(page, '/computers', { theme });
  await page.getByRole('searchbox').first().waitFor({ timeout: 15_000 }); // the list's one search box
  await page.getByRole('row').nth(1).waitFor({ timeout: 15_000 }); // the first body row
  return page.evaluate(
    ({ html, header }) => {
      let stack = '';
      for (const sheet of [...document.styleSheets]) {
        let rules: CSSRuleList | null = null;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        for (const r of [...rules]) {
          const m = r instanceof CSSStyleRule ? /^\.([\w-]*usageStack[\w-]*)$/.exec(r.selectorText) : null;
          if (m?.[1]) stack = m[1];
        }
      }
      if (!stack) throw new Error('no usageStack rule on the page');
      const ths = [...document.querySelectorAll('thead th')];
      const col = ths.length - 1;
      if (col < 0 || !header) throw new Error('no header');
      const cells = [...document.querySelectorAll('tbody tr')].map((tr) => tr.children[col]).filter((c): c is HTMLElement => c instanceof HTMLElement);
      if (!cells.length) throw new Error('no cells');
      const out = cells.map((td) => {
        const pad = getComputedStyle(td);
        const box = document.createElement('div');
        box.style.cssText = `box-sizing:border-box;inline-size:140px;overflow:hidden;padding-inline:${pad.paddingLeft} ${pad.paddingRight}`;
        box.innerHTML = `<span class="${stack}">${html.join('')}</span>`;
        td.replaceChildren(box);
        const c = box.getBoundingClientRect();
        const ms = [...box.querySelectorAll('[role="meter"]')].map((m) => m.getBoundingClientRect());
        return {
          cellW: Math.round(c.width),
          n: ms.length,
          inside: ms.every((r) => r.left >= c.left + parseFloat(pad.paddingLeft) - 0.5 && r.right <= c.right - parseFloat(pad.paddingRight) + 0.5 && r.top >= c.top - 0.5 && r.bottom <= c.bottom + 0.5),
          stacked: ms.every((r, i) => i === 0 || r.top >= (ms[i - 1]?.bottom ?? 0) - 0.5),
          widths: ms.map((r) => Math.round(r.width)),
        };
      });
      return { stack, out };
    },
    { html, header: cs['col.usage'] },
  );
}

for (const theme of ['light', 'dark'] as const) {
  test(`the Computers list's Usage cell holds its three meters stacked inside the 140 px cell (fine, ${theme})`, async ({ page }) => {
    await page.setViewportSize({ width: 1350, height: 1000 });
    const r = await stackedCell(page, theme);
    for (const [i, c] of r.out.entries()) {
      expect(c.n, `cell ${i}: three meters`).toBe(3);
      expect(c.cellW, `cell ${i}: the 140 px column`).toBeLessThanOrEqual(140);
      expect(c.widths, `cell ${i}: small meters`).toEqual([60, 60, 60]);
      expect([c.inside, c.stacked], `cell ${i} (${c.cellW} px): inside the cell, one under another`).toEqual([true, true]);
    }
  });

  test(`the Computers list's Usage cell holds its three meters stacked inside the 140 px cell (coarse, ${theme})`, async ({ browser }) => {
    // A touch screen at a desktop width, so the list is still a table (the shared coarse page is phone-sized: cards).
    const ctx = await browser.newContext({ ...devices['Desktop Chrome'], viewport: { width: 1350, height: 1000 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    try {
      const r = await stackedCell(page, theme);
      expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), 'a coarse pointer').toBe(true);
      for (const [i, c] of r.out.entries()) {
        expect(c.n, `coarse cell ${i}: three meters`).toBe(3);
        expect(c.cellW, `coarse cell ${i}: the 140 px column`).toBeLessThanOrEqual(140);
        expect([c.inside, c.stacked], `coarse cell ${i} (${c.cellW} px): inside the cell, one under another`).toEqual([true, true]);
      }
    } finally {
      await ctx.close();
    }
  });
}

// Raster limits: every device pixel of a toned meter, at
// fractional widths, at DPR 1 and 2. raster() reads the mid row's device columns as runs of E(edge)/F(fill)/T(track)/
// U(surface), and checks that down every fill column the top and bottom DPR rows are the edge. In dark the edge is the
// card's near-black, so on the card edge and surface read as one class (D, `blends`); the test then reads only the
// block order there, and checkRuns() judges the same meter on a diagnostic surface. At fractional widths the browser
// snaps the mask's stops to device pixels, so a block may be a pixel wider than its neighbour; the strokes must follow
// the drawn blocks, not an ideal float.
type Run = [string, number, number];

// The mid row's runs, judged: read in order as exactly ten blocks, each followed by
// its gap, and nothing else. A lit block is edge, fill, edge; an unlit block is track; every gap is exactly 2 x DPR
// surface columns, except the last, the mask's tail, which the shot's whole-column read may cut by one column (never
// missing) where the meter ends inside a device pixel; at a whole device width it is exact. Each block starts within
// one device pixel of k x width / 10. Every stroke is exactly DPR columns (the strokes are the mask's own block edges).
// A stroke off by any amount, an edge anywhere but beside a fill, or any run left over fails. Needs a surface that is told apart from the edge
// (blends false); the dark card is checked separately. `solid`: a one-colour toned meter (its edge is its tone), read
// with no edge class, so a lit block is one fill run; its blocks, gaps and period are held the same way. `rtl`: a meter
// right to left. The mask's period still runs left to right (each block then its gap, the tail gap at the right end);
// only the clip is mirrored, so the lit blocks are the LAST `lit` of the ten read.
export function checkRuns(runs: Run[], o: { lit: number; dpr: number; W: number; solid?: boolean; rtl?: boolean }): string[] {
  const { lit, dpr, W, solid = false, rtl = false } = o;
  const isLit = (k: number) => (rtl ? k >= 10 - lit : k < lit);
  const bad: string[] = [];
  // the shot's whole-column read cuts the tail only where the meter ends inside a device pixel
  const tailCut = Number.isInteger(Math.round(W * dpr * 1000) / 1000) ? 0 : 1;
  let i = 0;
  const take = (k: string) => (runs[i]?.[0] === k ? runs[i++] : undefined);
  const stroke = (r: Run | undefined, at: string) => {
    const n = r ? r[1] : 0;
    if (n !== dpr) bad.push(`${at}: stroke ${n} device px, not ${dpr}`);
  };
  for (let k = 0; k < 10 && !bad.length; k++) {
    const start = runs[i]?.[2] ?? -1;
    const want = (k * W * dpr) / 10;
    if (Math.abs(start - want) > 1) bad.push(`block ${k} starts at col ${start}, the period puts it at ${want.toFixed(2)}`);
    if (isLit(k) && solid) {
      if (!take('F')) bad.push(`block ${k}: want a lit one-colour block at col ${start}, got ${runs[i]?.[0] ?? 'the end'}`);
    } else if (isLit(k)) {
      stroke(take('E'), `lit block ${k} left edge`);
      if (!take('F')) bad.push(`block ${k}: want a lit fill at col ${start}, got ${runs[i]?.[0] ?? 'the end'}`);
      stroke(take('E'), `lit block ${k} right edge`);
    } else if (!take('T')) bad.push(`block ${k}: want an unlit track at col ${start}, got ${runs[i]?.[0] ?? 'the end'}`);
    const gap = take('U');
    const last = k === 9;
    if (!gap) bad.push(`block ${k}: no gap after it`);
    else if (!last && gap[1] !== 2 * dpr) bad.push(`gap at col ${gap[2]}: ${gap[1]} device px, not ${2 * dpr}`);
    else if (last && (gap[1] > 2 * dpr || gap[1] < 2 * dpr - tailCut)) bad.push(`tail gap at col ${gap[2]}: ${gap[1]} device px`);
  }
  if (!bad.length && i !== runs.length) bad.push(`runs left over from col ${runs[i]?.[2]}: ${runs.slice(i).map((r) => r[0] + r[1]).join(' ')}`);
  return bad;
}

// The checker itself, on runs written out by hand: the drawn meter passes; the two strokes
// the old stroke gradient drew a column off, a stroke three columns off, a 3 px gap (between lit blocks, at the lit/unlit
// change and between unlit blocks), a wide closing edge, a missing gap (the last one too), an edge outside a lit
// block and a run after the tail all fail.
test('the raster checker: every stroke exactly DPR columns; one a column off fails', () => {
  const parse = (t: string): Run[] => {
    let x = 0;
    return t.split(' ').map((p) => {
      const r: Run = [p[0] ?? '?', Number(p.slice(1)), x];
      x += r[1];
      return r;
    });
  };
  // The 101.7 px meter at DPR 1 as the browser draws it: fills of 6 or 7 columns.
  const fills = [6, 6, 7, 6, 6, 6, 6, 7, 6, 6];
  const W = 101.7;
  const meter = (lit: number, alt: Record<number, string> = {}, tail = 'T8 U2 T8 U1') =>
    fills
      .slice(0, lit)
      .map((f, k) => alt[k] ?? `E1 F${f} E1 U2`)
      .join(' ')
      .concat(lit < 10 ? ` ${tail}` : '');
  const ok = (t: string, lit = 8) => checkRuns(parse(t), { lit, dpr: 1, W });
  expect(ok(meter(8)), 'the drawn meter').toEqual([]);
  expect(ok(meter(8, { 5: 'E2 F5 E1 U2' })), 'a 2 px left band (the old 73.3 px drift) fails').not.toEqual([]);
  expect(ok(meter(8, { 4: 'E1 F7 U2' })), 'a missing right edge (the old 157.45 px drift) fails').not.toEqual([]);
  expect(ok(meter(8, { 7: 'E1 F4 E4 U2' })), 'a 4 px stroke is three off').not.toEqual([]);
  expect(ok(meter(8, { 2: 'E2 F6 E1 U2', 5: 'E2 F5 E1 U2' })), 'two strokes a pixel off').not.toEqual([]);
  expect(ok(meter(8, { 3: 'E1 F5 E1 U3' })), 'a 3 px gap between lit blocks').not.toEqual([]);
  expect(ok(meter(8, { 7: 'E1 F6 E1 U3' })), 'a 3 px gap at the lit/unlit change').not.toEqual([]);
  expect(ok(meter(8, {}, 'T7 U3 T8 U1')), 'a 3 px gap between unlit blocks').not.toEqual([]);
  expect(ok(meter(8, { 7: 'E1 F9 E1' })), 'no gap after the last lit block').not.toEqual([]);
  expect(ok(meter(10).replace(/U2$/, 'U1'), 10), 'ten lit').toEqual([]);
  expect(ok(meter(10, { 9: 'E1 F4 E3 U1' }), 10), 'a closing edge 3 px wide').not.toEqual([]);
  expect(checkRuns(parse(meter(8)), { lit: 8, dpr: 2, W }).length, 'the same runs at DPR 2: every stroke off').toBeGreaterThan(0);
  // An edge painted into an unlit block, and a missing last gap inside the meter.
  expect(ok(meter(8, {}, 'E4 T4 U2 T8 U1')), 'an edge in the first unlit block').not.toEqual([]);
  expect(ok(meter(8, {}, 'T8 U2 T8 E1')), 'an edge in the tail').not.toEqual([]);
  const sixty = (last: string) => Array.from({ length: 9 }, () => 'E1 F2 E1 U2').concat([last]).join(' ');
  const ok60 = (t: string) => checkRuns(parse(t), { lit: 10, dpr: 1, W: 60 });
  expect(ok60(sixty('E1 F2 E1 U2')), 'the 60 px meter, ten lit').toEqual([]);
  expect(ok60(sixty('E1 F4 E1')), 'the 60 px meter without its last gap').not.toEqual([]);
  expect(ok60(sixty('E1 F2 E1 U2 T1')), 'a run after the tail').not.toEqual([]);
  // One-colour toned blocks (the edge is the tone): each lit block one fill run of the block's whole width.
  const solid = (lit: number, alt: Record<number, string> = {}, tail = 'T8 U2 T8 U1') =>
    fills
      .slice(0, lit)
      .map((f, k) => alt[k] ?? `F${f + 2} U2`)
      .join(' ')
      .concat(lit < 10 ? ` ${tail}` : '');
  const okSolid = (t: string, lit = 8) => checkRuns(parse(t), { lit, dpr: 1, W, solid: true });
  expect(okSolid(solid(8)), 'the drawn one-colour meter').toEqual([]);
  expect(okSolid(solid(10).replace(/U2$/, 'U1'), 10), 'one-colour, ten lit').toEqual([]);
  expect(okSolid(solid(8, { 3: 'F7 U3' })), 'one-colour: a 3 px gap between lit blocks').not.toEqual([]);
  expect(okSolid(solid(8, { 7: 'F9' })), 'one-colour: no gap after the last lit block').not.toEqual([]);
  expect(okSolid(solid(8, {}, 'T7 U3 T8 U1')), 'one-colour: a 3 px gap between unlit blocks').not.toEqual([]);
  expect(okSolid(solid(7, {}, 'T8 U2 T8 U2 T8 U1'), 8), 'one-colour: one lit block short').not.toEqual([]);
  expect(okSolid(meter(8)), 'edged runs read as one-colour: an edge run is left over').not.toEqual([]);
  expect(ok(solid(8)), 'one-colour runs read as edged: no edge strokes').not.toEqual([]);
  // Right to left: the period runs left to right as ever and the clip keeps the last blocks, so the unlit blocks come
  // first and the tail gap stays at the right end.
  const rtlMeter = (lit: number, alt: Record<number, string> = {}) =>
    fills.map((f, k) => alt[k] ?? (k < 10 - lit ? `T${f + 2} U2` : `E1 F${f} E1 U2`)).join(' ').replace(/U2$/, 'U1');
  const okRtl = (t: string, lit = 8) => checkRuns(parse(t), { lit, dpr: 1, W, rtl: true });
  expect(okRtl(rtlMeter(8)), 'right to left: two unlit, then eight lit to the end').toEqual([]);
  expect(okRtl(rtlMeter(10), 10), 'right to left, ten lit').toEqual([]);
  expect(ok(rtlMeter(8)), 'right-to-left runs judged left to right').not.toEqual([]);
  expect(okRtl(meter(8)), 'left-to-right runs judged right to left').not.toEqual([]);
  expect(okRtl(rtlMeter(8, { 2: 'E2 F6 E1 U2' })), 'right to left: a 2 px left band on the first lit block').not.toEqual([]);
  expect(okRtl(rtlMeter(8, { 9: 'E1 F6 U3' })), 'right to left: the last block with no right edge').not.toEqual([]);
  expect(okRtl(rtlMeter(8, { 1: 'T8 U3' })), 'right to left: a 3 px gap at the unlit/lit change').not.toEqual([]);
});

// The last gap reads one column short only where the
// meter ends inside a device pixel; at a whole width a last block grown one column into its gap fails.
test('the raster checker: a last gap one column short at a whole width fails', () => {
  let x = 0;
  const parse = (t: string): Run[] =>
    t.split(' ').map((p) => {
      const r: Run = [p[0] ?? '?', Number(p.slice(1)), x];
      x += r[1];
      return r;
    });
  const runs = parse(Array.from({ length: 9 }, () => 'E1 F2 E1 U2').concat(['E1 F3 E1 U1']).join(' '));
  expect(checkRuns(runs, { lit: 10, dpr: 1, W: 60 }), 'the last block grown into its gap').not.toEqual([]);
});

// The element shot is clipped to the meter's box rounded out to whole CSS pixels (Playwright's enclosingIntRect: floor
// of the start, ceil of the end), so a meter that starts between two CSS pixels (on a whole device pixel at DPR 2, x.5)
// has device columns of what is under it first: raster() reads from the meter's own first device column and row,
// (start - floor(start)) x DPR in, from where the meter is in the page at the shot. One-colour toned meters (edge = tone)
// are read with no edge class (`solid`), every row of a lit block the fill.
async function raster(page: Page, m: Locator, c: { track: string; tone: string; edge: string }, dpr: number) {
  const png = (await m.screenshot({ animations: 'disabled' })).toString('base64');
  // Read where the shot left the page: its own scroll into view comes first.
  const at = await m.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x + window.scrollX, y: r.y + window.scrollY, w: r.width, h: r.height, under: getComputedStyle(el.parentElement as Element).backgroundColor };
  });
  const ox = Math.round((at.x - Math.floor(at.x + 1e-3)) * dpr);
  const oy = Math.round((at.y - Math.floor(at.y + 1e-3)) * dpr);
  return page.evaluate(
    async ({ b64, c, under, W, H, dpr, ox, oy }) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const cv = new OffscreenCanvas(img.width, img.height);
      const g = cv.getContext('2d');
      if (!g) throw new Error('no 2d');
      g.drawImage(img, 0, 0);
      const data = g.getImageData(0, 0, img.width, img.height).data;
      const rgb = (s: string) => (s.match(/\d+/g) ?? []).map(Number);
      const dist = (a: number[], b: number[]) => Math.abs((a[0] ?? 0) - (b[0] ?? 0)) + Math.abs((a[1] ?? 0) - (b[1] ?? 0)) + Math.abs((a[2] ?? 0) - (b[2] ?? 0));
      const solid = dist(rgb(c.edge), rgb(c.tone)) < 24;
      const ref: [string, number[]][] = [...(solid ? [] : [['E', rgb(c.edge)] as [string, number[]]]), ['F', rgb(c.tone)], ['T', rgb(c.track)], ['U', rgb(under)]];
      const blends = !solid && dist(rgb(c.edge), rgb(under)) < 24;
      const one = (k: string) => (blends && (k === 'E' || k === 'U') ? 'D' : k);
      const read = (cx: number, cy: number) => {
        const [x, y] = [cx + ox, cy + oy];
        const i = (y * img.width + x) * 4;
        const px = [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0];
        let best = 'U';
        let bd = Infinity;
        for (const [k, v] of ref) {
          const d = dist(px, v);
          if (d < bd) [best, bd] = [k, d];
        }
        return one(best);
      };
      // The element shot rounds its clip out to whole pixels: read only the meter's own device columns and rows.
      const cols = Math.floor(W * dpr + 1e-6);
      const rowsH = Math.round(H * dpr);
      if (ox + cols > img.width || oy + rowsH > img.height) throw new Error(`the shot (${img.width}x${img.height}) does not hold the meter from ${ox},${oy}`);
      const midY = Math.floor(rowsH / 2);
      const runs: [string, number, number][] = [];
      for (let x = 0; x < cols; x++) {
        const k = read(x, midY);
        const last = runs[runs.length - 1];
        if (last && last[0] === k) last[1]++;
        else runs.push([k, 1, x]);
      }
      // The fill columns, for the row check below.
      const fillRuns = runs.filter((r) => r[0] === 'F');
      const bad: string[] = [];
      // Down every fill column: the top and bottom DPR rows are the edge, the rest the fill (one-colour: all the fill).
      for (const r of fillRuns)
          for (let x = r[2]; x < r[2] + r[1]; x++)
            for (let y = 0; y < rowsH; y++) {
              const rw = !solid && (y < dpr || y >= rowsH - dpr) ? one('E') : 'F';
              const rg = read(x, y);
              if (rw !== rg && bad.length < 12) bad.push(`col ${x} row ${y}: want ${rw} got ${rg}`);
            }
      return { cssW: img.width / dpr, cols, rowBad: bad.slice(0, 12), blends, solid, runs, ox, oy };
    },
    { b64: png, c, under: at.under, W: at.w, H: at.h, dpr, ox, oy },
  );
}

for (const dpr of [1, 2] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`a toned meter at fractional widths: every block, gap and edge band exact, on the block's period (DPR ${dpr}, ${theme})`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: 1350, height: 900 }, deviceScaleFactor: dpr });
      const page = await ctx.newPage();
      try {
        await gotoHub(page, '/_kit?tab=pieces', { theme });
        await meter(page, 3).waitFor();
        const real = await colours(page);
        // The card host reads the palette's own tone and edge (one-colour blocks where the edge is the tone); the
        // diagnostic host sets DIAG's tone and edge, so every edge stroke is read whatever the palette.
        const cOf = { rl: { track: real.track, tone: real.tone, edge: real.edge }, rd: { track: real.track, tone: DIAG.tone, edge: DIAG.edge } };
        // The gallery's 80 (warn, 8 lit) and 95 (danger, 10 lit) meters, laid out at fractional widths from an integer
        // start (what `size="fill"` gives a meter in a fractional column).
        const widths = [60, 73.3, 101.7, 157.45, 333.33];
        // Two hosts: the card (the real surface and colours) and a diagnostic one (DIAG: a magenta surface and a tone
        // and edge no meter colour is near), so the edge, the fill and the gap are told apart there in both themes.
        await page.evaluate(
          ({ widths, name, diag }) => {
            const src = [...document.querySelectorAll(`[role="meter"][aria-label="${name}"]`)];
            for (const [id, bg, top] of [['rl', 'var(--hx-card)', 16], ['rd', diag.under, 460]] as const) {
              const host = document.createElement('div');
              host.id = id;
              host.style.cssText = `position:fixed;left:16px;top:${top}px;z-index:99999;padding:8px;background:${bg};display:grid;gap:8px;justify-items:start`;
              if (id === 'rd') {
                host.style.setProperty('--hx-meter-tone', diag.tone);
                host.style.setProperty('--hx-meter-edge', diag.edge);
              }
              for (const i of [2, 3])
                for (const w of widths) {
                  const m = src[i]?.cloneNode(true) as HTMLElement;
                  m.style.inlineSize = `${w}px`;
                  m.dataset.rl = `${i}-${w}`;
                  host.append(m);
                }
              document.body.append(host);
            }
          },
          { widths, name: k3['meter.diskName'], diag: DIAG },
        );
        // The diagnostic host's meters draw its tone and edge (the tokens reach them), the card's the palette's.
        const drawnBy = (host: string) =>
          page.locator(`#${host} [data-rl="2-60"]`).evaluate((e) => {
            const bar = e.firstElementChild as Element;
            return { tone: getComputedStyle(bar, '::before').backgroundColor, edge: getComputedStyle(bar).backgroundColor };
          });
        expect(await drawnBy('rd'), 'the diagnostic host sets the tone and the edge').toEqual({ tone: DIAG.tone, edge: DIAG.edge });
        expect(await drawnBy('rl'), "the card host keeps the palette's").toEqual({ tone: real.tone, edge: real.edge });
        for (const [i, lit] of [[2, 8], [3, 10]] as const)
          for (const w of widths)
            for (const host of ['rl', 'rd'] as const) {
              const m = page.locator(`#${host} [data-rl="${i}-${w}"]`);
              const box = await m.boundingBox();
              expect(Math.abs((box?.width ?? 0) - w), `${w} px meter laid out at its width`).toBeLessThan(0.02);
              const r = await raster(page, m, cOf[host], dpr);
              const what = `${lit} lit at ${w} px, DPR ${dpr}, on the ${host === 'rl' ? 'card' : 'diagnostic surface'}${r.solid ? ', one-colour' : ''} (runs ${r.runs.map((x) => x[0] + x[1]).join(' ')})`;
              expect(r.solid && host === 'rd', 'the diagnostic host is never one-colour').toBe(false);
              expect(r.cssW - w, 'the shot covers the meter, rounded out by under one device pixel').toBeGreaterThanOrEqual(-0.01);
              expect(r.cssW - w, 'the shot covers the meter, rounded out by under one device pixel').toBeLessThan(1.01);
              expect(r.rowBad, `${what}: down every fill column, edge rows top and bottom (one-colour: fill all the way)`).toEqual([]);
              if (r.blends) {
                // The dark card: edge and gap are one colour here, so only the blocks' order is read (the diagnostic
                // host checks every stroke and gap of the same meter).
                expect(host, 'only the dark card blends the edge into the surface').toBe('rl');
                const order = r.runs.map((x) => x[0]).filter((k) => k === 'F' || k === 'T').join('');
                expect(order, `${what}: ${lit} lit blocks then unlit`).toBe('F'.repeat(lit) + 'T'.repeat(10 - lit));
              } else {
                // Every width and DPR exact: the strokes are the mask's own block edges (one-colour: whole blocks).
                expect(checkRuns(r.runs, { lit, dpr, W: w, solid: r.solid }), `${what}: whole blocks, exact strokes and 2 px gaps on the period`).toEqual([]);
              }
            }
      } finally {
        await ctx.close();
      }
    });
  }
}

// Right to left (Widgets.module.css .meterBar:dir(rtl), the mirrored clip): the gallery's two toned meters at the same
// fractional widths, on a diagnostic host set to rtl (DIAG's surface, tone and edge), DPR 1 and 2. The mask's period
// still runs left to right, so the lit blocks are the last ones read (checkRuns `rtl`): every stroke, block and gap
// exact, the edge rows top and bottom. One theme: DIAG sets every colour read here but the track.
for (const dpr of [1, 2] as const) {
  test(`right to left, a toned meter at fractional widths: the lit blocks at the end, every stroke exact (DPR ${dpr})`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1350, height: 900 }, deviceScaleFactor: dpr });
    const page = await ctx.newPage();
    try {
      await gotoHub(page, '/_kit?tab=pieces', { theme: 'light' });
      await meter(page, 3).waitFor();
      const real = await colours(page);
      const widths = [60, 73.3, 101.7, 157.45, 333.33];
      await page.evaluate(
        ({ widths, name, diag }) => {
          const src = [...document.querySelectorAll(`[role="meter"][aria-label="${name}"]`)];
          const host = document.createElement('div');
          host.id = 'rr';
          host.dir = 'rtl';
          // Each meter's left edge on the host's whole-pixel content edge (justify-items: left, not the rtl start), as
          // the left-to-right test lays its meters out from an integer start: the mask's period runs from that edge.
          host.style.cssText = `position:fixed;left:16px;top:16px;z-index:99999;padding:8px;background:${diag.under};display:grid;gap:8px;justify-items:left`;
          host.style.setProperty('--hx-meter-tone', diag.tone);
          host.style.setProperty('--hx-meter-edge', diag.edge);
          for (const i of [2, 3])
            for (const w of widths) {
              const m = src[i]?.cloneNode(true) as HTMLElement;
              m.style.inlineSize = `${w}px`;
              m.dataset.rl = `${i}-${w}`;
              host.append(m);
            }
          document.body.append(host);
        },
        { widths, name: k3['meter.diskName'], diag: DIAG },
      );
      expect(await page.locator('#rr [data-rl="2-60"]').evaluate((e) => e.matches(':dir(rtl)')), 'the host\'s meters are right to left').toBe(true);
      expect(await page.locator('#rr [role="meter"]').evaluateAll((ms) => ms.map((e) => e.getBoundingClientRect().x)), 'every meter from the same whole-pixel left edge').toEqual(Array(10).fill(24));
      const c = { track: real.track, tone: DIAG.tone, edge: DIAG.edge };
      for (const [i, lit] of [[2, 8], [3, 10]] as const)
        for (const w of widths) {
          const m = page.locator(`#rr [data-rl="${i}-${w}"]`);
          const box = await m.boundingBox();
          expect(Math.abs((box?.width ?? 0) - w), `${w} px meter laid out at its width`).toBeLessThan(0.02);
          const r = await raster(page, m, c, dpr);
          const what = `right to left, ${lit} lit at ${w} px, DPR ${dpr} (runs ${r.runs.map((x) => x[0] + x[1]).join(' ')})`;
          expect([r.blends, r.solid], `${what}: read over a surface its edge does not blend into, edge and tone apart`).toEqual([false, false]);
          expect(r.rowBad, `${what}: down every fill column, edge rows top and bottom`).toEqual([]);
          expect(checkRuns(r.runs, { lit, dpr, W: w, rtl: true }), `${what}: the lit blocks at the end, whole, exact strokes and 2 px gaps on the period`).toEqual([]);
        }
    } finally {
      await ctx.close();
    }
  });
}

// A server lane's meter starts on the first whole DEVICE pixel of its lane (the lane's start, or under a device pixel
// after it: parts/ServerAi.tsx useWholePixelStart) and fills the rest, rounded down to a whole 10 px period; there every
// toned lane meter is exact by the same raster check as the gallery's: strokes, blocks and 2 px gaps. The cards at 1440,
// 1366 and 1024, and at 390 on touch, each card's AI use opened; DPR 1 and 2. Only the meters in the opened AI use
// panels are read (the page's other meters are not lanes). First every numeric lane's geometry, against its lane's own
// box (the fixture's seven: Bright Lynx 100, 80, 20, 0; Vivid Hawk 40, 0, 90; the third card's lanes start between two
// pixels at 1440 and 1366), then each toned lane (80 and over: the fixture's three) by raster, read over DIAG's surface
// with DIAG's tone and edge set on its bar, as the gallery's diagnostic host. Each meter is scrolled to the middle of the
// window first, so nothing fixed on the page (the 390 page's floating button) covers it.
const onDevicePixel = (v: number, dpr: number) => Math.abs(v * dpr - Math.round(v * dpr)) <= 0.01;
/** Where a lane's meter must start: the lane's start, or the next whole device pixel after it (a start within a
 *  thousandth of a device pixel of a whole one is on it). Left to right. */
const meterStart = (laneX: number, dpr: number) => {
  const at = laneX * dpr;
  const near = Math.round(at);
  return (Math.abs(at - near) < 1e-3 ? near : Math.ceil(at)) / dpr;
};
for (const [vw, coarse] of [[1440, false], [1366, false], [1024, false], [390, true]] as const)
  for (const dpr of [1, 2] as const)
    for (const theme of ['light', 'dark'] as const)
      test(`server lane meters start on a whole device pixel and toned ones are exact at ${vw}${coarse ? ' on touch' : ''}, DPR ${dpr} (${theme})`, async ({ browser }) => {
        const ctx = await browser.newContext({ viewport: { width: vw, height: 900 }, deviceScaleFactor: dpr, hasTouch: coarse, isMobile: coarse });
        const page = await ctx.newPage();
        try {
          await gotoHub(page, '/computers/servers', { theme });
          const panels = await openServerLanes(page);
          expect(panels.length, 'the two read servers: their AI use opened').toBe(2);
          const lanes = page.locator(panels.map((id) => `[id="${id}"] li`).join(', '));
          await expect(lanes, 'five lanes a server').toHaveCount(10);
          const c = await colours(page);
          const meters = lanes.locator('[role="meter"]');
          await expect(meters, 'the seven numeric lanes draw a meter').toHaveCount(7);
          // Geometry, every numeric lane, before any raster.
          for (const m of await meters.all()) {
            const lane = m.locator('xpath=ancestor::li[1]');
            await m.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
            const [lb, mb] = [await lane.evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect), await m.evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect)];
            const start = meterStart(lb.x, dpr);
            const what = `${await m.getAttribute('aria-label')}: lane x ${lb.x} w ${lb.width}, meter x ${mb.x} w ${mb.width}, DPR ${dpr}`;
            expect(Math.abs(mb.x - start), `${what}: from the lane's first whole device pixel (${start})`).toBeLessThanOrEqual(0.01);
            expect(onDevicePixel(mb.x, dpr), `${what}: on a whole device pixel`).toBe(true);
            expect(mb.width, `${what}: a whole 10 px period of the room left in its lane`).toBe(Math.floor((lb.x + lb.width - start + 1e-6) / 10) * 10);
            expect(onDevicePixel(mb.y, dpr), `${what}: on a whole device pixel row`).toBe(true);
          }
          // Raster, every toned lane, over DIAG.
          const cDiag = { track: c.track, tone: DIAG.tone, edge: DIAG.edge };
          const read: string[] = [];
          for (const m of await meters.all()) {
            const now = Number(await m.getAttribute('aria-valuenow'));
            if (!(now >= 80)) continue;
            await m.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
            const b = await m.evaluate((e, diag) => {
              // raster() reads the parent's background as the surface under the gaps; the bar draws DIAG's tone and edge.
              const host = e.parentElement as HTMLElement;
              host.style.background = diag.under;
              host.style.setProperty('--hx-meter-tone', diag.tone);
              host.style.setProperty('--hx-meter-edge', diag.edge);
              const r = e.getBoundingClientRect();
              return { x: r.x, w: r.width };
            }, DIAG);
            const name = (await m.getAttribute('aria-label')) ?? '';
            const what = `${name} at x ${b.x}, ${b.w} px`;
            expect(b.w % 10, `${what}: a whole 10 px period`).toBe(0);
            const r = await raster(page, m, cDiag, dpr);
            expect([r.blends, r.solid], `${what}: read over a surface its edge does not blend into, edge and tone apart`).toEqual([false, false]);
            expect(r.rowBad, `${what}: edge rows top and bottom`).toEqual([]);
            expect(checkRuns(r.runs, { lit: Math.min(10, Math.ceil(now / 10)), dpr, W: b.w }), `${what} (shot from ${r.ox},${r.oy}; runs ${r.runs.map((x) => x[0] + x[1]).join(' ')}): whole blocks, exact strokes and 2 px gaps`).toEqual([]);
            read.push(name);
          }
          expect(read.length, `the fixture's three toned lanes read (${read.join(' | ')})`).toBe(3);
        } finally {
          await ctx.close();
        }
      });
