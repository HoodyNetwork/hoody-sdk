// Under chalk, the top bar's dot keeps an inset line; the lower bar's dot is a sign of its own colour. Sidebar marks instead use contrasting
// navigation tokens, including when the icon sits on the current page's dark background.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HIGHLIGHTS, LOOK_NAMES, tokenMap } from '../app/conformance/lookTokens';

const CHALK = ':global(:root[data-hx-hl="chalk"]:not([data-hx-theme="dark"]))';
const SHADOW = 'box-shadow: inset 0 0 0 var(--bw) var(--hx-muted-fill);';
const read = (f: string) => fs.readFileSync(path.join(__dirname, f), 'utf8');

/** The selectors of the rule that draws `line`, or [] when the file has none. */
function ruleOf(src: string, line: string): string[] {
  const at = src.indexOf(line);
  if (at < 0) return [];
  const open = src.lastIndexOf('{', at);
  const head = src.slice(src.lastIndexOf('}', open) + 1, open);
  return head.replace(/\/\*[\s\S]*?\*\//g, '').split(',').map((s) => s.trim()).filter(Boolean);
}

const count = (src: string, line: string) => src.split(line).length - 1;

/** Per file: the marks that paint their own accent fill. */
const MARKS: Record<string, string[]> = {
  'TopBar.module.css': ['.askDot'],
};

describe('chalk accent marks', () => {
  for (const [file, marks] of Object.entries(MARKS)) {
    it(`${file}: every accent mark has the muted line under chalk in the light theme, and only there`, () => {
      const src = read(file);
      expect(ruleOf(src, SHADOW)).toEqual(marks.map((m) => `${CHALK} ${m}`));
      expect(count(src, SHADOW)).toBe(1);
      // The counts' line is the badge's own: no shell rule draws a second one around it.
      expect(count(src, CHALK)).toBe(marks.length);
    });
  }

  it('BottomNav.module.css: the dot is the sign of what waits, which no highlight recolours, with a ring of the bar\'s own fill in place of a chalk line', () => {
    const src = read('BottomNav.module.css');
    expect(src).toMatch(/\n\.dot \{[^}]*background: var\(--list-wait-dot\);[^}]*box-shadow: 0 0 0 var\(--bw-2\) var\(--bottom-nav-bg\);/);
    expect(count(src, SHADOW)).toBe(0);
    expect(count(src, CHALK)).toBe(0);
    for (const look of LOOK_NAMES)
      for (const mode of ['light', 'dark'] as const)
        for (const hl of ['', ...HIGHLIGHTS]) {
          const map = tokenMap(look, mode, hl);
          const where = `${look} ${mode} ${hl}`;
          expect(map.get('--list-wait-dot'), where).toBe('var(--sign-needs)');
          // Its own picture on its own fixed colour, never the accent.
          expect(map.get('--sign-needs'), where).toMatch(/^url\("[^"]*"\) center \/ 100% 100% no-repeat #eeff22$/);
        }
  });

  it('the sidebar uses a contrasting plate, start bar and rail dots independently of the accent', () => {
    const sidebar = read('Sidebar.module.css');
    expect(sidebar).toMatch(/\.current,\s*\.current\[data-hovered\],[^{]*\{[^}]*background: var\(--nav-pick\);[^}]*color: var\(--nav-pick-ink\);/);
    expect(sidebar).toMatch(/\.current::before,\s*\.upgrade\[aria-current='page'\]::before \{[^}]*background: var\(--nav-pick-bar\);/);
    expect(sidebar).toMatch(/\.railDot\.needs \{[^}]*background: var\(--nav-ink\);/);
    expect(sidebar).toMatch(/\.item\.current \.railDot \{[^}]*background: var\(--nav-pick-ink\);/);
  });

  it('waiting dots on the two bars keep one colour under every accent: ink above, the sign of what waits below', () => {
    expect(read('TopBar.module.css')).toMatch(/\.askDot \{[^}]*background: var\(--hx-ink\);/);
    expect(read('BottomNav.module.css')).toMatch(/\.dot \{[^}]*background: var\(--list-wait-dot\);/);
  });

  // The accent counts are the kit badge in its accent tone, which carries the chalk line: every place that pins one
  // passes that tone (only the "needs you" count in the sidebar; unread and a page's own count stay neutral), and the
  // badge's accent draws the line from --hx-count-line, the muted grey under chalk in light only.
  it('the accent counts are kit CountBadges in the accent tone, which draw the chalk line themselves', () => {
    const src = (f: string) => read(f).replace(/\s+/g, ' ');
    expect(src('Sidebar.tsx')).toContain("<CountMark n={badge.count} capped={badge.capped} tone={badge.tone === 'needs' ? 'accent' : 'neutral'} className={s.count} />");
    expect(src('CountMark.tsx')).toMatch(/<CountBadge count=\{n\} atLeast=\{capped\} hidden tone=\{tone\} \/>/);
    const kit = (f: string) => fs.readFileSync(path.join(__dirname, '../kit', f), 'utf8');
    expect(kit('controls/CountBadge.module.css')).toMatch(/\.accent \{[^}]*box-shadow: inset 0 0 0 var\(--bw\) var\(--hx-count-line\);/);
    expect(kit('tokens.css')).toMatch(/:root\[data-hx-hl="chalk"\] \{[^}]*--hx-count-line: var\(--hx-muted-fill\);/);
    expect(kit('tokens.css')).toMatch(/:root\[data-hx-theme="dark"\]\[data-hx-hl="chalk"\] \{[^}]*--hx-count-line: var\(--hx-acc\);/);
    for (const f of ['TopBar.tsx', 'BottomNav.tsx']) {
      const marks = src(f).match(/<CountMark [^>]*\/>/g) ?? [];
      expect(marks.length, f).toBeGreaterThan(0);
      for (const m of marks) expect(m, f).toMatch(/tone="accent" className=\{s\.(count|bellCount)\}/);
    }
  });
});
