// A row of tabs joined to its page (joined.module.css): the rules that a picture shows only in one mode (the foot, forced colours).
// Which tabs take the classes, and when the page gets the ground: Tabs.toolbarrow.test.tsx.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, 'joined.module.css'), 'utf8');
const forced = css.slice(css.indexOf('@media (forced-colors: active)'));

describe('joined tabs', () => {
  it('the foot is as round as the corners, takes no press, and gives way to the keyboard ring', () => {
    expect(css).toMatch(/::after \{\s*--foot: var\(--r-1\);[^}]*pointer-events: none;/);
    expect(css).toMatch(/:is\(\[data-focus-visible\], :focus-visible, \[data-drop-target\]\)::after \{ content: none; \}/);
  });

  it('the open tab’s line ends where its foot begins, and gives way to a drop bar: nothing shows through the curve', () => {
    expect(css).toMatch(/:not\(\[data-drop\]\)::before \{\s*position: absolute;\s*inset: 0 0 calc\(var\(--r-1\) \+ var\(--tab-sink, var\(--bw\)\)\);/);
  });

  it('the first tab has no foot at its start, in both directions', () => {
    const first = [...css.matchAll(/\.tab\.tab:first-child:is\([^{]*::after \{([^}]*)\}/g)].map((m) => m[1]!);
    expect(first).toHaveLength(2);
    expect(first[0]).toMatch(/circle at 100% 0/);
    expect(first[0]).not.toMatch(/circle at 0 0/);
    expect(first[1]).toMatch(/circle at 0 0/);
    expect(first[1]).not.toMatch(/circle at 100% 0/);
  });

  it('forced colours, which drop shadows and grounds, keep the line, the open frame, the focus and the drop place', () => {
    expect(forced).toMatch(/\.row:not\([^{]*\{ border-block-end: var\(--bw\) solid canvastext; \}/);
    expect(forced).not.toMatch(/gradient\(/);
    expect(forced).toMatch(/\[aria-pressed='true'\]\) \{\s*border: var\(--bw\) solid canvastext;/);
    expect(forced).toMatch(/:is\(\[data-focus-visible\], :focus-visible, \[data-drop-target\]\) \{\s*outline: var\(--bw-2\) solid highlight;/);
  });
});
