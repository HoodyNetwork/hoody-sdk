// @vitest-environment node
// Vitest: RailPane and Faq under forced colours. Forced colours drop background colours and gradient images, so:
// the rail's needs-you mark keeps a system colour (forced-color-adjust off, CanvasText); an open FAQ question is told by its
// turned arrow and the answer under it (neither is a colour), and its lines are borders (they survive); a FAQ question and a Disclosure's trigger keep a focus outline.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (f: string) => readFileSync(join(import.meta.dirname, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const forced = (css: string) => {
  const at = css.indexOf('@media (forced-colors: active)');
  if (at < 0) return '';
  let depth = 0;
  for (let i = css.indexOf('{', at); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(at, i + 1);
  }
  return '';
};
const rule = (src: string, sel: string) => new RegExp(`(?:\\{|\\})\\s*${sel.replace(/[.+:()[\]]/g, (c) => `\\${c}`)}\\s*\\{([^}]*)\\}`).exec(src)?.[1] ?? '';

describe('forced colours: RailPane and Faq', () => {
  it('the needs-you mark stays drawn', () => {
    const m = forced(read('RailPane.module.css'));
    expect(rule(m, '.navMark')).toMatch(/forced-color-adjust:\s*none/);
    expect(rule(m, '.navMark')).toMatch(/background:\s*CanvasText/);
  });

  it('an open FAQ question is told without a colour', () => {
    const css = read('Faq.module.css');
    expect(rule(css, '.item[data-open] .row > svg')).toMatch(/rotate:\s*180deg/);
    for (const [, sel, body] of css.matchAll(/([^{}]*\[data-open\][^{}]*)\{([^{}]*)\}/g)) expect(body, sel).not.toMatch(/background|(^|[\s;])color\s*:/);
    expect(rule(css, '.item')).toMatch(/border-block-start:\s*var\(--bw\) solid/);
  });

  it('a FAQ question and a Disclosure keep a focus outline', () => {
    expect(read('Faq.module.css')).toMatch(/\.row:focus-visible,\s*\.askRow:focus-visible\s*\{[^}]*outline:\s*2px solid/);
    const m = forced(readFileSync(join(import.meta.dirname, '..', 'controls', 'Disclosure.module.css'), 'utf8'));
    expect(rule(m, '.trigger[data-focus-visible]')).toMatch(/outline:\s*var\(--bw-2\) solid Highlight/);
  });
});
