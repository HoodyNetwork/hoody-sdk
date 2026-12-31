// Playwright: on a coarse pointer a `nav` Link is a real 44 x 44 box (a touch 21px off its centre lands on it,
// and no neighbour's target overlaps it); `plain` and `inline` links are not boxed; on a fine pointer nothing changes.
// Boxes need a real browser, not jsdom.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from '../gallery/kit2.strings.en.json';

async function open(page: Page) {
  await gotoHub(page, '/_kit?tab=text');
  await page.getByRole('link', { name: strings['link.nav'], exact: true }).waitFor({ timeout: 15_000 });
}
// The gallery's Links row (the nav link's own row): 'atlas' is also a computer name elsewhere on the page.
const row = (page: Page) => page.getByRole('link', { name: strings['link.nav'], exact: true }).locator('xpath=..');
const link = (page: Page, key: 'link.nav' | 'link.plain' | 'link.docs') => row(page).getByRole('link', { name: strings[key], exact: true });

async function geometry(l: Locator) {
  await l.scrollIntoViewIfNeeded();
  return l.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const y = r.top + r.height / 2;
    // Inside the rounded corners: what lies beyond them is not the link's, and a browser gives the press to what is behind.
    const inset = Math.max(2, parseFloat(cs.borderTopLeftRadius));
    const xs = [r.left + inset, r.left + r.width / 2, r.right - inset];
    const takes = (dy: number) =>
      xs.every((x) => {
        const t = document.elementFromPoint(x, y + dy);
        return !!t && (t === el || el.contains(t));
      });
    // Any other link or button whose box meets this one.
    const others = [...document.querySelectorAll<HTMLElement>('a[href], button')].filter((o) => o !== el && !el.contains(o) && !o.contains(el) && o.getClientRects().length > 0);
    const overlaps = others.filter((o) => {
      const b = o.getBoundingClientRect();
      return b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top;
    }).length;
    return { w: r.width, h: r.height, display: cs.display, above: takes(-21), below: takes(21), overlaps };
  });
}

/** The gallery's text button beside a sentence, in a line with less room than both need: a copy of the real one, so it
 *  has the kit's own classes. `row`: as `look="row"`. Gives the button's box, its words' box and where the sentence ends. */
async function tightLine(page: Page, words: string, kind: 'text' | 'wraps' | 'row' = 'text') {
  const button = page.getByRole('button', { name: strings['text.markRead'], exact: true });
  await button.scrollIntoViewIfNeeded();
  return button.evaluate((el, { words, kind }) => {
    const line = document.createElement('div');
    line.style.cssText = 'display: flex; align-items: center; gap: 8px; inline-size: 260px';
    const sentence = document.createElement('span');
    sentence.textContent = 'Nothing new to ask right now. Six questions are still open below.';
    const copy = el.cloneNode(true) as HTMLElement;
    copy.textContent = words;
    if (kind === 'wraps') copy.style.cssText = 'flex-shrink: 1; white-space: normal';
    if (kind === 'row') {
      // `.textButton.row` by what it says, not by its name: a build shortens the names.
      const style = [...document.styleSheets].flatMap((s) => [...s.cssRules]).find((r): r is CSSStyleRule =>
        r instanceof CSSStyleRule && /^\.[\w-]+\.[\w-]+$/.test(r.selectorText) && el.classList.contains(r.selectorText.split('.')[1]!) && r.style.textAlign === 'start' && r.style.fontWeight === 'inherit');
      copy.classList.add(...(style?.selectorText.split('.').filter(Boolean) ?? ['no-row-class-found']));
      copy.style.cssText = 'inline-size: 100%';
    }
    line.append(sentence, copy);
    el.parentElement!.after(line);
    const text = document.createRange();
    text.selectNodeContents(copy);
    const box = copy.getBoundingClientRect(), said = text.getBoundingClientRect(), before = document.createRange();
    before.selectNodeContents(sentence);
    const r = { box: box.width, words: said.width, wordsStart: said.left, wordsEnd: said.right, boxEnd: box.right, sentenceEnd: before.getBoundingClientRect().right, lineEnd: line.getBoundingClientRect().right, classes: copy.className };
    line.remove();
    return r;
  }, { words, kind });
}

test.describe('on a coarse pointer', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a text button in a tight line is never narrower than its words, so they lie over nothing', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    const g = await tightLine(page, 'Look for new questions');
    expect(g.box, 'the box holds its words').toBeGreaterThanOrEqual(g.words - 1);
    expect(g.wordsStart, 'the words start after the sentence ends').toBeGreaterThanOrEqual(g.sentenceEnd);
    expect(g.wordsEnd, 'the words stay in the line').toBeLessThanOrEqual(g.lineEnd + 1);
  });

  test('a short one keeps the touch width; one whose words may wrap, and a row, still give way', async ({ page }) => {
    await open(page);
    expect((await tightLine(page, 'OK')).box).toBeGreaterThanOrEqual(44);
    const wraps = await tightLine(page, 'Look for new questions in every open conversation', 'wraps');
    expect(wraps.boxEnd, 'one that wraps stays in the line').toBeLessThanOrEqual(wraps.lineEnd + 1);
    const row = await tightLine(page, 'All of it', 'row');
    expect(row.classes).not.toContain('no-row-class-found');
    expect(row.boxEnd, 'a row as wide as its line makes room for what stands beside it').toBeLessThanOrEqual(row.lineEnd + 1);
  });

  test('a nav link is a 44 x 44 box that owns its touch area and overlaps nothing', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    const g = await geometry(link(page, 'link.nav'));
    expect(g.h).toBeGreaterThanOrEqual(44);
    expect(g.w).toBeGreaterThanOrEqual(44);
    expect(g.display, 'inline-flex, or flex when its parent blockifies it').toMatch(/flex/);
    expect(g.above && g.below, 'a touch 21px above and below the centre lands on the link').toBe(true);
    expect(g.overlaps).toBe(0);
  });

  test('a plain link is not boxed to 44 px (it wraps tiles that are their own targets)', async ({ page }) => {
    await open(page);
    const g = await geometry(link(page, 'link.plain'));
    expect(g.display).not.toMatch(/flex/);
    expect(g.h).toBeLessThan(44);
  });

  test('an inline link in running text keeps its text line', async ({ page }) => {
    await open(page);
    const g = await geometry(link(page, 'link.docs'));
    expect(g.display).not.toMatch(/flex/);
    expect(g.h).toBeLessThan(44);
  });
});

test.describe('on a fine pointer', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('a nav link keeps its text line: no minimum box', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(false);
    const g = await geometry(link(page, 'link.nav'));
    expect(g.display).not.toMatch(/flex/);
    expect(g.h).toBeLessThan(44);
  });
});
