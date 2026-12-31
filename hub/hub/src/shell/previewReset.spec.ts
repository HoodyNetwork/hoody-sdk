// Playwright: while a design is tried out, the way back never lies on the menu a person tries it with. At 390, 1024 and
// 1440, for the usual frame, the icon menu, no menu and a menu at the other side: no link or button of the sidebar, the
// phone's bar or its open More drawer is under the Reset link or under the Keep/Discard bar, those two do not cover each
// other, both are on screen, and beside a menu the page ends above Reset.
// The preview is started as the designer starts it (core/themeApply.ts). The bar is the panel's style sheet with words of
// its own: the panel itself is behind the build flag, off in this server.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';

const WIDTHS = [390, 1024, 1440] as const;
/** What each frame changes in the usual shell from the tablet on, as a design writes it. */
const FRAMES = {
  usual: {},
  icons: { nav: 'rail' },
  'no menu': { nav: 'none' },
  'menu at the end': {
    areas: [['notice', 'notice', 'notice'], ['top', 'top', 'side'], ['line', 'line', 'side'], ['main', 'dock', 'side']],
    cols: ['fr', { runtime: 'dock' }, { runtime: 'sidebar' }],
  },
} as const;

/** Tries the frame out and puts the bar up. */
const tryOut = (page: Page, frame: object) =>
  page.evaluate(async (change) => {
    const { buildFull } = await import('/src/kit/theme/v3/documents.ts' as string);
    const { readProposal } = await import('/src/kit/theme/v3/read.ts' as string);
    const { previewTheme } = await import('/src/core/themeApply.ts' as string);
    const s = (await import('/src/kit/theme/designer/Panel.module.css' as string)).default as Record<string, string>;
    const doc = structuredClone(buildFull());
    const { tiers } = doc.layout.shell;
    for (const t of ['tablet', 'desktop']) tiers[t] = { ...tiers[t], ...change };
    const read = readProposal(JSON.stringify(doc));
    if (!read.ok) throw new Error(`the frame is refused: ${read.code} ${read.path}`);
    previewTheme(read.value);
    const bar = document.createElement('div');
    bar.className = s.bar!;
    bar.popover = 'manual';
    bar.setAttribute('data-designer-bar', '');
    bar.setAttribute('data-hx-bottom-bar', '');
    bar.innerHTML = `<span class="${s.barName}">Previewing A name as long as a design may have it here</span><span class="${s.barWide}">Esc discards it. The sidebar toggle and the light and dark theme pick are paused meanwhile.</span><span class="${s.barActions}"><button style="min-block-size: 44px">Keep</button><button style="min-block-size: 44px">Discard</button></span>`;
    document.body.append(bar);
    document.documentElement.setAttribute('data-shell-bottom-bar', ''); // as PreviewBar does with its own bar
    bar.showPopover();
  }, frame);

/** The menu's links and buttons, and what of them lies under Reset or the bar (only what its scrolling list shows). */
const covered = (page: Page) =>
  page.evaluate(() => {
    type Box = { l: number; t: number; r: number; b: number };
    const box = (e: Element): Box => { const { left: l, top: t, right: r, bottom: b } = e.getBoundingClientRect(); return { l, t, r, b }; };
    const both = (a: Box, b: Box): Box => ({ l: Math.max(a.l, b.l), t: Math.max(a.t, b.t), r: Math.min(a.r, b.r), b: Math.min(a.b, b.b) });
    const cross = (a: Box, b: Box) => { const c = both(a, b); return c.r - c.l > 0.5 && c.b - c.t > 0.5; };
    const shown = (e: Element) => { let b = box(e); for (let x = e.parentElement; x; x = x.parentElement) if (getComputedStyle(x).overflowY !== 'visible') b = both(b, box(x)); return b; };
    const reset = document.querySelector('[data-hub-preview] [data-hub-reset]')?.parentElement;
    const bar = document.querySelector('[data-designer-bar]');
    if (!reset || !bar) return { menu: 0, under: ['no Reset or no bar'] };
    const menu = [...document.querySelectorAll(':is([data-hub-sidebar], [data-hub-tabbar]) :is(a, button)')].filter((e) => e.checkVisibility({ visibilityProperty: true }));
    const under = menu.flatMap((e) => [reset, bar].filter((o) => cross(shown(e), box(o))).map((o) => `${o === bar ? 'the bar' : 'Reset'} over ${e.getAttribute('aria-label') ?? e.textContent}`));
    if (cross(box(reset), box(bar))) under.push('Reset and the bar over each other');
    // Beside a menu the page ends above Reset; on a phone it scrolls on past it.
    const content = document.getElementById('hub-main');
    if (!content) under.push('no page');
    else if (innerWidth >= 768 && cross(box(content), box(reset))) under.push('Reset over the page');
    const screen = { l: 0, t: 0, r: innerWidth, b: innerHeight };
    for (const o of [reset, bar]) if (JSON.stringify(both(box(o), screen)) !== JSON.stringify(box(o))) under.push(`${o === bar ? 'the bar' : 'Reset'} off the screen`);
    return { menu: menu.length, under };
  });

for (const [name, frame] of Object.entries(FRAMES))
  test(`${name}: neither Reset nor the bar covers the menu`, async ({ page }) => {
    test.setTimeout(120_000);
    await gotoHub(page, '/home');
    await tryOut(page, frame);
    await page.locator('[data-hub-preview] [data-hub-reset]').waitFor();
    for (const width of WIDTHS) {
      const phone = width < 768;
      await page.setViewportSize({ width, height: phone ? 844 : 900 });
      // The frame of this width, not the one before it, is what is measured.
      await expect(page.locator('[data-hub-tabbar]')).toBeVisible({ visible: phone });
      await expect(page.locator('[data-hub-sidebar]')).toBeVisible({ visible: !phone && name !== 'no menu' });
      await expect.poll(async () => (await covered(page)).under, { message: `${width}` }).toEqual([]);
      const { menu } = await covered(page);
      if (phone || name !== 'no menu') expect(menu, `${width}: the menu is drawn`).toBeGreaterThan(2);
      else expect(menu, `${width}: no menu`).toBe(0);
      if (!phone) continue;
      await page.locator('[data-hub-tabbar] button').last().click();
      await expect(page.locator('[data-hub-overlay] [data-hub-sidebar]')).toBeVisible();
      await expect.poll(async () => (await covered(page)).under, { message: `${width}, More open` }).toEqual([]);
      expect((await covered(page)).menu, 'the drawer is drawn').toBeGreaterThan(menu);
      await page.keyboard.press('Escape');
    }
  });
