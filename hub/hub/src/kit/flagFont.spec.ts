// Playwright: a country flag (countryFlag, a pair of regional indicators) is drawn by the Hub's own flag face on every
// surface that shows one, so it draws as a flag where the system has no flag glyphs (Windows shows two letters). The
// browser says which font drew each text run (CSS.getPlatformFontsForNode, Chromium): every flag is ONE glyph of the
// flag face (the pair joined into a flag, not two letters), and the words beside it keep their own face.
// Each test reads one surface (a root), so a surface that loses its flags fails on its own, whatever else the page
// shows. A flag counts when it is on screen: one a screen reader skips (aria-hidden, beside its name) still counts,
// one that is not shown (display none, a closed section) does not.
// The face itself, its range and its file: kit/flagFont.test.ts.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';

const FLAG_FAMILY = 'Twemoji Country Flags';
/** The name the flag file carries inside (its name table): the browser reports a drawn run by that name. */
const FLAG_FONT_NAME = 'Twemoji Mozilla';
const PROBE = 'data-flag-probe';

/** Marks each shown element under `root` (every element it matches, the root itself included) whose own text holds a
 *  flag, and returns how many flags each holds, in mark order. */
const markFlags = (root: Locator): Promise<number[]> =>
  root.evaluateAll((roots, attr) => {
    for (const old of document.querySelectorAll(`[${attr}]`)) old.removeAttribute(attr);
    const counts: number[] = [];
    const seen = new Set<Element>();
    for (const r of roots) {
      const walker = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement;
        if (!el || seen.has(el)) continue;
        seen.add(el);
        const own = [...el.childNodes].filter((c) => c.nodeType === Node.TEXT_NODE).map((c) => c.textContent ?? '').join('');
        const flags = own.match(/[\u{1F1E6}-\u{1F1FF}]{2}/gu)?.length ?? 0;
        // Not shown: no box, display none or a hidden ancestor, a closed (content-visibility) section. aria-hidden is shown.
        if (!flags || !el.getClientRects().length || !el.checkVisibility({ visibilityProperty: true })) continue;
        el.setAttribute(attr, String(counts.length));
        counts.push(flags);
      }
    }
    return counts;
  }, PROBE);

interface Drawn { family: string; custom: boolean; glyphs: number }

/** The fonts that drew each marked element's text, as the browser reports them. */
async function fontsOf(page: Page, n: number): Promise<Drawn[][]> {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
    const out: Drawn[][] = [];
    for (let i = 0; i < n; i++) {
      const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: `[${PROBE}="${i}"]` });
      const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
      out.push(fonts.map((f) => ({ family: f.familyName, custom: f.isCustomFont, glyphs: f.glyphCount })));
    }
    return out;
  } finally {
    await cdp.detach();
  }
}

/** Every flag shown under `root` is drawn by the flag face, one glyph per flag. Returns the flags per element. */
async function drawnFlags(page: Page, where: string, root: Locator): Promise<number[]> {
  await expect(root, `${where}: on screen`).not.toHaveCount(0);
  // The face loads when a flag is first laid out (unicode-range), then swaps in: wait for it before reading.
  await expect
    .poll(() => page.evaluate((fam) => [...document.fonts].filter((f) => f.family.replace(/["']/g, '') === fam).map((f) => f.status).join(','), FLAG_FAMILY), {
      message: `${where}: the flag face loaded`,
    })
    .toBe('loaded');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const counts = await markFlags(root);
  const drawn = await fontsOf(page, counts.length);
  drawn.forEach((fonts, i) => {
    const flag = fonts.find((f) => f.family === FLAG_FONT_NAME);
    expect(flag, `${where} #${i}: drawn by ${fonts.map((f) => f.family).join(', ')}`).toBeTruthy();
    expect(flag!.custom, `${where} #${i}: the Hub's own face`).toBe(true);
    expect(flag!.glyphs, `${where} #${i}: one glyph per flag (the pair joined)`).toBe(counts[i]);
    for (const f of fonts) if (f !== flag) expect(f.family, `${where} #${i}: the words keep a Hub face`).toMatch(/^(Geist|Geist Mono|Oxanium)$/);
  });
  return counts;
}

const ones = (n: number) => Array.from({ length: n }, () => 1);

test.describe('country flags draw with the Hub flag face', () => {
  test('bare metal: the Location column, the open server and the Country filter', async ({ page }) => {
    await gotoHub(page, '/billing?view=servers&sel=l01');
    const table = page.getByRole('table', { name: 'Listings' });
    await expect(table.getByText('Tokyo')).not.toHaveCount(0);
    // One flag in each row's Location cell.
    const rows = await table.locator('tbody tr').count();
    expect(rows).toBeGreaterThan(3);
    expect(await drawnFlags(page, 'bare metal: the list', table)).toEqual(ones(rows));
    const panel = page.getByRole('region', { name: 'Details' });
    await expect(panel.getByText('Falkenstein, Saxony, Germany', { exact: false })).toBeVisible();
    expect(await drawnFlags(page, 'bare metal: the open server', panel)).toEqual([1]);
    // The filter, from the list with no server open.
    await gotoHub(page, '/billing?view=servers');
    await page.locator('#hub-main').getByRole('button', { name: 'Country', exact: true }).click();
    const menu = page.getByRole('menu', { name: 'Country' });
    await expect(menu.getByText('Japan', { exact: false })).toBeVisible();
    // Any, then one flagged row per country in the list (DE, JP, SG, US).
    expect(await drawnFlags(page, 'bare metal: the Country filter', menu)).toEqual(ones(4));
  });

  test('plans: the region tags of every card', async ({ page }) => {
    await gotoHub(page, '/billing?plan=fam-pro');
    // Free, Small, Medium, Large: Free has no choice of location, each paid card lists the three locations.
    const regions = page.locator('#hub-main [data-plan-part="regions"]');
    await expect(regions).toHaveCount(4);
    // The tag's flag is aria-hidden (its name follows it), and drawn: one per tag.
    const tags = await regions.locator('li').count();
    expect(tags).toBe(9);
    expect(await drawnFlags(page, 'plans: the region tags', regions)).toEqual(ones(tags));
  });

  test('plans: the Locations row of Compare plans', async ({ page }) => {
    await gotoHub(page, '/billing?plan=fam-pro');
    const row = page.getByRole('table', { name: 'Compare plans' }).locator('tr[data-row-id="regions"]');
    await expect(row.getByText('Helsinki, Finland', { exact: false })).not.toHaveCount(0);
    // The three locations, a line each, said once for the plans that share them.
    expect(await drawnFlags(page, 'plans: compare', row)).toEqual(ones(3));
  });

  test('checkout: the location picker', async ({ page }) => {
    await gotoHub(page, '/billing?checkout=buy&plan=fam-plus');
    const picker = page.getByRole('dialog').getByRole('radiogroup');
    await expect(picker.getByText('Helsinki, Finland')).toBeVisible();
    // The four fixture locations, the full one (New York) included.
    expect(await drawnFlags(page, 'checkout', picker)).toEqual(ones(4));
  });

  test('computers: the servers list', async ({ page }) => {
    await gotoHub(page, '/computers/servers');
    const table = page.getByRole('table', { name: 'Servers' });
    // The server rows (the group heads between them have no row id and no country).
    const servers = table.locator('tbody tr[data-row-id]');
    await expect(servers).not.toHaveCount(0);
    const rows = await servers.count();
    expect(await drawnFlags(page, 'servers', table)).toEqual(ones(rows));
  });

  test('account: this browser (IpInfo)', async ({ page }) => {
    await gotoHub(page, '/account');
    expect(await drawnFlags(page, 'account: this browser', page.getByRole('img', { name: 'Portugal', exact: true }))).toEqual([1]);
  });

  test('account: the where cells of Sign-in sessions and Security history', async ({ page }) => {
    await gotoHub(page, '/account');
    for (const name of ['Sign-in sessions', 'Security history']) {
      const table = page.getByRole('table', { name });
      await expect(table.locator('tbody tr')).not.toHaveCount(0);
      const rows = await table.locator('tbody tr').count();
      const counts = await drawnFlags(page, `account: ${name}`, table);
      // Every row of these fixtures has a country: its where cell shows the flag.
      expect(counts, name).toEqual(ones(rows));
    }
  });

  test('home: the computer line of the page head, and the computer switcher', async ({ page }) => {
    await gotoHub(page, '/');
    const head = page.locator('#hub-main header');
    await expect(head.getByText('n12', { exact: true })).not.toHaveCount(0);
    expect(await drawnFlags(page, 'home: the page head', head)).toEqual([1]);
    // The switcher's flag is aria-hidden (the button's name says the place) and drawn: the flag and its name text.
    expect(await drawnFlags(page, 'the computer switcher', page.locator('[data-hub-switch="computer"]'))).toEqual([1, 1]);
  });
});

test.describe('country flags draw with the Hub flag face, wide', () => {
  // The Guide's side rail shows from this width.
  test.use({ viewport: { width: 1920, height: 1000 } });
  test('guide: the server in On this computer', async ({ page }) => {
    await gotoHub(page, '/guide');
    const rail = page.getByRole('complementary', { name: 'On this computer' });
    await expect(rail.getByRole('link', { name: '🇸🇬 n12 Singapore' })).toBeVisible();
    expect(await drawnFlags(page, 'guide: the rail', rail)).toEqual([1]);
  });
});
