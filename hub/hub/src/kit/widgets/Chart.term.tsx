// Chart in the terminal: one line of block glyphs per series under its name and latest value, on the web's own scale (from
// 0 unless the values lie close together far from it), and the first and last point under it. A few bars with words are drawn as rows with a bar each. Same data
// rules as the web (Chart.pure.ts); a point without a value leaves a blank cell. The table is the kit's own.
import type * as Web from './Chart';
import { Box, Text, useBoxSize } from '@term/prim';
import { StaticTable } from '../data/StaticTable';
import { formatNumber } from '../format';
import { useStrings } from '../strings';
import { chartData, pointWords, reachOf, scaleOf, CHART_POINTS_MAX } from './Chart.pure';
import { figure, figureInFull } from './figures.pure';
import strings from './Chart.strings.en.json';

export type { ChartProps, ChartSeries } from './Chart';

const BLOCKS = '▁▂▃▄▅▆▇█';
/** A chart of so few bars has room for a row each. */
const ROWS_MOST = 12;
const ROW_BAR = 20;
const COLOURS = ['ink', 'accText', 'muted'] as const;

/** One glyph per cell: the mean of the known values that fall into it, a blank where none does. */
function glyphs(values: readonly (number | null)[], cells: number, from: number, to: number): string {
  const n = Math.min(values.length, Math.max(1, cells));
  let out = '';
  for (let c = 0; c < n; c++) {
    const known = values.slice(Math.floor((c * values.length) / n), Math.floor(((c + 1) * values.length) / n)).filter((v): v is number => v !== null);
    if (known.length === 0) { out += ' '; continue; }
    const mean = known.reduce((a, b) => a + b / known.length, 0);
    out += BLOCKS[Math.max(0, Math.min(7, Math.round(((mean - from) / (to - from)) * 7)))];
  }
  return out;
}

/** Terminal Chart: draw values over time or side by side. */
export const Chart: typeof Web.Chart = ({ label, kind = 'line', series, times, labels, form, table }) => {
  const t = useStrings(strings);
  const [size, onSize] = useBoxSize();
  const data = chartData(series, times, labels);
  const reach = reachOf(data.series.flatMap((x) => [...x.values]));
  const words = pointWords(data, (n) => t('entry', { n: formatNumber(n) }));
  const value = (v: number | null | undefined) => (v === null || v === undefined ? t('noValue') : figureInFull(v, form));
  if (reach === null) return <Box dir="column" shrink={0} sem={{ role: 'group', name: label }}><Text colour="muted">{t('empty')}</Text></Box>;
  const cut = data.cut > 0 ? <Text colour="muted">{t('cut', { n: formatNumber(CHART_POINTS_MAX) })}</Text> : null;
  if (table) {
    return (
      <Box dir="column" shrink={0}>
        <StaticTable
          label={label}
          columns={[{ id: 'point', label: data.times ? t('col.time') : t('col.entry') }, ...data.series.map((x) => ({ id: x.id, label: x.name }))]}
          rows={words.full.map((w, i) => ({ id: String(i), cells: [w, ...data.series.map((x) => value(x.values[i]))] }))}
        />
        {cut}
      </Box>
    );
  }
  const scale = scaleOf(reach.low, reach.high, kind === 'bars', 4);
  const cells = size?.width ?? 0;
  const said = data.series.map((x) => {
    const r = reachOf(x.values);
    return r === null ? t('sr.none', { name: x.name }) : t('sr.series', { name: x.name, low: value(r.low), high: value(r.high), last: value(r.last) });
  });
  const range = data.n > 1 ? t('sr.range', { from: words.full[0]!, to: words.full[data.n - 1]! }) : '';
  const rows = kind === 'bars' && data.series.length === 1 && data.n <= ROWS_MOST && reach.low >= 0;
  return (
    <Box dir="column" shrink={0} onSize={onSize} sem={{ role: 'group', name: label, description: [range, ...said].filter(Boolean).join(' ') }}>
      {rows
        ? words.full.map((w, i) => {
          const v = data.series[0]!.values[i]!;
          const lit = v === null ? 0 : v === 0 ? 0 : Math.max(1, Math.round((v / scale.to) * ROW_BAR));
          return (
            <Box key={i} dir="row" gap={1} shrink={0}>
              <Box dir="row" width={ROW_BAR} shrink={0}><Text colour="ink">{'█'.repeat(lit)}</Text></Box>
              <Text colour="ink" shrink={0}>{value(v)}</Text>
              <Text colour="muted" truncate>{w}</Text>
            </Box>
          );
        })
        : data.series.map((x, k) => {
          const r = reachOf(x.values);
          return (
            <Box key={x.id} dir="column" shrink={0}>
              <Box dir="row" gap={1} shrink={0}>
                <Text colour="muted" truncate>{x.name}</Text>
                <Text colour="ink" bold shrink={0}>{r === null ? t('noValue') : figure(r.last, form)}</Text>
              </Box>
              <Text colour={COLOURS[k]}>{cells > 0 ? glyphs(x.values, cells, scale.from, scale.to) : ''}</Text>
            </Box>
          );
        })}
      {!rows && range !== '' ? <Text colour="muted">{range}</Text> : null}
      {cut}
    </Box>
  );
};
