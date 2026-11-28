// Vitest: PageHeader appearance="display" in a compact header (size="sm", ListDetailPage's compact mode). The display
// title and subtitle rules hold only off the compact size, so a compact header keeps the compact title and hides its
// subtitle as every compact header does. Read as text where it pins CSS (a module import gives class names).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PageHeader } from './PageHeader';

vi.mock('../nav', () => ({ useSearchParam: () => [undefined, () => undefined] }));
vi.mock('../ask', () => ({ useAskDock: () => ({ isOpen: false }) }));

const css = readFileSync(path.join(import.meta.dirname, 'PageHeader.module.css'), 'utf8');

describe('PageHeader appearance="display" with size="sm"', () => {
  it('the header carries both classes', () => {
    const { container } = render(<PageHeader size="sm" appearance="display" title="Referrals" subtitle="Invite people." />);
    const header = container.querySelector('header')!;
    expect(header.className).toMatch(/display/);
    expect(header.className).toMatch(/\bsm\b|_sm_|sm/);
  });

  it('the compact header hides the subtitle: no display rule reaches the title or subtitle of a compact header', () => {
    expect(css).toMatch(/\.sm \.subtitle,\n\.sm \.context \{\n {2}display: none;/);
    const displayRules = [...css.matchAll(/^\s*(\.display[^{]*)\{/gm)].map((m) => m[1]!.trim());
    for (const sel of displayRules.filter((x) => /\.(title|subtitle)\b/.test(x))) expect(sel, sel).toMatch(/^\.display:not\(\.sm\) /);
    expect(displayRules.some((x) => x.startsWith('.display:not(.sm) .subtitle'))).toBe(true);
  });
});
