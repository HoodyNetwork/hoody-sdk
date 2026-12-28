// Playwright: the Welcome panel's layout. On a phone (390 px, and 320 px as the narrow case) the drawing stands whole under
// the words and their actions, with nothing scrolling sideways, and Open, the tour and Hide take a 44 px press on a fine
// pointer too. On a wide screen it stands beside the words, under Hide. On an ultrawide screen Home's column is 1440 px and
// centred; at 1350 px it fills the content area as before.
import { expect, type Page } from '@playwright/test';
import { gotoHub, hubUrl, noSideScroll, test } from '@app/e2e';
import strings from './strings.en.json';

// A home-only server (scripts/check.ts passes the same HUB_PAGE to Vite and Playwright) has no Computers or tour page,
// so the panel draws no Open and no tour link there; the drawing and Hide are the same.
const HOME_ONLY = process.env.HUB_PAGE === 'home';
const PANEL = '[aria-labelledby="home-welcome-lead"]';
const DRAWING = `${PANEL} [data-intro-picture] svg`;

async function openWelcome(page: Page, path = '/home?intro=1'): Promise<void> {
  await gotoHub(page, path, { state: 'newAccount' });
  await page.locator(DRAWING).waitFor();
  await page.evaluate(() => document.fonts.ready);
}

/** The control's press at its centre and 21 px above and below it (and beside it) lands on the control itself. */
async function pressable44(page: Page, name: string, role: 'button' | 'link'): Promise<void> {
  const control = page.locator(PANEL).getByRole(role, { name, exact: true });
  await control.scrollIntoViewIfNeeded();
  const misses = await control.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    return [[0, 0], [0, -21], [0, 21], [-21, 0], [21, 0]]
      .filter(([dx, dy]) => {
        const t = document.elementFromPoint(cx + dx!, cy + dy!);
        return !t || (t !== el && !el.contains(t));
      })
      .map(String);
  });
  expect(misses, `${name}: points that miss it`).toEqual([]);
}

/** The panel's parts on the screen: its card, the words, Hide, the drawing and the call if there is one. */
const places = (page: Page) =>
  page.evaluate((sel) => {
    const panel = document.querySelector(sel)!;
    const box = (el: Element | null) => {
      if (!el) return null;
      const { left, right, top, bottom, width } = el.getBoundingClientRect();
      return { left, right, top, bottom, width };
    };
    const words = (el: Element) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return box(range as unknown as Element)!;
    };
    // The actions as a person sees them: the row's own room above its first control is no part of it.
    const row = panel.querySelector('[class*="actions"]')!;
    const acts = box(row)!;
    return {
      card: box(panel)!,
      lead: words(panel.querySelector('#home-welcome-lead')!),
      actions: { ...acts, top: acts.top + parseFloat(getComputedStyle(row).paddingTop) },
      hide: box([...panel.querySelectorAll('button')].at(-1)!)!, // Hide: the panel's one button (Open and the tour are links)
      art: box(panel.querySelector('[data-intro-picture] svg'))!,
      call: box(panel.querySelector('[data-intro-callout]')),
    };
  }, PANEL);

/** Page pixels for one pixel of the drawing: a whole number at every width (kit/drawings/Drawing.module.css). */
const grain = (page: Page) => page.locator(DRAWING).evaluate((svg) => svg.getBoundingClientRect().width / (svg as SVGSVGElement).viewBox.baseVal.width);

for (const [width, whole] of [[1440, 3], [1350, 3], [1024, 2], [768, 2], [390, 2], [360, 2], [320, 1]] as const) {
  test(`${width} px wide: the drawing's pixels are squares of ${whole}`, async ({ hubPage: page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openWelcome(page);
    expect(await grain(page)).toBeCloseTo(whole, 3);
    await noSideScroll(page);
  });
}

for (const width of [390, 320]) {
  for (const theme of ['light', 'dark'] as const) {
    test(`phone ${width} ${theme}: the drawing whole under the words, from their start edge; 44 px presses`, async ({ hubPage: page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoHub(page, '/home?intro=1', { state: 'newAccount', theme });
      await page.locator(DRAWING).waitFor();
      const at = await places(page);
      expect(at.art.top).toBeGreaterThanOrEqual(at.actions.bottom);
      expect(Math.abs(at.art.left - at.lead.left)).toBeLessThanOrEqual(2);
      expect(at.art.right).toBeLessThanOrEqual(at.card.right - 8);
      expect(at.art.bottom).toBeLessThanOrEqual(at.card.bottom - 8);
      expect(at.lead.top).toBeGreaterThanOrEqual(at.hide.bottom);
      await noSideScroll(page);
      await pressable44(page, strings['intro.hideLabel'], 'button');
      if (!HOME_ONLY) {
        await pressable44(page, strings['intro.tour'], 'link');
        await pressable44(page, strings['intro.open'].replace('{{name}}', 'atlas'), 'link');
        const open = await page.locator(PANEL).getByRole('link', { name: strings['intro.open'].replace('{{name}}', 'atlas') }).boundingBox();
        expect(open!.height).toBeGreaterThanOrEqual(44);
      }
    });
  }
}

for (const width of [1350, 3440]) {
  test(`desktop ${width}: Home's column ${width > 1600 ? 'is 1440 px, centred' : 'fills the content area as before'}`, async ({ hubPage: page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openWelcome(page);
    const geo = await page.evaluate((sel) => {
      const main = document.querySelector('#hub-main')!;
      const card = document.querySelector(sel)!.closest('section')!;
      const pageEl = document.querySelector('#hub-main [data-flow]')!.parentElement!;
      const cs = getComputedStyle(pageEl);
      const m = main.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      return { mainLeft: m.left + main.clientLeft, clientWidth: main.clientWidth, left: c.left, width: c.width, padStart: parseFloat(cs.paddingInlineStart), padEnd: parseFloat(cs.paddingInlineEnd) };
    }, PANEL);
    if (width > 1600) {
      expect(Math.abs(geo.width - 1440)).toBeLessThanOrEqual(1);
      expect(Math.abs(geo.left - (geo.mainLeft + (geo.clientWidth - 1440) / 2))).toBeLessThanOrEqual(1);
    } else {
      expect(Math.abs(geo.width - (geo.clientWidth - geo.padStart - geo.padEnd))).toBeLessThanOrEqual(1);
      expect(Math.abs(geo.left - (geo.mainLeft + geo.padStart))).toBeLessThanOrEqual(1);
    }
    // The drawing beside the words, under Hide, in the middle of the panel's second half, three page pixels to one of its own.
    const at = await places(page);
    expect(at.art.left).toBeGreaterThanOrEqual(at.lead.right);
    expect(at.art.top - at.hide.bottom).toBeGreaterThanOrEqual(12);
    expect(Math.abs((at.art.left + at.art.right) / 2 - (at.card.left + 0.75 * at.card.width))).toBeLessThanOrEqual(6);
    expect(await grain(page)).toBe(3);
  });
}

// One primary per screen: the Your computer card's Start (stopped) or Resume (paused) leads and Open steps down to
// secondary; beside a running computer Open is the primary. Needs the Computers page (its card and the switcher's list).
test('Open is secondary beside the card\'s Start or Resume, and the primary beside a running computer', async ({ hubPage: page }) => {
  test.skip(HOME_ONLY, 'the Your computer card comes from the Computers page');
  await page.setViewportSize({ width: 1350, height: 900 });
  await gotoHub(page, '/home?intro=1');
  await page.locator(DRAWING).waitFor();
  const open = (name: string) => page.locator(PANEL).getByRole('link', { name: strings['intro.open'].replace('{{name}}', name), exact: true });
  await expect(open('atlas')).toHaveAttribute('data-variant', 'primary');
  for (const [name, start] of [['cedar', 'Start'], ['fjord', 'Resume']] as const) {
    await page.locator('[data-hub-switch="computer"]').first().click();
    await page.getByRole('menuitemradio', { name: new RegExp(`^\\S*${name}`) }).click();
    await expect(open(name)).toHaveAttribute('data-variant', 'secondary');
    await expect(page.locator('#hub-main').getByRole('button', { name: start, exact: true })).toHaveAttribute('data-variant', 'primary');
  }
});

// No computer on the whole account (setup): the same drawing and the GitHub call, under the setup panel.
for (const width of [1350, 1000, 820, 390, 320]) {
  test(`setup with no computer at ${width}: the words, the drawing, the call and Hide, none over another, no Open`, async ({ hubPage: page }) => {
    await page.setViewportSize({ width, height: 900 });
    const url = new URL(hubUrl('/home?intro=1', { state: 'invite' }));
    url.searchParams.set('fxrealm', 'all');
    await page.goto(url.toString());
    await page.locator(DRAWING).waitFor();
    await page.evaluate(() => document.fonts.ready);
    const at = await places(page);
    const parts = { lead: at.lead, actions: at.actions, hide: at.hide, art: at.art, call: at.call! };
    for (const [name, b] of Object.entries(parts)) {
      expect(b.left, `${name} inside the card`).toBeGreaterThanOrEqual(at.card.left);
      expect(b.right, `${name} inside the card`).toBeLessThanOrEqual(at.card.right);
      expect(b.bottom, `${name} inside the card`).toBeLessThanOrEqual(at.card.bottom);
      for (const [other, o] of Object.entries(parts)) {
        if (other !== name) expect(b.right <= o.left || b.left >= o.right || b.bottom <= o.top || b.top >= o.bottom, `${name} clear of ${other}`).toBe(true);
      }
    }
    await expect(page.locator(PANEL).getByRole('link', { name: /^Open/ })).toHaveCount(0);
    await expect(page.locator('#home-fits-setup')).toHaveCount(1);
  });
}

// Right to left (Arabic), wide: the text keeps its start padding on the right, and the drawing stands on the left under Hide.
test('desktop 1350 right to left: the text is padded at its start, the drawing at the other side under Hide', async ({ hubPage: page }) => {
  await page.setViewportSize({ width: 1350, height: 900 });
  const url = new URL(hubUrl('/home?intro=1', { state: 'newAccount' }));
  url.searchParams.set('lang', 'ar');
  await page.goto(url.toString());
  await page.locator(DRAWING).waitFor();
  await page.evaluate(() => document.fonts.ready);
  expect(await page.locator(PANEL).evaluate((p) => getComputedStyle(p).direction)).toBe('rtl');
  const at = await places(page);
  expect(at.card.right - at.lead.right).toBeGreaterThanOrEqual(24);
  expect(at.art.right).toBeLessThanOrEqual(at.lead.left);
  expect(at.art.top - at.hide.bottom).toBeGreaterThanOrEqual(12);
  expect(Math.abs((at.art.left + at.art.right) / 2 - (at.card.left + 0.25 * at.card.width))).toBeLessThanOrEqual(6);
  expect(await grain(page)).toBe(3);
});
