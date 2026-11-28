// Playwright: the built one-file Hub's languages, in the file as built and under its own CSP, opened from file:// and
// from an https origin. The language blocks are data (never run): no CSP report, the chosen one is used, none stays in
// the page, a broken one gives English, and on a page opened as a file the menu keeps the choice in the address.
// Like onefile.file.spec.ts the file is named explicitly: HUB_SINGLE_FILE=<a fresh hub:build-single output>.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import ar from './strings.ar.json';
import en from './strings.en.json';
import fr from './strings.fr.json';

const FILE = process.env.HUB_SINGLE_FILE ?? '';
const BUILT = FILE !== '' && existsSync(FILE);
const URL_OF = BUILT ? pathToFileURL(FILE).href : '';
const HTTPS = 'https://onefile.test/hoody-hub.html';
const BLOCKS = 'script[data-hub-language], script[data-hub-language-keys]';

test.skip(!BUILT, FILE ? `no built one-file Hub at ${FILE}` : 'HUB_SINGLE_FILE is not set: build with `bun run hub:build-single --out <file>` and set HUB_SINGLE_FILE=<file>');

/** Answers the file's Hoody (hub/config only) and the https copy of the file; everything else is aborted. */
async function fence(ctx: BrowserContext) {
  await ctx.route('**/*', async (r) => {
    const u = r.request().url();
    if (/^(file|data|blob):/.test(u)) return r.continue();
    if (u.split('?')[0] === HTTPS) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: readFileSync(FILE, 'utf8') });
    if (new URL(u).pathname === '/api/v1/hub/config') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { realm_api_domain: null, proxy_domain: null, hub_file_min: 1 } }) });
    return r.abort();
  });
}

/** Page errors, console errors that are not the fenced network, and CSP reports. */
async function watch(page: Page): Promise<string[]> {
  const seen: string[] = [];
  page.on('pageerror', (e) => seen.push(`error ${String(e)}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource|net::ERR_/.test(m.text())) seen.push(`console ${m.text()}`);
  });
  await page.exposeFunction('__csp', (line: string) => { seen.push(`csp ${line}`); });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      void (window as unknown as { __csp(l: string): Promise<void> }).__csp(`${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  return seen;
}
const state = (page: Page) => page.evaluate((sel) => ({ lang: document.documentElement.lang, dir: document.documentElement.dir, blocks: document.querySelectorAll(sel).length }), BLOCKS);

test.use({ locale: 'en-US' });

test('the file holds a block for every language, none of them a script the browser runs', () => {
  const html = readFileSync(FILE, 'utf8');
  const tags = [...html.matchAll(/<script type="application\/json" data-hub-language="([^"]+)"/g)].map((m) => m[1]);
  expect(tags).toEqual(['ar', 'de', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'pt-BR', 'tr', 'zh-Hans']);
  // The keys are in the file once, in their own block before the languages.
  expect(html.match(/<script type="application\/json" data-hub-language-keys data-hub-encoding="gzip">/g)).toHaveLength(1);
  expect(html.indexOf('data-hub-language-keys')).toBeLessThan(html.indexOf('data-hub-language="ar"'));
  expect(html).not.toMatch(/unsafe-inline|unsafe-eval/);
});

for (const [name, at] of [['file://', URL_OF], ['https', HTTPS]] as const) {
  test(`${name}: English by default, French and Arabic from ?lang=, under the file's own CSP`, async ({ context, page }) => {
    await fence(context);
    const seen = await watch(page);
    await page.goto(at);
    await expect(page.getByRole('heading', { level: 1, name: en['signIn.title'] })).toBeVisible({ timeout: 30_000 });
    expect(await state(page)).toEqual({ lang: 'en', dir: 'ltr', blocks: 0 });
    await page.goto(`${at}?lang=fr`);
    await expect(page.getByRole('heading', { level: 1, name: fr['signIn.title'] })).toBeVisible({ timeout: 30_000 });
    expect(await state(page)).toEqual({ lang: 'fr', dir: 'ltr', blocks: 0 });
    // A served page stores the link's language and takes the pair out of its address; a page opened as a file keeps
    // it there (its storage does not outlive a reload).
    expect(page.url()).toBe(name === 'https' ? at : `${at}?lang=fr`);
    expect(await page.evaluate(() => window.localStorage.getItem('hub.v3.lang_link'))).toBe(name === 'https' ? 'fr' : null);
    await page.goto(`${at}?source=website&lang=AR`);
    expect(page.url()).toBe(name === 'https' ? `${at}?source=website` : `${at}?source=website&lang=AR`);
    await page.goto(`${at}?lang=ar`);
    await expect(page.getByRole('heading', { level: 1, name: ar['signIn.title'] })).toBeVisible({ timeout: 30_000 });
    expect(await state(page)).toEqual({ lang: 'ar', dir: 'rtl', blocks: 0 });
    expect(seen).toEqual([]);
  });
}

test('file://: the language button beside the light / dark switch changes the language through the address, and a reload keeps it', async ({ context, page }) => {
  await fence(context);
  const seen = await watch(page);
  await page.goto(URL_OF);
  // The small button at the page's top end: the flag and the short code; each row of its menu has its flag.
  const button = page.getByRole('button', { name: 'Language: English' });
  await expect(page.locator('[data-signin-card]').getByRole('button', { name: /^Language/ })).toHaveCount(0);
  await expect(button).toHaveText('EN', { timeout: 30_000 });
  await expect(button.locator('svg')).toHaveCount(1);
  await expect(button.locator('svg')).toHaveAttribute('data-language-flag', 'gb');
  await button.click();
  await expect(page.getByRole('menuitemradio', { name: 'Français' })).toBeVisible();
  expect(await page.getByRole('menuitemradio', { name: 'Français' }).locator('svg').count()).toBeGreaterThan(0);
  await page.getByRole('menuitemradio', { name: 'Français' }).click();
  await expect(page.getByRole('heading', { level: 1, name: fr['signIn.title'] })).toBeVisible({ timeout: 30_000 });
  expect(new URL(page.url()).searchParams.get('lang')).toBe('fr');
  await expect(page.getByRole('button', { name: /Français$/ })).toHaveText('FR');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: fr['signIn.title'] })).toBeVisible({ timeout: 30_000 });
  expect(await state(page)).toEqual({ lang: 'fr', dir: 'ltr', blocks: 0 });
  expect(seen).toEqual([]);
});

test('https: the menu stores the choice (no ?lang= in the address) and the reload keeps it', async ({ context, page }) => {
  await fence(context);
  await page.goto(HTTPS);
  await page.getByRole('button', { name: 'Language: English' }).click({ timeout: 30_000 });
  await page.getByRole('menuitemradio', { name: '日本語' }).click();
  await expect(page.locator('html[lang="ja"]')).toHaveCount(1, { timeout: 30_000 });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30_000 });
  expect(page.url()).toBe(HTTPS);
  expect(await page.evaluate(() => window.localStorage.getItem('hub.v3.lang'))).toBe('ja');
  // The menu's choice beats a later link, which is still taken out of the address.
  await page.goto(`${HTTPS}?lang=fr`);
  await expect(page.locator('html[lang="ja"]')).toHaveCount(1, { timeout: 30_000 });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30_000 });
  expect(page.url()).toBe(HTTPS);
});

test('a broken block: the page is in English, with no error and nothing said', async ({ context, page }, info) => {
  const html = readFileSync(FILE, 'utf8');
  const broken = html.replace(/(<script type="application\/json" data-hub-language="fr"[^>]*>)[^<]{40}/, '$1!!!!');
  expect(broken).not.toBe(html);
  const copy = info.outputPath('hoody-hub.html');
  writeFileSync(copy, broken);
  await fence(context);
  const seen = await watch(page);
  await page.goto(`${pathToFileURL(copy).href}?lang=fr`);
  await expect(page.getByRole('heading', { level: 1, name: en['signIn.title'] })).toBeVisible({ timeout: 30_000 });
  expect(await state(page)).toEqual({ lang: 'en', dir: 'ltr', blocks: 0 });
  // English, the language shown, chosen in the menu: the address takes it in place with no load of the page, so the
  // next load does not try the broken French again.
  await page.evaluate(() => { (window as unknown as { __same?: boolean }).__same = true; });
  await page.getByRole('button', { name: 'Language: English' }).click();
  await page.getByRole('menuitemradio', { name: 'English' }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get('lang')).toBe('en');
  expect(await page.evaluate(() => (window as unknown as { __same?: boolean }).__same)).toBe(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: en['signIn.title'] })).toBeVisible({ timeout: 30_000 });
  expect(new URL(page.url()).searchParams.get('lang')).toBe('en');
  expect(seen).toEqual([]);
});

test('an English browser on the page in Arabic: the language menu opens from the page\'s end (the left), under its button', async ({ context, page }) => {
  await fence(context);
  await page.goto(`${URL_OF}?lang=ar`);
  await expect(page.getByRole('heading', { level: 1, name: ar['signIn.title'] })).toBeVisible({ timeout: 30_000 });
  // The group is at the top left in a right-to-left page; its menu hangs from the button's end edge, which is its left.
  const button = page.getByRole('button', { name: /العربية$/ });
  await button.click();
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  const [b, mn] = [await button.boundingBox(), await menu.boundingBox()];
  expect(b && b.x < 200).toBe(true);
  expect(Math.abs((mn?.x ?? 999) - (b?.x ?? 0))).toBeLessThan(6);
  await expect(page.getByRole('menuitemradio', { name: 'English' })).toHaveCSS('direction', 'rtl');
});
