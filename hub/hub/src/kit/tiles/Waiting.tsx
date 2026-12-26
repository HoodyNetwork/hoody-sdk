// A tile whose value is on its way: quiet blocks where its value, its line, its rows will stand, drawn at once and with the
// real parts' own classes, so the card already has the height it keeps. What only the answer knows (how many rows) is
// taken from what the tile asks for. Read out once as "Loading…".
import type { ReactNode } from 'react';
import { cx } from '../controls/Button';
import { Link } from '../controls/Link';
import { Icon } from '../icons';
import { Heading } from '../layouts/anatomy/Heading';
import { LoadingNote } from '../states/States';
import type { Tile as TileDoc } from '../theme/v3/tiles';
import { fitsLine } from './shapes';
import s from './Tile.module.css';

/** The shape a tile will be drawn in, told by its document alone (Tile.tsx `lined` tells it by the answer). */
export function isLined(tile: TileDoc, shape: 'strip' | 'compact' | undefined): boolean {
  if (shape === 'strip') return 'number' in tile || 'state' in tile || 'actions' in tile;
  return shape === 'compact' && fitsLine(tile);
}

/** A computer's load is a share already: it has no "of 8 GB" under it. */
const isShare = (tile: Extract<TileDoc, { meter: unknown }>): boolean =>
  tile.meter.as === 'percent' || (tile.meter.as === 'default' && 'computer' in tile.meter.reads && tile.meter.reads.reads === 'cpu');

/** One block in the place of a word: as high as the letters around it, as wide as `words` says. */
const Blank = ({ size }: { size: 'short' | 'middle' | 'long' }) => <span className={cx(s.blank, s[size])}>{'\u00a0'}</span>;
const FigureBlank = () => <span className={s.digits}><Blank size="short" /></span>;
const rowsOf = (n: number, cap: number) => Array.from({ length: Math.min(n, cap) }, (_, i) => <span key={i} className={s.rowBlank}><Blank size={i % 2 ? 'middle' : 'long'} /></span>);

function blocksOf(tile: TileDoc, wide: boolean, plot: number): ReactNode {
  if ('number' in tile) {
    return (
      <div className={s.number}>
        <FigureBlank />
        {tile.number.before !== 'none' && <span className={s.change}><Blank size="middle" /></span>}
        {tile.number.line !== 'none' && <span className={cx(s.trend, wide && s.trendWide)}><span className={cx(s.spark, s.plotBlank)} /></span>}
      </div>
    );
  }
  if ('meter' in tile) {
    return (
      <div className={s.meter}>
        <div className={s.level}><FigureBlank /></div>
        <span className={cx(s.barBlank, s.bar)} />
        {!isShare(tile) && <span className={s.share}><Blank size="middle" /></span>}
      </div>
    );
  }
  if ('state' in tile) return <div className={s.state}><FigureBlank />{tile.state.says !== 'none' && <span className={s.says}><Blank size="long" /></span>}</div>;
  if ('table' in tile) return <div className={s.rowsBlank}>{rowsOf(tile.table.show + 1, 12)}</div>;
  if ('computers' in tile) return <div className={s.rowsBlank}>{rowsOf(tile.computers.rows.length + 1, 12)}</div>;
  if ('list' in tile) return <div className={s.rowsBlank}>{rowsOf(tile.list.show, 12)}</div>;
  if ('actions' in tile) return <div className={s.buttons}>{tile.actions.buttons.map((b, i) => <span key={i} className={s.rowBlank}><Blank size="middle" /></span>)}</div>;
  return <span className={s.plotBlank} style={{ blockSize: plot }} />;
}

/** The title over a tile. `page`: the page of the Hub its value comes from; the title is then the link to it, and a press
 *  anywhere on the card that no other control takes follows it. */
export function TileTitle({ title, page, heading = false }: { title: string; page: string | null; heading?: boolean }) {
  const name = heading ? <Heading>{title}</Heading> : title;
  if (page === null) return <bdi>{name}</bdi>;
  return (
    <Link href={page} variant="plain" className={s.goes}>
      <bdi className={s.goesName}>{name}</bdi>
      <Icon name="chevron-right" size="sm" className={s.goesSign} />
    </Link>
  );
}

/** The title of a tile that stands on one line with its value: a heading of its own, for no card's head holds it. */
export const LineTitle = ({ title, page = null }: { title: string; page?: string | null }) => (
  <div className={s.lineTitle}><TileTitle title={title} page={page} heading /></div>
);

/** The tile while it loads. `plot`: the height of a chart's drawing in this card; `wide`: a card of three columns and more. */
export function Waiting({ tile, shape, wide, plot }: { tile: TileDoc; shape?: 'strip' | 'compact'; wide: boolean; plot: number }) {
  if (!isLined(tile, shape)) {
    return (
      <div className={s.main} data-skeleton="" data-waits={'table' in tile || 'list' in tile ? 'rows' : undefined}>
        <LoadingNote />
        <div className={s.blocks} aria-hidden="true">{blocksOf(tile, wide, plot)}</div>
      </div>
    );
  }
  return (
    <div className={cx(s.lined, shape === 'strip' && s.strip)} data-skeleton="">
      <LoadingNote />
      <div className={s.oneLine}>
        <LineTitle title={tile.title} />
        <div className={s.lineValue} aria-hidden="true"><FigureBlank /></div>
      </div>
      {'meter' in tile && <span aria-hidden="true" className={cx(s.barBlank, s.lineBar)} />}
      {'meter' in tile && !isShare(tile) && <span aria-hidden="true" className={s.share}><Blank size="middle" /></span>}
    </div>
  );
}
