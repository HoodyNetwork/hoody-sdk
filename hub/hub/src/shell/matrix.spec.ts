// Playwright: the shell matrix: every look × the two ready-made shells (FULL, SIMPLE: the account's
// ready-made theme, fixture `?ready-theme=`) × the tiers (390 phone, 1024 tablet, 1440 desktop, 1600 wide) × {en, ar}.
// At every cell the shell draws its main region, #hub-main does not scroll sideways, the account menu (a way to
// the theme reset) is on screen and hit at its centre, and the shell drawn is the one asked for (only SIMPLE has More tools);
// at 1024 both start with the sidebar folded to the rail (open, it leaves the AI panel too little width on an upright
// tablet). Axe (WCAG 2.0/2.1/2.2 A and AA, as allpages.axe.spec.ts) judges the shell's own parts at 1440 and at 390: SIMPLE adds no violation over FULL in the same look, language and width.
// FULL's own (live's: allpages.axe.spec.ts owns them) are recorded as an annotation, not judged here.
// One test per (look, language): FULL booted once and SIMPLE once, the widths by resizing.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { hubUrl, noSideScroll } from '@app/e2e';
import { LOOKS } from './looks';
import en from './strings.en.json';
import ar from './strings.ar.json';

type Shell = 'full' | 'simple';
const LANGS = { en, ar } as const;
const WIDTHS = [1440, 390, 1024, 1600] as const;
const AXE_AT: readonly number[] = [1440, 390];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
/** The shell's own parts (outside the page): what this matrix judges with axe. */
const SHELL_PARTS = ['[data-hub-sidebar]', '[data-hub-tabbar]', '[data-hub-switch-line]', 'header', '[data-hub-reset]'];
/** The sidebar's width at 1024 by shell: both tablets start folded to the rail. */
const AT_1024: Record<Shell, number> = { full: 56, simple: 56 };

async function open(page: Page, shell: Shell, lang: keyof typeof LANGS) {
  const url = new URL(hubUrl('/home'));
  url.searchParams.set('ready-theme', shell);
  url.searchParams.set('lang', lang);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(url.toString());
  await page.locator('#hub-main').waitFor();
}

/** The element named `name` is inside the viewport and is what a pointer at its centre hits. */
const onScreen = (page: Page, name: string) =>
  page.evaluate((n) => {
    const el = [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === n || b.textContent?.trim() === n);
    if (!el) return 'missing';
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    if (!(r.width > 0 && r.height > 0 && x >= 0 && y >= 0 && x < innerWidth && y < innerHeight)) return 'offscreen';
    const hit = document.elementFromPoint(x, y);
    return hit && (hit === el || el.contains(hit)) ? 'ok' : 'covered';
  }, name);
const sidebarWidth = (page: Page) => page.evaluate(() => Math.round(document.querySelector('[data-hub-sidebar]')?.getBoundingClientRect().width ?? 0));

/** The shell's axe violations, each as rule + tag + accessible name (React Aria's ids differ from boot to boot). */
async function shellAxe(page: Page): Promise<string[]> {
  const r = await new AxeBuilder({ page }).withTags(TAGS).include(SHELL_PARTS.join(', ')).analyze();
  const keys: string[] = [];
  for (const v of r.violations)
    for (const n of v.nodes) {
      const sel = n.target.map(String).join(' ');
      const what = await page.evaluate((s) => {
        const el = document.querySelector(s);
        if (!el) return '?';
        const name = el.getAttribute('aria-label') ?? el.textContent?.trim().replace(/\s+/g, ' ').slice(0, 60) ?? '';
        return `${el.tagName.toLowerCase()} "${name}"`;
      }, sel);
      keys.push(`${v.id} ${what}`);
    }
  return [...new Set(keys)].sort();
}

/** Walks the widths on the booted shell: the checks of every cell, and the axe keys where axe runs. */
async function walk(page: Page, shell: Shell, lang: keyof typeof LANGS): Promise<Map<number, string[]>> {
  const account = LANGS[lang]['top.account'];
  const found = new Map<number, string[]>();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
    await expect(page.locator('#hub-main'), `${shell} ${width}: main`).toBeVisible();
    await noSideScroll(page);
    await expect.poll(() => onScreen(page, account), { message: `${shell} ${width}: the account menu on screen` }).toBe('ok');
    // More tools is Simple's alone, at every width (a phone's drawer is always in the page): this load is the shell asked for.
    await expect(page.locator(`[data-hub-sidebar] [role="group"][aria-label="${LANGS[lang]['nav.moreTools']}"]`), `${shell} ${width}: More tools`).toHaveCount(shell === 'simple' ? 1 : 0);
    if (width === 1024) await expect.poll(() => sidebarWidth(page), { message: `${shell} at 1024: the sidebar` }).toBe(AT_1024[shell]);
    if (AXE_AT.includes(width)) found.set(width, await shellAxe(page));
  }
  return found;
}

for (const look of LOOKS)
  for (const lang of Object.keys(LANGS) as (keyof typeof LANGS)[])
    test(`${look} × ${lang}: FULL and SIMPLE draw main at every tier, no sideways scroll, the account menu reachable; SIMPLE adds no axe violation`, async ({ page }) => {
      test.setTimeout(300_000);
      await page.addInitScript((l) => {
        try {
          localStorage.setItem('hub_look_v1', l);
        } catch {
          /* no storage: the default look */
        }
      }, look);
      await open(page, 'full', lang);
      expect(await page.evaluate(() => document.documentElement.getAttribute('dir') ?? 'ltr')).toBe(lang === 'ar' ? 'rtl' : 'ltr');
      const full = await walk(page, 'full', lang);
      await open(page, 'simple', lang);
      const simple = await walk(page, 'simple', lang);
      for (const width of AXE_AT) {
        const live = full.get(width) ?? [];
        test.info().annotations.push({ type: `FULL axe ${width}`, description: live.join(' | ') || 'none' });
        expect((simple.get(width) ?? []).filter((k) => !live.includes(k)), `${width}: what SIMPLE adds over FULL`).toEqual([]);
      }
    });
