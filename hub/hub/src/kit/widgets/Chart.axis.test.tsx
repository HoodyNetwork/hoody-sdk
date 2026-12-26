// The numbers beside a chart are read to tell one line from the next. Values that lie close together far from 0 need more digits
// for that than a short number has: no two neighbours read the same, whatever the values count.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Chart } from './Chart';
import type { FigureForm, FigureKind } from './figures.pure';

afterEach(cleanup);

/** The words of the axis, from its lowest line up. */
function axis(values: readonly number[], as: FigureKind = 'number', unit = ''): string[] {
  const form: FigureForm = { as, unit };
  const { container } = render(<Chart label="Orders" series={[{ id: 'a', name: 'Orders', values }]} form={form} />);
  const words = [...container.querySelectorAll('.tick')].map((x) => x.textContent!.replace(/[\u2066-\u2069]/g, ''));
  cleanup();
  return words;
}
/** A minus before a 0 says nothing: "-0%" and "0%" read the same. */
const bare = (x: string): string => x.replace(/[-\u2212]/g, '');
const twice = (words: readonly string[]): boolean => words.some((x, i) => i > 0 && bare(x) === bare(words[i - 1]!));

describe('the numbers of a chart\'s axis', () => {
  it.each([
    ['a small range far from 0', [1_250_000, 1_250_400], 'number', ['1.25M', '1.2501M', '1.2502M', '1.2503M', '1.2504M']],
    ['the same below 0', [-1_250_400, -1_250_000], 'number', ['-1.2504M', '-1.2503M', '-1.2502M', '-1.2501M', '-1.25M']],
    ['steps of a half of the last digit', [999_000, 1_001_000], 'number', ['999K', '999.5K', '1M', '1.0005M', '1.001M']],
    ['whole numbers in the billions', [5_000_000_000, 5_000_000_002], 'number', ['5B', '5.000000001B', '5.000000002B']],
    ['money', [1_250_000, 1_250_400], 'money', ['1.25M', '1.2501M', '1.2502M', '1.2503M', '1.2504M']],
    ['percent', [50.01, 50.05], 'percent', ['50.01%', '50.02%', '50.03%', '50.04%', '50.05%']],
    ['percent on both sides of 0', [-0.05, 0.05], 'percent', ['-0.05%', '-0.025%', '0%', '0.025%', '0.05%']],
    ['bytes', [1_500_000_000_000, 1_500_000_400_000], 'bytes', ['1.5 TB', '1.5000001 TB', '1.5000002 TB', '1.5000003 TB', '1.5000004 TB']],
    ['a length of time', [259_200, 259_200 + 8_640], 'seconds', ['3 days', '3.025 days', '3.05 days', '3.075 days', '3.1 days']],
  ] as const)('%s', (_, values, as, words) => {
    expect(axis(values, as, as === 'money' ? 'EUR' : '').map((x) => x.replace('\u00a0', ' '))).toEqual(words);
  });

  it('never says the same twice in a row, from tiny to huge, above and below 0', () => {
    const same: string[] = [];
    for (const as of ['number', 'percent', 'bytes', 'memory', 'money', 'seconds'] as const) {
      for (const at of [0.5, 7, 99.9, 3_600, 12_000, 999_999, 1_234_567, 86_400_000, 5e9, 1.5e12, 2e15]) {
        for (const part of [1e-9, 1e-7, 3e-5, 4e-4, 0.01, 0.2]) {
          for (const sign of [1, -1]) {
            const words = axis([sign * at, sign * at * (1 + part)], as, as === 'money' ? 'EUR' : '');
            if (twice(words)) same.push(`${as} ${sign * at} +${part}: ${words.join(' | ')}`);
          }
        }
      }
    }
    expect(same).toEqual([]);
  });

  it('stays as short as it was where the short numbers differ', () => {
    expect(axis([0, 40_000])).toEqual(['0', '10K', '20K', '30K', '40K']);
    expect(axis([0, 97])).toEqual(['0', '25', '50', '75', '100']);
    expect(axis([0, 90], 'percent')).toEqual(['0%', '25%', '50%', '75%', '100%']);
    expect(axis([0, 1.6e9], 'bytes').map((x) => x.replace('\u00a0', ' '))).toEqual(['0 GB', '0.5 GB', '1 GB', '1.5 GB', '2 GB']);
    expect(axis([0, 3e15])).toEqual(['0', '1E15', '2E15', '3E15']);
    expect(axis([0, 3e-7])).toEqual(['0', '1E-7', '2E-7', '3E-7']);
  });
});
