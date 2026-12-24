// The bell remains a square kit button. Its count shares the AI corner treatment and never takes layout space.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (f: string) => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (css: string, sel: string) => new RegExp(`(?:^|\\})\\s*${sel.replace(/[.>*]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';

describe('the bell count', () => {
  const css = read('TopBar.module.css');
  const tsx = read('TopBar.tsx').replace(/\s+/g, ' ');

  it('the bell places its count with its own class, and its button names the count', () => {
    expect(tsx).toMatch(/<CountMark n=\{unread\} capped=\{!!data\.unreadCapped\} tone="accent" className=\{s\.bellCount\} \/>/);
    expect(tsx).toMatch(/<IconButton icon="bell" label=\{unread > 0 \? t\('top\.notificationsCount'/);
  });

  it('pins the count to the top end within the narrowest desktop gap and leaves the button square', () => {
    const r = rule(css, '.count,\n.bellCount');
    expect(r).toMatch(/position:\s*absolute;/);
    expect(r).toMatch(/inset-block-start:\s*-5px;/);
    expect(r).toMatch(/inset-inline-end:\s*-3px;/);
    expect(r).toMatch(/pointer-events:\s*none;/);
    expect(css).not.toMatch(/\.bell:has\(\.bellCount\)/);
    expect(css).not.toMatch(/\.bell\s*>\s*button\s*\{[^}]*(?:inline-size|padding-inline):/);
  });

  it('uses the small icon height, compact digits and a ring matching the toolbar', () => {
    const r = rule(css, '.count > *,\n.bellCount > *');
    expect(r).toContain('block-size: var(--icon-sm);');
    expect(r).toContain('min-inline-size: var(--icon-sm);');
    expect(r).toContain('padding-inline: var(--sp-half);');
    expect(r).toContain('var(--fs-xs)');
    expect(r).toContain('box-shadow: 0 0 0 var(--bw) var(--hx-card);');
  });

  // The badge trims its line to the digits and pads it alike above and below (CountBadge.module.css). That works on a
  // block box only: as a flex box the count stood too high in its mark.
  it('leaves the digits to the badge, which centres them: a line as tall as the mark, and no flex box', () => {
    const r = rule(css, '.count > *,\n.bellCount > *');
    expect(r).toContain('font: var(--fw-bold) var(--fs-xs)/var(--icon-sm) var(--font-head);');
    expect(r).not.toMatch(/display:|align-items:|text-box:|padding-block/);
    const badge = read('../kit/controls/CountBadge.module.css');
    expect(badge).toContain('text-box: var(--label-box);');
    expect(badge).toMatch(/padding:\s*var\(--label-pad\)/);
  });

  it('the sidebar count is not moved', () => {
    expect(read('Sidebar.tsx').replace(/\s+/g, ' ')).toContain('className={s.count} />');
  });
});
