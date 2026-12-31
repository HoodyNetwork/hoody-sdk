// The computers as cells in two columns of the panel, each made as a line of the lists above: sign, name, how it stands. A cell leads to its computer; one that
// is off is started or resumed right there. What does not fit stands behind "All 8", on a phone too: only whole cells show.
import { Button, Icon, Link, usePageLink, useShellData, useStrings } from '@kit';
import { ComputerSign } from '@kit/data/ComputerSign';
import nameStrings from '@kit/data/UnreadComputers.strings.en.json';
import { ThingHover, useComputerPlaces, useComputerThing } from '@kit/thing';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { links as computerPages } from '../../computers/links';
import cardStrings from '../../computers/parts/inside/all/card/strings.en.json';
import { contextState } from '../logic';
import type { YardPlace } from '../parts/useYard';
import stageStrings from '../stage/strings.en.json';
import homeStrings from '../strings.en.json';
import { Sect } from './pieces';
import strings from './strings.en.json';
import s from './computersRow.module.css';

/** 'silent': it runs, and its agent gave no answer when it was asked for its Bots; the top bar says the same. */
type Light = 'on' | 'silent' | 'soon' | 'bad' | 'off';
const lightOf = ({ computer: c, state }: YardPlace): Light => (c.running ? (state === 'failed' ? 'silent' : 'on') : c.state === 'starting' ? 'soon' : /danger|warn/.test(contextState(c.displayState).tone) ? 'bad' : 'off');
const RANK: Readonly<Record<Light, number>> = { bad: 1, silent: 2, on: 3, soon: 4, off: 5 };
/** More failed ones than this stand as one piece with their number: they never fill the row. */
const FAILED_ALONE = 2;
/** Rows of cells at most (computersRow.module.css, the same number). */
const ROWS = 4;

export interface ComputersRowProps {
  places: readonly YardPlace[];
  /** The id of the computer in use. */
  inUse: string | undefined;
  /** What is said of these computers, under them. */
  children?: ReactNode;
}

/** The one in use stands first; then those in trouble, those that run, that start, and last those that are off. */
export function ComputersRow({ places, inUse, children }: ComputersRowProps) {
  const t = useStrings(strings);
  const c = useStrings(cardStrings);
  const h = useStrings(homeStrings);
  const all = usePageLink('computers');
  const rank = (p: YardPlace) => (p.computer.id === inUse ? 0 : RANK[lightOf(p)]);
  const sorted = [...places].sort((x, y) => rank(x) - rank(y));
  const failed = sorted.filter((p) => rank(p) === RANK.bad);
  const many = failed.length > FAILED_ALONE ? failed.length : 0;
  const list = many ? sorted.filter((p) => rank(p) !== RANK.bad) : sorted;
  // Where the piece for all failed ones stands: right after the one in use.
  const at = many ? list.filter((p) => rank(p) < RANK.bad).length : -1;
  const allFailed = failed.every((p) => p.computer.displayState === 'failed');
  const [row, fits, rows] = useFits(`${many} ${allFailed} ${list.map((p) => p.computer.id).join()}`);
  if (places.length === 0) return null;
  const pieces = list.map((p, i) => <Piece key={p.computer.id} place={p} out={i + (many && i >= at ? 1 : 0) >= fits} />);
  if (many) {
    pieces.splice(at, 0, (
      <li key="failed" className={s.piece} data-light="bad" inert={at >= fits} data-out={at >= fits ? '' : undefined}>
        <Link variant="plain" className={s.link} href={computerPages.problems}>
          <span className={s.state}>
            <span className={s.dot} aria-hidden="true" />
            {/* This counts the ones of this row; the part Needs you counts the whole list and the ended ones too. One in a state the Hub does
                not know only needs a look: it is never called failed. */}
            <span className={s.word}>{allFailed ? c('failed', { count: many }) : h('needs.computers', { count: many })}</span>
          </span>
        </Link>
      </li>
    ));
  }
  return (
    <Sect title={t('computers')} way={all && places.length > 1 && <Link variant="plain" className={s.all} href={all.href}>{t('computers.all', { count: places.length })}<Icon name="chevron-right" size="sm" /></Link>}>
      <ul ref={row} className={s.row} aria-label={t('computers')} style={{ gridTemplateRows: `repeat(${rows}, 44px)` }}>{pieces}</ul>
      {children}
    </Sect>
  );
}

function Piece({ place: { computer: c }, place, out }: { place: YardPlace; /** It has no room: not seen and not reached. */ out: boolean }) {
  const h = useStrings(homeStrings);
  const n = useStrings(nameStrings);
  const g = useStrings(stageStrings);
  const listed = useShellData().computers.find((x) => x.id === c.id);
  const card = useComputerThing()(listed);
  const start = useComputerPlaces()(listed ?? { id: c.id, name: c.name }).find((x) => x.id === 'start');
  const light = lightOf(place);
  const word = light === 'silent' ? g('shelf.lost') : h(contextState(c.displayState).key);
  const link = (
    <Link variant="plain" className={s.link} href={computerPages.item(c.handle)}>
      <ComputerSign color={listed?.color} size={20} off={!c.running} />
      <bdi className={s.name}>{c.name}</bdi>
      <span className={s.state}>
        <span className={s.dot} aria-hidden="true" />
        <span className={s.word}>{word}</span>
      </span>
    </Link>
  );
  return (
    <li className={s.piece} data-light={light} inert={out} data-out={out ? '' : undefined}>
      {card ? <ThingHover thing={card}>{link}</ThingHover> : link}
      {start && <Button variant="secondary" size="xs" onPress={() => start.onPress?.()} aria-label={n('on', { action: start.label, name: c.name })}>{start.label}</Button>}
    </li>
  );
}

/** How many cells have room, and in how many rows. The browser lays them out; those below the last row stand at its foot, without height. */
function useFits(of: string): [React.RefObject<HTMLUListElement | null>, number, number] {
  const ref = useRef<HTMLUListElement>(null);
  const [fits, setFits] = useState({ cells: Number.POSITIVE_INFINITY, rows: ROWS });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const look = () => {
      const cells = el.children.length;
      const across = Math.max(1, getComputedStyle(el).gridTemplateColumns.split(' ').length);
      const next = { cells: cells > across * ROWS ? across * ROWS : Number.POSITIVE_INFINITY, rows: Math.min(ROWS, Math.ceil(cells / across)) };
      setFits((was) => (was.cells === next.cells && was.rows === next.rows ? was : next));
    };
    look();
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => watch.disconnect();
  }, [of]);
  return [ref, fits.cells, fits.rows];
}
