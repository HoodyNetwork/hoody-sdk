// Playwright: an account that holds Simple sees Simple from the first draw. Full's Home cards are never shown for a
// moment before it, on a desktop and on an Arabic phone, nor Full's menu on the desktop, and the page does not scroll sideways (read in #hub-main,
// the box that scrolls: the document itself never can). The fixture boot gives the theme before anything is drawn, so
// this holds what the shell and Home do with it; a live boot that draws before /auth/me answers is not seen here.
import { expect, test, type Page } from '@playwright/test';
import { hubUrl, noSideScroll } from '@app/e2e';
import ar from './strings.ar.json';
import en from './strings.en.json';

// The pages' own card titles, written out because the shell imports no page: Your computer, which Simple keeps, and
// Shortcuts, which it leaves out. A changed title fails here: Your computer in Simple's test, Shortcuts in Full's.
const TITLES = { en: { kept: 'Your computer', left: 'Shortcuts' }, ar: { kept: 'جهازك', left: 'الاختصارات' } };

interface Seen {
  /** Every card title the page ever held. */
  titles: string[];
  /** Every set of links the desktop menu ever held, one per change. */
  menus: string[];
}
type Watched = Window & { __seen: Seen };

/** Opens Home as an account with `theme`, writing down every card title and every menu from the first element on. */
async function open(page: Page, theme: 'full' | 'simple', lang: string): Promise<void> {
  await page.addInitScript(() => {
    const seen: Seen = { titles: [], menus: [] };
    (window as unknown as Watched).__seen = seen;
    const look = () => {
      for (const h of document.querySelectorAll('#hub-main section h2')) {
        const text = (h.textContent ?? '').trim();
        if (text && !seen.titles.includes(text)) seen.titles.push(text);
      }
      const nav = document.querySelector('[data-hub-sidebar]');
      const links = nav ? [...nav.querySelectorAll('a[href]')].map((a) => (a.getAttribute('href') ?? '').replace(/^#/, '')).join(' ') : '';
      if (links && seen.menus[seen.menus.length - 1] !== links) seen.menus.push(links);
    };
    // The callback runs before the frame paints, so nothing a person could see is missed.
    new MutationObserver(look).observe(document, { childList: true, subtree: true, characterData: true });
  });
  const url = new URL(hubUrl('/home'));
  url.searchParams.set('ready-theme', theme);
  if (lang) url.searchParams.set('lang', lang);
  await page.goto(url.href);
}
const seen = (page: Page) => page.evaluate(() => (window as unknown as Watched).__seen);

// The time a whole page may take to come on a busy host (a dev server hands it out file by file); nothing is judged by it.
const BOOT_MS = 60_000;
test.describe.configure({ timeout: 2 * BOOT_MS });

for (const [where, viewport, lang, shell, { kept, left }] of [
  ['a desktop', { width: 1440, height: 900 }, '', en, TITLES.en],
  ['an Arabic phone', { width: 390, height: 844 }, 'ar', ar, TITLES.ar],
] as const) {
  test(`Simple from the first draw on ${where}: ${lang ? 'no card' : 'no card and no menu'} of Full before it`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page, 'simple', lang);
    await page.locator('#hub-main section h2', { hasText: kept }).first().waitFor({ timeout: BOOT_MS });
    await expect(page.locator('html')).toHaveAttribute('dir', lang ? 'rtl' : /^(ltr)?$/);
    await noSideScroll(page);
    // The way to settings and Sign out is on screen.
    await expect(page.getByRole('button', { name: shell['top.account'] })).toBeInViewport({ ratio: 1 });
    const was = await seen(page);
    expect(was.titles).toContain(kept);
    expect(was.titles).not.toContain(left);
    // Programs is in Full's desktop menu and under More tools, closed, in Simple's: a desktop menu that ever linked it was
    // Full's. A phone's drawer always lists More tools, so there the card titles alone tell the two apart.
    if (!lang) {
      expect(was.menus.length).toBeGreaterThan(0);
      for (const menu of was.menus) expect(menu.split(' ')).not.toContain('/programs');
    }
  });

  test(`the watch above sees Full's cards on ${where}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page, 'full', lang);
    await expect.poll(async () => (await seen(page)).titles, { timeout: BOOT_MS }).toContain(left);
    if (!lang) expect((await seen(page)).menus.some((menu) => menu.split(' ').includes('/programs'))).toBe(true);
  });
}
