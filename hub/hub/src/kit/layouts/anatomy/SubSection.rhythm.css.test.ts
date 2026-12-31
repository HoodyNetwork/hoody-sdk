// SubSection's structure, judged on the real stylesheet: a group's title is a step above a field's label, its
// description sits on the title, and sibling groups are parted by a rule with more room than the fields inside one.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '');
const CSS = strip(readFileSync(join(import.meta.dirname, 'anatomy.module.css'), 'utf8'));
const FIELDS = strip(readFileSync(join(import.meta.dirname, '..', '..', 'forms', 'fields.module.css'), 'utf8'));
const TOKENS = strip(readFileSync(join(import.meta.dirname, '..', '..', 'tokens.css'), 'utf8'));

/** The declarations of the rule whose selector is exactly `selector`. */
function rule(css: string, selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if ((m[1] ?? '').trim().replace(/\s+/g, ' ') !== selector) continue;
    for (const d of (m[2] ?? '').split(';')) {
      const i = d.indexOf(':');
      if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim();
    }
  }
  return out;
}

const px = (name: string): number => {
  const v = new RegExp(`${name}:\\s*([^;]+);`).exec(TOKENS)?.[1]?.trim() ?? '';
  const inner = /^var\((--[a-z0-9-]+)\)$/.exec(v);
  return inner ? px(inner[1]!) : parseFloat(v);
};

describe('SubSection rhythm', () => {
  it('draws the title on the group step, above a field label', () => {
    expect(rule(CSS, '.sub .titleLine > [data-hub-heading]').font).toBe('var(--t-group)');
    const group = /--t-group:\s*(\d+) (\d+)px/.exec(TOKENS);
    expect(group).not.toBeNull();
    const label = rule(FIELDS, '.label');
    expect(label['font-size']).toBe('var(--fs-sm)');
    expect(label['font-weight']).toBe('var(--fw-semibold)');
    expect(Number(group![2])).toBeGreaterThan(px('--fs-sm'));
    expect(Number(group![1])).toBe(px('--fw-semibold'));
  });

  it('keeps the description on the title', () => {
    expect(rule(CSS, '.sub > .subHead + p')['margin-block-start']).toBe('calc(var(--gap-line) - var(--gap-block))');
  });

  it('stands the title of a part on a band as wide as the surface, its words on the text edge', () => {
    // Only on a surface (data-parts): a titled block on the page's ground has no edges for a band to run to.
    const band = rule(CSS, '[data-parts] .partBand::before');
    // A window draws a part's title without its grey (overlays/windowStyle.css); everywhere else the band has it.
    expect(band.background).toBe('var(--part-fill, var(--hx-sec-bg))');
    expect(band['inset-inline']).toBe('calc(-1 * var(--part-out, var(--part-bleed, var(--sp-2))))');
    expect(rule(CSS, '[data-parts] .partBand')['padding-block']).toBe('var(--part-pad, var(--sp-2))');
    expect(rule(CSS, '[data-parts] .partBand')['padding-inline']).toBeUndefined();
    expect(rule(CSS, '.partBand::before')).toEqual({});
  });

  it('draws no band over the part or the form group a surface begins with, and every surface marks its content', () => {
    const FORM = strip(readFileSync(join(import.meta.dirname, '..', '..', 'forms', 'FormSection.module.css'), 'utf8'));
    for (const [css, part, head] of [[CSS, '.part', '.partBand'], [FORM, '.titled', '.head']] as const) {
      // Direct child of the surface (or of an open tab's panel on it), or first in up to four holders that are
      // themselves first: a side panel's own three boxes (DetailPage) and the page's form or stack.
      for (let depth = 0; depth < 5; depth++) {
        const at = css.indexOf(`:is([data-parts]:not([data-flush]), [data-parts] [role=tabpanel]) ${'> :first-child '.repeat(depth)}> ${part}:first-child > ${head}`);
        expect(at, `${part} depth ${depth}`).toBeGreaterThan(-1);
      }
      expect(css).toMatch(/> :first-child > \.\w+:first-child > \.\w+ \{\s*--part-band: none;\s*padding-block: 0;\s*\}/);
      expect(css).toMatch(/::before \{\s*content: '';\s*display: var\(--part-band, block\);/);
    }
    // A title in a line beside a mark and a button (Home's "Get the Hub as an app") is no step between two parts.
    const beside = rule(CSS, '[data-parts] [data-beside] > .part > .partBand');
    expect(beside['--part-band']).toBe('none');
    expect(beside['padding-block']).toBe('0');
    // Two parts that stand beside each other only where there is room: plain there, the band stays below that width.
    expect(CSS).toMatch(/@container content \(width >= 720px\) \{\s*\[data-parts\] \[data-beside=wide\] > \* > \.part > \.partBand \{\s*--part-band: none;\s*padding-block: 0;/);
    const install = readFileSync(join(import.meta.dirname, '..', '..', '..', 'shell', 'install', 'InstallApp.tsx'), 'utf8');
    expect(install).toMatch(/<div className=\{s\.offer\} data-beside=""/);
    // An empty notices box before it is not drawn, so it does not count.
    expect(rule(CSS, '.notices:empty, .keep:empty').display).toBe('none');
    const afterEmpty = '[data-parts]:not([data-flush]) > .notices:empty:first-child + .part';
    expect(rule(CSS, afterEmpty)['margin-block-start']).toBe('0');
    expect(rule(CSS, `${afterEmpty} > .partBand`)['--part-band']).toBe('none');
    const src = (f: string) => readFileSync(join(import.meta.dirname, '..', '..', f), 'utf8');
    for (const [file, n] of [['layouts/Layouts.tsx', 4], ['layouts/anatomy/Section.tsx', 1], ['layouts/ListDetailPage.tsx', 1], ['overlays/Drawer.tsx', 1], ['overlays/Dialog.tsx', 1]] as const)
      expect(src(file).split('data-parts=""').length - 1, file).toBe(n);
    // In a dialog the parts are its fields, never its text; a pane's band ends where the pane's own edges are.
    expect(src('overlays/Dialog.tsx')).toMatch(/<div className=\{s\.extra\} data-dialog-body="" data-parts="">/);
    for (const [file, sel] of [['layouts/Layouts.module.css', '.paneBody'], ['layouts/ListDetailPage.module.css', '.detailBody']] as const)
      expect(rule(strip(src(file)), sel)['--part-bleed'], sel).toMatch(/^var\(--pane-page, /);
  });

  it('keeps parts further apart than a title and its own lines, with the band as the only line', () => {
    const next = rule(CSS, '[data-parts] :not(.sub) + .part, .sub + .part');
    expect(next['margin-block-start']).toBe('max(0px, calc(var(--sp-6) - var(--form-gap, var(--gap-block))))');
    expect(next['border-block-start']).toBe('0');
    expect(px('--sp-6')).toBeGreaterThanOrEqual(2 * px('--gap-block'));
  });

  it('leaves no empty strip between a band and a table that runs to the surface\'s edges', () => {
    const under = rule(CSS, '[data-table-edges] .sub + .part > .partBand + [data-table-frame], [data-flush] .part > .partBand + [data-table-frame]');
    expect(under['margin-block-start']).toBe('calc(-1 * var(--gap-block))');
    expect(under['border-block-start']).toBe('0');
    const next = rule(CSS, ':is([data-table-edges], [data-flush]) .sub:has(> [data-table-frame]:last-child) + .part');
    expect(next['margin-block-start']).toBe('calc(-1 * var(--form-gap, var(--gap-block)))');
    const LAYOUTS = strip(readFileSync(join(import.meta.dirname, '..', 'Layouts.module.css'), 'utf8'));
    const body = rule(LAYOUTS, '.settingsSectionBody');
    expect(body['--form-gap']).toBe(body.gap);
  });

  it('parts groups without a band with a rule and more room than the fields inside one', () => {
    const sib = rule(CSS, '.sub + .sub');
    expect(sib['border-block-start']).toBe('var(--bw) solid var(--pop-sep)');
    expect(sib['padding-block-start']).toBe('var(--sp-5)');
    expect(sib['margin-block-start']).toBe('max(0px, calc(var(--sp-5) - var(--form-gap, var(--gap-block))))');
    expect(rule(CSS, '.sub').gap).toBe('var(--gap-block)');
    expect(px('--sp-5')).toBeGreaterThan(px('--gap-block'));
    // The first group takes no rule: only the sibling rule draws one.
    expect(rule(CSS, '.sub')['border-block-start']).toBeUndefined();
  });
});
