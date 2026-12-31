// The card edge follows the look's corner: the cut (--card-cut, --table-cut) and the radius the shared rule rounds the
// border box by (var(--r-card), the look's --r-0 unless it rounds its panels apart). The default look rounds nothing, so its line stays the square one, byte for byte; a look
// that rounds its cards gets arcs where its corners are round and no diagonal it does not cut.
import { act, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardEdge, cutRingPath } from './CardEdge';
import { cutFramePath } from './CutFrame';

const SRC = join(import.meta.dirname, '..', '..');
const read = (p: string) => readFileSync(join(SRC, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/** A token's value in the first `:root {` block of tokens.css (the default look). */
const rootToken = (name: string) => {
  const root = /(?:^|})\s*:root\s*\{([^}]*)\}/.exec(read('kit/tokens.css'))?.[1] ?? '';
  return new RegExp(`(?:^|;|\\s)${name}\\s*:\\s*([^;]+);`).exec(root)?.[1]?.trim();
};

let fire: Array<() => void> = [];
function sized(w: number, h: number) {
  fire = [];
  vi.stubGlobal('ResizeObserver', class {
    private cb: (e: unknown[]) => void;
    constructor(cb: (e: unknown[]) => void) {
      this.cb = cb;
    }
    observe() {
      fire.push(() => this.cb([]));
    }
    disconnect() {}
  });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => w);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => h);
}

/** A card drawn with the corner a look gives it: its radius and its cut token, as the page's style would resolve them. */
function card(style: Record<string, string>, row = false) {
  const { container } = render(
    row ? (
      <table>
        <tbody>
          <tr data-testid="card" style={style}>
            <td>
              <CardEdge row />
            </td>
          </tr>
        </tbody>
      </table>
    ) : (
      <div data-testid="card" style={style}>
        <CardEdge />
      </div>
    ),
  );
  const paths = () => [...container.querySelectorAll('svg path')].map((p) => p.getAttribute('d'));
  return { container, paths };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute('data-hx-look');
});

describe('the default look keeps its square line, byte for byte', () => {
  it('the default look rounds no card and cuts 16 and 18 px (tokens.css :root)', () => {
    expect(rootToken('--r-0')).toBe('0');
    expect(rootToken('--r-card')).toBe('var(--r-0)');
    expect(rootToken('--card-cut')).toBe('16px');
    expect(rootToken('--table-cut')).toBe('18px');
    // The shared rule rounds a cut card and a cut table frame by --r-card and nothing else; forced colours round a
    // table frame by --r-0 only (a look's own corner, never the card radius Fresh sets apart from it).
    const css = read('kit/layouts/CardEdge.module.css');
    expect(css.match(/border-radius\s*:\s*([^;]+);/g)).toEqual(['border-radius: var(--r-card);', 'border-radius: var(--r-card);', 'border-radius: var(--r-0);']);
    const forced = /@media \(forced-colors: active\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    expect(forced).toMatch(/\[data-table-cut\]\[data-table-cut\]\) \{\s*border-color: canvastext;\s*border-radius: var\(--r-0\);\s*clip-path: none;/);
  });
  it('a square card or table frame clips nothing; every look that rounds them clips inside the border', () => {
    expect(rootToken('--card-clip')).toBe('visible');
    for (const look of ['fresh', 'studio', 'aurora', 'paper']) {
      expect(read(`kit/themes/${look}.css`), look).toMatch(/--card-clip:\s*clip;/);
      // No clip margin anywhere: a clip moved onto the border lets an opaque child paint over the border's curve.
      expect(read(`kit/themes/${look}.css`), look).not.toMatch(/clip-margin/);
    }
    expect(read('kit/tokens.css')).not.toMatch(/clip-margin/);
    // A table frame with no cut draws its own CSS border and clips inside it: an opaque head row (a nested table with
    // no toolbar), a group row, the refresh bar or a card row never paints over the border's round corner.
    const dt = read('kit/data/DataTable.module.css');
    // (the rule holds the overflow alone: no clip margin in it)
    expect(dt).toMatch(/\.framed:where\(:not\(\[data-table-cut\]\)\) \{\s*overflow: var\(--card-clip\);\s*\}/);
    expect(dt).not.toMatch(/var\(--card-clip-margin\)/);
    // A card draws a real CSS border: it clips inside it (no clip margin), so a head band, a table or a row fill never
    // paints over the border's curve.
    const lay = read('kit/layouts/Layouts.module.css');
    expect(lay).toMatch(/\.wizardSummary:not\(\[data-card-cut\]\)\s*\{\s*overflow: var\(--card-clip\);\s*\}/);
    expect(lay).not.toMatch(/overflow-clip-margin/);
    for (const [file, css] of [['kit/layouts/Layouts.module.css', lay], ['kit/data/DataTable.module.css', dt]]) {
      // In every browser: no rule waits for the clip margin (a browser without it would lose the clip, keeping the
      // radius, and paint a square row or head past the round corner).
      expect(css, file).not.toMatch(/@supports[^{]*overflow-clip-margin/);
    }
    // A cut card without a table already clips at its border in every look (CardEdge.module.css): the token rule
    // leaves it to that one, or the square looks would lose its clip.
    expect(read('kit/layouts/CardEdge.module.css')).toMatch(/:where\(\[data-card-cut\]:not\(:has\(table, \[data-table-frame\]\)\)\)\)\s*\{\s*overflow: clip;\s*overflow-clip-margin: var\(--bw\);/);
    const layouts = read('kit/layouts/Layouts.module.css');
    const rule = layouts.slice(layouts.indexOf('.panel:has(table, [data-table-frame]),'));
    const selectors = rule.slice(0, rule.indexOf('{')).split(/,\s*\n/).map((s) => s.trim());
    expect(selectors).toEqual(
      ['panel', 'settingsSection', 'settingsSummaryCard', 'wizardSummary'].flatMap((c) => [`.${c}:has(table, [data-table-frame])`, `.${c}:not([data-card-cut])`]),
    );
    // A cut table frame keeps its overflow (its edge line lies on its border): only a frame with no cut clips by
    // overflow, at the weight of .framed alone.
    expect(read('kit/data/DataTable.module.css')).toMatch(/\.framed:where\(:not\(\[data-table-cut\]\)\)\s*\{\s*overflow: var\(--card-clip\);/);
  });
  it('a cut table frame clips to the look shape, a clip-path: the slanted outline by default, the round one in a look that rounds', () => {
    // The default shapes are the slanted outlines the rule always drew, so a square look clips exactly as before.
    expect(rootToken('--table-cut-shape')).toBe('polygon(0 0, 100% 0, 100% calc(100% - var(--table-cut)), calc(100% - var(--table-cut)) 100%, 0 100%)');
    expect(rootToken('--table-cut-shape-rtl')).toBe('polygon(0 0, 100% 0, 100% 100%, var(--table-cut) 100%, 0 calc(100% - var(--table-cut)))');
    const css = read('kit/layouts/CardEdge.module.css');
    expect(css).toMatch(/\[data-table-cut\]\[data-table-cut\]\)\s*\{[^}]*clip-path: var\(--table-cut-shape\);/);
    expect(css).toMatch(/\[data-table-cut\]\[data-table-cut\]:where\(:dir\(rtl\)\)\)\s*\{\s*clip-path: var\(--table-cut-shape-rtl\);/);
    // Fresh and Studio cut nothing: the round border box. Paper and Aurora keep their cut: the round-cut shapes.
    for (const look of ['fresh', 'studio']) {
      const sheet = read(`kit/themes/${look}.css`);
      expect(sheet, look).toMatch(/--table-cut-shape:\s*inset\(0 round var\(--r-card\)\);/);
      expect(sheet, look).toMatch(/--table-cut-shape-rtl:\s*inset\(0 round var\(--r-card\)\);/);
    }
    for (const look of ['paper', 'aurora']) {
      const sheet = read(`kit/themes/${look}.css`);
      expect(sheet, look).toMatch(/--table-cut-shape:\s*var\(--table-cut-shape-round-cut\);/);
      expect(sheet, look).toMatch(/--table-cut-shape-rtl:\s*var\(--table-cut-shape-round-cut-rtl\);/);
    }
    // The round-cut shapes: the slant at the look's table cut, at the bottom right (or left, right to left), and arcs
    // of the look's radius, never more than half a side.
    const roundCut = rootToken('--table-cut-shape-round-cut')!;
    expect(roundCut).toContain('100% calc(100% - var(--table-cut)),');
    expect(roundCut).toContain('calc(100% - var(--table-cut)) 100%,');
    expect(rootToken('--table-cut-shape-round-cut-rtl')).toMatch(/var\(--table-cut\) 100%,\s*0 calc\(100% - var\(--table-cut\)\)\s*\)$/);
    expect(roundCut.replace(/min\(var\(--r-card\), 50%\)/g, '')).not.toMatch(/--r-card/);
  });
  it('the last row of a rounded frame rounds its end cells inside the border, so its focus ring follows the corner', () => {
    const css = read('kit/data/DataTable.module.css');
    const last = '.framed:not(:global([data-flush] *), .withFooter) .table:not(.cards, .icons) .tr:last-child > td';
    expect(css).toContain(`${last}:first-child {\n  border-end-start-radius: max(0px, var(--table-end-radius, var(--r-card)) - var(--bw));`);
    expect(css).toContain(`${last}:last-child {\n  border-end-end-radius: max(0px, var(--table-end-radius, var(--r-card)) - var(--bw));`);
    // A cut corner keeps its slant: no radius beside a table cut.
    expect(css).toContain('.framed[data-table-cut]:not(:global([data-flush] *), .withFooter) .table:not(.cards, .icons) .tr:last-child > td:last-child {\n  border-end-end-radius: max(0px, var(--table-end-radius, var(--r-card)) - var(--bw) - var(--table-cut) * 1000);');
  });
  it("a table that ends a card's flush body, framed or bare, rounds its last row with the card's corner; one with more under it does not", () => {
    const css = read('kit/data/DataTable.module.css');
    for (const [cell, side] of [['first', 'start'], ['last', 'end']]) {
      const sel = (lead: string) => `:global([data-flush]) > ${lead}.wrap:last-child:not(.withFooter) .table:not(.cards, .icons) .tr:last-child > td:${cell}-child`;
      expect(css).toContain(`${sel('')},\n${sel(':last-child > ')} {\n  border-end-${side}-radius: var(--flush-end-r, 0);`);
    }
    // Only a flush body that ends a card carries the card's inner corner (0 in a square look); every other flush body
    // sets 0, so a card nested in one does not inherit the outer corner.
    const lay = read('kit/layouts/Layouts.module.css');
    expect(lay).toMatch(/\n\.flush \{[^}]*\n {2}--flush-end-r: 0px;\n[^}]*\}/);
    expect(lay).toMatch(/\.panel > \.flush:last-child\s*\{\s*--flush-end-r: max\(0px, var\(--r-card\) - var\(--bw\)\);\s*\}/);
    // The third place sets 0 again: a wizard step's card with the footer going on under it (wizard.flow.footpad.test.ts).
    expect(lay.match(/--flush-end-r/g)).toHaveLength(3);
  });
  it('the funds sheet and a receipt clip at their own frame cut, the one their line is drawn with', () => {
    const funds = read('pages/billing/parts/Funds.module.css');
    expect(funds).not.toMatch(/--card-cut/);
    expect(funds).toContain('clip-path: polygon(0 0, 100% 0, 100% calc(100% - var(--cut)), calc(100% - var(--cut)) 100%, 0 100%);');
    expect(funds).toContain('clip-path: polygon(0 0, 100% 0, 100% 100%, var(--cut) 100%, 0 calc(100% - var(--cut)));');
  });
  it('keeps: with no radius the outline and the ring are the square ones', () => {
    expect(cutFramePath(420, 300, 16)).toBe('M0.5 0.5H419.5V283.5L403.5 299.5H0.5Z');
    expect(cutFramePath(420, 300, 16, 0)).toBe('M0.5 0.5H419.5V283.5L403.5 299.5H0.5Z');
    expect(cutFramePath(420, 300, 18, 0)).toBe('M0.5 0.5H419.5V281.5L401.5 299.5H0.5Z');
    expect(cutRingPath(300, 120, 16, 2, 0)).toBe(cutRingPath(300, 120, 16));
  });
  it('keeps: a card in the default look draws the square line, with no arc', () => {
    sized(420, 300);
    const { paths } = card({ '--card-cut': '16px', borderRadius: '0' });
    expect(paths()).toEqual(['M0.5 0.5H419.5V283.5L403.5 299.5H0.5Z']);
    expect(paths().join('')).not.toMatch(/A/);
  });
  it('keeps: a card with no corner in its style (no stylesheet) keeps the kit cut and a square corner', () => {
    sized(420, 300);
    expect(card({}).paths()).toEqual(['M0.5 0.5H419.5V283.5L403.5 299.5H0.5Z']);
  });
});

describe('a look that rounds its cards', () => {
  it('rounded and not cut (Studio, Fresh): four arcs on the rounded border box, no diagonal', () => {
    sized(420, 300);
    const [d] = card({ '--card-cut': '0px', borderRadius: '24px' }).paths();
    expect(d).toBe('M0.5 24A23.5 23.5 0 0 1 24 0.5H396A23.5 23.5 0 0 1 419.5 24V276A23.5 23.5 0 0 1 396 299.5H24A23.5 23.5 0 0 1 0.5 276Z');
    expect(d).not.toMatch(/L/);
  });
  it('rounded and cut (Aurora, Paper), as intended: each look keeps its own cut, so three arcs and the slant at the look cut', () => {
    sized(420, 300);
    const [d] = card({ '--card-cut': '16px', borderRadius: '12px' }).paths();
    expect(d).toBe('M0.5 12A11.5 11.5 0 0 1 12 0.5H408A11.5 11.5 0 0 1 419.5 12V283.5L403.5 299.5H12A11.5 11.5 0 0 1 0.5 288Z');
    expect(d!.match(/A/g)).toHaveLength(3);
  });
  it('a table frame reads the table cut', () => {
    sized(420, 300);
    const { container } = render(
      <div style={{ '--table-cut': '0px', borderRadius: '20px' } as Record<string, string>}>
        <CardEdge cut={18} mark="table" />
      </div>,
    );
    expect(container.querySelector('svg[data-table-edge] path')!.getAttribute('d')).toBe(cutFramePath(420, 300, 0, 20));
  });
  it('a card row rounds its focus ring with its line', () => {
    sized(300, 120);
    const [line, ring] = card({ '--card-cut': '0px', borderRadius: '20px' }, true).paths();
    expect(line).toBe(cutFramePath(300, 120, 0, 20));
    expect(ring).toBe('M2 20A18 18 0 0 1 20 2H280A18 18 0 0 1 298 20V100A18 18 0 0 1 280 118H20A18 18 0 0 1 2 100Z');
  });
  it('a radius larger than the card stops at half its side', () => {
    expect(cutFramePath(40, 30, 0, 24)).toBe('M0.5 15A14.5 14.5 0 0 1 15 0.5H25A14.5 14.5 0 0 1 39.5 15V15A14.5 14.5 0 0 1 25 29.5H15A14.5 14.5 0 0 1 0.5 15Z');
  });
  it('beside a cut the radius stops at the straight run the cut leaves, so a short frame never loops back', () => {
    const d = cutFramePath(100, 30, 16, 18);
    expect(d).toBe('M0.5 13.5A13 13 0 0 1 13.5 0.5H86.5A13 13 0 0 1 99.5 13.5V13.5L83.5 29.5H13.5A13 13 0 0 1 0.5 16.5Z');
    // Down the end side, then back along the bottom: each run goes one way only.
    const m = /99\.5 ([\d.]+)V([\d.]+)L([\d.]+) 29\.5H([\d.]+)A/.exec(d)!;
    expect(Number(m[2])).toBeGreaterThanOrEqual(Number(m[1]));
    expect(Number(m[3])).toBeGreaterThanOrEqual(Number(m[4]));
  });
  // A guard, green on live too (live never rounds): the radius is clamped before the check, so a 1 px frame (q 0.5)
  // takes the square path and never draws `A0 0` (frozen3a checked the radius before clamping it).
  it('keeps: a frame too small to round draws the square outline, never an arc of no size', () => {
    expect(cutFramePath(1, 1, 0, 20)).not.toMatch(/A/);
    expect(cutFramePath(1, 1, 0, 20)).toBe(cutFramePath(1, 1, 0));
  });
  it('an uncut ring is a plain rectangle: no slant that would spike into the border', () => {
    expect(cutRingPath(300, 120, 0)).toBe('M2 2H298V118H2Z');
    expect(cutRingPath(300, 120, 0, 2, 1)).toBe('M2 2H298V118H2Z');
    expect(cutRingPath(300, 120, 1)).toBe('M2 2H298V118H2Z');
    // A real cut keeps its slant, as it always did.
    expect(cutRingPath(300, 120, 16)).toBe('M2 2H298V103.172L283.172 118H2Z');
  });
  it('the Fresh look rounds a card through its own stylesheet (data-hx-look, no inline style)', () => {
    // The page's cascade as a browser builds it: tokens.css, then fresh.css, then the shared corner rule.
    const corner = /border-radius\s*:\s*var\(--r-card\)/.test(read('kit/layouts/CardEdge.module.css'));
    expect(corner).toBe(true);
    const sheet = document.createElement('style');
    sheet.textContent = `${read('kit/tokens.css')}\n${read('kit/themes/fresh.css')}\n[data-card-cut] { border-radius: var(--r-card); }`;
    document.head.append(sheet);
    try {
      sized(420, 300);
      const plain = card({}).paths();
      expect(plain.join('')).not.toMatch(/A/);
      document.documentElement.setAttribute('data-hx-look', 'fresh');
      const { container } = render(
        <div data-card-cut="">
          <CardEdge />
        </div>,
      );
      expect(getComputedStyle(container.firstElementChild!).borderTopLeftRadius).toBe('20px');
      expect(container.querySelector('svg path')!.getAttribute('d')).toMatch(/^M0\.5 20A19\.5 19\.5 0 0 1 20 0\.5H400A19\.5 19\.5 0 0 1 419\.5 20/);
      // Fresh cuts neither cards nor table frames (fresh.css; the cut is read from the computed style in a browser).
      const fresh = read('kit/themes/fresh.css');
      expect(fresh).toMatch(/--card-cut:\s*0px;/);
      expect(fresh).toMatch(/--table-cut:\s*0px;/);
    } finally {
      sheet.remove();
    }
  });
  it('the line follows a look switch, with no resize', async () => {
    sized(420, 300);
    const { container, paths } = card({ '--card-cut': '16px', borderRadius: '0' });
    expect(paths()).toEqual([cutFramePath(420, 300, 16)]);
    const el = container.querySelector<HTMLElement>('[data-testid="card"]')!;
    el.style.setProperty('--card-cut', '0px');
    el.style.borderRadius = '24px';
    await act(async () => {
      document.documentElement.setAttribute('data-hx-look', 'studio');
      await Promise.resolve();
    });
    expect(paths()).toEqual([cutFramePath(420, 300, 0, 24)]);
  });
  it('a change of the root style alone redraws no edge unless it moves a corner token', async () => {
    sized(420, 300);
    const { container } = card({ '--card-cut': '16px', borderRadius: '0' });
    const frame = container.querySelector('[data-testid="card"]')!;
    const reads = vi.spyOn(window, 'getComputedStyle');
    const frameReads = () => reads.mock.calls.filter(([el]) => el === frame).length;
    const root = document.documentElement;
    try {
      await act(async () => {
        root.style.setProperty('--toast-stack-h', '40px');
        await Promise.resolve();
      });
      expect(frameReads()).toBe(0);
      await act(async () => {
        root.style.setProperty('--card-cut', '0px');
        await Promise.resolve();
      });
      expect(frameReads()).toBe(1);
    } finally {
      root.style.removeProperty('--toast-stack-h');
      root.style.removeProperty('--card-cut');
    }
  });
});
