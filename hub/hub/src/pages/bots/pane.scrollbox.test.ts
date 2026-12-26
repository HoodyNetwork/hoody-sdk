// Vitest: the Bot pane's scroll boxes (the Activity thread; the pane body beside the list; the pane itself while it is low)
// are the containing blocks of what they hold. The pane is a size container, so it is a containing block itself: an absolute box in the thread (Copy's
// visually hidden status line beside an address, a checkbox's input) that no scroll box between claims is placed against
// the pane, at its unscrolled place far down a long thread, outside the thread's scroll. The kit's detail scroll box then
// scrolled that far past the chat box, and fitThread opened it at that end with the header and tabs scrolled away (a Bot with
// a long thread, three messages queued and ended tasks). The geometry in a browser is scroll.end.spec.ts.
// The Board's Bot tile holds the same log in two scroll boxes of its own (tile.module.css): the same rule holds there.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(path.join(__dirname, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/** Every rule body whose selector list holds `sel` as one of its selectors, at any nesting (@supports, @container). */
const bodies = (css: string, sel: string) =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => (m[1] ?? '').split(',').some((s) => s.trim() === sel))
    .map((m) => m[2] ?? '');
const scrolls = (body: string) => /overflow(?:-y)?:\s*(?:auto|scroll)/.test(body);

describe('the Bot pane: each scroll box is the containing block of what it holds', () => {
  const css = read('parts/pane.module.css');

  it('the pane is a size container (so it is a containing block, and an unclaimed absolute box lands on it)', () => {
    expect(bodies(css, '.pane').join('\n')).toMatch(/container:\s*bot-pane\s*\/\s*inline-size;/);
  });

  for (const sel of ['.pane', '.thread', '.paneBody']) {
    it(`${sel}: every rule that makes it scroll also makes it positioned`, () => {
      const scrolling = bodies(css, sel).filter(scrolls);
      expect(scrolling.length, `${sel} scrolls somewhere`).toBeGreaterThan(0);
      for (const b of scrolling) expect(b, `${sel} {${b}}`).toMatch(/position:\s*relative;/);
    });
  }

  it('the rule reader finds a selector inside a selector list, not only alone on its line', () => {
    expect(bodies('.a,\n.thread { overflow-y: auto; }\n.thread .b { overflow: auto; }', '.thread')).toEqual([' overflow-y: auto; ']);
  });
});

describe('the Board\'s Bot tile: its scroll boxes are the containing blocks of what they hold', () => {
  const css = read('tile.module.css');
  for (const sel of ['.tile', '.tileLog']) {
    it(`${sel}: every rule that makes it scroll also makes it positioned`, () => {
      const scrolling = bodies(css, sel).filter(scrolls);
      expect(scrolling.length, `${sel} scrolls somewhere`).toBeGreaterThan(0);
      for (const b of scrolling) expect(b, `${sel} {${b}}`).toMatch(/position:\s*relative;/);
    });
  }
});
