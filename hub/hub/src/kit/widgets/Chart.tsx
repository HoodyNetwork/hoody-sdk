// A chart of values over time or side by side: a line or bars, up to three series on one axis, up to 500 points.
// - Every value is reachable without the pointer: the same table a person can switch to (`table`), a sentence with the
//   lowest, highest and latest value for a screen reader, and one keyboard stop whose arrows walk the points.
// - The series differ by more than their colour: solid ink, the accent, and a broken grey line, in this fixed order, with
//   their names above the plot.
// - The marks are one drawing without words, mirrored in a right-to-left language; all words are text beside it, placed
//   from the reading start. A value that is not known leaves a gap, never a 0.
import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cx } from '../controls/Button';
import { SR_ONLY } from '../controls/SrOnly';
import { measure } from '../data/DataTableLayout';
import { StaticTable } from '../data/StaticTable';
import { formatNumber } from '../format';
import { useStrings } from '../strings';
import { areaPath, axisLabels, barOffset, barWidth, chartData, linePath, nearest, placesOf, pointWords, reachOf, runsOf, scaleOf, scaleWords, CHART_POINTS_MAX, type ChartSeries } from './Chart.pure';
import { axisUnit, figureInFull, PLAIN_FIGURE, type FigureForm } from './figures.pure';
import corner from '../overlays/cutCorner.module.css';
import strings from './Chart.strings.en.json';
import s from './Chart.module.css';

export type { ChartSeries } from './Chart.pure';

export interface ChartProps {
  /** What the chart shows ("Orders per day"): its accessible name. */
  label: string;
  /** Values over time as a line, or amounts side by side as bars. Bars too thin to tell apart are drawn as lines. */
  kind?: 'line' | 'bars';
  /** One to three series; a fourth is not drawn. */
  series: readonly ChartSeries[];
  /** One moment per point (epoch milliseconds): the axis then follows the time. */
  times?: readonly number[];
  /** One label per point ("Mon", "Shop"), when the points are no moments. */
  labels?: readonly string[];
  /** How every value is written (a percentage, bytes, money, "42 orders"); a plain number without it. */
  form?: FigureForm;
  /** Height of the plot in pixels, without the words around it. */
  height?: number;
  /** The plot grows with the place it stands in; `height` is then its least, unless the place sets --plot-least. */
  fill?: boolean;
  /** The values are none of the person's own (an example): `word` stands at the read-out of a point, and `of` puts it before
   *  whatever is read aloud, so no value is seen or heard without it. */
  mark?: { readonly word: string; readonly of: (words: string) => string };
  /** The values as a table in place of the drawing. */
  table?: boolean;
  /** Extra class for the component root. */
  className?: string;
}

/** The width before it can be measured (a test without layout). */
const UNMEASURED = 480;
const LABEL_MOST = 96;
/** A day with its year ("29 de dez. de 2026") is never cut: fewer of them are written instead. */
const DAY_MOST = 160;
const LABEL_GAP = 12;
/** Room above the highest value and below the axis line for the end mark and half a number. */
const PAD = 8;
const DOT = 4;
const PAGE = 10;
const SERIES = [s.one, s.two, s.three];

/** Draw values over time or side by side. */
export function Chart({ label, kind = 'line', series, times, labels, form, height: asked = 180, fill = false, mark, table, className }: ChartProps) {
  const t = useStrings(strings);
  const id = useId();
  const plot = useRef<HTMLDivElement>(null);
  const axisWords = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [room, setRoom] = useState(0);
  const [letters, setLetters] = useState('');
  const [at, setAt] = useState<number | null>(null);
  const data = useMemo(() => chartData(series, times, labels), [series, times, labels]);
  const reach = useMemo(() => reachOf(data.series.flatMap((x) => [...x.values])), [data]);
  const drawn = !table && reach !== null;
  useLayoutEffect(() => {
    const el = plot.current;
    if (!drawn || !el) return;
    // The axis words are measured in the letters they are drawn in: a look may change both the face and the size.
    // The drawing lies over the plot and gives it no height, so a plot that fills its place never grows by itself.
    const read = () => { setWidth(el.clientWidth); setRoom(el.clientHeight); if (axisWords.current) setLetters(getComputedStyle(axisWords.current).font); };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [drawn]);

  const words = pointWords(data, (n) => t('entry', { n: formatNumber(n) }));
  const said = data.series.map((x) => {
    const r = reachOf(x.values);
    return r === null
      ? t('sr.none', { name: x.name })
      : t('sr.series', { name: x.name, low: figureInFull(r.low, form), high: figureInFull(r.high, form), last: figureInFull(r.last, form) });
  });
  const range = data.n > 1 ? t('sr.range', { from: words.full[0]!, to: words.full[data.n - 1]! }) : '';
  const cut = data.cut > 0 ? <p className={s.note}>{t('cut', { n: formatNumber(CHART_POINTS_MAX) })}</p> : null;

  if (reach === null) {
    return (
      <div className={cx(s.root, className)} role="group" aria-label={label} data-kit="chart">
        <p className={s.note}>{t('empty')}</p>
      </div>
    );
  }
  if (table) {
    return (
      <div className={cx(s.root, className)} data-kit="chart">
        <StaticTable
          label={label}
          columns={[{ id: 'point', label: data.times ? t('col.time') : t('col.entry') }, ...data.series.map((x) => ({ id: x.id, label: x.name }))]}
          rows={words.full.map((w, i) => ({ id: String(i), cells: [w, ...data.series.map((x) => (x.values[i] === null ? t('noValue') : figureInFull(x.values[i]!, form)))] }))}
        />
        {cut}
      </div>
    );
  }

  const count = data.series.length;
  const w = width || UNMEASURED;
  const height = fill && room > 2 * PAD ? room - 2 * PAD : asked;
  const bar = kind === 'bars' ? barWidth(w / data.n, count) : null;
  // The axis counts in its own unit (GB, minutes), so its steps are round in the words it shows.
  const axis = axisUnit(form ?? PLAIN_FIGURE, Math.max(Math.abs(reach.low), Math.abs(reach.high)));
  const scale = scaleOf(reach.low / axis.one, reach.high / axis.one, bar !== null, height < 140 ? 2 : 4);
  const ticks = scaleWords(scale, axis);
  const line = (tick: number) => PAD + ((scale.to - tick) / (scale.to - scale.from)) * height;
  const y = (v: number) => line(v / axis.one);
  const zero = line(Math.min(scale.to, Math.max(scale.from, 0)));
  const places = placesOf(data, w, bar !== null);
  const under = axisLabels(words.axis, places, w, (x) => measure(x, letters || undefined) + 1, data.times ? Math.min(DAY_MOST, w) : LABEL_MOST, LABEL_GAP);
  const point = at === null ? null : Math.min(at, data.n - 1);
  const tall = height + 2 * PAD;

  const inline = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return getComputedStyle(e.currentTarget).direction === 'rtl' ? r.right - e.clientX : e.clientX - r.left;
  };
  const onPoint = (e: PointerEvent<HTMLDivElement>) => setAt(nearest(places, inline(e)));
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const from = point ?? data.n - 1;
    const ahead = getComputedStyle(e.currentTarget).direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    let to: number;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') to = from + (e.key === ahead ? 1 : -1);
    else if (e.key === 'PageUp') to = from + PAGE;
    else if (e.key === 'PageDown') to = from - PAGE;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = data.n - 1;
    else return;
    e.preventDefault();
    setAt(Math.max(0, Math.min(data.n - 1, to)));
  };
  const valueWords = (x: (typeof data.series)[number], i: number) => (x.values[i] === null ? t('noValue') : figureInFull(x.values[i]!, form));
  const heard = point ?? data.n - 1;
  const aloud = mark?.of ?? ((words: string) => words);

  return (
    <div className={cx(s.root, fill && s.fills, className)} role="group" aria-label={label} aria-describedby={`${id}-said`} data-kit="chart">
      <p id={`${id}-said`} className={SR_ONLY}>{aloud([range, ...said].filter(Boolean).join(' '))}</p>
      {count > 1 && (
        <ul className={s.legend} aria-hidden="true">
          {data.series.map((x, k) => {
            const r = reachOf(x.values);
            return (
              <li key={x.id} className={s.item}>
                <span className={cx(bar === null ? s.keyLine : s.keyBar, SERIES[k])} />
                <span className={s.name}>{x.name}</span>
                {/* No value here: beside a name like "Last 7 days" the latest one would read as the total. The read-out has them. */}
                {r === null && <span className={s.last}>{t('noValue')}</span>}
              </li>
            );
          })}
        </ul>
      )}
      <div className={s.body}>
        <div ref={axisWords} className={s.scale} aria-hidden="true">
          {/* The widest number holds the column's width; each one stands at its own line. */}
          {ticks.map((x, i) => <span key={scale.ticks[i]} className={s.wide}>{x}</span>)}
          {ticks.map((x, i) => <span key={scale.ticks[i]} className={s.tick} style={{ insetBlockStart: line(scale.ticks[i]!) }}>{x}</span>)}
        </div>
        <div
          ref={plot}
          className={s.plot}
          style={fill ? { minBlockSize: `var(--plot-least, ${asked + 2 * PAD}px)` } : { blockSize: tall }}
          role="slider"
          tabIndex={0}
          aria-label={t('read', { label })}
          aria-valuemin={1}
          aria-valuemax={data.n}
          aria-valuenow={heard + 1}
          aria-valuetext={aloud(`${words.full[heard]!}: ${data.series.map((x) => `${x.name} ${valueWords(x, heard)}`).join(', ')}`)}
          onKeyDown={onKey}
          onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setAt((i) => i ?? data.n - 1); }}
          onBlur={() => setAt(null)}
          onPointerDown={onPoint}
          onPointerMove={onPoint}
          onPointerLeave={(e) => { if (e.pointerType !== 'touch') setAt(null); }}
        >
          <svg className={s.draw} width={w} height={tall} viewBox={`0 0 ${w} ${tall}`} aria-hidden="true">
            {scale.ticks.map((v) => <line key={v} className={v === 0 ? s.base : s.grid} x1={0} x2={w} y1={line(v)} y2={line(v)} />)}
            {point !== null && bar !== null && <rect className={s.band} x={places[point]! - w / data.n / 2} width={w / data.n} y={PAD} height={height} />}
            {point !== null && bar === null && <line className={s.cross} x1={places[point]} x2={places[point]} y1={PAD} y2={PAD + height} />}
            {bar !== null
              ? data.series.map((x, k) => (
                <g key={x.id} className={cx(s.bar, SERIES[k])}>
                  {x.values.map((v, i) => {
                    if (v === null) return null;
                    // A known 0 keeps a hair of ink on the base line; an unknown value draws nothing.
                    const top = Math.min(y(v), zero);
                    const h = Math.max(1, Math.abs(y(v) - zero));
                    return <rect key={i} x={places[i]! + barOffset(k, count, bar)} width={bar} y={v >= 0 ? Math.min(top, zero - 1) : zero} height={h} />;
                  })}
                </g>
              ))
              : data.series.map((x, k) => ({ x, k })).reverse().map(({ x, k }) => {
                const last = x.values.findLastIndex((v) => v !== null);
                const alone = runsOf(x.values).filter((r) => r.from === r.to && r.from !== last);
                return (
                  <g key={x.id} className={cx(s.line, SERIES[k])}>
                    {count === 1 && scale.from <= 0 && scale.to >= 0 && <path className={s.wash} d={areaPath(x.values, places, y, zero)} />}
                    <path className={s.stroke} d={linePath(x.values, places, y)} />
                    {alone.map((r) => <circle key={r.from} className={s.dot} cx={places[r.from]} cy={y(x.values[r.from]!)} r={DOT / 2} />)}
                    {point === null && last >= 0 && <circle className={s.dot} cx={places[last]} cy={y(x.values[last]!)} r={DOT} />}
                    {point !== null && x.values[point] !== null && <circle className={s.dot} cx={places[point]} cy={y(x.values[point]!)} r={DOT} />}
                  </g>
                );
              })}
          </svg>
          {point !== null && (
            <div className={cx(s.tip, corner.cut)} data-chart-tip="" data-placement={(places[point]! > w / 2) === (document.documentElement.dir === 'rtl') ? 'right' : 'left'} style={places[point]! > w / 2 ? { insetInlineEnd: w - places[point]! + LABEL_GAP } : { insetInlineStart: places[point]! + LABEL_GAP }} aria-hidden="true">
              {mark && <span className={s.tipHead}>{mark.word}</span>}
              <span className={s.tipHead}>{words.full[point]}</span>
              {data.series.map((x, k) => (
                <span key={x.id} className={s.tipRow}>
                  {count > 1 && <span className={cx(s.keyLine, SERIES[k])} />}
                  <span className={s.tipValue}>{valueWords(x, point)}</span>
                  {count > 1 && <span className={s.tipName}>{x.name}</span>}
                </span>
              ))}
            </div>
          )}
          {under.length > 0 && (
            <div className={s.under} aria-hidden="true">
              {under.map((l) => <span key={l.key} className={cx(s.point, l.cut && s.cut)} style={{ insetInlineStart: l.start, inlineSize: l.width }}>{l.text}</span>)}
            </div>
          )}
        </div>
      </div>
      {cut}
    </div>
  );
}
