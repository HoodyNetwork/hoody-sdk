// One tile of a dashboard as a card: a number, a level, a chart, a table, a list, a state, a note, links or a page of the
// person's own computer. What is drawn is worked out in tile.read.ts, the words are in tile.words.ts; this file has the looks.
// - A tile does not know where it stands: its size comes from the card's footprint, its values from `sources`.
// - It never shows a value it does not have: while it loads, when nothing is there, when a source failed. The last good
//   values stay with their time while a newer read fails.
// - What a script answered is drawn as text only. An address outside the Hub shows its host beside the name.
// - An example (example.read.ts) stands there with the Hub's own word "Example" at the tile, and nothing in it can be pressed.
//   The word also stands before each of its values where one is met alone: in a tip, and read aloud. Its values are pale and
//   carry no verdict: no tick, no warning, no colour for good or bad.
// Terminal: Tile.term.tsx.
import { createContext, useContext, useState, type CSSProperties, type ReactNode } from 'react';
import { Button, cx, LinkButton } from '../controls/Button';
import { Link } from '../controls/Link';
import { SR_ONLY } from '../controls/SrOnly';
import { StatusPill } from '../data/Display';
import { StaticTable } from '../data/StaticTable';
import { formatDateTime, formatRelative } from '../format';
import { Icon, type IconName } from '../icons';
import { useCardFootprint, type CardFootprint } from '../layouts/footprint';
import { Widget } from '../layouts/Layouts';
import type { MenuEntry } from '../overlays/Menu';
import { openOutside } from '../states/openOutside';
import { ProgramDoor } from '../states/ProgramDoor';
import { EmptyState } from '../states/States';
import type { StateWord, Tile as TileDoc } from '../theme/v3/tiles';
import { Chart } from '../widgets/Chart';
import { emOf, figure, figureInFull, type FigureForm } from '../widgets/figures.pure';
import { WebFrame } from '../widgets/WebFrame';
import { Meter, Sparkline, WidgetList, WidgetRow } from '../widgets/Widgets';
import { shownOf } from './example.read';
import { Missing } from './Missing';
import { ownOf, pageOf, toChoose, type Body, type Cell, type ComputerLine, type DrawnRow, type TileSources } from './tile.read';
import { buttonLines, cellTime, changeWords, flaggedWords, footWords, lateWords, levelWords, namesWords, rowNeed, shareWords, STATE_TONE, STATE_WORD, stateSays, todayOf, troubleWords, useTileStrings, valueForm, type OnTileAct, type RowNeed, type TileT } from './tile.words';
import { isLined, LineTitle, TileTitle, Waiting } from './Waiting';
import s from './Tile.module.css';

export type { TileSources } from './tile.read';
export type { TileAct } from './tile.words';

export interface TileProps {
  /** The tile as the theme document holds it. */
  tile: TileDoc;
  /** Where its values come from. */
  sources: TileSources;
  /** Receives what the person asks for; without it a tile offers no such button (a picture of a dashboard). */
  onAct?: OnTileAct;
  /** An agent can be asked from here: a tile without its source offers that too. */
  canAsk?: boolean;
  /** `strip`: a number, state, note or row of buttons is one line across the page. `compact`: a number or meter has its
   *  title and value on one line. Any other tile, and one without its values, is drawn as always. */
  shape?: 'strip' | 'compact';
  /** Tiles that wait for one choice ask for it once: the title of the tile that asks for this entry, or undefined when it is
   *  this one's to ask. */
  waitsFor?: (own: string) => string | undefined;
}

const STATE_ICON: Record<StateWord, IconName> = { fine: 'check-circle', look: 'warn', down: 'error' };

/** The plot's height that fills the body of a card of each size (footprint.ts FOOTPRINT_BODY without its padding, the
 *  axis words and the room above the highest value); a card without a size gets the middle one. */
const PLOT: Record<CardFootprint, number> = { xs: 72, s: 164, m: 244, l: 284, xl: 284, full: 284 };
const LEGEND_LINE = 24;
const FOOT_LINE = 40;

/** The room the large letters need (Tile.module.css .digits). `more`: what stands before them, in em. */
const roomFor = (text: string, more = 0) => ({ '--room': Math.max(1, emOf(text) + more) }) as CSSProperties;

/** Whether what is drawn here is an example: then no value of it is read aloud or shown in a tip without the Hub's word. */
const InExample = createContext(false);
/** Words as they are read aloud and stand in a tip: "Example: 17" in an example, else as they are. */
function useAloud(): (words: string) => string {
  const t = useTileStrings();
  const example = useContext(InExample);
  return (words) => (example ? t('example.value', { value: words }) : words);
}
/** What is drawn, with `words` for it to be read aloud in an example. */
function Said({ words, children }: { words: string; children: ReactNode }) {
  const example = useContext(InExample);
  const aloud = useAloud();
  return example ? <><span aria-hidden="true">{children}</span><span className={SR_ONLY}>{aloud(words)}</span></> : <>{children}</>;
}

/** A figure drawn large, its unit small beside it. A shortened one is read out with every digit. `look`: it counts what is
 *  broken, so it carries the warning's sign and word. */
function Figure({ v, form, look }: { v: number; form: FigureForm; look?: boolean }) {
  const t = useTileStrings();
  const aloud = useAloud();
  if (look) return <span className={s.flagged}><Icon name="warn" size="sm" className={s.look} /><span className={SR_ONLY}>{t(STATE_WORD.look)}</span><Figure v={v} form={form} /></span>;
  const apart = form.as === 'number' && form.unit !== '';
  const shown = figure(v, apart ? { ...form, unit: '' } : form);
  const full = aloud(figureInFull(v, form));
  return (
    <span className={s.figure} title={full} style={roomFor(shown)}>
      <span aria-hidden="true" className={s.digits}>{shown}</span>
      {apart && <span aria-hidden="true" className={s.unit}>{form.unit}</span>}
      <span className={SR_ONLY}>{full}</span>
    </span>
  );
}

function Change({ body }: { body: Extract<Body, { b: 'number' }> }) {
  const t = useTileStrings();
  const { change } = body;
  if (!change) return null;
  return (
    <span className={cx(s.change, change.good === true && s.good, change.good === false && s.bad)}>
      {change.by !== 0 && <Icon name={change.by > 0 ? 'arrow-up' : 'arrow-down'} size="sm" />}
      <span><Said words={changeWords(t, body)}>{changeWords(t, body)}</Said></span>
    </span>
  );
}

/** Three columns and more. */
const isWide = (size: CardFootprint | undefined) => size === 'l' || size === 'xl' || size === 'full';

/** How many names stand behind a count of what is broken; the others are counted. In a row of a table there is room for two. */
const NAMES_MOST = 4;
const NAMES_IN_ROW = 2;

/** A number under its title; over three columns and more its line takes all the height that is free. */
function NumberBody({ body, title }: { body: Extract<Body, { b: 'number' }>; title: string }) {
  const t = useTileStrings();
  const size = useCardFootprint();
  const line = body.line?.filter((v): v is number => v !== null) ?? [];
  const wide = isWide(size);
  return (
    <div className={s.number}>
      <Figure v={body.v} form={valueForm(body)} look={body.look} />
      {body.names && <span className={s.says}>{namesWords(t, body.names, NAMES_MOST)}</span>}
      <Change body={body} />
      {line.length > 1 && <span className={cx(s.trend, wide && s.trendWide)}><Sparkline points={line} near label={t('line', { title })} className={s.spark} /></span>}
    </div>
  );
}

function Bar({ body, title }: { body: Extract<Body, { b: 'meter' }>; title: string }) {
  const t = useTileStrings();
  return <Meter value={body.pct} tone={body.tone} size="fill" label={t('meter.label', { title, value: figureInFull(body.v, valueForm(body)), most: figureInFull(body.most, body.form) })} words={levelWords(t, body)} className={s.bar} />;
}

/** `whole`: the full length is not said elsewhere in the tile, so it stands here ("of 8 GB · 83.8%, high"). */
function Share({ body, whole }: { body: Extract<Body, { b: 'meter' }>; whole?: boolean }) {
  const t = useTileStrings();
  const words = shareWords(t, body, whole);
  if (words === '') return null;
  return (
    <span className={s.share}>
      {body.tone !== 'neutral' && <Icon name="warn" size="sm" className={body.tone === 'danger' ? s.bad : s.look} />}
      <Said words={words}>{words}</Said>
    </span>
  );
}

function MeterBody({ body, title }: { body: Extract<Body, { b: 'meter' }>; title: string }) {
  const t = useTileStrings();
  return (
    <div className={s.meter}>
      <div className={s.level}>
        <Figure v={body.v} form={valueForm(body)} />
        {body.form.as !== 'percent' && <span className={s.of}>{t('meter.of', { most: figureInFull(body.most, body.form) })}</span>}
      </div>
      <Bar body={body} title={title} />
      <Share body={body} />
    </div>
  );
}

/** A tile that has its title and its value on one line: a strip across the page, or a small gauge with its bar below. */
type Lined = Extract<Body, { b: 'number' | 'meter' | 'state' | 'note' | 'buttons' }>;
function lined(body: Body | null, shape: TileProps['shape']): Lined | null {
  if (!body || !shape) return null;
  if (shape === 'strip') return body.b === 'number' || body.b === 'state' || body.b === 'note' || body.b === 'buttons' ? body : null;
  return body.b === 'meter' || (body.b === 'number' && !body.change && !body.line) ? body : null;
}
function LineBody({ body, title, label, mark, strip, page, onAct, waitsFor }: { body: Lined; title: string; /** What its parts are called to a screen reader. */ label: string; mark: ReactNode; strip: boolean; page: string | null; onAct?: OnTileAct; waitsFor?: TileProps['waitsFor'] }) {
  const t = useTileStrings();
  return (
    <div className={cx(s.lined, strip && s.strip)}>
      <div className={s.oneLine}>
        <LineTitle title={title} page={strip ? null : page} />
        {mark}
        <div className={s.lineValue}>
          {body.b === 'number' && <><Figure v={body.v} form={valueForm(body)} look={body.look} />{body.names && <span className={s.says}>{namesWords(t, body.names, NAMES_IN_ROW)}</span>}<Change body={body} /></>}
          {body.b === 'meter' && <Figure v={body.v} form={valueForm(body)} />}
          {body.b === 'state' && <StateBody body={body} />}
          {body.b === 'note' && <p className={s.note}>{body.text}</p>}
          {body.b === 'buttons' && <ButtonsBody body={body} onAct={onAct} waitsFor={waitsFor} />}
        </div>
        {strip && page !== null && <LinkButton href={page} size="sm" variant="secondary" iconEnd="arrow-right" aria-label={t('open.tile', { title })}>{t('open.hub')}</LinkButton>}
      </div>
      {body.b === 'meter' && <Bar body={body} title={label} />}
      {body.b === 'meter' && <Share body={body} whole />}
    </div>
  );
}

function TableCell({ cell }: { cell: Exclude<Cell, { as: 'text' }> }) {
  const t = useTileStrings();
  const aloud = useAloud();
  if (cell.as === 'figure') {
    const shown = <span className={s.whole} title={aloud(figureInFull(cell.v, cell.form))}>{figure(cell.v, cell.form)}</span>;
    if (!cell.look) return shown;
    const { count, names } = flaggedWords(t, cell, NAMES_IN_ROW);
    return (
      <span className={s.flagged}>
        <Icon name="warn" size="sm" className={s.look} /><span className={SR_ONLY}>{t(STATE_WORD.look)}</span>{count && shown}
        {names && <span className={count ? s.none : undefined}>{names}</span>}
      </span>
    );
  }
  if (cell.as === 'trouble') return <span className={s.none}>{troubleWords(t, cell.why).title}</span>;
  if (cell.as === 'time') return <time className={s.whole} dateTime={cell.day ?? new Date(cell.at).toISOString()} title={aloud(cell.day === undefined ? formatDateTime(cell.at) : cellTime(cell))}>{cellTime(cell)}</time>;
  if (cell.as === 'state') return <StatusPill tone={cell.tone ? STATE_TONE[cell.tone] : 'neutral'}>{stateSays(t, cell.tone, cell)}</StatusPill>;
  return <span className={s.none}><span aria-hidden="true">–</span><span className={SR_ONLY}>{t('cell.none')}</span></span>;
}

/** What stands at the end of a list's row. */
function besideOf(t: TileT, r: DrawnRow): string {
  return [r.web?.host, r.at !== undefined ? formatRelative(r.at) : '', stateSays(t, r.state, r)].filter(Boolean).join(' · ');
}

function cellText(t: TileT, c: Cell): string {
  switch (c.as) {
    case 'text': return c.text;
    case 'figure': { const { count, names } = flaggedWords(t, c, NAMES_IN_ROW); return [count, names].filter(Boolean).join('  '); }
    case 'time': return cellTime(c);
    case 'state': return stateSays(t, c.tone, c);
    case 'trouble': return troubleWords(t, c.why).title;
    case 'none': return '–';
  }
}

/** How many lines a list or a table has and how wide its widest is, in em: on a wall its letters are as large as both allow
 *  (TileBoard.module.css). */
function linesOf(t: TileT, body: Extract<Body, { b: 'list' | 'table' | 'computers' }>, needs: (r: ComputerLine) => RowNeed | null): CSSProperties {
  const widest = (texts: readonly string[]): number => Math.max(0, ...texts.map(emOf));
  // 2 em for a row's mark and gaps, 1.5 em between two columns; a column's head has smaller letters.
  const columnsOf = (heads: readonly string[], rows: readonly (readonly Cell[])[]): number =>
    heads.reduce((sum, head, i) => sum + 1.5 + Math.max(0.7 * emOf(head), widest(rows.map((r) => cellText(t, r[i]!)))), 0);
  const across = ((): number => {
    if (body.b === 'list') return 2 + widest(body.rows.map((r) => [r.name, r.small ?? '', besideOf(t, r)].filter(Boolean).join('  ')));
    if (body.b === 'table') return columnsOf(body.columns.map((c) => c.head), body.rows);
    const said = body.rows.map((r) => { const n = needs(r); return n ? [n.words, n.choose ?? ''].join('  ') : ''; });
    return 1.5 + widest(body.rows.map((r) => r.name)) + Math.max(widest(said), columnsOf(body.reads.map((x) => t(`read.${x}`)), body.rows.flatMap((r) => ('cells' in r ? [r.cells] : []))));
  })();
  const more = body.b !== 'computers' && body.more > 0 ? 1 : 0;
  return { '--down': Math.max(1, body.rows.length + (body.b === 'list' ? 0 : 1) + more), '--across': Math.ceil(across) } as CSSProperties;
}

/** Computers one below the other, each with the same values. A row without them says why, with the way on. */
function ComputersBody({ body, title, needs, onAct }: { body: Extract<Body, { b: 'computers' }>; title: string; needs: (r: ComputerLine) => RowNeed | null; onAct?: OnTileAct }) {
  const t = useTileStrings();
  const restOf = (r: ComputerLine): ReactNode => {
    const n = needs(r);
    if (!n) return t('read.wait');
    return (
      <span className={s.needs}>
        <span className={s.quiet}>{n.words}</span>
        {n.choose && onAct && <Button size="sm" variant="secondary" literal icon="link" onPress={() => onAct({ act: 'choose', own: r.own })}>{n.choose}</Button>}
        {n.again && onAct && <Button size="sm" variant="secondary" onPress={() => onAct({ act: 'again', own: [r.own] })}>{t('again')}</Button>}
      </span>
    );
  };
  return (
    <StaticTable
      label={title}
      wideFirst
      stack
      columns={[{ id: 'name', label: t('read.name') }, ...body.reads.map((x) => ({ id: x, label: t(`read.${x}`), ...(x === 'state' ? {} : { align: 'end' as const }) }))]}
      rows={body.rows.map((r) => {
        const late = 'cells' in r && r.late ? lateWords(t, r.at, r.late) : '';
        const name = (
          <>
            {onAct && r.to ? <Link href={r.to}><bdi>{r.name}</bdi></Link> : <Said words={r.name}><bdi>{r.name}</bdi></Said>}
            {late && <span className={s.rowLate}>{late}</span>}
          </>
        );
        return { id: r.id, cells: [name, ...('cells' in r ? r.cells.map((c, k) => (c.as === 'text' ? c.text : <TableCell key={k} cell={c} />)) : [])], ...('cells' in r ? {} : { rest: restOf(r) }) };
      })}
    />
  );
}

/** The Hub's word at the row of a plan that is today's (tile.words.ts todayOf). */
const Today = () => <>{' '}<span className={s.today}>{useTileStrings()('today')}</span></>;
const NO_DAY: ReadonlySet<number> = new Set();
/** Which rows are today's. None in an example: a name beside "Today" would be taken for the one who comes today. */
const useToday = (body: Extract<Body, { b: 'table' | 'list' }>): ReadonlySet<number> => (useContext(InExample) ? NO_DAY : todayOf(body));

/** Rows of the person's own data. The first cell heads its row, so in an example it carries the word for the whole row. */
function TableBody({ body, title }: { body: Extract<Body, { b: 'table' }>; title: string }) {
  const t = useTileStrings();
  const now = useToday(body);
  // A clock time or a short number stays in one piece; any other text breaks as the table breaks it.
  const drawn = (c: Cell, k: number): ReactNode => (c.as !== 'text' ? <TableCell key={k} cell={c} /> : /^[\d:.,+-]{1,8}$/.test(c.text) ? <span key={k} className={s.whole}>{c.text}</span> : c.text);
  const example = useContext(InExample);
  const head = (c: Cell, i: number): ReactNode => (example || now.has(i) ? <><Said words={cellText(t, c)}>{drawn(c, 0)}</Said>{now.has(i) && <Today />}</> : drawn(c, 0));
  // The columns share the room by their widest text: a column of clock times takes little, one long sentence not everything.
  const partOf = (k: number): number => {
    const today = k === 0 && now.size > 0 ? emOf(t('today')) + 1 : 0;
    const widest = Math.max(0.7 * emOf(body.columns[k]!.head), ...body.rows.map((r) => emOf(cellText(t, r[k]!)))) + today;
    return Math.round(Math.min(16, Math.max(3, widest)) + 1);
  };
  return (
    <StaticTable
      label={title}
      wideFirst
      stack={body.columns.length > 3}
      columns={body.columns.map((c, k) => ({ id: c.id, label: c.head, part: partOf(k), ...(c.end ? { align: 'end' as const } : {}) }))}
      rows={body.rows.map((r, i) => ({ id: String(i), cells: r.map((c, k) => (k === 0 ? head(c, i) : drawn(c, k))), ...(now.has(i) ? { now: true } : {}) }))}
    />
  );
}

function ListBody({ body, title }: { body: Extract<Body, { b: 'list' }>; title: string }) {
  const t = useTileStrings();
  const now = useToday(body);
  return (
    <WidgetList label={title}>
      {body.rows.map((r, i) => {
        const beside = besideOf(t, r);
        // The space keeps two words two: in a script whose letters join (Arabic) the first one's last letter joined the next.
        const name = <><span className={s.named}>{r.name}</span>{r.small && <>{' '}<span className={s.small}>{r.small}</span></>}</>;
        return (
          <WidgetRow
            key={r.id}
            wraps
            className={now.has(i) ? s.now : undefined}
            label={<><Said words={[r.name, r.small].filter(Boolean).join(' ')}>{name}</Said>{now.has(i) && <Today />}</>}
            href={r.to ?? r.web?.url}
            tone={r.state ? STATE_TONE[r.state] : undefined}
            meta={beside || undefined}
          />
        );
      })}
    </WidgetList>
  );
}

/** Links: rows in a small tile, large buttons side by side from size `m` on. One that leaves the Hub shows its host. */
function LinksBody({ body, title }: { body: Extract<Body, { b: 'links' }>; title: string }) {
  const size = useCardFootprint();
  if (size === undefined || size === 'xs' || size === 's') {
    return (
      <WidgetList label={title}>
        {body.links.map((l) => <WidgetRow key={l.id} wraps label={l.name} href={l.to ?? l.web?.url} icon={l.web ? 'external' : 'arrow-right'} meta={l.web?.host} />)}
      </WidgetList>
    );
  }
  return (
    <ul className={s.doors} style={{ '--door': Math.ceil(Math.max(0, ...body.links.map((l) => emOf([l.name, l.web?.host].filter(Boolean).join('  '))))) } as CSSProperties} aria-label={title}>
      {body.links.map((l) => {
        const href = l.to ?? l.web?.url;
        return href === undefined ? null : (
          <li key={l.id}>
            <LinkButton href={href} variant="secondary" icon={l.web ? undefined : 'arrow-right'} literal shrink className={s.door}>
              {l.name}{l.web && <>{' '}<span className={s.small}>{l.web.host}</span></>}
            </LinkButton>
          </li>
        );
      })}
    </ul>
  );
}

function StateBody({ body }: { body: Extract<Body, { b: 'state' }> }) {
  const t = useTileStrings();
  const word = stateSays(t, body.tone, body);
  return (
    <div className={s.state}>
      {/* 1 em more: the sign before the word and the gap between them. */}
      <span className={s.word} style={roomFor(word, body.tone ? 1 : 0)}>
        {body.tone && <Icon name={STATE_ICON[body.tone]} size="lg" className={body.tone === 'fine' ? s.good : body.tone === 'look' ? s.look : s.bad} />}
        <span className={s.digits}><Said words={word}>{word}</Said></span>
      </span>
      {body.says && <span className={s.says}><Said words={body.says}>{body.says}</Said></span>}
    </div>
  );
}

/** The buttons, one under the other; how a press ended stands beside its button. In a preview none can be pressed, and it says so. */
function ButtonsBody({ body, onAct, waitsFor }: { body: Extract<Body, { b: 'buttons' }>; onAct?: OnTileAct; waitsFor?: TileProps['waitsFor'] }) {
  const t = useTileStrings();
  return (
    <ul className={s.buttons}>
      {buttonLines(t, body.buttons, onAct !== undefined, waitsFor).map((x) => {
        if ('needs' in x) {
          const { choose } = x;
          return (
            <li key={x.id} className={s.press}>
              {choose && <Button size="sm" variant="secondary" literal icon="link" onPress={() => onAct?.({ act: 'choose', own: choose.own })}>{choose.words}</Button>}
              <span className={s.quiet}>{x.needs}</span>
            </li>
          );
        }
        const { b, words, settle } = x;
        const { to, url } = b.is;
        return (
          <li key={x.id} className={s.press}>
            {to && onAct ? <LinkButton size="sm" variant="secondary" literal href={to}>{words}</LinkButton>
              : url && onAct ? <Button size="sm" variant="secondary" literal icon="external" onPress={() => openOutside(url)}>{words}</Button>
                : <Button size="sm" variant="secondary" literal isDisabled={x.off} onPress={() => onAct?.({ act: 'do', own: b.own, do: b.act })}>{words}</Button>}
            <span className={cx(s.quiet, x.bad && s.bad)} role="status">{x.beside}</span>
            {settle && onAct && (
              <span className={s.settle}>
                {settle.check && <Button size="sm" variant="secondary" onPress={() => onAct({ act: 'check', own: b.own, do: b.act })}>{t('held.check')}</Button>}
                <Button size="sm" variant="secondary" onPress={() => onAct({ act: 'forget', own: b.own, do: b.act, hold: settle.id })}>{t('held.forget')}</Button>
              </span>
            )}
          </li>
        );
      })}
      {!onAct && <li className={s.quiet}>{t('last.preview')}</li>}
    </ul>
  );
}

function ChartBody({ body, title, asTable, plot }: { body: Extract<Body, { b: 'chart' }>; title: string; asTable: boolean; plot: number }) {
  const t = useTileStrings();
  const example = useContext(InExample);
  const aloud = useAloud();
  return <Chart label={title} kind={body.kind} series={body.series.map((x) => ({ ...x, name: x.name || title }))} times={body.times} labels={body.labels} form={body.form} height={plot - (body.series.length > 1 ? LEGEND_LINE : 0)} fill mark={example ? { word: t('example'), of: aloud } : undefined} table={asTable} />;
}

function BodyOf({ body, title, asTable, plot, needs, onAct, waitsFor }: { body: Body; title: string; asTable: boolean; plot: number; needs: (r: ComputerLine) => RowNeed | null; onAct?: OnTileAct; waitsFor?: TileProps['waitsFor'] }): ReactNode {
  switch (body.b) {
    case 'buttons': return <ButtonsBody body={body} onAct={onAct} waitsFor={waitsFor} />;
    case 'number': return <NumberBody body={body} title={title} />;
    case 'meter': return <MeterBody body={body} title={title} />;
    case 'chart': return <ChartBody body={body} title={title} asTable={asTable} plot={plot} />;
    case 'table': return <TableBody body={body} title={title} />;
    case 'list': return <ListBody body={body} title={title} />;
    case 'computers': return <ComputersBody body={body} title={title} needs={needs} onAct={onAct} />;
    case 'state': return <StateBody body={body} />;
    case 'note': return <p className={s.note}>{body.text}</p>;
    case 'links': return <LinksBody body={body} title={title} />;
    case 'frame': return <ProgramDoor href={body.url}><WebFrame url={body.url} name={body.name || title} fill /></ProgramDoor>;
  }
}

/** An example's values without a verdict: the words stay, but no sign and no colour says that something is fine, rising or
 *  broken where nobody has looked yet. */
function withoutVerdict(t: TileT, body: Body): Body {
  const cell = (c: Cell): Cell => (c.as === 'state' ? { as: 'state', word: stateSays(t, c.tone, c), tone: null } : c.as === 'figure' ? { as: 'figure', v: c.v, form: c.form } : c);
  switch (body.b) {
    case 'number': return { b: 'number', v: body.v, form: body.form, ...(body.atLeast ? { atLeast: true } : {}), ...(body.change ? { change: { by: body.change.by, good: null } } : {}), ...(body.line ? { line: body.line } : {}) };
    case 'meter': return { ...body, tone: 'neutral' };
    case 'state': return { ...body, word: stateSays(t, body.tone, body), tone: null };
    case 'table': return { ...body, rows: body.rows.map((r) => r.map(cell)) };
    case 'list': return { ...body, rows: body.rows.map(({ state, ...r }) => ({ ...r, ...(state ? { word: stateSays(t, state, r) } : {}) })) };
    case 'computers': return { ...body, rows: body.rows.map((r) => ('cells' in r ? { ...r, cells: r.cells.map(cell) } : r)) };
    default: return body;
  }
}

/** Draw one tile of a dashboard. */
export function Tile({ tile, sources, onAct: act, canAsk = false, shape, waitsFor }: TileProps) {
  const t = useTileStrings();
  const size = useCardFootprint();
  const [asTable, setAsTable] = useState(false);
  const { draw, example } = shownOf(tile, sources);
  // Nothing on an example can be pressed; the way to connect stands beside the tiles (pages/dashboards/host.tsx).
  const onAct = example ? undefined : act;
  // The Hub's word, from no word of the design: as text at the title, and in the name of what a screen reader jumps to.
  const mark = example ? <span className={s.example} data-tile-mark="">{t('example')}</span> : undefined;
  const label = example ? t('example.of', { title: tile.title }) : tile.title;
  const body = draw.s !== 'draw' ? null : example ? withoutVerdict(t, draw.body) : draw.body;
  const more = body && (body.b === 'table' || body.b === 'list') ? body.more : 0;
  const foot = draw.s === 'draw' && (draw.late || draw.also) ? draw : null;
  const plot = Math.max(56, PLOT[size ?? 's'] - (foot ? FOOT_LINE : 0));
  const menu: MenuEntry[] = [];
  if (body?.b === 'chart' && !example) menu.push({ id: 'view', label: t(asTable ? 'view.chart' : 'view.table'), icon: asTable ? 'hoody-overview' : 'columns', onAction: () => setAsTable((v) => !v) });
  if (body?.b === 'frame') menu.push({ id: 'open', label: t('open.page'), icon: 'external', onAction: () => openOutside(body.url) });
  const line = lined(body, shape);
  const rows = body?.b === 'list' || body?.b === 'table' || body?.b === 'computers' ? body : undefined;
  const needs = (r: ComputerLine): RowNeed | null => (body?.b === 'computers' ? rowNeed(t, r, body.rows, onAct !== undefined, waitsFor) : null);
  // One value takes one line, so the box that asks what stands behind it does too, with what a press does below.
  const oneValue = 'number' in tile || 'meter' in tile || 'state' in tile;
  const ask = draw.s === 'no' && onAct ? toChoose(draw.why) : null;
  const connects = draw.s === 'no' && ask && oneValue && size !== 'xs' && waitsFor?.(ask.id) === undefined ? troubleWords(t, draw.why).body : undefined;
  // In a preview nothing leads away from what is looked at.
  const page = onAct ? pageOf(tile, sources) : null;
  return (
    <Widget className={cx(s.card, example && s.sample)} title={line || (draw.s === 'loading' && isLined(tile, shape)) ? undefined : <TileTitle title={tile.title} page={page} />} actions={line ? undefined : mark} menu={menu.length ? menu : undefined} flush={body?.b === 'frame'}>
      <InExample.Provider value={example}>
      <div className={s.tile} data-kit="tile" data-kind={body?.b} data-example={example ? '' : undefined}>
        {draw.s === 'loading' && <Waiting tile={tile} shape={shape} wide={isWide(size)} plot={plot} />}
        {draw.s === 'empty' && <EmptyState size="compact" title={t('empty')} />}
        {draw.s === 'no' && <Missing why={draw.why} tile={tile} small={size === 'xs'} line={oneValue} canAsk={canAsk} onAct={onAct} waitsFor={waitsFor} />}
        {line && <LineBody body={line} title={tile.title} label={label} mark={mark} strip={shape === 'strip'} page={page} onAct={onAct} waitsFor={waitsFor} />}
        {connects && <p className={s.quiet}>{connects}</p>}
        {body && !line && <div className={cx(s.main, body.b === 'list' && s.goesOver)} data-lines={rows ? '' : undefined} style={rows && linesOf(t, rows, needs)}><BodyOf body={body} title={label} asTable={asTable && !example} plot={plot} needs={needs} onAct={onAct} waitsFor={waitsFor} /></div>}
        {more > 0 && <p className={s.quiet}>{t('more', { count: more })}</p>}
        {foot && (
          <div className={cx(s.foot, foot.late && s.goesOver)} role="status">
            {(foot.late || foot.also?.w !== 'part') && <Icon name="warn" size="sm" className={s.look} />}
            <span className={s.footWords}>{footWords(t, foot)}</span>
            {foot.late && onAct && <Button size="sm" variant="secondary" onPress={() => onAct({ act: 'again', own: ownOf(tile) })}>{t('again')}</Button>}
          </div>
        )}
      </div>
      </InExample.Provider>
    </Widget>
  );
}
