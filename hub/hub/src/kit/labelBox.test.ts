// @vitest-environment node
// Words beside an icon (base.css --label-box, --label-pad): a label trimmed to its capitals gets the trimmed room back as
// padding, so its box keeps its line height. One without the other changes the height of every row the label stands in.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..');
const sheets = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sheets(join(dir, e.name)) : e.name.endsWith('.css') ? [join(dir, e.name)] : []));

/** Rules that take the trim off again, each with its reason. A new one is a decision: what stands there must not be a word alone. */
const UNTRIMMED: Readonly<Record<string, string>> = {
  'kit/look/look.module.css .phoneMain[data-short] :global([data-btn-label])': 'the words have no size here, the short word is drawn in their place',
  'pages/notes/parts/desk.module.css .about > button :has(> .faces)': 'faces, which are taller than a word; the button and the row above it have a fixed height of 32 px, so the padding that stays moves no row',
  'shell/bar/bar.module.css .tool > .bellCount > *': 'a round count, whose line is as tall as the mark',
};

describe('the label trim', () => {
  it('every rule that trims also pads', () => {
    const trims: string[] = [];
    const alone: string[] = [];
    const off: string[] = [];
    for (const file of sheets(SRC))
      postcss.parse(readFileSync(file, 'utf8')).walkDecls('text-box', (d) => {
        const rule = d.parent as postcss.Rule;
        const at = `${relative(SRC, file)} ${rule.selector}`;
        if (d.value === 'normal') { off.push(at); return; }
        trims.push(at);
        let pads = false;
        rule.each((n) => {
          if (n.type === 'decl' && /^padding(-block)?$/.test(n.prop) && n.value.includes('var(--label-pad)')) pads = true;
        });
        if (d.value !== 'var(--label-box)' || !pads) alone.push(at);
      });
    expect(trims.length).toBeGreaterThan(10);
    expect(alone).toEqual([]);
    expect(off.sort()).toEqual(Object.keys(UNTRIMMED).sort());
  });

  it('both are off in tokens.css and set together, only where the browser can trim', () => {
    const tokens = readFileSync(join(SRC, 'kit/tokens.css'), 'utf8');
    expect(tokens).toMatch(/--label-box: normal;\s*--label-pad: 0px;/);
    const set: string[] = [];
    postcss.parse(readFileSync(join(SRC, 'kit/base.css'), 'utf8')).walkDecls(/^--label-/, (d) => {
      const at = d.parent!.parent as postcss.AtRule;
      set.push(`${d.prop} in @${at.name} ${at.params}`);
    });
    // Firefox says it can and leaves a box with `overflow: hidden` untrimmed: padded too, every label would be too tall.
    const where = '@supports (text-box: trim-both cap alphabetic) and (block-size: calc(1lh - 1cap)) and (not (-moz-appearance: none))';
    expect(set).toEqual([`--label-box in ${where}`, `--label-pad in ${where}`]);
  });
});
