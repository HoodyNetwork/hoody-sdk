// Playwright: the built one-file Hub (hub:build-single), opened from file://. Every request leaving the file is caught:
// only its Hoody's API origin is answered, by the mocks below; anything else is aborted, so no real API is reached and
// nothing real signs in. Checks: the sign-in card; a failed hub/config read offering only "Try again"; payments handed
// off to the online Hub with no payment request sent; inside a frame, no way to sign in; a newer file offered: its band
// in the shell's first row, never laid over the top bar.
// The file is not built by the spec run and is named explicitly: HUB_SINGLE_FILE=<a fresh hub:build-single output>.
// Without it every case is skipped and says why (a dist/ copy left from an older build is never picked up: it would
// judge that build, not the change under test).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { expect, test, type Browser, type BrowserContext, type FrameLocator, type Page, type Route } from '@playwright/test';
import strings from './strings.en.json';

const FILE = process.env.HUB_SINGLE_FILE ?? '';
const BUILT = FILE !== '' && existsSync(FILE);
const URL_OF = pathToFileURL(FILE).href;
// A key of the right shape (never a real one) and a 24-hex account id.
const KEY = `hdy_${'0'.repeat(24)}_${'f'.repeat(48)}`;
const ACCOUNT = 'a'.repeat(24);

test.skip(!BUILT, FILE ? `no built one-file Hub at ${FILE}` : 'HUB_SINGLE_FILE is not set: build with `bun run hub:build-single --out <file>` and set HUB_SINGLE_FILE=<file>');

/** The Hoody the file is built for: the origin its first request (GET /api/v1/hub/config) goes to. */
const CONFIG = '/api/v1/hub/config';
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

/** Catches every request that leaves the file; `sent` keeps method + URL of each. */
async function fence(ctx: BrowserContext, o: { config: 'ok' | 'down' | 'old'; offer?: string }) {
  const sent: string[] = [];
  let api: string | null = null;
  await ctx.route('**/*', async (r) => {
    const u = r.request().url();
    if (/^(file|data|blob):/.test(u)) return r.continue();
    sent.push(`${r.request().method()} ${u}`);
    const at = new URL(u);
    if (at.pathname === CONFIG && api === null) api = at.origin;
    if (at.origin !== api) return r.abort();
    if (at.pathname === CONFIG) return o.config === 'down' ? r.fulfill({ status: 503, body: '' }) : json(r, { data: { realm_api_domain: null, proxy_domain: null, hub_file_min: o.config === 'old' ? 2_000_000_000 : 1, ...(o.offer ? { hub_file_version: o.offer } : {}) } });
    if (at.pathname === '/api/v1/auth/tokens/me') {
      return json(r, { data: { token: { id: 't1', alias: 'fixture key', realm_ids: [], allow_no_realm: true, expires_at: null, permissions: { computers: { read: true }, projects: { read: true }, wallet: { read: true, write: true } } } } });
    }
    if (at.pathname === '/api/v1/users/auth/me') return json(r, { data: { id: ACCOUNT, username: 'fixture-user', email: null } });
    return json(r, { error: 'NOT_FOUND', message: 'not here' }, 404);
  });
  return sent;
}

test('the sign-in card renders, with no page error', async ({ context, page }) => {
  await fence(context, { config: 'ok' });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL_OF);
  await expect(page.getByRole('button', { name: /^sign in$/i })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: strings['key.way'] }).or(page.getByText(/Other ways to sign in/))).toBeVisible();
  // The look of Hoody's own sign-in page: the two tabs heading the card, the bar along the window's bottom edge with
  // its six links (each an https address, opened in a new tab), and the light / dark switch, which changes the theme.
  const card = page.locator('[data-signin-card]');
  await expect(card.locator('[data-tab="sign-in"]')).toHaveAttribute('aria-current', 'true');
  await expect(card.locator('button[data-tab="sign-up"]')).toBeVisible();
  const bar = page.getByRole('navigation', { name: strings['bar.label'] }).getByRole('link');
  await expect(bar).toHaveCount(6);
  for (const a of await bar.all()) {
    expect(await a.getAttribute('href')).toMatch(/^https:\/\//);
    expect(await a.getAttribute('target')).toBe('_blank');
  }
  const before = await page.evaluate(() => document.documentElement.getAttribute('data-hx-theme'));
  await page.getByRole('button', { name: strings['theme.dark'] }).click();
  await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-hx-theme'))).not.toBe(before);
  expect(errors).toEqual([]);
});

/** Every control a person can reach on the whole page (not only in the card): button names, link addresses, fields. */
const controls = (page: Page | FrameLocator) => page.locator('body').evaluate((body) => {
  const reachable = (el: Element) => !el.closest('[hidden], [inert]');
  return {
    buttons: [...body.querySelectorAll('button, [role="button"]')].filter(reachable).map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim()),
    links: [...body.querySelectorAll('a[href], [role="link"]')].filter(reachable).map((a) => a.getAttribute('href') ?? ''),
    fields: [...body.querySelectorAll('input, textarea, select')].filter(reachable).length,
  };
});
/** The Hoody bar: six product links, then the company's. Each an https address on a Hoody site: the public one, or the
 *  site of the Hoody the file signs in to (its shared.js STANDALONE_ORIGIN, api.<that site>; the bar follows it). */
const expectBar = (links: string[]) => {
  const origin = /\bSTANDALONE_ORIGIN\s*=\s*['"]([^'"]+)['"]/.exec(readFileSync(FILE, 'utf8'))?.[1];
  expect(origin).toMatch(/^https:\/\/api\./);
  const sites = ['hoody.com', new URL(origin ?? 'https://api.hoody.com').hostname.replace(/^api\./, '')];
  // The site itself or one name under it (hub., docs., …).
  const onSite = (host: string) => sites.some((site) => host === site || (host.endsWith(`.${site}`) && /^[a-z]+$/.test(host.slice(0, -site.length - 1))));
  expect(links).toHaveLength(7);
  for (const href of links) {
    const at = new URL(href);
    expect(at.protocol, href).toBe('https:');
    expect(onSite(at.hostname), href).toBe(true);
  }
  expect(links[6]).toBe('https://hoody.com/');
};
/** What left the file: only reads of hub/config on one origin. */
const onlyConfig = (sent: string[]) => {
  expect(sent.length).toBeGreaterThan(0);
  for (const line of sent) expect(line).toMatch(/^GET https?:\/\/[^/]+\/api\/v1\/hub\/config$/);
  expect(new Set(sent).size).toBe(1);
};

test('button heights: 44 px on touch for Sign in and the provider button, the kit\'s 32 px with a mouse', async ({ browser }) => {
  // The kit's own touch floor does this (a button with words is at least --touch-min high on a coarse pointer); the
  // card adds no rule. Pinned here because the sign-in page a Hoody serves draws these buttons at 44 px too.
  const heights = async (touch: boolean) => {
    const ctx = await browser.newContext(touch ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : {});
    await fence(ctx, { config: 'ok' });
    await ctx.route('**/api/v1/auth/config', (r) => json(r, { data: { signupEnabled: true, inviteRequired: false, githubEnabled: true, googleEnabled: false } }));
    const page = await ctx.newPage();
    await page.goto(URL_OF);
    const card = page.locator('[data-signin-card]');
    const signIn = card.getByRole('button', { name: /^sign in$/i });
    const github = card.getByRole('button', { name: /GitHub/ });
    await expect(github).toBeVisible({ timeout: 20_000 });
    const drawn = (await Promise.all([signIn, github].map((b) => b.evaluate((el) => getComputedStyle(el).blockSize)))).join(' ');
    await ctx.close();
    return drawn;
  };
  expect(await heights(true)).toBe('44px 44px');
  expect(await heights(false)).toBe('32px 32px');
});

test('this file is out of date: the download only, no way to sign in, nothing sent but the config read', async ({ context, page }) => {
  const sent = await fence(context, { config: 'old' });
  await page.goto(URL_OF);
  await expect(page.getByRole('heading', { level: 1, name: strings['old.title'] })).toBeVisible({ timeout: 20_000 });
  const c = await controls(page);
  expect(c.buttons).toEqual([strings['theme.dark']]);
  expect(c.fields).toBe(0);
  expect(c.links).toHaveLength(8);
  expect(c.links[0]).toMatch(/\/auth\/hoody-hub\.html$/);
  expectBar(c.links.slice(1));
  onlyConfig(sent);
});

test('hub/config refused: only Try again, no way to sign in', async ({ context, page }) => {
  const sent = await fence(context, { config: 'down' });
  await page.goto(URL_OF);
  await expect(page.getByRole('button', { name: strings['unreach.retry'] })).toBeVisible({ timeout: 20_000 });
  // In the card: around it stand the light / dark switch and the Hoody bar's fixed links, on every screen.
  const card = page.locator('[data-signin-card]');
  expect(await card.getByRole('button').allInnerTexts()).toEqual([expect.stringMatching(new RegExp(`^${strings['unreach.retry']}$`, 'i'))]);
  await expect(card.getByRole('link')).toHaveCount(0);
  // The whole page: the light / dark switch, Try again and the bar; and only the config read left the file.
  const c = await controls(page);
  expect(c.buttons).toEqual([strings['theme.dark'], strings['unreach.retry']]);
  expect(c.fields).toBe(0);
  expectBar(c.links);
  onlyConfig(sent);
  await expect(page.locator('input, textarea')).toHaveCount(0);
});

test('payments: Add funds hands off to the online Hub and sends no payment request', async ({ context, page }) => {
  const sent = await fence(context, { config: 'ok' });
  await page.goto(URL_OF);
  await page.getByText(/Other ways to sign in/).click({ timeout: 20_000 });
  await page.getByText(strings['key.way']).click();
  await page.getByLabel(strings['key.label']).fill(KEY);
  await page.getByRole('button', { name: strings['key.check'] }).click();
  // A key that opens the whole account asks: everything, or one realm.
  await page.getByRole('button', { name: /Choose/ }).click();
  await page.getByRole('option', { name: strings['key.dest.all'] }).click();
  await page.getByRole('button', { name: strings['key.continue'] }).click();
  await page.getByRole('button', { name: strings['key.open'] }).click();
  await expect(page.getByRole('link', { name: 'Plans & Billing' })).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => { location.hash = '#/billing'; });
  await page.getByRole('button', { name: 'Add funds', exact: true }).click({ timeout: 20_000 });
  const d = page.getByRole('dialog');
  await expect(d.getByText('Payments are made in your Hoody Hub online.')).toBeVisible();
  await expect(d.getByRole('link', { name: /open your hoody hub/i }).or(d.getByRole('button', { name: /open your hoody hub/i }))).toBeVisible();
  expect(sent.filter((s) => !s.startsWith('GET ') && /wallet|payment|checkout|top-?up|subscription/i.test(s))).toEqual([]);
});

test('CSP: the Hub from the file runs with no violation, and its second policy is enforced', async ({ context, page }) => {
  await fence(context, { config: 'ok' });
  await page.addInitScript(() => {
    const w = window as unknown as { __csp: string[] };
    w.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => { w.__csp.push(`${e.effectiveDirective} ${e.blockedURI}`); });
  });
  const violations = () => page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);
  await page.goto(URL_OF);
  await page.getByText(/Other ways to sign in/).click({ timeout: 20_000 });
  await page.getByText(strings['key.way']).click();
  await page.getByLabel(strings['key.label']).fill(KEY);
  await page.getByRole('button', { name: strings['key.check'] }).click();
  await page.getByRole('button', { name: /Choose/ }).click();
  await page.getByRole('option', { name: strings['key.dest.all'] }).click();
  await page.getByRole('button', { name: strings['key.continue'] }).click();
  await page.getByRole('button', { name: strings['key.open'] }).click();
  await expect(page.getByRole('link', { name: 'Plans & Billing' })).toBeVisible({ timeout: 20_000 });
  // The second policy is in <head>, once: connect-src and frame-src only, named hosts, never a bare scheme.
  const metas = await page.evaluate(() => [...document.head.querySelectorAll('meta[http-equiv="Content-Security-Policy"]')].map((m) => (m as HTMLMetaElement).content));
  expect(metas).toHaveLength(2);
  expect(metas[1]).toMatch(/^connect-src https:\/\/[a-z0-9.-]+[ ;]/);
  expect(metas[1]).toMatch(/; ?frame-src /);
  expect(metas[1]).not.toMatch(/(?:^|\s)(?:https|wss|http|data|blob):(?:\s|;|$)|\*(?!\.)|default-src|script-src/);
  // A walk through pages the file can open: nothing it does is refused by either policy.
  for (const hash of ['#/computers', '#/board', '#/ai', '#/billing', '#/keys', '#/']) {
    await page.evaluate((h) => { location.hash = h; }, hash);
    await page.waitForTimeout(1_500);
  }
  expect(await violations()).toEqual([]);
  // No native <select> (WebKit reports one as a style-src-attr violation: patches/react-aria@3.53.1.patch); the key's
  // destination picker above was a kit Select.
  expect(await page.locator('select').count()).toBe(0);
  // Enforced, not only present: the file's own policy allows any https destination, only the second one refuses this.
  await page.evaluate(() => fetch('https://outside.example.org/x').catch(() => undefined));
  await expect.poll(async () => (await violations()).some((v) => v.startsWith('connect-src https://outside.example.org'))).toBe(true);
});

test('inside a frame: no way to sign in, only Open in a new tab', async ({ context, page }, info) => {
  const sent = await fence(context, { config: 'ok' });
  const outer = info.outputPath('outer.html');
  writeFileSync(outer, `<!doctype html><title>outer</title><iframe src="${URL_OF}" style="width:1200px;height:800px"></iframe>`);
  await page.goto(pathToFileURL(outer).href);
  const f = page.frameLocator('iframe');
  await expect(f.getByText(strings['framed.body'])).toBeVisible({ timeout: 20_000 });
  await expect(f.locator('input, textarea')).toHaveCount(0);
  await expect(f.getByRole('button', { name: /^sign in$/i })).toHaveCount(0);
  await expect(f.getByText(strings['key.way'])).toHaveCount(0);
  // The whole framed page: the switch and the bar ("Open in a new tab" is drawn for an http(s) page only, and this
  // one is a file). A framed page sends nothing at all.
  const c = await controls(f);
  expect(c.buttons).toEqual([strings['theme.dark']]);
  expect(c.fields).toBe(0);
  expectBar(c.links);
  expect(sent).toEqual([]);
});

/** A context at one width and colour scheme, fenced as `config`; the page's theme is checked, and switched if needed. */
async function themed(browser: Browser, o: { width: number; theme: 'light' | 'dark'; maintenance?: boolean; motion?: boolean }) {
  const phone = o.width < 600;
  const ctx = await browser.newContext({ viewport: { width: o.width, height: phone ? 844 : 900 }, hasTouch: phone, isMobile: phone, colorScheme: o.theme, deviceScaleFactor: 2, reducedMotion: o.motion ? 'no-preference' : 'reduce' });
  await fence(ctx, { config: 'ok' });
  // Registered after the fence, so it answers first: Hoody's public status says it is under maintenance.
  if (o.maintenance) await ctx.route('**/api/v1/status', (r) => json(r, { data: { maintenance: true, reason: null } }));
  const page = await ctx.newPage();
  await page.goto(URL_OF);
  return { ctx, page };
}
const themeOf = (page: Page) => page.evaluate(() => document.documentElement.getAttribute('data-hx-theme') ?? 'light');
async function toTheme(page: Page, theme: 'light' | 'dark') {
  if ((await themeOf(page)) !== theme) await page.getByRole('button', { name: strings['theme.dark'] }).click();
  await expect.poll(() => themeOf(page)).toBe(theme);
}

// Sign in and Sign up: the brand above the card is the stock Hoody 32 lockup (BrandMark lg without "Hub"), 112 x
// 32 px, in the page's ink (dark on the light ground, light on the dark one), never a highlight colour.
for (const width of [1350, 390])
  for (const theme of ['light', 'dark'] as const)
    test(`the Hoody 32 lockup above the sign-in card: 112 x 32 px in ink, ${width} px, ${theme}`, async ({ browser }, info) => {
      const { ctx, page } = await themed(browser, { width, theme });
      await expect(page.getByRole('button', { name: /^sign in$/i })).toBeVisible({ timeout: 20_000 });
      await toTheme(page, theme);
      const art = page.locator('[data-brand-mark="lg"][data-brand-art="hoody-32"] svg');
      await expect(art).toHaveCount(1);
      await expect(art).toHaveAttribute('viewBox', '0 0 112 32');
      const box = (await art.boundingBox())!;
      expect([Math.round(box.width), Math.round(box.height)]).toEqual([112, 32]);
      const [fill, ground] = await art.evaluate((el) => [getComputedStyle(el).fill, getComputedStyle(document.body).backgroundColor]);
      expect(fill).toBe(theme === 'light' ? 'rgb(39, 39, 39)' : 'rgb(237, 237, 237)');
      expect(fill).not.toBe(ground);
      await page.screenshot({ path: info.outputPath(`onefile-signin-${width}-${theme}.png`) });
      await ctx.close();
    });

// The one-file Hub's maintenance card (Hoody's status says ON): the card says so, no way to sign in shows, the brand
// keeps the page's ink, and the grid mark lit under a mouse is --hx-mark-lit (ink on the light page, the highlight on
// the dark one: never a yellow or white mark on the near-white page). Motion is allowed here: reduced motion lights none.
for (const theme of ['light', 'dark'] as const)
  test(`maintenance: the card says Hoody is under maintenance, no sign-in way; the logo stays ink, a lit grid mark is --hx-mark-lit (${theme})`, async ({ browser }, info) => {
    const { ctx, page } = await themed(browser, { width: 1350, theme, maintenance: true, motion: true });
    await expect(page.getByRole('heading', { level: 1, name: strings['maintenance.title'] })).toBeVisible({ timeout: 20_000 });
    await toTheme(page, theme);
    await expect(page.getByRole('button', { name: /^sign in$/i })).toHaveCount(0);
    const art = page.locator('[data-brand-art="hoody-32"] svg');
    await expect(art).toHaveCount(1);
    expect(await art.evaluate((el) => getComputedStyle(el).fill)).toBe(theme === 'light' ? 'rgb(39, 39, 39)' : 'rgb(237, 237, 237)');
    // A grid cell at the page's top start corner, clear of the card: the mouse lights its mark.
    await page.mouse.move(30, 110);
    await page.mouse.move(40, 120, { steps: 4 });
    const lit = page.locator('svg:has(#hgrid-lines) > g').first();
    await expect(lit).toBeVisible();
    const [litFill, token] = await lit.evaluate((el) => {
      const probe = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      probe.style.fill = 'var(--hx-mark-lit)';
      el.closest('svg')!.appendChild(probe);
      const want = getComputedStyle(probe).fill;
      probe.remove();
      return [getComputedStyle(el).fill, want];
    });
    expect(litFill).toBe(token);
    if (theme === 'light') expect(litFill).toBe('rgb(39, 39, 39)');
    await page.screenshot({ path: info.outputPath(`onefile-maintenance-1350-${theme}.png`) });
    await ctx.close();
  });

// A newer file offered (hub/config names a version far above this build's): the band is in the notice row, so the shell
// moves down under it. No box from the band up to the page is fixed or sticky; the top bar starts below the band and its
// first control is what a click there reaches; Dismiss takes the band away and the top bar moves back up.
for (const width of [1440, 390])
  test(`a newer file: its band pushes the shell down, the top bar stays reachable, Dismiss removes it (${width} px)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
    try {
      await fence(ctx, { config: 'ok', offer: '999.0.0' });
      const page = await ctx.newPage();
      await page.goto(URL_OF);
      await page.getByText(/Other ways to sign in/).click({ timeout: 20_000 });
      await page.getByText(strings['key.way']).click();
      await page.getByLabel(strings['key.label']).fill(KEY);
      await page.getByRole('button', { name: strings['key.check'] }).click();
      await page.getByRole('button', { name: /Choose/ }).click();
      await page.getByRole('option', { name: strings['key.dest.all'] }).click();
      await page.getByRole('button', { name: strings['key.continue'] }).click();
      await page.getByRole('button', { name: strings['key.open'] }).click();
      const text = page.getByText('A newer Hub file is available: 999.0.0.');
      await expect(text).toBeVisible({ timeout: 20_000 });
      const bar = page.locator('header').first();
      await expect(bar).toBeVisible();
      const look = await text.evaluate((t) => {
        const row = t.closest('[data-hub-notice-row]');
        const placed: string[] = [];
        for (let el: Element | null = t; el && el !== document.body; el = el.parentElement) {
          const p = getComputedStyle(el).position;
          if (p === 'fixed' || p === 'sticky') placed.push(`${el.tagName.toLowerCase()}.${el.className}: ${p}`);
        }
        const band = t.closest('[role="status"]')!.getBoundingClientRect();
        const header = document.querySelector('header')!;
        const top = header.getBoundingClientRect();
        // The first control drawn at this width (a phone hides the wide screen's switchers).
        const first = [...header.querySelectorAll('button, a[href], [role="button"]')].find((c) => c.getBoundingClientRect().width > 0)!;
        const r = first.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { inRow: row !== null, placed, bandBottom: band.bottom, barTop: top.top, reached: hit !== null && (hit === first || first.contains(hit)) };
      });
      expect(look.inRow).toBe(true);
      expect(look.placed).toEqual([]);
      expect(look.barTop).toBeGreaterThanOrEqual(look.bandBottom - 1);
      expect(look.reached).toBe(true);
      expect(await page.getByRole('link', { name: 'Download' }).getAttribute('href')).toMatch(/\/auth\/hoody-hub\.html$/);
      await page.getByRole('button', { name: 'Dismiss' }).click();
      await expect(text).toHaveCount(0);
      await expect.poll(async () => (await bar.boundingBox())!.y).toBeLessThan(look.barTop);
    } finally {
      await ctx.close();
    }
  });
