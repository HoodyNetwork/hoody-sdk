// Pause notices use the footer inset and add vertical space around the controls.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';

const css = postcss.parse(readFileSync(join(import.meta.dirname, 'Pause.module.css'), 'utf8'));
const decls = (selector: string): Record<string, string> => {
  const out: Record<string, string> = {};
  css.walkRules((r) => {
    if (r.parent === css && r.selector === selector) r.walkDecls((d) => void (out[d.prop] = d.value));
  });
  return out;
};

describe('the pause notice spacing', () => {
  it('keeps 6 px above and below and 12 px between the words and the button', () => {
    const warn = decls('.warn');
    expect(warn['padding-block']).toBe('calc(var(--sp-1) + var(--sp-half))');
    expect(warn['padding-inline']).toBe('0');
    expect(warn.gap).toBe('var(--sp-1) var(--sp-3)');
  });

  it('uses the full footer width and aligns the rail button to the lead column', () => {
    expect(decls('.warn')['inline-size']).toBe('100%');
    expect(decls('.foot .railPause')).toMatchObject({
      'margin-inline-start': 'calc(var(--rail-pad) * -1)',
      'padding-inline': 'calc(var(--rail-pad) - var(--bw))',
    });
    expect(Object.keys(decls('.warn')).filter((p) => p.startsWith('margin'))).toEqual([]);
    const src = readFileSync(join(import.meta.dirname, 'Pause.tsx'), 'utf8');
    // The four rail notices: may be paused, state unknown, paused, and a refused change in the quiet foot.
    expect(src.match(/\$\{s\.foot\} \$\{s\.warn\}/g)).toHaveLength(4);
  });

  it('centres the words and the button on one line', () => {
    expect(decls('.foot')).toMatchObject({ display: 'inline-flex', 'align-items': 'center' });
  });
});
