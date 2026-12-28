// Playwright: the "Get the Hub as an app" card on Home comes after every card of the person and moves none of them.
// Its program part is loaded late (view.tsx: lazy), so placed above the cards it pushed them all down once it came.
import { expect, test, type Page } from '@playwright/test';
import { hubUrl } from '@app/e2e';
/** The cards on Home in reading order, each with its place on the page; the app card is named 'app'. */
const cards = (page: Page) => page.locator('#hub-main').evaluate((main) =>
  [...main.querySelectorAll<HTMLElement>('[data-flow] section')]
    .filter((e) => e.getClientRects().length > 0 && !e.parentElement?.closest('section'))
    .map((e) => {
      const r = e.getBoundingClientRect();
      const app = e.querySelector('[data-install="home"]') !== null;
      return { name: app ? 'app' : e.querySelector('h2')?.textContent ?? '', at: [Math.round(r.left), Math.round(r.top + main.scrollTop + window.scrollY), Math.round(r.width), Math.round(r.height)] };
    }));

const slot = (blocks: string[]) => blocks.map((block) => ({ block, size: 'default', params: 'default' }));
const template = (lead: string[], cards: string[]) => ({
  variant: 'default', detail: 'default', columns: 'default', density: 'default', nested: {},
  slots: { header: slot(['home.header']), notice: slot(['home.bands']), lead: slot(lead), faq: slot(['home.faq']), cards: slot(cards) },
});
const theme = (screens: Record<string, unknown>) => `fxhome=${encodeURIComponent(JSON.stringify({ view: 'main', views: { main: screens } }))}&`;
/** A theme that names the app card before the cards. */
const THEME = theme({ dashboard: template(['home.welcome'], ['home.install', 'home.w-computers-your-computer', 'home.keys', 'home.actions']) });
/** Themes with a setup screen of their own, with and without "How Hoody fits together", and one with no card on Home. */
const SETUP = ['home.setup', 'home.needs-you', 'home.welcome'];
const SETUP_THEME = theme({ setup: template(SETUP, ['home.fits']) });
const SETUP_THEME_BARE = theme({ setup: template(SETUP, []) });
const NO_CARD_THEME = theme({ dashboard: template(['home.welcome'], ['home.install']) });

for (const [name, query] of [['the default Home', ''], ['a theme that names it first', THEME]] as const) {
  for (const [width, height] of [[390, 844], [1440, 900], [2400, 1300]] as const) {
    test(`${name} at ${width} px: the app card comes last and no card moves for it`, async ({ page }) => {
      test.slow(); // reason: every card reads before the test begins
      await page.setViewportSize({ width, height });
      let send: () => void = () => undefined;
      const held = new Promise<void>((go) => { send = go; });
      let asked = false;
      await page.route(/\/shell\/install\/InstallApp\.tsx/, async (route) => { asked = true; await held; await route.continue(); });
      await page.goto(hubUrl('/home').replace('/?', `/?${query}`));
      await page.locator('#hub-main').waitFor();
      // The person's cards are there and at rest: each has replaced its placeholder, and two readings a moment apart are the same.
      await expect(page.locator('#hub-main [data-flow] section').first()).toBeVisible({ timeout: 20_000 }); // reason: any card says the cards are drawn
      await expect(page.locator('#hub-main [data-flow] [data-skeleton]')).toHaveCount(0, { timeout: 20_000 });
      let before = await cards(page);
      await expect(async () => {
        const last = before;
        before = await cards(page);
        expect(before.length).toBeGreaterThan(2);
        expect(before).toEqual(last);
      }).toPass({ intervals: [400] });
      expect(asked, 'the app card is on its way').toBe(true);
      expect(before.some((c) => c.name === 'app')).toBe(false);

      send();
      await expect(page.locator('[data-install="home"]')).toBeVisible();
      const after = await cards(page);
      expect(after.at(-1)?.name).toBe('app');
      expect(after.slice(0, -1)).toEqual(before);
    });
  }
}

// No card shows: the note that says so, with its Customize button, is above the app card and stands still when that comes.
for (const [name, query] of [['every card hidden by the person', ''], ['a theme with no card', NO_CARD_THEME]] as const) {
  for (const [width, height] of [[390, 844], [1440, 900]] as const) {
    test(`${name} at ${width} px: Customize does not move for the app card`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const note = page.locator('#hub-main section').filter({ hasText: 'Every card is hidden' });
      if (!query) {
        test.slow(); // reason: the page is loaded twice
        await page.goto(hubUrl('/home?customize=1'));
        const switches = page.getByRole('dialog').getByRole('switch');
        await expect(switches.first()).toBeVisible({ timeout: 20_000 });
        for (const each of await switches.all()) if (await each.isChecked()) await each.click({ force: true });
        await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
        await expect(note, 'every switch was turned off').toBeVisible();
        await page.goto('about:blank');
      }
      let send: () => void = () => undefined;
      const held = new Promise<void>((go) => { send = go; });
      await page.route(/\/shell\/install\/InstallApp\.tsx/, async (route) => { await held; await route.continue(); });
      await page.goto(hubUrl('/home').replace('/?', `/?${query}`));
      const button = note.getByRole('button', { name: 'Customize' });
      await expect(button, 'the cards stay hidden after a load').toBeVisible({ timeout: 20_000 });
      // At rest: two readings a moment apart are the same.
      let before = await button.boundingBox();
      await expect(async () => {
        const last = before;
        before = await button.boundingBox();
        expect(before).toEqual(last);
      }).toPass({ intervals: [400] });
      send();
      const app = page.locator('#hub-main [data-install="home"]');
      await expect(app).toBeVisible();
      expect(await button.boundingBox()).toEqual(before);
      expect((await app.boundingBox())!.y).toBeGreaterThan(before!.y);
    });
  }
}

// A theme with its own setup screen: what comes late stands inside the page's column, as wide as the block above it.
for (const [name, query, above] of [['with How Hoody fits together', SETUP_THEME, '#home-fits-setup'], ['without it', SETUP_THEME_BARE, '[data-setup]']] as const) {
  for (const [width, height] of [[390, 844], [1440, 900], [2400, 1300]] as const) {
    test(`a theme's own setup screen ${name} at ${width} px: the late cards keep the page's edges`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(hubUrl('/home', { state: 'invite' }).replace('/?', `/?fxrealm=all&${query}`));
      const app = page.locator('#hub-main section').filter({ has: page.locator('[data-install="home"]') });
      await expect(app).toBeVisible({ timeout: 20_000 });
      const edges = async (l: ReturnType<Page['locator']>) => { const r = (await l.boundingBox())!; return { left: Math.round(r.x), width: Math.round(r.width) }; };
      const card = page.locator('#hub-main section').filter({ has: page.locator(above) }).first();
      const list = page.getByRole('list', { name: 'What you can do now' });
      expect(await edges(app)).toEqual(await edges(card));
      expect(await edges(list)).toEqual(await edges(card));
      const [a, b] = [(await list.boundingBox())!, (await app.boundingBox())!];
      expect(b.y - (a.y + a.height)).toBeGreaterThan(7);
      expect(a.y).toBeGreaterThan((await card.boundingBox())!.y);
    });
  }
}

// The Welcome hidden: the setup block is the last one from then on and draws the late cards. It must stay the same block.
test('a theme that ends its setup with the Welcome: a half-typed code stays when the Welcome is hidden', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const query = theme({ setup: template(['home.setup', 'home.welcome'], []) });
  await page.goto(hubUrl('/home?intro=1', { state: 'invite' }).replace('/?', `/?fxrealm=all&${query}`));
  await expect(page.locator('#hub-main [data-install="home"]')).toBeVisible({ timeout: 20_000 });
  const code = page.locator('#hub-main').getByRole('textbox', { name: 'Invite code' });
  await code.fill('HALF');
  await page.getByRole('button', { name: 'Hide the welcome' }).click();
  await expect(page.getByRole('button', { name: 'Hide the welcome' })).toHaveCount(0);
  await expect(page.locator('#hub-main [data-install="home"]')).toBeVisible();
  await expect(code).toHaveValue('HALF');
});

// An account with no computer yet: the setup page. "What you can do now" and the app card both come after the page is drawn.
for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  for (const wait of [0, 1000, 3000]) {
    test(`no computer yet, ${width} px, the app card ${wait / 1000} s late: nothing on the page moves for what comes later`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.route(/\/shell\/install\/InstallApp\.tsx/, async (route) => { await new Promise((go) => { setTimeout(go, wait); }); await route.continue(); });
      // Every frame: where each part stands, from the moment it is there.
      await page.addInitScript(() => {
        const first = new Map<Element, { name: string; top: number }>();
        const moved: string[] = [];
        Object.assign(window, { moved });
        const look = () => {
          const main = document.getElementById('hub-main');
          // The setup's own parts, once they are read; the grey placeholders before them are not judged here.
          if (main?.querySelector('#home-fits-setup'))
            for (const e of main.querySelectorAll('h2, h3, [data-idea], [data-install]')) {
              if (e.getClientRects().length === 0) continue;
              const top = Math.round(e.getBoundingClientRect().top + main.scrollTop + window.scrollY);
              const was = first.get(e);
              if (!was) first.set(e, { name: (e.getAttribute('data-idea') ?? e.textContent ?? '').slice(0, 40), top });
              else if (Math.abs(was.top - top) > 1) { moved.push(`${was.name}: ${was.top} to ${top}`); was.top = top; }
            }
          requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      });
      await page.goto(hubUrl('/home', { state: 'invite', latency: 'normal' }).replace('/?', '/?fxrealm=all&'));
      const app = page.locator('#hub-main [data-install="home"]');
      await expect(app).toBeVisible({ timeout: 20_000 });
      // The onboarding page's word: its texts can't be loaded here (its links.ts and fixtures need the whole core).
      const list = page.getByRole('list', { name: 'What you can do now' });
      await expect(list).toBeVisible();
      expect(await page.evaluate(() => (window as unknown as { moved: string[] }).moved)).toEqual([]);
      const y = async (l: ReturnType<Page['locator']>) => (await l.boundingBox())!.y;
      expect(await y(list)).toBeGreaterThan(await y(page.locator('#home-fits-setup')));
      expect(await y(app)).toBeGreaterThan(await y(list));
    });
  }
}
