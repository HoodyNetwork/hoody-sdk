// Vitest: every focus ring Layouts.module.css draws as a box-shadow (the kit focus ring) has a system-colour outline under
// forced colours, which drop box-shadow: a keyboard user in Windows high contrast still sees which control has focus
// (the step strip's done-step buttons included).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, 'Layouts.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The bodies of every `@media (forced-colors: active)` block, braces balanced. */
function forcedBlocks(): string[] {
  const out: string[] = [];
  for (const m of css.matchAll(/@media \(forced-colors: active\)\s*\{/g)) {
    const open = m.index + m[0].length;
    let depth = 1;
    let i = open;
    for (; i < css.length && depth > 0; i += 1) depth += css[i] === '{' ? 1 : css[i] === '}' ? -1 : 0;
    out.push(css.slice(open, i - 1));
  }
  return out;
}

const rules = (text: string) => [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sels: m[1]!.split(',').map((x) => x.trim().replace(/\s+/g, ' ')), body: m[2]! }));

describe('Layouts focus rings under forced colours', () => {
  it('each focus-visible selector ringed by a shadow has a Highlight outline there', () => {
    const forced = forcedBlocks();
    const outer = forced.reduce((text, block) => text.replace(block, ''), css);
    const ringed = rules(outer)
      .filter((r) => /box-shadow:\s*var\(--focus-ring(-inset)?\)/.test(r.body) && /outline:\s*none/.test(r.body))
      .flatMap((r) => r.sels)
      .filter((sel) => /focus-visible/.test(sel));
    expect(ringed).toContain('button.stripBtn:focus-visible');
    const outlined = rules(forced.join('\n'))
      .filter((r) => /outline:[^;]*solid Highlight/.test(r.body))
      .flatMap((r) => r.sels);
    for (const sel of ringed) expect(outlined, sel).toContain(sel);
  });

  it('a ring that lies inside its control (it reaches the card\'s edge, which clips) has its outline inside too', () => {
    const forced = forcedBlocks();
    const inset = rules(forced.reduce((text, block) => text.replace(block, ''), css))
      .filter((r) => /box-shadow:\s*var\(--focus-ring-inset\)/.test(r.body))
      .flatMap((r) => r.sels);
    expect(inset).toContain('.headBands .settingsFold[data-focus-visible]');
    const inside = rules(forced.join('\n'))
      .filter((r) => /outline-offset:\s*calc\(var\(--bw-2\) \* -1\)/.test(r.body))
      .flatMap((r) => r.sels);
    for (const sel of inset) expect(inside, sel).toContain(sel);
  });
});
