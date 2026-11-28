// Vitest: Facts layout="plain", the spec rows without their rules. The pairs stay a description list (label, then
// value); no grid cells and no row rule; the label is muted in its fixed column. Read as text where it pins CSS.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Facts } from './Display';

const css = readFileSync(path.join(import.meta.dirname, 'Display.module.css'), 'utf8');

describe('Facts layout="plain"', () => {
  it('is a description list of label and value, not the grid of ruled cells', () => {
    const { container } = render(<Facts columns={1} layout="plain" label="Withdrawal" items={[{ label: 'Withdrawal', value: 'Creators only.' }]} />);
    const dl = screen.getByLabelText('Withdrawal');
    expect(dl.tagName).toBe('DL');
    expect(dl).not.toHaveAttribute('data-across');
    expect(container.querySelector('dt')?.textContent).toBe('Withdrawal');
    expect(container.querySelector('dd')?.textContent).toBe('Creators only.');
    expect(container.firstElementChild!.className).toMatch(/plain/);
    expect(container.firstElementChild!.className).not.toMatch(/spec/);
  });

  it('draws no rule: the hairline is the spec layout\'s alone, the plain row only takes the relaxed step of air', () => {
    const plain = css.slice(css.indexOf('.plain .fact {'), css.indexOf('}', css.indexOf('.plain .fact {')));
    expect(plain).toMatch(/padding-block: var\(--sp-2\)/);
    expect(plain).not.toMatch(/border/);
  });
});
