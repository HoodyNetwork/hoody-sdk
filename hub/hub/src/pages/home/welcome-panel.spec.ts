// Playwright: the Welcome panel's layout ("Your computer on the map"). On a phone (390 px, and 320 px
// as the narrow case) the text and its actions sit above a 200 px map strip that keeps the pin, the card and the three
// ways in, with nothing scrolling sideways, and Open, the tour and Hide take a 44 px press on a fine pointer too. On an
// ultrawide screen Home's column is 1440 px and centred; at 1350 px it fills the content area as before.
import { expect, type Page } from '@playwright/test';
import { gotoHub, hubUrl, noSideScroll, test } from '@app/e2e';
import strings from './strings.en.json';

// A home-only server (scripts/check.ts passes the same HUB_PAGE to Vite and Playwright) has no Computers or tour page,
// so the panel draws no Open and no tour link there; the map, the card and Hide are the same.
const HOME_ONLY = process.env.HUB_PAGE === 'home';
const PANEL = '[aria-labelledby="home-welcome-lead"]';

async function openWelcome(page: Page, path = '/home?intro=1'): Promise<void> {
  await gotoHub(page, path, { state: 'newAccount' });
  await page.locator(`${PANEL} [data-intro-mini]`).waitFor();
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

for (const width of [390, 320]) {
  for (const theme of ['light', 'dark'] as const) {
    test(`phone ${width} ${theme}: text above a 200 px map strip holding the pin, the card and three ways in; 44 px presses`, async ({ hubPage: page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoHub(page, '/home?intro=1', { state: 'newAccount', theme });
      await page.locator(`${PANEL} [data-intro-mini]`).waitFor();
      const geo = await page.evaluate((sel) => {
        const panel = document.querySelector(sel)!;
        const box = (el: Element | null) => {
          const r = el!.getBoundingClientRect();
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, height: r.height };
        };
        const stage = box(panel.querySelector('[data-intro-stage]'));
        const lead = box(panel.querySelector('#home-welcome-lead'));
        const parts = [...panel.querySelectorAll('[data-intro-mini], [data-intro-way], [data-intro-halo]')].map(box);
        return { stage, lead, parts, ways: panel.querySelectorAll('[data-intro-way]').length };
      }, PANEL);
      expect(Math.abs(geo.stage.height - 200)).toBeLessThanOrEqual(1);
      expect(geo.stage.top).toBeGreaterThanOrEqual(geo.lead.bottom);
      expect(geo.ways).toBe(3);
      expect(geo.parts).toHaveLength(5); // the card, three ways, the pin's halo
      for (const p of geo.parts) {
        expect(p.left).toBeGreaterThanOrEqual(geo.stage.left - 0.5);
        expect(p.right).toBeLessThanOrEqual(geo.stage.right + 0.5);
        expect(p.top).toBeGreaterThanOrEqual(geo.stage.top - 0.5);
        expect(p.bottom).toBeLessThanOrEqual(geo.stage.bottom + 0.5);
      }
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
    // The art beside the copy: the stage starts after the line ends.
    const side = await page.evaluate((sel) => {
      const p = document.querySelector(sel)!;
      return { lead: p.querySelector('#home-welcome-lead')!.getBoundingClientRect().right, stage: p.querySelector('[data-intro-stage]')!.getBoundingClientRect().left };
    }, PANEL);
    expect(side.stage).toBeGreaterThanOrEqual(side.lead - 1);
  });
}

// One primary per screen: the Your computer card's Start (stopped) or Resume (paused) leads and Open steps down to
// secondary; beside a running computer Open is the primary. Needs the Computers page (its card and the switcher's list).
test('Open is secondary beside the card\'s Start or Resume, and the primary beside a running computer', async ({ hubPage: page }) => {
  test.skip(HOME_ONLY, 'the Your computer card comes from the Computers page');
  await page.setViewportSize({ width: 1350, height: 900 });
  await gotoHub(page, '/home?intro=1');
  await page.locator(`${PANEL} [data-intro-mini]`).waitFor();
  const open = (name: string) => page.locator(PANEL).getByRole('link', { name: strings['intro.open'].replace('{{name}}', name), exact: true });
  await expect(open('atlas')).toHaveAttribute('data-variant', 'primary');
  for (const [name, start] of [['cedar', 'Start'], ['fjord', 'Resume']] as const) {
    await page.locator('[data-hub-switch="computer"]').first().click();
    await page.getByRole('menuitemradio', { name: new RegExp(`^\\S*${name}`) }).click();
    await expect(open(name)).toHaveAttribute('data-variant', 'secondary');
    await expect(page.locator('#hub-main').getByRole('button', { name: start, exact: true })).toHaveAttribute('data-variant', 'primary');
  }
});

// No computer on the whole account (setup): the panel shows the map alone under the setup panel.
test('setup with no computer: the map alone, no card, no pin, no Open', async ({ hubPage: page }) => {
  await page.setViewportSize({ width: 1350, height: 900 });
  const url = new URL(hubUrl('/home?intro=1', { state: 'invite' }));
  url.searchParams.set('fxrealm', 'all');
  await page.goto(url.toString());
  await page.locator(`${PANEL} [data-intro-stage]`).waitFor();
  await expect(page.locator(`${PANEL} [data-intro-land]`)).toHaveCount(1);
  await expect(page.locator(`${PANEL} [data-intro-mini]`)).toHaveCount(0);
  await expect(page.locator(`${PANEL} [data-intro-pin]`)).toHaveCount(0);
  await expect(page.locator(PANEL).getByRole('link', { name: /^Open/ })).toHaveCount(0);
  await expect(page.locator('#home-fits-setup')).toHaveCount(1);
});

// Right to left (Arabic), wide: the text keeps its start padding on the right, and Hide clears the ways in.
test('desktop 1350 right to left: the text is padded at its start and Hide covers no way in', async ({ hubPage: page }) => {
  await page.setViewportSize({ width: 1350, height: 900 });
  const url = new URL(hubUrl('/home?intro=1', { state: 'newAccount' }));
  url.searchParams.set('lang', 'ar');
  await page.goto(url.toString());
  await page.locator(`${PANEL} [data-intro-mini]`).waitFor();
  await page.evaluate(() => document.fonts.ready);
  const geo = await page.evaluate((sel) => {
    const p = document.querySelector(sel)!;
    const box = (el: Element) => el.getBoundingClientRect();
    const root = box(p);
    const hide = box(p.querySelector('button')!); // Hide: the panel's one button (Open and the tour are links)
    const ways = [...p.querySelectorAll('[data-intro-way]')].map(box);
    const lead = box(p.querySelector('#home-welcome-lead')!);
    return { dir: getComputedStyle(p).direction, rootRight: root.right, leadRight: lead.right, hide: { l: hide.left, r: hide.right, t: hide.top, b: hide.bottom }, ways: ways.map((w) => ({ l: w.left, r: w.right, t: w.top, b: w.bottom })) };
  }, PANEL);
  expect(geo.dir).toBe('rtl');
  expect(geo.rootRight - geo.leadRight).toBeGreaterThanOrEqual(24);
  for (const w of geo.ways) expect(w.r <= geo.hide.l || w.l >= geo.hide.r || w.b <= geo.hide.t || w.t >= geo.hide.b, JSON.stringify({ hide: geo.hide, way: w })).toBe(true);
});
