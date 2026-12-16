// Vitest: cards RadioGroup with an open reveal. The reveal takes a full row of the cards' grid; the grid's columns are
// bounded by the option count (--radio-cards), so the row of cards keeps the widths it has with the reveal closed
// (auto-fit once kept every 180 px track the reveal's row filled, and the cards shrank to one track each). jsdom has
// no layout: the custom property and the rule are pinned here.
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RadioGroup } from './RadioGroup';

const css = readFileSync(join(import.meta.dirname, 'more.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('RadioGroup cards: the option count bounds the columns', () => {
  it('sets --radio-cards to the option count on the cards, nothing on a list', () => {
    const opts = [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B', reveal: <span>More</span> },
    ];
    const { container, rerender } = render(<RadioGroup aria-label="Cards" variant="cards" options={opts} value="b" onChange={() => {}} />);
    const cards = container.querySelector<HTMLElement>('.radioCards')!;
    expect(cards.style.getPropertyValue('--radio-cards')).toBe('2');
    // The reveal is in the grid, after its card.
    expect(screen.getByText('More').closest('.radioReveal')?.parentElement).toBe(cards);
    rerender(<RadioGroup aria-label="List" options={opts} value="a" onChange={() => {}} />);
    expect(container.querySelector<HTMLElement>('.radios')!.style.getPropertyValue('--radio-cards')).toBe('');
  });
  it('the columns are at least 180 px and at most one per card', () => {
    expect(css).toMatch(
      /\.radioCards\s*\{[^}]*grid-template-columns:\s*repeat\(auto-fit, minmax\(min\(100%, max\(180px, calc\(\(100% - \(var\(--radio-cards, 99\) - 1\) \* var\(--sp-2\)\) \/ var\(--radio-cards, 99\)\)\)\), 1fr\)\)/,
    );
  });
});
