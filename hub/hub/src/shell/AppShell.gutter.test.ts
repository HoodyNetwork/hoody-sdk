// The content and the top bar keep the same scrollbar room: under a classic
// scrollbar a scrolling page was narrower than the bar by the scrollbar, so the bar's end and the content's end sat
// 7 px apart on every page that scrolls and together on every page that does not. That is a desktop-layout rule: on a
// phone-width window (the shell's phone layout, < 768) the bar's end is its own .end rule's, and a kept room only took
// 7 px from every page that does not scroll (kit/forms/fieldaction.spec.ts, kit/layouts/panestate.spec.ts at 390), so
// both boxes give it back there. Read from the sources.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PHONE_QUERY, tierOfWidth } from './grid/shellGrid';

const read = (f: string) => readFileSync(join(import.meta.dirname, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (css: string, sel: string) => new RegExp(`(?:^|\\})\\s*${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
const shell = read('AppShell.module.css');
const bar = read('TopBar.module.css');
const ctl = read('controller.ts');

/** The shell's phone layout, as the shell controller's `phone` reads it. */
const PHONE = '@media (width < 768px)';
/** The body of every PHONE block, brace-matched, each led by a '}' so `rule` finds its first rule too. */
const phoneBlocks = (css: string): string[] => {
  const out: string[] = [];
  for (let i = css.indexOf(PHONE); i >= 0; i = css.indexOf(PHONE, i + 1)) {
    const open = css.indexOf('{', i);
    let depth = 0;
    for (let j = open; j < css.length; j++) {
      if (css[j] === '{') depth++;
      else if (css[j] === '}' && --depth === 0) {
        out.push(`}${css.slice(open + 1, j)}`);
        break;
      }
    }
  }
  return out;
};
/** `sel`'s declarations in the first PHONE block that has it ('' when none does). */
const phoneRule = (css: string, sel: string) => phoneBlocks(css).map((b) => rule(b, sel)).find((r) => r !== '') ?? '';
const gutters = (css: string) => css.match(/scrollbar-gutter:/g)?.length ?? 0;

describe('scrollbar room: the content and the top bar keep the same', () => {
  it('on the desktop layout the content keeps a classic scrollbar\'s room, scrolled or not', () => {
    const main = rule(shell, '.main');
    expect(main).toMatch(/overflow:\s*auto;/);
    expect(main).toMatch(/scrollbar-gutter:\s*stable;/);
  });

  it('the top bar keeps the same room: it hides its overflow (a scroll container that never scrolls) with a stable gutter', () => {
    const b = rule(bar, '.bar');
    expect(b).toMatch(/overflow:\s*hidden;/);
    expect(b).toMatch(/scrollbar-gutter:\s*stable;/);
  });

  it('a canvas page (the Board) scrolls nothing and keeps no room: edge to edge', () => {
    const canvas = rule(shell, '.canvas');
    expect(canvas).toMatch(/overflow:\s*hidden;/);
    expect(canvas).toMatch(/scrollbar-gutter:\s*auto;/);
    // After the .main rule, so it wins on the element that carries both classes.
    expect(shell.indexOf('.canvas {')).toBeGreaterThan(shell.indexOf('.main {'));
  });
});

describe('scrollbar room on a phone-width window: neither box keeps it', () => {
  it('the width is the shell\'s own phone layout, the one the shell controller reads', () => {
    // The phone query is the ShellGrid's phone edge (grid/shellGrid.ts PHONE_QUERY), the one the shell
    // controller's `phone` and the renderer's phone tier read; the CSS phone blocks use the same text.
    expect(`@media ${PHONE_QUERY}`).toBe(PHONE);
    expect(tierOfWidth(767)).toBe('phone');
    expect(tierOfWidth(768)).toBe('tablet');
    expect(ctl).toMatch(/const phone = useMedia\(PHONE_QUERY\);/);
    expect(phoneBlocks(shell).length).toBeGreaterThan(0);
    expect(phoneBlocks(bar).length).toBeGreaterThan(0);
  });

  it('the content gives the room back there', () => {
    expect(phoneRule(shell, '.main')).toMatch(/scrollbar-gutter:\s*auto;/);
  });

  it('the top bar gives it back at the same width, so the two still match', () => {
    expect(phoneRule(bar, '.bar')).toMatch(/scrollbar-gutter:\s*auto;/);
  });

  it('a page with parts of its own that end there (the Board\'s strip and tiles) hears the same from the shell', () => {
    expect(rule(shell, '.main')).toMatch(/--shell-scrollbar-room:\s*stable;/);
    expect(phoneRule(shell, '.main')).toMatch(/--shell-scrollbar-room:\s*auto;/);
    expect(shell.match(/--shell-scrollbar-room:/g)).toHaveLength(2);
  });

  it('nothing else sets the room: the base rules, the canvas, a canvas page with edges, a detail alone in the window, a page that scrolls inside itself and the phone blocks only', () => {
    // Focus mode has no top bar to line up with, and its conversation scrolls inside itself.
    expect(rule(shell, '.main:has([data-detail-alone])')).toMatch(/scrollbar-gutter:\s*auto;/);
    // The Feed is a canvas page whose cards end where the top bar ends; on a phone it keeps no room, as no page does.
    expect(shell).toMatch(/@media \(width >= 768px\) \{\s*\.canvas:has\(\[data-canvas-edges\]\) \{\s*scrollbar-gutter:\s*stable;/);
    // Said by the page itself, not by a part that comes later: the page would move when that part is drawn.
    expect(read('../pages/feed/view.tsx')).toMatch(/<Place key=\{gen\} \/>\s*(?:\{\s*\}\s*)?<span data-canvas-edges="" hidden \/>/);
    // A page that scrolls inside itself keeps the room there: the bar stands at the window's edge, and nothing on the page moves.
    expect(shell).toMatch(/@media \(width >= 1024px\) \{\s*\.main\[data-page-scrolls\]:not\(\[data-page-alone\]\) \{\s*--shell-inner-bar:\s*var\(--bar-room\);\s*--shell-inner-gutter:\s*stable;\s*scrollbar-gutter:\s*auto;/);
    expect(gutters(shell)).toBe(6);
    expect(phoneBlocks(shell).reduce((n, b) => n + gutters(b), 0)).toBe(1);
    expect(gutters(bar)).toBe(2);
    expect(phoneBlocks(bar).reduce((n, b) => n + gutters(b), 0)).toBe(1);
  });
});
