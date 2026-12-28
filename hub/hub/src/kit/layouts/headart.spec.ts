// Playwright: the drawn object before a page's title stands right by itself, on every page that has one (PageHeader.module.css .art).
// Measured on what is seen: the head is pictured with the object and without it, and the pixels that differ are the object.
// Their middle is the middle of the title's capitals (at most 2 px off), their left edge is the page's, where the first
// tab or line below starts too, and the head is not higher than without it. A file with an empty margin over 2 % is refused: its
// object would hang beside the title (scripts/page-art.ts cuts it).
import { expect, test, type Page } from '@playwright/test';
import { hubUrl } from '@app/e2e';

/** Every page with an object (app/conformance.headart.test.ts holds the list of the others); more than one place where heads differ. */
const PLACES = {
  bot: ['/bots'],
  chain: ['/domains', '/domains/new'],
  chip: ['/ai/new', '/ai/models'],
  computer: ['/computers'],
  disk: ['/api'],
  folder: ['/files'],
  plane: ['/mail', '/mail/addresses', '/mail/domains'],
  shield: ['/account'],
  toolbox: ['/programs'],
} as const;
const LONG = 'Everything the people of the Northern Realm have ever put here, and what came of it';

/** The box of the pixels that differ between two pictures of the same place, in page pixels from its top left corner. */
async function changed(page: Page, a: Buffer, b: Buffer, width: number) {
  return page.evaluate(async ([x, y, w]) => {
    const read = async (d: string) => {
      const img = new Image();
      img.src = `data:image/png;base64,${d}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, 0);
      return g.getImageData(0, 0, c.width, c.height);
    };
    const [p, q] = [await read(x), await read(y)];
    let [l, t, r, u] = [p.width, p.height, -1, -1];
    for (let i = 0; i < p.data.length; i += 4) {
      const off = Math.abs(p.data[i]! - q.data[i]!) + Math.abs(p.data[i + 1]! - q.data[i + 1]!) + Math.abs(p.data[i + 2]! - q.data[i + 2]!);
      if (off < 24) continue;
      const [px, py] = [(i / 4) % p.width, Math.floor(i / 4 / p.width)];
      l = Math.min(l, px); r = Math.max(r, px + 1); t = Math.min(t, py); u = Math.max(u, py + 1);
    }
    const k = w / p.width;
    return { left: l * k, right: r * k, top: t * k, bottom: u * k };
  }, [a.toString('base64'), b.toString('base64'), width] as const);
}

/** Where the title's capitals, the page's edge and the lines below are. `text` and `line`: put a long title or a second line in first. */
async function around(page: Page, text?: string, line?: boolean) {
  return page.evaluate(([t, second]) => {
    const art = [...document.querySelectorAll<HTMLElement>('#hub-main [data-page-art]')].find((e) => e.getBoundingClientRect().width > 0)!;
    const header = art.closest('header')!;
    const title = header.querySelector<HTMLElement>('[data-hub-title]')!;
    if (t) title.textContent = t;
    const titles = title.parentElement!.parentElement!;
    // The object's own line and the title's line: a page with nothing more under its title gets a line here.
    if (second && titles.children.length === 2) {
      const added = document.createElement('p');
      added.textContent = 'A second line under the title.';
      titles.append(added);
    }
    const probe = document.createElement('span');
    probe.style.cssText = 'display:inline-block;inline-size:0;block-size:1cap';
    title.prepend(probe);
    const cap = probe.getBoundingClientRect();
    probe.remove();
    const box = art.getBoundingClientRect();
    const high = header.getBoundingClientRect().height;
    const place = art.parentElement!.parentElement!;
    const row = place.parentElement!;
    const next = place.nextSibling;
    const was = title.getBoundingClientRect().top;
    place.remove();
    const bare = header.getBoundingClientRect().height;
    const moved = was - title.getBoundingClientRect().top;
    row.insertBefore(place, next);
    // The page's edge: the head's own, where its tabs, a line without an object and the cards below start as well.
    const edge = header.getBoundingClientRect().left;
    return { cap: (cap.top + cap.bottom) / 2, edge, high, bare, moved, side: header.scrollWidth - header.clientWidth, silent: art.getAttribute('aria-hidden'), box: { x: box.x, y: box.y, w: box.width, h: box.height } };
  }, [text ?? '', line === true] as const);
}

/** How much of each side of the object's file is empty, as a part of its width or height. */
async function margins(page: Page) {
  return page.evaluate(async () => {
    const art = document.querySelector<HTMLElement>('#hub-main [data-page-art]')!;
    const img = new Image();
    img.src = /url\("(.+)"\)/.exec(getComputedStyle(art).backgroundImage)![1]!;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const { data, width: w, height: h } = g.getImageData(0, 0, c.width, c.height);
    let [l, t, r, b] = [w, h, 0, 0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3]! >= 32) { l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1); }
    return { largest: Math.max(l / w, 1 - r / w, t / h, 1 - b / h), shape: w / h };
  });
}

// The files have no margin (tested below), so the box is the object.
for (const width of [1440, 390]) {
  test(`@headart on an Arabic page the object starts at the right at ${width}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(() => { if (location.origin !== 'null') localStorage.setItem('hub.v3.lang', 'ar'); });
    for (const path of ['/mail', '/computers']) {
      await page.goto('about:blank');
      await page.goto(hubUrl(path));
      await page.locator('#hub-main [data-page-art]').first().waitFor();
      await page.waitForFunction(() => !document.querySelector('#hub-main [data-page-loading]'));
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const m = await around(page);
      const at = await page.evaluate(() => {
        const box = (e: Element) => e.getBoundingClientRect();
        const art = document.querySelector('#hub-main [data-page-art]')!;
        const header = art.closest('header')!;
        const words = document.createRange();
        words.selectNodeContents(header.querySelector('[data-hub-title]')!);
        return { rtl: getComputedStyle(header).direction === 'rtl', edge: box(header).right - box(art).right, gap: box(art).left - words.getBoundingClientRect().right };
      });
      expect(at.rtl, path).toBe(true);
      expect(Math.abs(at.edge), `${path}: its right edge is the page's`).toBeLessThanOrEqual(2);
      expect(at.gap, `${path}: the title stands beside it`).toBeGreaterThanOrEqual(4);
      expect(at.gap, `${path}: the title stands beside it`).toBeLessThanOrEqual(16);
      expect(Math.abs(m.box.y + m.box.h / 2 - m.cap), `${path}: middle on the middle of the capitals`).toBeLessThanOrEqual(2);
      expect(m.side, `${path}: nothing sticks out`).toBeLessThanOrEqual(0);
    }
  });
}

for (const [art, path] of Object.entries(PLACES).flatMap(([a, paths]) => paths.map((p) => [a, p] as const))) {
  for (const width of [1440, 390]) {
    test(`@headart the ${art} stands on the middle of its title on ${path} at ${width}`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const theme of ['light', 'dark'] as const) {
        await page.goto('about:blank');
        await page.goto(hubUrl(path, { theme }));
        await page.locator(`#hub-main [data-page-art="${art}"]`).first().waitFor();
        await page.waitForFunction(() => !document.querySelector('#hub-main [data-page-loading]'));
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        const file = await margins(page);
        expect(file.largest, `${art}: empty margin in the file`).toBeLessThanOrEqual(0.02);
        for (const [what, text, line] of [['', undefined, false], [', a second line', undefined, true], [', a long title', LONG, true]] as const) {
          const at = `${path}, ${theme}${what}`;
          const m = await around(page, text, line);
          expect(m.silent, at).toBe('true');
          expect(Math.abs(m.box.w / m.box.h - file.shape), `${at}: its own shape`).toBeLessThan(0.05);
          expect(Math.max(m.box.w, m.box.h), `${at}: size`).toBeLessThanOrEqual(width < 600 ? 44 : 72);
          const clip = { x: Math.floor(m.box.x) - 6, y: Math.floor(m.box.y) - 6, width: Math.ceil(m.box.w) + 12, height: Math.ceil(m.box.h) + 12 };
          const shown = await page.screenshot({ clip });
          const hide = await page.addStyleTag({ content: '[data-page-art]{visibility:hidden!important}' });
          const without = await page.screenshot({ clip });
          await hide.evaluate((e) => (e as Element).remove());
          const seen = await changed(page, shown, without, clip.width);
          expect(Math.abs(clip.y + (seen.top + seen.bottom) / 2 - m.cap), `${at}: middle of the object on the middle of the capitals`).toBeLessThanOrEqual(2);
          expect(Math.abs(clip.x + seen.left - m.edge), `${at}: its left edge is the page's`).toBeLessThanOrEqual(2);
          expect(m.side, `${at}: nothing sticks out`).toBeLessThanOrEqual(0);
          // A phone's title of many lines may have one more beside an object; the pages' own titles have not.
          if (!(text && width < 600)) {
            expect(Math.abs(m.high - m.bare), `${at}: the head is as high as without it`).toBeLessThanOrEqual(0.05);
            expect(Math.abs(m.moved), `${at}: the title is as high as without it`).toBeLessThanOrEqual(0.05);
          }
        }
      }
    });
  }
}
