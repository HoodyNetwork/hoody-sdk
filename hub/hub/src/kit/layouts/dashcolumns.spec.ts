// Playwright: DashboardPage `columns` (a theme's) caps the grid's tracks at the widest widths and
// clamps the cards' spans to them, so no span opens an implicit track; where the content width already gives fewer
// tracks, those stay. Measured on Home's grid with the mark set by hand (FULL sets none) and test boxes as cards.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';

/** Marks Home's grid with `columns`, puts in one card per footprint (and one sized `l` the old way) and reports the
 *  drawn track count and each card's column span. Measured in the same task, before the row fill runs. */
async function measure(page: Page, columns: string | null): Promise<{ tracks: number; spans: Record<string, number> }> {
  return page.evaluate((cols) => {
    const grid = document.querySelector<HTMLElement>('[data-flow]');
    if (!grid) throw new Error('no dashboard grid');
    // A Home card (a Widget section, inside Home's display: contents group) as the model: its module classes without
    // its size class. After the first call the model is one of the test boxes, which carry the same classes.
    const model = grid.querySelector<HTMLElement>('section');
    if (!model) throw new Error('no card on Home');
    const sizeClass = /(^|_)w_(s|m|l)(_|$)/;
    const base = model.className.split(' ').filter((c) => c && !sizeClass.test(c));
    // A module class by its local name (`.w_l`, `.cols2` under any module prefix or suffix), found in the rules.
    const all = (rules: CSSRuleList): CSSRule[] => [...rules].flatMap((r) => [r, ...('cssRules' in r ? all((r as CSSGroupingRule).cssRules) : [])]);
    const selectors = [...document.styleSheets].flatMap((s) => { try { return all(s.cssRules); } catch { return []; } }).map((r) => (r as CSSStyleRule).selectorText ?? '');
    // Layouts.module.css's own: a class of the same module as the grid's dashGrid class (other modules have a cols1).
    const dash = [...grid.classList].find((c) => /dashGrid/.test(c));
    if (!dash) throw new Error('no dashGrid class');
    const prefix = dash.slice(0, dash.indexOf('dashGrid'));
    const moduleClass = (local: string): string => {
      const re = new RegExp(`\\.(${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${local}(?:_[\\w-]*)?)(?![\\w-])`);
      for (const t of selectors) { const m = re.exec(t); if (m) return m[1]!; }
      throw new Error(`no .${local} rule`);
    };
    const wl = moduleClass('w_l');
    // The page sets both: the class the CSS reads and the data-columns mark.
    for (const n of ['1', '2', '3']) grid.classList.remove(moduleClass(`cols${n}`));
    if (cols) {
      grid.dataset.columns = cols;
      if (cols !== '4') grid.classList.add(moduleClass(`cols${cols}`));
    } else delete grid.dataset.columns;
    const box = (name: string, fp: string | null, extra?: string) => {
      const el = document.createElement('section');
      el.className = [...base, ...(extra ? [extra] : [])].join(' ');
      el.dataset.name = name;
      if (fp) el.dataset.footprint = fp;
      el.style.minHeight = '40px';
      return el;
    };
    grid.replaceChildren(...['xs', 's', 'm', 'l', 'xl', 'full'].map((f) => box(f, f)), box('size-l', null, wl));
    const tracks = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length;
    const gw = grid.clientWidth;
    const spans: Record<string, number> = {};
    for (const c of grid.children) {
      const el = c as HTMLElement;
      spans[el.dataset.name!] = Math.round((el.offsetWidth / gw) * tracks);
    }
    return { tracks, spans };
  }, columns);
}

// The grid's own tracks at a width depend on the shell around it (sidebar, page padding, Home's centred measure): the
// test reads them, and asks only that the widest width gives 3 or more, so a cap below them is exercised.
for (const [width, least] of [[2560, 3], [1300, 2], [900, 1]] as const) {
  test(`columns at ${width} px: capped at the grid's own tracks, spans clamped, never wider than the grid`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await gotoHub(page, '/home');
    await page.locator('[data-flow] section').first().waitFor();
    const own = await measure(page, null);
    const tier = own.tracks;
    expect(tier).toBeGreaterThanOrEqual(least);
    for (const n of [1, 2, 3, 4]) {
      const m = await measure(page, String(n));
      expect(m.tracks, `columns ${n}`).toBe(Math.min(n, tier));
      for (const [name, span] of Object.entries(m.spans)) expect(span, `columns ${n} ${name}`).toBeLessThanOrEqual(m.tracks);
      // full and the old size l take the whole row; with one track, every card does.
      expect(m.spans.full).toBe(m.tracks);
      expect(m.spans['size-l']).toBe(m.tracks);
      if (m.tracks === 1) expect(Object.values(m.spans).every((s) => s === 1)).toBe(true);
      if (m.tracks >= 2) expect(m.spans.l).toBe(Math.min(3, m.tracks));
    }
  });
}
