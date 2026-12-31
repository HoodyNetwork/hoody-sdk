// Vitest: the reckoning behind the Chart (axis, gaps, labels) and the figures it and the tiles write.
import { describe, expect, it } from 'vitest';
import { areaPath, axisLabels, barOffset, barWidth, chartData, linePath, nearest, placesOf, pointWords, reachOf, runsOf, scaleOf, tickWords } from './Chart.pure';
import { axisUnit, figure, figureInFull, figureOf } from './figures.pure';

const line = (...values: (number | null)[]) => [{ id: 'a', name: 'A', values }];

describe('the points', () => {
  it('keeps the latest 500, three series, and sorts by time', () => {
    const long = chartData(line(...Array.from({ length: 620 }, (_, i) => i)));
    expect([long.n, long.cut, long.series[0]!.values[0]]).toEqual([500, 120, 120]);
    expect(chartData([1, 2, 3, 4].map((n) => ({ id: String(n), name: '', values: [n] }))).series).toHaveLength(3);
    expect(chartData(line(3, 1, 2), [30, 10, 20]).series[0]!.values).toEqual([1, 2, 3]);
  });
  it('fills a shorter series with gaps, and drops what is no number', () => {
    const d = chartData([...line(1, 2, 3), { id: 'b', name: 'B', values: [1, Number.NaN, Infinity] }, { id: 'c', name: 'C', values: [5] }]);
    expect(d.series.map((s) => s.values)).toEqual([[1, 2, 3], [1, null, null], [5, null, null]]);
  });
  it('knows its reach without the gaps', () => {
    expect(reachOf([null, 4, -2, null])).toEqual({ low: -2, high: 4, last: -2 });
    expect(reachOf([null])).toBeNull();
  });
});

describe('the axis', () => {
  it.each([
    ['from 0', 3, 97, false, 4, [0, 25, 50, 75, 100]],
    ['whole steps for whole numbers', 0, 2, true, 4, [0, 1, 2]],
    ['both sides of 0', -40, 60, true, 4, [-50, -25, 0, 25, 50, 75]],
    ['close together, far from 0', 1000, 1010, false, 4, [1000, 1002.5, 1005, 1007.5, 1010]],
    ['no value but 0', 0, 0, false, 4, [0, 1]],
  ] as const)('%s', (_, low, high, bars, want, ticks) => {
    expect(scaleOf(low, high, bars, want).ticks).toEqual(ticks);
  });
  it('writes one style for the whole axis', () => {
    expect(tickWords(scaleOf(0, 97, false, 4))).toEqual(['0', '25', '50', '75', '100']);
    expect(tickWords(scaleOf(0, 40_000, false, 4))).toEqual(['0', '10K', '20K', '30K', '40K']);
    expect(tickWords(scaleOf(0, 0.9, false, 4))).toEqual(['0', '0.25', '0.5', '0.75', '1']);
  });
  it('counts bytes in their own unit', () => {
    expect(axisUnit({ as: 'bytes', unit: '' }, 1.5e9).one).toBe(1e9);
    expect(axisUnit({ as: 'memory', unit: '' }, 2 ** 31).one).toBe(2 ** 30);
  });
});

describe('the drawing', () => {
  it('never crosses a gap', () => {
    expect(runsOf([1, 2, null, 3, null, 4, 5])).toEqual([{ from: 0, to: 1 }, { from: 3, to: 3 }, { from: 5, to: 6 }]);
    expect(linePath([1, 2, null, 3, 4], [0, 10, 20, 30, 40], (v) => v)).toBe('M0 1L10 2M30 3L40 4');
    expect(areaPath([1, 2], [0, 10], (v) => v, 9)).toBe('M0 9L0 1L10 2L10 9Z');
  });
  it('keeps bars at most 24 wide with 2 between, and gives up below 2', () => {
    expect(barWidth(200, 1)).toBe(24);
    expect(barWidth(40, 2)).toBe(13);
    expect(barWidth(3, 2)).toBeNull();
    expect(barOffset(1, 2, 10) - barOffset(0, 2, 10)).toBe(12);
  });
  it('writes only the labels that fit, inside the plot', () => {
    const l = axisLabels(['a', 'b', 'c', 'd', 'e'], [0, 25, 50, 75, 100], 100, () => 20, 80, 8);
    expect(l.map((x) => x.text)).toEqual(['a', 'c', 'e']);
    expect(l.every((x) => x.start >= 0 && x.start + x.width <= 100)).toBe(true);
  });
  it('names every day of a week on a phone, where they fit half a gap apart', () => {
    const week = ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'];
    const slots = week.map((_, i) => (i + 0.5) * 41);
    expect(axisLabels(week, slots, 7 * 41, () => 33, 96, 12).map((x) => x.text)).toEqual(week);
    // Closer than that they would be read as one word.
    expect(axisLabels(week, slots, 7 * 41, () => 37, 96, 12).map((x) => x.text)).toEqual(['Fri', 'Sun', 'Tue', 'Thu']);
  });
  it('cuts a label only when it is longer than a label may be', () => {
    const l = axisLabels(['Mon', 'a very long day'], [50, 250], 300, (x) => x.length * 7, 80, 8);
    expect(l.map((x) => [x.width, x.cut])).toEqual([[21, false], [80, true]]);
  });
  it('finds the nearest point, by time where there is one', () => {
    const d = chartData(line(1, 2, 3), [0, 10, 100]);
    expect(placesOf(d, 200, false)).toEqual([0, 20, 200]);
    expect(nearest([0, 20, 200], 90)).toBe(1);
  });
  it('writes a day that came as UTC midnight as that day', () => {
    const w = pointWords(chartData(line(1, 2), [Date.UTC(2026, 11, 23), Date.UTC(2026, 11, 24)]), String, Date.UTC(2026, 11, 29, 12));
    expect(w.axis.map((x) => x.replace(/\D/g, ''))).toEqual(['23', '24']);
  });
  it('writes the year of a day in another year than today, under the axis and in the read-out', () => {
    const now = new Date(2027, 0, 2, 12).getTime();
    const days = pointWords(chartData(line(1, 2), [Date.UTC(2026, 11, 31), Date.UTC(2027, 0, 1)]), String, now);
    expect(days).toEqual({ axis: ['Dec 31, 2026', 'Jan 1'], full: ['Thu, Dec 31, 2026', 'Fri, Jan 1'] });
    const hours = pointWords(chartData(line(1, 2), [new Date(2026, 11, 30, 9, 5).getTime(), new Date(2027, 0, 1, 9, 5).getTime()]), String, now);
    expect(hours.full.map((x) => x.replace(/\s/gu, ' '))).toEqual(['Dec 30, 2026, 9:05 AM', 'Jan 1, 9:05 AM']);
  });
});

describe('a figure', () => {
  it.each([
    [1234.5, { as: 'number', unit: '' }, '1,234.5'],
    [42, { as: 'number', unit: 'orders' }, '42\u00a0orders'],
    [12_400_000, { as: 'number', unit: '' }, '12.4M'],
    [0.00123, { as: 'number', unit: '' }, '0.00123'],
    [82.44, { as: 'percent', unit: '' }, '82.4%'],
    [-1200, { as: 'money', unit: 'EUR' }, '-€1,200.00'],
    [7, { as: 'money', unit: 'QQQ' }, '7\u00a0QQQ'],
    [3700, { as: 'seconds', unit: '' }, '1 hr 2 min'],
    [0.12, { as: 'seconds', unit: '' }, '120 ms'],
  ] as const)('%s as %o', (n, form, words) => {
    expect(figure(n, form)).toBe(words);
  });
  it('gives every digit in full', () => {
    expect(figureInFull(12_400_000)).toBe('12,400,000');
  });
  it('reads digits, and nothing else, as a number', () => {
    expect(['42', ' 5.5 ', '-1e3', '', 'x', '0x10', true, null, [], Number.NaN].map(figureOf)).toEqual([42, 5.5, -1000, null, null, null, null, null, null, null]);
  });
});
