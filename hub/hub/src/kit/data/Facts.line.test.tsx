// Facts layout="line": the facts as one wrapping line, each label in small capitals just before its value (a docked
// summary's quiet facts). Pins the structure (one named description list, a term before each value) and the stylesheet
// (a wrapping flex row; the label face is the small caps label).
import { render, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Facts } from './Display';

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, 'Display.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (sel: string): string => new RegExp(`(?:^|\\})\\s*${sel.replace(/[.]/g, '\\.')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';

describe('Facts layout="line"', () => {
  it('is one named description list: each fact its term, then its value, in order', () => {
    const { container } = render(<Facts layout="line" label="You get" items={[{ label: 'Size', value: '4 cores' }, { label: 'System', value: 'Debian 13' }]} />);
    const dl = container.querySelector('dl[aria-label="You get"]') as HTMLElement;
    expect(container.querySelectorAll('dl')).toHaveLength(1);
    expect(within(dl).getAllByRole('term').map((x) => x.textContent)).toEqual(['Size', 'System']);
    expect(within(dl).getAllByRole('definition').map((x) => x.textContent)).toEqual(['4 cores', 'Debian 13']);
    expect(dl.parentElement!.className).toMatch(/line/);
  });

  it('wraps as one row of pairs, the label in the small caps label face; no cells, no rules', () => {
    expect(rule('.line .facts')).toMatch(/display:\s*flex/);
    expect(rule('.line .facts')).toMatch(/flex-wrap:\s*wrap/);
    expect(rule('.line .factLabel')).toMatch(/font:\s*var\(--t-label\)/);
    expect(rule('.line .factLabel')).toMatch(/text-transform:\s*var\(--case-caps\)/);
    expect(rule('.line .fact')).not.toMatch(/border/);
  });
});
