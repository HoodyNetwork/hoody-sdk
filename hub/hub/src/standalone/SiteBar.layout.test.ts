// The Hoody bar's phone layout (SiteBar.tsx, FirstRun.module.css). On a phone the bar is the end of the page, not
// fixed: one row of 32 px links that scrolls sideways (never wraps), the company line on one short line under it, the
// whole bar at most about 52 px. Desktop and tablet keep the fixed bar. The sign-up screen has no bar. This pins the
// phone rules so a tall or fixed phone bar cannot come back.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HUB_LANGUAGES } from '../kit/lang';

const css = fs.readFileSync(path.join(__dirname, 'FirstRun.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Every top-level block whose prelude is exactly `prelude`, as its body text (one level of nesting). */
function blocks(prelude: string): string[] {
  const out: string[] = [];
  let at = css.indexOf(`${prelude} {`);
  while (at !== -1) {
    let i = at + prelude.length + 2;
    let depth = 1;
    const start = i;
    for (; i < css.length && depth > 0; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}') depth--;
    }
    out.push(css.slice(start, i - 1));
    at = css.indexOf(`${prelude} {`, i);
  }
  return out;
}

/** The declarations of `selector` inside `body` ('' when absent). */
function rule(body: string, selector: string): string {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\n)\\s*${esc} \\{([^}]*)\\}`).exec(body)?.[1] ?? '';
}

describe('the Hoody bar on a phone (to 600 px)', () => {
  const phone = blocks('@media (width <= 600px)').find((b) => /\n\s*\.bar \{/.test(b)) ?? '';
  const page = blocks('@media (width <= 600px) and (height >= 480px)').join('\n');

  it('is the end of the page, not fixed: the page is a column at least the visible window tall and the screen takes the room', () => {
    // #root is the window's height in kit/base.css: here it grows with the screen and the bar, or the bar is squeezed.
    expect(rule(page, ':global(html)[data-first-run] :global(#root)')).toMatch(/display: flex;[\s\S]*flex-direction: column;[\s\S]*block-size: auto;[\s\S]*min-block-size: 100dvh;/);
    const screen = rule(page, '.screen');
    expect(screen).toContain('flex: 1 0 auto;');
    expect(screen).toContain('min-block-size: 0;');
    // No room kept under the card for a fixed bar, and nothing scrolled clear of it.
    expect(screen).not.toMatch(/hit-narrow|calc\(/);
    expect(rule(page, ':global(html)[data-first-run]')).toContain('scroll-padding-block-end: 0;');
    const bar = rule(phone, '.bar');
    expect(bar).toContain('position: static;');
    expect(bar).toContain('flex: none;');
    expect(bar).toContain('flex-direction: column;');
    expect(bar).toContain('align-items: stretch;');
    expect(bar).toContain('padding: 0 0 env(safe-area-inset-bottom);');
  });

  it('one row of 32 px links that never wraps: too narrow, it scrolls sideways with no scrollbar shown', () => {
    const row = rule(phone, '.barLinks');
    expect(row).toContain('flex-wrap: nowrap;');
    expect(row).toContain('justify-content: flex-start;');
    expect(row).toContain('overflow-x: auto;');
    expect(row).toContain('scrollbar-width: none;');
    expect(rule(phone, '.barLinks::-webkit-scrollbar')).toContain('display: none;');
    // Short (at most about 52 px with its line): 32 px link cells.
    expect(rule(phone, '.barLink')).toContain('min-block-size: var(--sp-7);');
    expect(rule(phone, '.barLink')).not.toContain('hit-narrow');
    expect(rule(phone, '.barLink:first-child')).toContain('margin-inline-start: auto;');
    expect(rule(phone, '.barLink:last-child')).toContain('margin-inline-end: auto;');
    expect(phone).not.toMatch(/grid-template-columns|display: grid|flex-wrap: wrap|white-space: normal/);
    expect(css).not.toContain('repeat(3, minmax(0, 1fr))');
  });

  it('the company line is under the row, centred, in its own type (not resized), on an 18 px line; its link no taller', () => {
    const line = rule(phone, '.company');
    expect(line).toContain('display: block;');
    expect(line).toContain('text-align: center;');
    expect(line).toContain('line-height: calc(var(--sp-4) + var(--sp-half));');
    expect(line).not.toMatch(/padding-block|min-block-size: var/);
    expect(phone).not.toMatch(/\bfont(-size)?:/);
    const link = rule(phone, '.companyLink');
    expect(link).toContain('display: inline-block;');
    expect(link).toContain('min-block-size: 0;');
    expect(link).not.toMatch(/padding-block|padding: /);
  });

  it('a screen without the bar (sign-up) keeps no room for it', () => {
    expect(rule(css, '.screen:not(:has(+ .bar))')).toContain('padding-block-end: calc(var(--sp-9) + var(--sp-2) + env(safe-area-inset-bottom));');
    expect(rule(css, ':global(html)[data-first-run]:not([data-first-run-bar])')).toContain('scroll-padding-block-end: 0;');
  });

  it('comes after the tablet and coarse-pointer rules, so it wins on a phone', () => {
    const at = css.lastIndexOf('@media (width <= 600px) {');
    expect(at).toBeGreaterThan(css.indexOf('@media (width <= 768px) {'));
    expect(at).toBeGreaterThan(css.indexOf('@media (pointer: coarse) {\n  .companyLink'));
  });

  it('desktop keeps the fixed bar', () => {
    const top = rule(css, '.bar');
    expect(top).toContain('position: fixed;');
    expect(top).toContain('inset-block-end: 0;');
  });
});

it.each(HUB_LANGUAGES)('keeps the Hoody site names in English for $tag', ({ tag }) => {
  const labels = JSON.parse(fs.readFileSync(path.join(__dirname, `strings.${tag}.json`), 'utf8'));
  expect(labels).toMatchObject({ 'bar.skills': 'Skills', 'bar.docs': 'Docs' });
});

it('marks the footer and its links as English', () => {
  const source = fs.readFileSync(path.join(__dirname, 'SiteBar.tsx'), 'utf8');
  expect(source).toMatch(/<footer\b[^>]*\blang="en"/);
});
