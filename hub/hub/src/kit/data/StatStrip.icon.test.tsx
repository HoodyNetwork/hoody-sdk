// A stat may carry a small decorative icon before its caps label (the Bare metal view's strip of what a whole machine
// gives). It is decoration only: hidden from assistive tech, so the label alone names the stat; and a status stat keeps
// its dot alone (the dot already marks it).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatStrip } from './Display';

describe('StatStrip icons', () => {
  it('draws the icon before the label, hidden from assistive tech', () => {
    render(<StatStrip label="Why" items={[{ label: 'Computers', value: 'No limit', icon: 'computer' }, { label: 'Hardware', value: 'Only yours' }]} />);
    const dt = screen.getByText('Computers', { selector: 'dt' });
    const svg = dt.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    // The icon comes first, then the words.
    expect(dt.firstElementChild).toBe(svg);
    expect(dt).toHaveTextContent(/^Computers$/);
    // A stat without an icon draws none.
    expect(screen.getByText('Hardware', { selector: 'dt' }).querySelector('svg')).toBeNull();
  });

  it('a status stat keeps only its dot', () => {
    render(<StatStrip items={[{ label: 'Alerts', value: 2, status: 'warn', icon: 'bell' }]} />);
    expect(screen.getByText('Alerts', { selector: 'dt' }).querySelector('svg')).toBeNull();
  });
});

// appearance="points" on a phone: titles only, two to a row; each line stays for a screen reader (visually hidden,
// never display:none), so the strip stays one slim block over the table (about 100 px at 390).
describe('StatStrip points, narrow', () => {
  const css = readFileSync(path.join(import.meta.dirname, 'Display.module.css'), 'utf8');
  const at = css.lastIndexOf('@container (width < 600px)', css.lastIndexOf('.points .ssValue {'));
  const block = css.slice(at);
  it('hides the line visually, keeps it for assistive tech, and tightens the cells', () => {
    expect(block).toMatch(/\.points \.ssValue \{[^}]*clip-path: inset\(50%\)/);
    expect(block).not.toMatch(/\.points \.ssValue \{[^}]*display: none/);
    expect(block).toMatch(/\.points \.ssItem \{[^}]*padding: var\(--sp-2\) var\(--sp-3\)/);
  });
  it('the line is still in the strip', () => {
    render(<StatStrip appearance="points" items={[{ label: 'Only yours', value: 'No other tenants', icon: 'server' }]} />);
    expect(screen.getByText('No other tenants')).toBeInTheDocument();
  });
});
