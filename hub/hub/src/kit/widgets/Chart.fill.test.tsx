// A chart that fills its place is as high as the place leaves it; without room to measure, and without `fill`, it has the
// height it was given.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { Chart } from './Chart';

const SERIES = [{ id: 'a', name: 'Orders', values: [3, 5, 4] }];
/** The height of the drawing. */
const drawn = (props: { fill?: boolean }): string | null =>
  render(<Chart label="Orders" series={SERIES} labels={['Mon', 'Tue', 'Wed']} height={180} {...props} />).container.querySelector('svg')!.getAttribute('height');

afterEach(() => { vi.restoreAllMocks(); });

describe('Chart fill', () => {
  it('takes the height of its place', () => {
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(148);
    expect(drawn({ fill: true })).toBe('148');
  });
  it('has the height it was given where nothing can be measured', () => {
    expect(drawn({ fill: true })).toBe('196');
  });
  it('keeps the height it was given without fill, whatever the place', () => {
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(148);
    expect(drawn({})).toBe('196');
  });
});
