// Vitest: PlanCard's ticket presentations (presentation=…) and the tiers arrangement of PlanGrid. The card becomes a
// CutFrame ticket in the quiet line, the part on the tear line carries data-ticket-seam, the current tier is the ticket's
// accent edge (never the selected fill), the numbered note's number is decoration, and the commerce price type stays on
// the ordinary card only. Ordinary cards and grids are unchanged.
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PlanCard, PlanGrid } from './PlanCard';

const css = readFileSync(join(__dirname, 'PlanCard.module.css'), 'utf8');
const group = (name: string) => screen.getByRole('group', { name });
/** The CSS rule body of a selector written at the start of a line. */
const rule = (sel: string) => {
  const at = css.indexOf(`\n${sel} {`);
  return at < 0 ? '' : css.slice(at, css.indexOf('}', at));
};

describe('PlanCard presentation', () => {
  it('ordinary card: no ticket, no seam, the amount in the commerce price class', () => {
    render(<PlanCard name="Pro" price={{ amount: '$12', per: '/month' }} lead="For a team" />);
    expect(group('Pro')).not.toHaveAttribute('data-ticket');
    expect(group('Pro').querySelector('[data-ticket-seam]')).toBeNull();
    expect(group('Pro').querySelector('[data-plan-part=price]')!.className).toMatch(/amount/);
  });

  it('tier-ticket: a quiet ticket, the price line is the tear line, its amount in the tier class (explicit price and price row)', () => {
    render(
      <>
        <PlanCard presentation="tier-ticket" name="Referrer" price={{ amount: '5%' }} lead="of what they pay" specs={['From the day you join']} />
        <PlanCard presentation="tier-ticket" name="Creator" rows={[{ id: 'rate', label: 'Share', value: '10%', price: true }]} lead="from next month" />
      </>,
    );
    for (const [name, figure] of [['Referrer', '5%'], ['Creator', '10%']] as const) {
      const g = group(name);
      expect(g).toHaveAttribute('data-ticket', 'quiet');
      expect(g).not.toHaveAttribute('data-owned');
      const seam = g.querySelector('[data-ticket-seam]')!;
      expect(seam).toHaveAttribute('data-plan-part', 'price-line');
      const amount = g.querySelector('[data-plan-part=price]')!;
      expect(amount).toHaveTextContent(figure);
      expect(amount.className).toMatch(/tierAmount/);
      expect(amount.className).not.toMatch(/(^|\s|_)amount(_|\s|$)/);
    }
  });

  it('tier-ticket, current tone: yours (the accent edge), announced as current, no selected fill', () => {
    render(<PlanCard presentation="tier-ticket" name="Referrer" tone="current" price={{ amount: '5%' }} marks={<span>Your level this month</span>} />);
    expect(group('Referrer')).toHaveAttribute('data-owned', '');
    expect(group('Referrer')).toHaveAttribute('aria-current', 'true');
    expect(rule('.card.tier[data-tone=current] > .inner')).toMatch(/background: var\(--card-body\)/);
    expect(css.indexOf('\n.card.tier[data-tone=current] > .inner')).toBeGreaterThan(css.indexOf('\n.card[data-tone=current] .inner'));
  });

  it('standing-ticket: the body is the tear line, the count in the quiet standing class', () => {
    render(<PlanCard presentation="standing-ticket" name="Where you stand" price={{ amount: 'None yet', per: 'of 11 needed' }} lead="Customers who count for Creator" note="This is the count now." />);
    const g = group('Where you stand');
    expect(g).toHaveAttribute('data-ticket', 'quiet');
    expect(g).not.toHaveAttribute('data-owned');
    expect(g.querySelector('[data-ticket-seam]')).toHaveAttribute('data-plan-part', 'body');
    expect(g.querySelector('[data-plan-part=price]')!.className).toMatch(/standingAmount/);
    expect(rule('.standingAmount')).toMatch(/color: var\(--hx-muted\)/);
  });

  it('numbered-note: a decorative number stub first (a CSS counter, hidden from the tree), then the name and body', () => {
    render(<PlanCard presentation="numbered-note" name="What earns" lead="Server purchases" note="Not setup fees" />);
    const g = group('What earns');
    const num = g.querySelector('[data-ticket-seam]')!;
    expect(num).toHaveAttribute('aria-hidden', 'true');
    expect(num.textContent).toBe('');
    expect(num.compareDocumentPosition(screen.getByRole('heading', { name: 'What earns' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(rule('.numbered')).toMatch(/counter-increment: plan-note/);
    expect(rule('.num::before')).toMatch(/content: counter\(plan-note, decimal-leading-zero\)/);
    // The numerals are not a link: neutral, never blue.
    expect(rule('.num::before')).toMatch(/color: var\(--hx-muted\)/);
  });

  it('no seam while loading or in error (the tear line follows a ready part)', () => {
    render(
      <>
        <PlanCard presentation="tier-ticket" name="A" state="loading" price={{ amount: '5%' }} />
        <PlanCard presentation="numbered-note" name="B" state="error" note="Did not load." />
      </>,
    );
    expect(group('A').querySelector('[data-ticket-seam]')).toBeNull();
    expect(group('B').querySelector('[data-ticket-seam]')).toBeNull();
  });

  it('the ticket marks and lines are quiet solid lines, never dashed', () => {
    expect(css).not.toMatch(/dashed/);
    expect(rule('.numbered .note')).toMatch(/border-block-start: var\(--bw\) solid var\(--hx-ticket-quiet-line\)/);
  });
});

describe('PlanGrid arrangement="tiers"', () => {
  it('names its arrangement and drops the fixed columns and wide mark of the ordinary grid', () => {
    const { container } = render(
      <PlanGrid columns={3} arrangement="tiers">
        <PlanCard presentation="tier-ticket" name="Referrer" price={{ amount: '5%' }} />
      </PlanGrid>,
    );
    const grid = container.querySelector('[data-kit=plan-grid]')!;
    expect(grid).toHaveAttribute('data-plan-arrangement', 'tiers');
    expect(grid).not.toHaveAttribute('data-cols');
    expect(grid).not.toHaveAttribute('data-wide');
  });

  it('without it the grid keeps its columns', () => {
    const { container } = render(
      <PlanGrid columns={3}>
        <PlanCard name="Pro" price={{ amount: '$12' }} />
      </PlanGrid>,
    );
    const grid = container.querySelector('[data-kit=plan-grid]')!;
    expect(grid).toHaveAttribute('data-cols', 'three');
    expect(grid).not.toHaveAttribute('data-plan-arrangement');
  });

  it('two tiers from 1060 px of content, a standing ticket on a whole row', () => {
    expect(css).toMatch(/@container content \(width >= 1060px\) \{\s*\.tiersGrid \{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
    expect(rule('.tiersGrid > .standing')).toMatch(/grid-column: 1 \/ -1/);
  });

  it('a tier figure keeps one line and is sized by its length ("7.5%" is 4 characters); a share in words takes the words class', () => {
    render(
      <>
        <PlanCard presentation="tier-ticket" name="Creator" price={{ amount: '7.5%' }} lead="from next month" />
        <PlanCard presentation="tier-ticket" name="Referrer" price={{ amount: 'The base share', words: true }} lead="of what they pay" />
      </>,
    );
    const figure = group('Creator').querySelector<HTMLElement>('[data-plan-part=price]')!;
    expect(figure.className).toMatch(/tierAmount/);
    expect(figure.style.getPropertyValue('--amount-chars')).toBe('4');
    const words = group('Referrer').querySelector<HTMLElement>('[data-plan-part=price]')!;
    expect(words.className).toMatch(/tierWords/);
    expect(words.className).not.toMatch(/tierAmount/);
    expect(words.style.getPropertyValue('--amount-chars')).toBe('');
    // A figure never breaks inside (no "7.5 / %"); words break only between words.
    expect(rule('.tierAmount')).toMatch(/white-space: nowrap/);
    expect(rule('.tierAmount')).not.toMatch(/overflow-wrap: anywhere/);
    expect(rule('.tierWords')).toMatch(/overflow-wrap: break-word/);
    expect(css).toMatch(/container: tierprice \/ inline-size/);
  });

  it('a figure given as a price row is sized by its length too ("10%" is 3), and the fit is the base rule (phone band and stub alike)', () => {
    render(<PlanCard presentation="tier-ticket" name="Creator" rows={[{ id: 'rate', label: 'Share', value: '10%', price: true }]} lead="from next month" />);
    expect(group('Creator').querySelector<HTMLElement>('[data-plan-part=price]')!.style.getPropertyValue('--amount-chars')).toBe('3');
    expect(rule('.tierAmount')).toMatch(/font-size: min\(54px, calc\(100cqi \/ \(var\(--amount-chars, 5\) \* 0\.62\)\)\)/);
    expect(rule('.tier .price')).toMatch(/container: tierprice \/ inline-size/);
  });

  it('a figure given as markup is sized by the text it reads as (<bdi>100.00 %</bdi> is 8, a number is its digits)', () => {
    render(
      <>
        <PlanCard presentation="tier-ticket" name="Creator" price={{ amount: <bdi>100.00 %</bdi> }} lead="from next month" />
        <PlanCard presentation="tier-ticket" name="Referrer" rows={[{ id: 'rate', label: 'Share', value: <><bdi>{12}</bdi>%</>, price: true }]} lead="of what they pay" />
      </>,
    );
    expect(group('Creator').querySelector<HTMLElement>('[data-plan-part=price]')!.style.getPropertyValue('--amount-chars')).toBe('8');
    expect(group('Referrer').querySelector<HTMLElement>('[data-plan-part=price]')!.style.getPropertyValue('--amount-chars')).toBe('3');
  });
});
