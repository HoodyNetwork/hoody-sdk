// Playwright: the realm and the server on a computer's card. Each takes what it needs in one line, the server at the line's
// end. The realm's name gives way first (one line, shortened, whole in its tooltip). The server goes to a line of its own
// only when both do not fit, and then breaks between its facts, never inside one ("6 GB").
import { expect, test, type Page } from '@playwright/test';
import { crampedTexts, gotoHub, hubUrl, partedUnits } from '@app/e2e';

/** One made-up computer: its realms, and the server's facts, or the name saved for the server. */
interface Made { realms: string[]; city: string; plan?: string; cpu: number; ram: number; metal?: boolean; saved?: string }

const LONG_REALM = 'Acme client work of the north region team';
const MADE: Readonly<Record<string, Made>> = {
  plain: { realms: ['Personal'], city: 'Detroit', plan: 'Plus', cpu: 3, ram: 6 },
  longRealm: { realms: [LONG_REALM], city: 'Detroit', plan: 'Plus', cpu: 3, ram: 6 },
  longServer: { realms: ['Lab', 'Home'], city: 'San Francisco Bay', plan: 'Standard Plus', cpu: 16, ram: 128 },
  bothLong: { realms: [LONG_REALM, 'Home'], city: 'San Francisco Bay', cpu: 16, ram: 128, metal: true },
  saved: { realms: ['Lab'], city: 'Singapore', cpu: 16, ram: 128, metal: true, saved: 'Swift Otter' },
  longSaved: { realms: ['Personal'], city: 'Singapore', cpu: 4, ram: 1536, saved: 'The long saved name of the build and test server' },
};
/** The card's own widths in the page at 390, 1024, 1800 and 1440 px, and one narrower. */
const CARD_WIDTHS = [300, 334, 438, 483, 550] as const;

/** One card's line, in CSS pixels. `least`: what the realm keeps at least; `server`: the server's words on one line. */
interface Line { id: string; width: number; realm: number; least: number; cut: boolean; whole: string | null; server: number; lines: number; beside: boolean; toEnd: number; broken: string[]; specsOver: number }

/** Draws the real card with each made-up computer in each width, inside the open page, and reads the lines. */
async function readLines(page: Page): Promise<Line[]> {
  return page.evaluate(async ({ made, widths }) => {
    // The app's own React (the dev server's pre-bundled deps, already loaded by the page).
    const loaded = performance.getEntriesByType('resource').map((e) => e.name);
    const dep = (name: string): string => {
      const u = loaded.find((n) => new RegExp(`/deps/${name}\\.js(\\?|$)`).test(n));
      if (!u) throw new Error(`no ${name} among the loaded modules`);
      return u;
    };
    const cjs = <T,>(m: { default?: T } & T): T => m.default ?? m;
    // These are vite URLs, resolved in the browser.
    const R = cjs(await import(dep('react')));
    const { createRoot } = cjs(await import(dep('react-dom_client')));
    const { ComputerCard } = await import('/src/pages/computers/parts/ComputerCard.tsx' as string);
    const host = document.createElement('div');
    host.id = 'card-lines';
    host.style.font = 'var(--t-body)'; // what the card inherits from the table around it
    document.getElementById('hub-main')!.prepend(host);
    const id = 'aaaaaaaaaaaaaaaaaaaaaa01';
    const card = (key: string, width: number, c: Made) => R.createElement('div', { key: `${key}@${width}`, 'data-case': `${key}@${width}`, style: { inlineSize: `${width}px` } }, R.createElement(ComputerCard, {
      computer: {
        id: 'c1', name: 'atlas', status: 'running', project_id: null, server_id: id, realm_ids: c.realms.map((_, i) => `r${i}`), server_display_name: c.saved ?? null,
        server: { id, display_name: c.saved ?? null, city: c.city, country: 'US', is_free: false, paid_subserver: !c.metal, specs: { cpu_cores: c.cpu, ram_gb: c.ram } },
      },
      server: c.plan ? { id, name: 'x', displayName: '', kind: 'subserver', planTitle: c.plan, place: c.city, cpu: c.cpu, ram: c.ram, free: false } : undefined,
      projects: [], realms: c.realms.map((name, i) => ({ id: `r${i}`, name, color: 'teal' })), caps: new Set(), current: false,
      op: undefined, usage: undefined, showUsage: false, onAction: () => undefined, check: null, menu: null,
    }));
    const root = createRoot(host);
    root.render(widths.flatMap((w) => Object.entries(made).map(([key, c]) => card(key, w, c))));
    const count = widths.length * Object.keys(made).length;
    for (let i = 0; i < 100 && host.querySelectorAll('article').length < count; i++) await new Promise((r) => setTimeout(r, 50));
    await document.fonts.ready;
    const part = (box: Element, name: string): HTMLElement | null => box.querySelector<HTMLElement>(`[class*="ComputerCard-module__${name}_"]`);
    const linesOf = (e: Element): number => {
      const range = document.createRange();
      range.selectNodeContents(e);
      const tops: number[] = [];
      for (const r of range.getClientRects()) if (r.width > 1 && !tops.some((t) => Math.abs(t - r.top) < 8)) tops.push(r.top);
      return tops.length;
    };
    const out = [...host.querySelectorAll<HTMLElement>('[data-case]')].map((box) => {
      const line = part(box, 'context')!;
      const realms = part(box, 'realms')!;
      const where = part(box, 'where')!;
      const name = part(box, 'realmName')!;
      const text = name.firstElementChild as HTMLElement;
      const [l, a, b] = [line, realms, where].map((e) => e.getBoundingClientRect()) as [DOMRect, DOMRect, DOMRect];
      const words = where.querySelector('bdi')!;
      const specs = part(box, 'specs');
      const measured = {
        id: box.dataset.case!, width: l.width, realm: a.width, cut: text.scrollWidth > text.clientWidth + 1, whole: name.getAttribute('title'), lines: linesOf(words),
        beside: Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) < 8, toEnd: getComputedStyle(line).direction === 'rtl' ? b.left - l.left : l.right - b.right,
        broken: [...where.querySelectorAll('[class*="ComputerCard-module__fact_"]')].filter((f) => linesOf(f) > 1).map((f) => f.textContent ?? ''),
        specsOver: specs ? specs.scrollWidth - specs.clientWidth : 0,
      };
      // What each side asks for on its own, read last: this changes the line.
      realms.style.flex = 'none';
      realms.style.inlineSize = 'min-content';
      where.style.flex = 'none';
      where.style.inlineSize = 'max-content';
      return { ...measured, least: realms.getBoundingClientRect().width, server: where.getBoundingClientRect().width };
    });
    // Fresh cards take their place, so the room rule below reads them as they are drawn.
    root.render(widths.flatMap((w) => Object.entries(made).map(([key, c]) => card(`${key}-again`, w, c))));
    await new Promise((r) => setTimeout(r, 300));
    return out;
  }, { made: MADE, widths: [...CARD_WIDTHS] });
}

for (const lang of ['en', 'de', 'ar'] as const)
  test(`the realm and the server share the card's line (${lang})`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    if (lang === 'en') await gotoHub(page, '/computers');
    else {
      // A cold server can miss the translation once, so it tries again.
      await page.goto(hubUrl('/computers').replace('/?', `/?lang=${lang}&`));
      for (let load = 0; load < 2 && (await page.evaluate(() => document.documentElement.lang)) !== lang; load++) await page.reload();
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
    }
    await page.locator('#hub-main article').first().waitFor(); // reason: any card proves that the page's own parts are loaded
    const lines = await readLines(page);
    expect(lines).toHaveLength(CARD_WIDTHS.length * Object.keys(MADE).length);
    for (const x of lines) {
      const say = `${x.id}: ${JSON.stringify(x)}`;
      const fits = x.least + 8 + x.server <= x.width + 1;
      expect(x.beside, `both on one line exactly when they fit; ${say}`).toBe(fits);
      if (x.beside) {
        expect(x.lines, `the server is on one line; ${say}`).toBe(1);
        expect(Math.abs(x.toEnd), `the server stands at the line's end; ${say}`).toBeLessThanOrEqual(1);
      }
      if (!x.beside && x.server <= x.width) expect(x.lines, `alone it breaks only when it must; ${say}`).toBe(1);
      if (x.cut) expect(x.whole, `a shortened realm is whole in its tooltip; ${say}`).toBe(LONG_REALM);
      expect(x.broken, `no fact is broken inside; ${say}`).toEqual([]);
      expect(x.specsOver, `the hardware figures stay in the card; ${say}`).toBeLessThanOrEqual(0);
    }
    // Named by itself, in the grid's narrowest card: a short realm and "Plus · Detroit · 3 vCPU · 6 GB" share one line.
    const plain = lines.find((x) => x.id === 'plain@438');
    expect(plain && { beside: plain.beside, lines: plain.lines, cut: plain.cut }).toEqual({ beside: true, lines: 1, cut: false });
    expect(await page.evaluate(crampedTexts, '#card-lines')).toEqual([]);
    expect(await page.evaluate(partedUnits, '#card-lines')).toEqual([]);
  });
