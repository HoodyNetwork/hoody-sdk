// Vitest: four cards sharing a fitted PlanGrid's rows sit two by two where four columns do not fit (never three and a
// lone fourth), and a card's billed line sits right under its price, before the saving line (price, what is
// billed, what it saves). jsdom has no layout: the markers and the CSS rules are pinned here.
import { render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PlanCard, PlanGrid } from './PlanCard';

const css = readFileSync(join(import.meta.dirname, 'PlanCard.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const cards = (n: number) => Array.from({ length: n }, (_, i) => <PlanCard key={i} name={`P${i}`} price={{ amount: '$1' }} />);
const grid = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-kit="plan-grid"]')!;

describe('PlanGrid: four cards two by two', () => {
  it('marks a fitted grid of four shared cards (the wide card not counted), and only that one', () => {
    const four = render(<PlanGrid>{cards(4)}</PlanGrid>);
    expect(grid(four.container)).toHaveAttribute('data-two-by-two');
    expect(grid(four.container)).toHaveAttribute('data-cards', '4');
    four.unmount();
    // Four beside a wide fifth: the wide one takes a row of its own, the four share theirs.
    const wide = render(<PlanGrid wide>{cards(5)}</PlanGrid>);
    expect(grid(wide.container)).toHaveAttribute('data-two-by-two');
    wide.unmount();
    for (const el of [<PlanGrid key="3">{cards(3)}</PlanGrid>, <PlanGrid key="c" columns={2}>{cards(4)}</PlanGrid>, <PlanGrid key="w" wide>{cards(4)}</PlanGrid>]) {
      const r = render(el);
      expect(grid(r.container)).not.toHaveAttribute('data-two-by-two');
      r.unmount();
    }
  });
  it('the fitted grid sits in a container box; the rule sets two columns between 536 and 1088 px', () => {
    const { container } = render(<PlanGrid>{cards(4)}</PlanGrid>);
    expect(grid(container).parentElement?.className).toContain('gridBox');
    expect(css).toMatch(/\.gridBox\s*\{[^}]*container:\s*plan-grid-box\s*\/\s*inline-size/);
    expect(css).toMatch(/@container plan-grid-box \(536px <= width < 1088px\)\s*\{\s*\.grid\[data-two-by-two\]:not\(\[data-cols\]\)\s*\{\s*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
  });
  it('an arrangement grid draws no box and no marker', () => {
    const { container } = render(<PlanGrid arrangement="tiers">{cards(4)}</PlanGrid>);
    expect(grid(container)).not.toHaveAttribute('data-two-by-two');
    expect(grid(container).parentElement?.className ?? '').not.toContain('gridBox');
  });
});

describe('PlanCard: the billed line before the saving', () => {
  it('price, then how it is billed, then what it saves', () => {
    const { container } = render(<PlanCard name="Small" price={{ amount: '$10', per: '/ month', note: '$120.00 billed yearly', saving: 'Save $24.00' }} />);
    const parts = [...container.querySelectorAll('[data-plan-part="price-note"], [data-plan-part="price-saving"]')].map((x) => x.getAttribute('data-plan-part'));
    expect(parts).toEqual(['price-note', 'price-saving']);
  });
});
