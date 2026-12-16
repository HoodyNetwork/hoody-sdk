// MailFrame paper: white paper only under a loaded email. While the address is minted or the document loads (or
// never loads), the paper is the theme's card and the frame is not painted, so the dark theme never shows an empty
// white slab.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, 'MailFrame.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (sel: string) => new RegExp(`(?:^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
const src = readFileSync(join(import.meta.dirname, 'MailFrame.tsx'), 'utf8');

describe('MailFrame paper before the email loads', () => {
  it('a waiting paper is the theme card, not the white paper', () => {
    const busy = rule(".paperWaiting");
    expect(busy).toMatch(/background:\s*var\(--hx-card\)/);
    expect(busy).toMatch(/color-scheme:\s*inherit/);
    // The white is the sheet (the frame) on a mat of the card tone, with a small inset: it never touches the pane edge.
    expect(rule('.paper > .frame')).toMatch(/background:\s*var\(--hx-paper\)/);
    expect(rule('.paper > .frame')).toMatch(/color-scheme:\s*light/);
    expect(rule('.paper')).toMatch(/background:\s*var\(--hx-card\)/);
    expect(rule('.paper')).toMatch(/padding:\s*var\(--sp-2\)/);
    expect(rule('.paper')).toMatch(/border:\s*var\(--bw\) solid var\(--hx-line-2\)/);
  });

  it('only the load decides the bar\'s place: above the paper while loading, under it from then on (opening, ready and blocked included), so no press unmounts the bar', () => {
    expect(src).toMatch(/const quiet = !waiting;/);
    expect(src.indexOf('{!quiet && bar}')).toBeGreaterThan(-1);
    expect(src.indexOf('{quiet && bar}')).toBeGreaterThan(src.indexOf('{!quiet && bar}'));
    expect(rule('.barAfter')).toMatch(/justify-content:\s*space-between/);
  });

  it('the dark theme eases the white sheet to about #e0e0e0, the light theme keeps it white', () => {
    const dark = rule(':root[data-hx-theme=dark] .paper > .frame');
    expect(dark).toMatch(/filter:\s*brightness\(0\.88\)/);
    // 255 x 0.88 = 224 = #e0e0e0: a light sheet still, with its ink at full contrast.
    expect(Math.round(255 * 0.88).toString(16)).toBe('e0');
    // The light sheet is untouched: the frame's own rule carries no filter.
    expect(rule('.paper > .frame')).not.toMatch(/filter/);
  });

  it('the frame is not painted while waiting', () => {
    expect(rule(".paperWaiting > .frame")).toMatch(/visibility:\s*hidden/);
  });

  it('the paper is marked busy exactly while the email is not loaded', () => {
    expect(src).toMatch(/className=\{waiting \? `\$\{s\.paper\} \$\{s\.paperWaiting\}` : s\.paper\} aria-busy=\{waiting \|\| undefined\}/);
    expect(src).toMatch(/const waiting = phase\.kind !== 'loaded'/);
  });
});
