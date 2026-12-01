// FormFooter's state slot is drawn only when it says something. Under 440 px (a 480 px drawer, a phone) a filled slot
// takes a row of its own above the buttons; an empty one is not drawn, so no blank row sits above them.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(path.join(import.meta.dirname, 'more.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('FormFooter state slot', () => {
  it('an empty slot is not drawn, unless a send keeps the row it had', () => {
    expect(css).toMatch(/\n\.footerState:empty:not\(\[data-keep\]\)\s*\{[^}]*display:\s*none/);
  });

  it('a filled slot still takes the whole row under 440 px', () => {
    const at = css.indexOf('@container footer (width < 440px)');
    expect(at).toBeGreaterThan(-1);
    expect(css.slice(at, css.indexOf('\n}\n', at))).toMatch(/\.footerState\s*\{[^}]*flex-basis:\s*100%/);
  });
});
