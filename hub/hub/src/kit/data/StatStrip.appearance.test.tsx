// Vitest: StatStrip appearances. `balance`: the one amount on a grey ticket plate (CutFrame ticket "plate"), no narrow
// mode (label, amount and caption stay one under the other), the label after a decorative accent pip, the amount in
// ink and never cut. `quiet-ledger`: the same strip and rows behaviour, with the quieter number and its own phone row
// tracks (both cells keep a real share of the row). Read as text where it pins CSS (a module import gives class names).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatStrip } from './Display';

const css = readFileSync(path.join(import.meta.dirname, 'Display.module.css'), 'utf8');
const block = (sel: string) => {
  const at = css.indexOf(`${sel} {`);
  return at < 0 ? '' : css.slice(at, css.indexOf('}', at));
};

describe('StatStrip appearance="balance"', () => {
  it('draws the strip inside a plate ticket and drops the narrow mode', () => {
    render(<StatStrip label="Referral credit" appearance="balance" narrow="rows" items={[{ label: 'Available', value: '$0.00', detail: 'Spent first' }]} />);
    const dl = screen.getByLabelText('Referral credit');
    expect(dl.closest('[data-ticket="plate"]')).not.toBeNull();
    expect(dl).not.toHaveAttribute('data-narrow');
    expect(screen.getByText('$0.00')).toBeInTheDocument();
    expect(screen.getByText('Spent first')).toBeInTheDocument();
  });

  it('the amount is ink, wraps rather than clip, and the pip is the accent with its light-theme edge', () => {
    expect(block('.balance .ssNumber')).toMatch(/color:\s*var\(--hx-ink\)/);
    expect(block('.balance .ssNumber,\n.quietLedger .ssNumber')).toMatch(/overflow-wrap:\s*anywhere/);
    const pip = block('.balancePip');
    expect(pip).toContain('margin-inline-end: var(--gap-dot)');
    expect(pip).toMatch(/background:\s*var\(--hx-acc\)/);
    expect(pip).toMatch(/border:\s*var\(--bw\) solid var\(--hx-ticket-pip-edge\)/);
    expect(pip).toMatch(/inline-size:\s*var\(--ticket-pip\)/);
  });
});

describe('StatStrip appearance="quiet-ledger"', () => {
  it('keeps the rows mode and every stat', () => {
    render(<StatStrip label="People" appearance="quiet-ledger" narrow="rows" items={[{ label: 'Signed up', value: 'None yet' }, { label: 'Paying', value: 'Fewer than 3' }]} />);
    const dl = screen.getByLabelText('People');
    expect(dl).toHaveAttribute('data-narrow', 'rows');
    expect(dl.querySelectorAll('dt')).toHaveLength(2);
    expect(dl.closest('[data-ticket]')).toBeNull();
  });

  it('on a phone each row gives the label and the value a real track (the plain rows rule lets the value take max-content)', () => {
    expect(block('  .ss.quietLedger[data-narrow=rows] .ssItem')).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)\s+minmax\(0,\s*1\.45fr\)/);
    expect(css.slice(css.lastIndexOf('.quietLedger .ssNumber {'))).toMatch(/color:\s*var\(--hx-muted\)/);
  });
});
