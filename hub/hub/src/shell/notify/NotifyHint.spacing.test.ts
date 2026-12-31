// The hint: its buttons keep 6 px to what stands above and below, and no fixed height squeezes them. It has no line or
// ground of its own, so it adds nothing at its two ends: its bell stands on the edge of the words around it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';

const css = postcss.parse(readFileSync(join(import.meta.dirname, 'NotifyHint.module.css'), 'utf8'));
const hint: Record<string, string> = {};
css.walkRules((r) => {
  if (r.selector === '.hint') r.walkDecls((d) => void (hint[d.prop] = d.value));
});

describe('the notify hint spacing', () => {
  it('keeps its buttons clear of the lines above and below, and stands on the edges of its place', () => {
    expect(hint['padding-block']).toBe('calc(var(--sp-1) + var(--sp-half))');
    expect(Object.keys(hint).filter((p) => /^padding(-inline.*|-left|-right)?$/.test(p))).toEqual([]);
    expect(Object.keys(hint).filter((p) => /^(border|background|box-shadow)/.test(p))).toEqual([]);
    expect(hint['align-items']).toBe('center');
  });

  it('takes its height from its content and padding', () => {
    expect(Object.keys(hint).filter((p) => /^(min-|max-)?(height|block-size)$/.test(p))).toEqual([]);
  });
});
