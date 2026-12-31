// The top bar's action row, read from the sources as bellCount.test.ts reads the count: one gap between every two actions, the
// row ending where the page's content ends, the bell and the icon-only AI as framed plates, and the Free badge on its
// neutral plate through the kit plate's own properties.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (f: string) => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The body of the first top-level rule for `sel` in `css`. */
const rule = (css: string, sel: string) => new RegExp(`(?:^|\\})\\s*${esc(sel)}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
/** The body of an at-rule block (`@container topbar (width < 1180px)`), braces balanced. */
function block(css: string, head: string): string {
  const i = css.indexOf(`${head} {`);
  if (i < 0) return '';
  let depth = 0;
  for (let j = css.indexOf('{', i); j < css.length; j++) {
    if (css[j] === '{') depth++;
    else if (css[j] === '}' && --depth === 0) return css.slice(css.indexOf('{', i) + 1, j);
  }
  return '';
}
/** The bodies of every at-rule block with this head, in their order. */
const blocks = (css: string, head: string): string => css.split(`${head} {`).slice(1).map((rest) => block(`${head} {${rest}`, head)).join('\n');
const css = read('TopBar.module.css');
const tsx = read('TopBar.tsx').replace(/\s+/g, ' ');
const FREE = ".parts [data-hub-topbar-part='billing:free'] button";

describe('the top bar action row: one rhythm', () => {
  it('every two actions are one spacing step apart (8 px), never touching', () => {
    const end = rule(css, '.end');
    expect(end).toMatch(/display:\s*flex;/);
    expect(end).toMatch(/(?:^|[;\s])gap:\s*var\(--sp-2\);/);
    // Below 1024 the same row takes half a step (4 px), still one gap for every pair.
    expect(rule(block(css, '@media (width < 1024px)'), '.end')).toMatch(/^\s*gap:\s*var\(--sp-1\);\s*$/);
    // The parts' holders draw no box, so a part is a flex item of the row and takes the same gap.
    expect(rule(css, '.parts')).toMatch(/display:\s*contents/);
    expect(rule(css, '.part')).toMatch(/display:\s*contents/);
  });

  it('the row ends at the page gutter including the framed avatar', () => {
    expect(rule(css, '.bar')).toContain('container: topbar / inline-size;');
    expect(rule(css, '.end')).toContain('margin-inline-end: var(--pad-page);');
    expect(rule(block(css, '@container topbar (width < 1180px)'), '.bar > *')).toContain('--pad-page: var(--sp-5);');
    expect(rule(block(css, '@container topbar (width < 840px)'), '.bar > *')).toContain('--pad-page: var(--sp-4);');
    // The same classes as the content's own padding, so the two cannot drift apart unseen.
    const shell = read('AppShell.module.css');
    expect(shell).toMatch(/@container content \(width < 1180px\) \{\s*\.main > \* \{\s*--pad-page: 20px;/);
    expect(shell).toMatch(/@container content \(width < 840px\) \{\s*\.main > \* \{\s*--pad-page: 16px;/);
  });

  it('search yields before a picker loses even a fraction of a pixel', () => {
    const search = rule(css, '.search');
    expect(search).toMatch(/flex-basis:\s*260px;/);
    expect(search).toMatch(/flex-shrink:\s*1000000;/);
    expect(search).toContain('min-inline-size: var(--ctl-h);');
    const wide = rule(block(css, '@container topbar (width >= 1150px)'), '.search');
    expect(wide).toContain('min-inline-size: 160px;');
    expect(rule(css, '.context')).toMatch(/flex:\s*0 1 auto;/);
  });

  it('on the smallest phones the pickers start one small step from the edge, against the page margin of what stands first', () => {
    expect(css).toMatch(/\.bar > :first-child,[^{]*\{\s*margin-inline-start: var\(--pad-page\);/);
    // As heavy as that rule and one class more, or the page margin wins here too.
    expect(rule(block(css, '@media (width < 360px)'), '.bar > .context:first-child')).toContain('margin-inline-start: var(--sp-1);');
  });

  it('on touch screens the counts and waiting dot stay inside the top edge', () => {
    const touch = block(css, '@media (pointer: coarse)');
    expect(touch).toMatch(/\.count,\s*\.bellCount,\s*\.askDot\s*\{\s*inset-block-start:\s*0;/);
  });

  it('the phone leaves the page gutter and positions the count on the shoulder of the frameless bell, clear of the window\'s edge', () => {
    const phone = blocks(css, '@media (width < 768px)');
    expect(rule(phone, '.end')).toContain('margin-inline-end: var(--sp-2);');
    const count = rule(phone, '.bell .bellCount');
    expect(count).toContain('inset-block-start: calc((var(--ctl-h) - var(--icon-md)) / 2 - var(--icon-sm) + var(--sp-1));');
    expect(count).toContain('inset-inline-end: calc((var(--ctl-h) - var(--icon-md)) / 2 - var(--sp-3));');
  });

  it('the bell is a framed kit icon button beside the worded plates, frameless only on the phone; the icon-only AI is framed too', () => {
    expect(tsx).toMatch(/const phone = useMedia\('\(width < 768px\)'\);/);
    expect(tsx).toMatch(/<IconButton icon="bell" label=\{[\s\S]*?\} variant=\{phone \? 'ghost' : 'secondary'\} onPress=/);
    expect(tsx).toMatch(/<IconButton icon="sparkle" label=\{askName\} variant="secondary" pressed=\{ask\.isOpen\}/);
  });
});

describe('the Free badge plate (billing:free)', () => {
  it('uses the neutral toolbar ground and edge, through the kit plate\'s properties and nothing else', () => {
    expect(rule(read('../kit/tokens.css'), ':root')).toContain('--hx-topbar-line: var(--hx-line-strong);');
    const rest = rule(css, FREE);
    expect(rest.split(';').map((d) => d.trim()).filter(Boolean).sort()).toEqual(['--plate-line: var(--hx-topbar-line)', '--plate: var(--hx-card)']);
  });

  it('under the pointer, pressed or open it keeps its ground and takes the full-ink frame', () => {
    const active = rule(css, `${FREE}:is([data-hovered], [data-pressed], [aria-expanded='true'])`);
    expect(active.split(';').map((d) => d.trim()).filter(Boolean)).toEqual(['--plate-line: var(--hx-btn-line-hover)']);
  });

  it('is never the accent fill (the page\'s one primary) and paints no background, border or colour of its own', () => {
    const mine = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1]!.includes('billing:free'));
    expect(mine.length).toBe(2);
    for (const m of mine) {
      expect(m[2], m[1]!.trim()).not.toMatch(/var\(--hx-acc\)/);
      expect(m[2], m[1]!.trim()).not.toMatch(/(^|[;\s])(background(-color|-image)?|border(-[\w-]+)?|color|opacity)\s*:/);
    }
  });

  it('its words stay the button\'s own ink: only AI and Skills / SDK take the dark action colour', () => {
    const dark = /([^{}]+)\{[^{}]*--ghost-text:[^{}]*\}/.exec(css)?.[1] ?? '';
    expect(dark).toContain('guide:links');
    expect(dark).not.toContain('billing:free');
  });
});
