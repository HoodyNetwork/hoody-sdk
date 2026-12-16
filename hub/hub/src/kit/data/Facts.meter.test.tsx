// Vitest: a fact's meter is drawn in every layout, grid or spec rows, so a storage readout keeps its bar.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Facts } from './Display';

const item = { label: 'Storage', value: '174 MB of 2 GB', meter: { value: 8, label: 'Storage 174 MB of 2 GB' } };

describe('Facts: a fact with a meter', () => {
  for (const layout of ['grid', 'spec', 'plain'] as const) {
    it(`draws the bar in layout ${layout}`, () => {
      render(<Facts columns={1} layout={layout} label="Storage facts" items={[item]} />);
      const bar = screen.getByRole('meter', { name: item.meter.label });
      expect(bar).toHaveAttribute('aria-valuenow', '8');
      expect(screen.getByLabelText('Storage facts').textContent).toContain('174 MB of 2 GB');
    });
  }
});

describe('Facts: spec rows', () => {
  it('draw the amount first and its bar after it', () => {
    render(<Facts columns={1} layout="spec" label="Storage facts" items={[item]} />);
    const dd = screen.getByLabelText('Storage facts').querySelector('dd')!;
    const bar = screen.getByRole('meter');
    expect(dd.textContent).toContain('174 MB of 2 GB');
    expect(dd.firstElementChild!.firstChild!.textContent).toBe('174 MB of 2 GB');
    expect(dd.contains(bar)).toBe(true);
    expect(bar.previousSibling?.textContent).toBe('174 MB of 2 GB');
  });

  it('a fact that names a thing marks its label (ink at the strong weight), the others do not', () => {
    render(<Facts columns={1} layout="spec" label="People" items={[{ label: 'golden-gazelle', value: 'Full control', name: true }, { label: 'Role', value: 'Owner' }]} />);
    const [who, role] = Array.from(screen.getByLabelText('People').querySelectorAll('dt'));
    expect(who!.className).toMatch(/factName/);
    expect(role!.className).not.toMatch(/factName/);
  });
});
