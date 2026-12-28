// Playwright: Home's Ask ideas are small framed kit buttons, a plate and a line both painted by the background, with an
// icon before the words. On hover the line turns ink; the yellow stays with Ask, the one primary of the card.
// They keep the kit button's role, keyboard and focus ring, never clipped: the keyboard and wrapping checks are here and in
// look.spec.ts. The row wraps, so nothing scrolls sideways and nothing clips. The frame and the ring are read back from the
// painted page, not only from the computed style; forced colours keep a line and a focus outline.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

/** A colour token as the page computes it. */
const colour = (page: Page, value: string) =>
  page.evaluate((v) => {
    const el = document.createElement('div');
    el.style.color = v;
    document.body.append(el);
    const c = getComputedStyle(el).color;
    el.remove();
    return c;
  }, value);

const look = (chip: Locator) =>
  chip.evaluate((el) => {
    const c = getComputedStyle(el);
    return {
      image: c.backgroundImage,
      ink: c.color,
      corners: [c.borderStartStartRadius, c.borderStartEndRadius, c.borderEndEndRadius, c.borderEndStartRadius],
      clip: c.clipPath,
      transform: c.transform,
      lineH: parseFloat(c.lineHeight),
    };
  });

/** The two colours a kit button's background paints: its plate, and the line around it. */
const frame = (image: string) => image.match(/rgb\([^)]+\)/g) ?? [];

const ideas = (page: Page) => page.getByRole('list', { name: strings['ask.chips'] }).getByRole('button');

type RGB = readonly [number, number, number];
const rgb = (css: string): RGB => {
  const [r = NaN, g = NaN, b = NaN] = (css.match(/[\d.]+/g) ?? []).map(Number);
  return [r, g, b];
};
const near = (a: RGB, b: RGB, tol = 6) => a.every((v, i) => Math.abs(v - b[i]!) <= tol);

/** The page as painted around a box (`pad` CSS px on each side): a reader of the colour at a page point, in CSS px. */
async function painted(page: Page, box: { x: number; y: number; width: number; height: number }, pad: number) {
  const clip = { x: box.x - pad, y: box.y - pad, width: box.width + 2 * pad, height: box.height + 2 * pad };
  const b64 = (await page.screenshot({ clip, animations: 'disabled', caret: 'hide' })).toString('base64');
  const img = await page.evaluate(async (png) => {
    const im = new Image();
    im.src = `data:image/png;base64,${png}`;
    await im.decode();
    const g = new OffscreenCanvas(im.naturalWidth, im.naturalHeight).getContext('2d')!;
    g.drawImage(im, 0, 0);
    return { w: im.naturalWidth, data: Array.from(g.getImageData(0, 0, im.naturalWidth, im.naturalHeight).data) };
  }, b64);
  const scale = img.w / clip.width;
  return (x: number, y: number): RGB => {
    const i = (Math.floor((y - clip.y) * scale) * img.w + Math.floor((x - clip.x) * scale)) * 4;
    return [img.data[i]!, img.data[i + 1]!, img.data[i + 2]!];
  };
}

/** The frame as painted: in the middle of each side the line within the first 2 px, and the plate 4 px in. */
async function expectFrame(page: Page, chip: Locator) {
  const [plateColour, lineColour] = frame((await look(chip)).image);
  const [plateRGB, lineRGB] = [rgb(plateColour!), rgb(lineColour!)];
  const b = (await chip.boundingBox())!;
  const at = await painted(page, b, 6);
  const [midX, midY, right, bottom] = [b.x + b.width / 2, b.y + b.height / 2, b.x + b.width, b.y + b.height];
  for (const [side, point] of [
    ['top', (d: number) => at(midX, b.y + d)],
    ['bottom', (d: number) => at(midX, bottom - d)],
    ['left', (d: number) => at(b.x + d, midY)],
    ['right', (d: number) => at(right - d, midY)],
  ] as const) {
    expect([0.25, 0.75, 1.25, 1.75].some((d) => near(point(d), lineRGB, 40)), `the line on the ${side}`).toBe(true);
    expect(near(point(4), plateRGB), `the plate inside the ${side} line`).toBe(true);
  }
}

for (const theme of ['light', 'dark'] as const) {
  test(`${theme}: an Ask idea is a framed kit button; on hover its line is ink, and the words stay ink`, async ({ page }) => {
    await page.setViewportSize({ width: 1350, height: 900 });
    await gotoHub(page, '/home', { theme });
    const chip = ideas(page).first(); // reason: every idea shares one style; the first proves it
    await expect(chip).toBeVisible();
    const ink = await colour(page, 'var(--hx-ink)');
    const rest = await look(chip);
    expect(rest.ink, 'the words are ink').toBe(ink);
    expect(rest.clip, 'never clipped (the focus ring stays whole)').toBe('none');
    expect(new Set(rest.corners).size, 'four equal corners, none of them cut').toBe(1);
    expect(frame(rest.image)[1], 'the line at rest is quieter than ink').not.toBe(ink);
    await expectFrame(page, chip);
    await chip.hover();
    await expect.poll(async () => frame((await look(chip)).image)[1], 'the line turns ink on hover').toBe(ink);
    const hovered = await look(chip);
    expect([hovered.ink, hovered.transform], 'the words stay ink, and nothing lifts').toEqual([ink, 'none']);
    await page.mouse.move(2, 2);
    await expect.poll(async () => (await look(chip)).image, 'and it goes back').toBe(rest.image);
    // A long idea wraps onto more lines; its frame stays whole.
    await chip.evaluate((el) => (el.style.maxWidth = '7em'));
    await expect.poll(async () => (await chip.boundingBox())!.height).toBeGreaterThan(rest.lineH * 2);
    await expectFrame(page, chip);
    await page.screenshot({ path: test.info().outputPath(`ideas-${theme}.png`) });
  });
}

test.describe('on a screen of twice the pixel density', () => {
  test.use({ deviceScaleFactor: 2 });
  test('the frame is whole', async ({ page }) => {
    await page.setViewportSize({ width: 1350, height: 900 });
    await gotoHub(page, '/home', { theme: 'light' });
    const chip = ideas(page).first(); // reason: the denser screen proves the shared style on its first idea
    await expect(chip).toBeVisible();
    await expectFrame(page, chip);
  });
});

test('in a right-to-left page the frame is whole and the icon still leads the words', async ({ page }) => {
  await page.setViewportSize({ width: 1350, height: 900 });
  await gotoHub(page, '/home', { theme: 'light' });
  const chip = ideas(page).first();
  await expect(chip).toBeVisible();
  await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
  const [b, icon] = [(await chip.boundingBox())!, (await chip.locator('svg').first().boundingBox())!];
  expect(icon.x + icon.width / 2, 'the icon is in the right half').toBeGreaterThan(b.x + b.width / 2);
  await expectFrame(page, chip);
});

/** Tab from the Ask submit button to the last idea, the one nearest the card's end edge. */
async function focusLastIdea(page: Page) {
  const list = page.getByRole('list', { name: strings['ask.chips'] });
  const chips = list.getByRole('button');
  await expect(chips.first()).toBeVisible();
  await page.locator('form').filter({ has: list }).getByRole('button', { name: strings['ask.submit'], exact: true }).focus();
  const n = await chips.count();
  for (let i = 0; i < n; i++) await page.keyboard.press('Tab');
  const last = chips.last(); // reason: the last idea is the one nearest the card's end edge
  await expect(last).toBeFocused();
  await expect(last).toHaveAttribute('data-focus-visible', 'true');
  return last;
}

test('keyboard focus draws the kit focus ring around an Ask idea, whole', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 845 });
  await gotoHub(page, '/home');
  const last = await focusLastIdea(page);
  await expect.poll(() => last.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(/0px 0px 0px 4px/);
  // Nothing between the idea and the page clips the ring: every ancestor that clips has room for its 4 px.
  const room = await last.evaluate((el) => {
    const b = el.getBoundingClientRect();
    let least = Infinity;
    for (let p = el.parentElement; p; p = p.parentElement) {
      const c = getComputedStyle(p);
      if (c.overflowX === 'visible' && c.overflowY === 'visible') continue;
      const r = p.getBoundingClientRect();
      least = Math.min(least, b.left - r.left, r.right - b.right, b.top - r.top, r.bottom - b.bottom);
    }
    return least;
  });
  expect(room).toBeGreaterThanOrEqual(4);
  // And the ring is painted: 3 px outside each side (past the 2 px gap) is the focus colour, so a clip cannot hide it.
  const ring = rgb(await colour(page, 'var(--hx-focus)'));
  const box = (await last.boundingBox())!;
  const at = await painted(page, box, 6);
  const midX = box.x + box.width / 2;
  const midY = box.y + box.height / 2;
  for (const [x, y, side] of [
    [box.x - 3, midY, 'start'],
    [box.x + box.width + 3, midY, 'end'],
    [midX, box.y - 3, 'top'],
    [midX, box.y + box.height + 3, 'bottom'],
  ] as const)
    expect(near(at(x, y), ring, 24), `the ring is painted on the ${side} side`).toBe(true);
});

test('in forced colours an idea keeps a line, and keyboard focus a Highlight outline', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 845 });
  await page.emulateMedia({ forcedColors: 'active' });
  await gotoHub(page, '/home');
  const first = ideas(page).first(); // reason: every idea shares one style; the first proves it
  await expect(first).toBeVisible();
  const line = await first.evaluate((el) => {
    const c = getComputedStyle(el);
    return [c.borderTopStyle, c.borderTopWidth, c.borderBottomWidth];
  });
  expect(line, 'a forced-colour idea keeps a 1 px line').toEqual(['solid', '1px', '1px']);
  const last = await focusLastIdea(page);
  const outline = await last.evaluate((el) => {
    const c = getComputedStyle(el);
    return [c.outlineStyle, c.outlineWidth, c.outlineOffset];
  });
  expect(outline, 'forced-colour focus is a 2 px outline outside the line').toEqual(['solid', '2px', '2px']);
});
