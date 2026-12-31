// Home widget building blocks in the terminal: titles with counts, list rows of one line (two when the parts do not
// fit), a headline number, a text sparkline (block glyphs), a progress line and the ten-block Meter. Every tone has a mark, so a level reads without colour.
import { ClipText } from '../../term/prim/TableClip';
import { cellWidth } from '@term/prim';
import { Fragment, isValidElement, useState, type ReactElement } from 'react';
import type * as Web from './Widgets';
import { Box, Text, TONE_MARK, useBoxSize, type Colour } from '../../term/prim';
import { Link } from '../controls/Link';
import { InfoLine, plainText } from '../overlays/InfoTip';
import { StatusPill, type Tone } from '../data/Display';
import { useStrings } from '../strings';
import strings from './strings.en.json';
import { scaleSteps } from './ScaleBar.pure';
import { ROW_MARK_CELLS, widgetRowFit } from './widgetRowFit';

export type { WidgetTitleProps, WidgetListProps, WidgetRowProps, WidgetStatProps, SparklineProps, WidgetProgressProps, MeterProps, ScaleBarProps } from './Widgets';

const TONE: Record<Tone, Colour> = { neutral: 'muted', ok: 'ok', warn: 'warn', danger: 'danger', info: 'blueText', accent: 'acc' };
const MARK: Record<Tone, string> = { ...TONE_MARK, accent: '◆' };

/** Terminal WidgetTitle — name a widget and align its heading controls. */
export const WidgetTitle: typeof Web.WidgetTitle = ({ children, count, note, noteTone = 'neutral' }) => (
  <Text>
    <Text colour="ink" bold>{children}</Text>
    {count !== undefined && <Text colour="muted"> {count}</Text>}
    {note !== undefined && <Text colour={TONE[noteTone]}> {noteTone === 'neutral' ? '' : `${MARK[noteTone]} `}{note}</Text>}
  </Text>
);

/** Terminal WidgetList — present a short collection inside a widget. */
export const WidgetList: typeof Web.WidgetList = ({ label, children }) => <Box dir="column" shrink={0} sem={{ role: 'list', ...(label !== undefined ? { name: label } : {}) }}>{children}</Box>;

// The label's floor in cells: a row too long for its card keeps this much of its name (all of a shorter one).
const LABEL_FLOOR = 12;

// A label given as an element (a page's own link, as the Notifications card passes) is drawn as it is, in the row's
// box: inside a Text it would put a pressable box in a text, which the terminal refuses (a text holds only text), and
// the whole card fell to its error state.
// A row whose parts do not all fit takes a second, indented line (widgetRowFit): the label and the action stay on the
// first, the meta (a date or status phrase) goes to the second, whole. The pill stays beside the label when it fits
// there and leads the second line otherwise. Only what is still too long for a line of its own is cut with "…": the
// label down to its floor first (the row's name, so the rows stay told apart), then the meta. The label's share
// stays under the engine's rounding tolerance (0.0001 of a cell): at 1 against 1000, a card starting on a half cell
// (two cards sharing an odd width) rounded the label's right edge down and lost the name's last cell ("fra…").
// The leading mark says the row's level without colour. A pill of the same tone says it already, with its own mark:
// the row then keeps the slot blank, so "✗ fra-7 … ✗ On hold" reads "fra-7 … ✗ On hold" and the names stay in one column.
export const WidgetRow: typeof Web.WidgetRow = ({ label, href, tone, meta, pill, action }) => {
  const [width, setWidth] = useState(0);
  const [pillCells, setPillCells] = useState(0);
  const [actionCells, setActionCells] = useState(0);
  const labelCells = cellWidth(typeof label === 'string' ? label : plainText(label));
  const metaCells = meta === undefined ? 0 : cellWidth(typeof meta === 'string' ? meta : plainText(meta));
  const floor = typeof label === 'string' ? Math.min(labelCells, LABEL_FLOOR) : LABEL_FLOOR;
  const fit = widgetRowFit({ width, label: labelCells, meta: metaCells, pill: pill ? pillCells : 0, action: action ? actionCells : 0 });
  const said = !!pill && pill.tone === (tone ?? 'neutral');
  const mark = <Text colour={TONE[tone ?? 'neutral']} shrink={0}>{said ? ' ' : tone && tone !== 'neutral' ? MARK[tone] : '·'}</Text>;
  const name = (
    <Box dir="row" grow={1} shrink={0.001} basis={floor} minWidth={0}>
      {href ? <Link href={href} variant="plain">{label}</Link> : typeof label === 'string' ? <ClipText text={label} colour="ink" /> : isValidElement(label) ? label : <Text colour="ink">{label}</Text>}
    </Box>
  );
  const metaBox = meta !== undefined && (
    <Box dir="row" shrink={1000} minWidth={0}>
      {typeof meta === 'string' ? <ClipText text={meta} colour="muted" grow={false} /> : <Text colour="muted" truncate>{meta}</Text>}
    </Box>
  );
  const pillBox = pill && <Box dir="row" shrink={0} onSize={(w) => setPillCells(w)}><StatusPill tone={pill.tone} dot={pill.dot}>{pill.text}</StatusPill></Box>;
  const actionBox = action ? <Box dir="row" shrink={0} onSize={(w) => setActionCells(w)}>{action}</Box> : null;
  // One tree for both shapes: the first line's Box, the name and the action keep their place and their keys, so a row
  // that goes from one line to two (a resize, a time phrase that grew) mounts nothing again and the focused action
  // keeps the focus. Only the phrase, and the pill when it cannot stay up, move to the second line.
  const two = fit.lines === 2;
  return (
    <Box dir="column" shrink={0} onSize={(w) => setWidth(w)}>
      <Box key="first" dir="row" gap={1} shrink={0} height={1}>
        <Fragment key="mark">{mark}</Fragment>
        <Fragment key="name">{name}</Fragment>
        {two ? null : <Fragment key="meta">{metaBox}</Fragment>}
        {two && !fit.pillFirst ? null : <Fragment key="pill">{pillBox}</Fragment>}
        <Fragment key="action">{actionBox}</Fragment>
      </Box>
      {two ? (
        <Box key="second" dir="row" gap={1} shrink={0} height={1} pad={{ left: ROW_MARK_CELLS }}>
          {fit.pillFirst ? null : <Fragment key="pill">{pillBox}</Fragment>}
          <Fragment key="meta">{metaBox}</Fragment>
        </Box>
      ) : null}
    </Box>
  );
};

/** Terminal WidgetStat — a figure and what it counts, read as one phrase on one line; a quiet one is not bold. The limit's bar is the
 *  web's: here the figure says it ("12 of 100"). */
export const WidgetStat: typeof Web.WidgetStat = ({ value, caption, tone = 'neutral', chart, tip, words, quiet }) => {
  const figure = <Text colour={tone === 'neutral' ? 'ink' : TONE[tone]} bold={!quiet}>{tone === 'neutral' ? '' : `${MARK[tone]} `}{value}</Text>;
  const says = <Text colour={words || quiet ? 'muted' : 'ink'}>{caption}</Text>;
  return (
    <Box dir="row" gap={2} shrink={0}>
      {/* A tip is a control beside the words, and a text holds only text: then the two are boxes in one row. */}
      <Box dir={!words && tip ? 'row' : 'column'} gap={!words && tip ? 1 : 0} grow={1}>
        {words || tip ? <>{figure}<InfoLine tip={tip} subject={plainText(caption)}>{says}</InfoLine></> : <Text>{figure} {says}</Text>}
      </Box>
      {chart ? <Box dir="column" justify="end">{chart}</Box> : null}
    </Box>
  );
};

const SPARK = '▁▂▃▄▅▆▇█';
/** The sparkline glyphs for `points` (pure): one block per point, its height on the web's own scale (min 0, max 1). */
function sparkGlyphs(points: readonly number[]): string {
  const finite = points.map((p) => (Number.isFinite(p) ? p : 0));
  const max = Math.max(...finite, 1);
  const min = Math.min(...finite, 0);
  const span = max - min || 1;
  return finite.map((p) => SPARK[Math.max(0, Math.min(7, Math.round(((p - min) / span) * 7)))]).join('');
}

/** A small line chart as block glyphs (24 points take 24 cells). Its label is drawn only where it is the chart's
 *  whole meaning; here, as on the web, it names the chart and the caption beside it says what it counts. */
export const Sparkline: typeof Web.Sparkline = ({ points, label, tone = 'neutral' }) => (
  <Text colour={tone === 'neutral' ? 'blueText' : TONE[tone]} sem={{ role: 'img', ...(label !== undefined ? { name: label } : {}) }}>{sparkGlyphs(points)}</Text>
);

const BAR = 10;
function bar(lit: number, cells = BAR): string {
  const n = Math.max(0, Math.min(cells, lit));
  return '█'.repeat(n) + '░'.repeat(cells - n);
}

/** Terminal WidgetProgress — pair a widget’s progress value with its label. */
export const WidgetProgress: typeof Web.WidgetProgress = ({ done, total, label }) => {
  const t = useStrings(strings);
  const pct = total > 0 ? Math.min(100, Math.max(0, (done / total) * 100)) : 0;
  return (
    <Box dir="row" gap={1} shrink={0}>
      <Text colour="blueText" sem={{ role: 'progressbar', name: label ?? t('progress', { done, total }), value: t('progressLabel', { done, total }) }}>{bar(Math.round(pct / 10))}</Text>
      <Text colour="muted">{t('progress', { done, total })}</Text>
    </Box>
  );
};

/** Ten blocks lit as whole blocks (10% lights one, any use above 0 at least one); warn and danger add their mark, so
 *  the level reads in mono. `fill` takes its container's width, the same share lit: nothing is drawn until that width
 *  is known (a first frame of ten blocks overran a narrower box), and under four cells the mark is left out (it would
 *  take two of them; the level's words still name warn and danger).
 *  The `fill` box is sized by its container ALONE: its flex basis is 0 and it may shrink to nothing, so the cells drawn
 *  never count as the box's content (the box clips them while a new width is being drawn). When they counted, the
 *  width became a matter of history: beside a label in a wrapping row, a bar measured in a wider row (a pane not
 *  measured yet, a terminal made narrower) no longer fitted the line, wrapped, grew to the whole line and then stayed
 *  there at every width, while the same screen opened at the final width kept bar and label on one line. The width is
 *  read with useBoxSize, so a frame is not taken as final between a measurement and the bar drawn at it.
 *  The bar stays in the flow of its box, never an absolutely placed box: placed out of flow, it was a box with no place
 *  of its own until the next layout pass (0x0 at 0,0), and a check of the screen in that gap (a busy machine's slow
 *  frame) read it as a popup cut by the boxes around it.
 *  That box sits in a one-row holder whose basis is its content (none: the box's basis is 0), so the bar takes the free
 *  width in a row and exactly one row in a column. Placed in a column itself, the box's basis of 0 was a height: a bar
 *  under its label (a server's Usage, a capacity line) took no row and was drawn over the line under it, and a
 *  min-height on it did not reach its column's own height, so the line after the bar was lost instead. */
export const Meter: typeof Web.Meter = ({ value = 0, label, tone, words, indeterminate, size = 'sm' }) => {
  const t = useStrings(strings);
  const [measured, onSize] = useBoxSize();
  const cells = size === 'fill' ? (measured?.width ?? 0) : BAR;
  const box = (node: ReactElement) => (size === 'fill'
    ? (
      <Box dir="row" grow={1} shrink={1} minWidth={0} height={1} maxHeight={1}>
        <Box dir="row" grow={1} shrink={1} basis={0} minWidth={0} height={1} onSize={onSize}>{node}</Box>
      </Box>
    )
    : node);
  if (indeterminate) return box(<Text colour="muted" sem={{ role: 'progressbar', busy: true, ...(label !== undefined ? { name: label } : {}) }}>{'▒'.repeat(cells)}</Text>);
  const v = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  const shown = tone ?? (v >= 90 ? 'danger' : v >= 75 ? 'warn' : 'neutral');
  const lit = Math.ceil((v / 100) * cells);
  const marked = shown !== 'neutral' && cells >= 4;
  const markCells = marked ? 2 : 0;
  const barCells = Math.max(0, cells - markCells);
  const litBar = Math.min(barCells, Math.ceil((v / 100) * barCells));
  // As the web's role="meter": the level in words names warn and danger for a reader (they draw alike in mono).
  const pct = v > 0 && v < 0.1 ? '<0.1' : String(Math.round(v * 10) / 10);
  const valueText = words ?? t(shown === 'danger' ? 'meterVeryHigh' : shown === 'warn' ? 'meterHigh' : 'meterValue', { pct });
  return box(
    <Text sem={{ role: 'meter', value: valueText, ...(label !== undefined ? { name: label } : {}) }}>
      <Text colour={shown === 'neutral' ? 'ink' : TONE[shown]}>{'█'.repeat(size === 'fill' ? litBar : lit)}</Text>
      <Text colour="line">{'░'.repeat(size === 'fill' ? barCells - litBar : cells - lit)}</Text>
      {marked ? <Text colour={TONE[shown]}> {MARK[shown]}</Text> : null}
    </Text>,
  );
};

/** A plan beside the others: one block per step, the lit ones full blocks in the accent's text colour, the rest
 *  light shade, so the count reads in mono too. An image named in words, as on the web. */
export const ScaleBar: typeof Web.ScaleBar = ({ value, max, label }) => {
  const { steps, lit } = scaleSteps(value, max);
  return (
    <Text sem={{ role: 'img', name: label }}>
      <Text colour="accText">{'█'.repeat(lit)}</Text>
      <Text colour="line">{'░'.repeat(steps - lit)}</Text>
    </Text>
  );
};

// As the web's flex-wrap: an action that does not fit beside the others goes to its own line, never past the card.
export const WidgetActions: typeof Web.WidgetActions = ({ children }) => <Box dir="row" wrap gap={2} shrink={0}>{children}</Box>;
