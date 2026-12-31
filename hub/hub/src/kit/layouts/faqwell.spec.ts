// The Questions card in a real browser, through the Faq section itself (gallery `/_kit?layout=faq`, three questions):
// closed, one framed row that is all press area; open, the same frame around the questions: no second box. A question is a
// step above its answer; an open question is one card (the plate and an ink bar at its start) that its focus ring wraps;
// a hovered question has the tint and the accent's bar, and its focus ring stays; the answer starts under the question's
// words. Light and dark, at 1350, right to left, and on a phone with a coarse pointer. Colours are read from the theme's tokens, so a look may change them.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

const ROUTE = '/_kit?layout=faq';
const TITLE = '#faq [data-faq-title]';
const ITEM = '#faq [id^="faq-"]';
const Q = `${ITEM} button[aria-expanded]`;

/** What a CSS value computes to in the page's theme, for one property. */
const token = (page: Page, prop: string, value: string) =>
  page.evaluate(([p, v]) => {
    const probe = document.createElement('div');
    probe.style.setProperty(p!, v!);
    document.getElementById('faq')!.append(probe);
    const out = getComputedStyle(probe).getPropertyValue(p!);
    probe.remove();
    return out;
  }, [prop, value]);

const style = (page: Page, sel: string, prop: string, pseudo?: string) =>
  page.locator(sel).first().evaluate((el, [p, ps]) => getComputedStyle(el, ps).getPropertyValue(p!), [prop, pseudo] as const);

/** The bar layer: the background shorthand adds a second, empty layer for the tint (`…, none`). */
const barLayer = (img: string) => img.replace(/, none$/, '');
const bar = async (page: Page, to: 'right' | 'left', colour: string) => `linear-gradient(to ${to}, ${await token(page, 'color', colour)} 3px, rgba(0, 0, 0, 0) 3px)`;

/** WCAG contrast of two `rgb(…)` colours. */
const contrast = (a: string, b: string) => {
  const lum = (c: string) => {
    const [r, g, bl] = (c.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map((v) => {
      const s = Number(v) / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

/** The start edge of the first line of words inside the first match: left in a left-to-right page, right in a
 *  right-to-left one (a line can be several bidi runs, so the extent of all of them). */
const textX = (page: Page, sel: string) =>
  page.locator(sel).first().evaluate((el) => {
    const r = document.createRange();
    r.selectNodeContents(el);
    const rects = [...r.getClientRects()].filter((c) => c.width > 0);
    if (rects.length === 0) return NaN;
    const top = Math.min(...rects.map((c) => c.top));
    const line = rects.filter((c) => Math.abs(c.top - top) < 2);
    return getComputedStyle(el).direction === 'rtl' ? Math.max(...line.map((c) => c.right)) : Math.min(...line.map((c) => c.left));
  });

async function open(page: Page, theme: 'light' | 'dark') {
  await gotoHub(page, ROUTE, { theme });
  await expect(page.locator(TITLE)).toHaveAttribute('aria-expanded', 'false');
}

test.describe.configure({ timeout: 90_000 });

for (const theme of ['light', 'dark'] as const) {
  test(`${theme} 1350: one quiet row, then one card with its questions`, async ({ page }) => {
    await page.setViewportSize({ width: 1350, height: 900 });
    await open(page, theme);
    // Closed: one framed row, pressed anywhere.
    const card = (await page.locator('#faq').boundingBox())!;
    expect(card.height, 'closed, the section is one row').toBeLessThanOrEqual(52);
    expect(card.height, 'and at least 44 px of press area').toBeGreaterThanOrEqual(44);
    expect(await style(page, '#faq', 'border-top-width'), 'one 1 px frame').toBe('1px');
    await page.screenshot({ path: test.info().outputPath(`faqwell-${theme}-closed.png`) });
    await page.mouse.click(card.x + card.width - 12, card.y + card.height / 2);
    await expect(page.locator(TITLE), "a press at the row's far end opens it").toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator(Q).first()).toBeVisible();
    expect(await style(page, ITEM, 'border-top-width'), 'no second frame around the questions').toBe('0px');

    const heights = await page.locator(Q).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
    expect(heights.length, 'the gallery shows three questions').toBe(3);
    expect(Math.min(...heights), 'every question row is at least 44 px').toBeGreaterThanOrEqual(44);
    expect(await style(page, `${Q} [class*="title"]`, 'font-weight'), 'a question is semibold').toBe(await token(page, 'font-weight', 'var(--fw-semibold)'));

    // Tab goes as the row reads: from its title to "Ask the team" at its end (which loads once the row is open), then to
    // the first question, whose ring is drawn; the pointer then rests on the same row.
    const q = page.locator(Q).first();
    const ask = page.locator('#faq').getByRole('button', { name: 'Ask the team', exact: true });
    await expect(ask).toBeVisible();
    await page.locator(TITLE).focus();
    await page.keyboard.press('Tab');
    await expect(ask, 'the end of the title row comes before the questions').toBeFocused();
    await page.keyboard.press('Tab');
    await expect(q).toBeFocused();
    const ring = await style(page, Q, 'box-shadow');
    expect(ring, 'the focused question shows its ring').not.toBe('none');
    await q.hover();
    await expect(q).toHaveAttribute('data-hovered', 'true');
    expect(await style(page, Q, 'background-color'), 'a hovered question is tinted').toBe(await token(page, 'background-color', 'var(--hx-faq-hover)'));
    expect(barLayer(await style(page, Q, 'background-image')), 'with the accent bar at its start').toBe(await bar(page, 'right', 'var(--hx-acc)'));
    expect(await style(page, Q, 'box-shadow'), 'the ring stays while hovered').toBe(ring);

    // Opened from the keyboard: one card, its ring around question and answer together.
    const place = () =>
      page.evaluate(([section, question]) => {
        const card = document.querySelector(section!)!.getBoundingClientRect();
        return { row: document.querySelector(question!)!.getBoundingClientRect().top, height: card.height, end: card.bottom };
      }, ['#faq', Q]);
    const before = await place();
    await page.keyboard.press('Enter');
    await expect(q).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator(`${ITEM} p`).first()).toBeVisible();
    // The card stands at the page's bottom edge under free height, and the answer takes its room from there
    // (faqspace.spec.ts): the card keeps its lower edge, and the row rises by the height of its answer, no more and no less.
    const after = await place();
    const grown = after.height - before.height;
    expect(grown, 'the answer has a height of its own').toBeGreaterThan(20);
    expect(Math.abs(after.end - before.end), `the card keeps its lower edge: ${before.end}, then ${after.end}`).toBeLessThanOrEqual(0.5);
    expect(Math.abs(before.row - after.row - grown), `the pressed question rises by its answer: ${before.row}, then ${after.row}, the card ${grown} taller`).toBeLessThanOrEqual(0.5);
    await q.hover(); // the row has moved away from under the pointer
    expect(barLayer(await style(page, ITEM, 'background-image')), 'hovered and open: one bar, the accent').toBe(await bar(page, 'right', 'var(--hx-acc)'));
    expect(await style(page, Q, 'background-image'), 'the question draws no second one').toBe('none');
    await page.mouse.move(0, 0);
    await expect(q).not.toHaveAttribute('data-hovered', 'true');
    expect(barLayer(await style(page, ITEM, 'background-image')), 'an open question has the ink bar at its start').toBe(await bar(page, 'right', 'var(--hx-ink)'));
    expect(await style(page, Q, 'box-shadow'), 'no ring between the question and its answer').toBe('none');
    const cardRing = await style(page, ITEM, 'box-shadow', '::after');
    expect(cardRing, 'the ring wraps the open card').not.toBe('none');
    // A landing's pulse animates the card's own shadow; the ring is on its overlay and stays.
    await page.locator(ITEM).first().evaluate((el) => el.setAttribute('data-hub-here', ''));
    expect(await style(page, ITEM, 'animation-name'), 'the landing pulse runs on the card').toBe('hub-here');
    expect(await style(page, ITEM, 'box-shadow', '::after'), 'the ring stays through it').toBe(cardRing);
    await page.locator(ITEM).first().evaluate((el) => el.removeAttribute('data-hub-here'));

    const plate = await style(page, ITEM, 'background-color');
    expect(contrast(await style(page, `${ITEM} p`, 'color'), plate), 'the answer reads at 4.5:1 or more').toBeGreaterThanOrEqual(4.5);
    expect((await page.locator(`${ITEM} p`).first().boundingBox())!.width, 'the answer keeps a reading measure').toBeLessThanOrEqual(520);
    const qx = await textX(page, `${Q} [class*="title"]`);
    const ax = await textX(page, `${ITEM} p`);
    expect(Math.abs(qx - ax), `the answer starts under the question's words (${qx} vs ${ax})`).toBeLessThanOrEqual(1);
    await page.screenshot({ path: test.info().outputPath(`faqwell-${theme}-open.png`), fullPage: true });
  });
}

// A list pane's questions (Vault: ListDetailPage) are the same card under an h3; compact density keeps the press areas.
test('light 1350 /vault list pane, compact: the same row under an h3', async ({ page }) => {
  await page.setViewportSize({ width: 1350, height: 900 });
  await gotoHub(page, '/vault', { theme: 'light' });
  await expect(page.locator(TITLE)).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => document.documentElement.setAttribute('data-density', 'compact'));
  expect(await page.locator(TITLE).evaluate((e) => e.parentElement!.tagName), "the list pane's title is an h3").toBe('H3');
  await page.locator(TITLE).click();
  await expect(page.locator(Q).first()).toBeVisible();
  const heights = await page.locator(Q).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
  expect(Math.min(...heights), 'compact density keeps 44 px question rows').toBeGreaterThanOrEqual(44);
});

test('light rtl: the bars and the answer sit at the start, on the right', async ({ page }) => {
  await page.setViewportSize({ width: 1350, height: 900 });
  await open(page, 'light');
  await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
  await page.locator(TITLE).click();
  const q = page.locator(Q).first();
  await q.hover();
  await expect(q).toHaveAttribute('data-hovered', 'true');
  expect(barLayer(await style(page, Q, 'background-image')), 'the hover bar is drawn from the right').toBe(await bar(page, 'left', 'var(--hx-acc)'));
  await q.click();
  await expect(q).toHaveAttribute('aria-expanded', 'true');
  await page.mouse.move(0, 0);
  await expect(q).not.toHaveAttribute('data-hovered', 'true');
  expect(barLayer(await style(page, ITEM, 'background-image')), 'the open bar is drawn from the right').toBe(await bar(page, 'left', 'var(--hx-ink)'));
  const qx = await textX(page, `${Q} [class*="title"]`);
  const ax = await textX(page, `${ITEM} p`);
  expect(Math.abs(qx - ax), `the answer starts under its question's words (${qx} vs ${ax})`).toBeLessThanOrEqual(1);
});

test.describe('a phone with a coarse pointer', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  for (const theme of ['light', 'dark'] as const)
    test(`${theme}: 44 px rows, and the answer under its question's words`, async ({ page }) => {
      await open(page, theme);
      expect((await page.locator('#faq').boundingBox())!.height, 'the closed row is a touch target').toBeGreaterThanOrEqual(44);
      await page.locator(TITLE).tap();
      const item = `${ITEM} >> nth=0`;
      const q = page.locator(`${item} >> button[aria-expanded]`);
      await expect(q).toBeVisible();
      const heights = await page.locator(Q).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
      expect(Math.min(...heights), 'every question row is a 44 px touch target').toBeGreaterThanOrEqual(44);
      await q.tap();
      await expect(q).toHaveAttribute('aria-expanded', 'true');
      const p = page.locator(`${item} >> p`);
      await expect(p, 'a tapped question opens its own answer').toBeVisible();
      const qx = await textX(page, `${item} >> button[aria-expanded] [class*="title"]`);
      const ax = await textX(page, `${item} >> p`);
      expect(Math.abs(qx - ax), `the answer starts under the question's words (${qx} vs ${ax})`).toBeLessThanOrEqual(1);
      await page.screenshot({ path: test.info().outputPath(`faqwell-${theme}-390.png`), fullPage: true });
    });
});
