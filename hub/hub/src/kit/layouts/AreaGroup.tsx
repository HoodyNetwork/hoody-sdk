// A group in a list that stands beside or in the menu: by computer, by folder. One part for all pages, so the lists read alike.
//   AreaGroup      a head (face, name, flag, lamp, count) over its rows. A press folds it; the browser remembers that by `id`.
//   AreaGroupRow   one row: a name, and what stands at its end while the pointer or the keyboard is on it (a time).
//   AreaGroupPart  a small heading over some of the rows, for a level between (a notebook on a computer).
//   AreaRest       the quiet last line for what has nothing to show now ("3 computers are not running"), folded until pressed.
//   AreaRestRow    one line in it: face, name, state in a word, one action.
// A computer's group is ComputerGroup (kit/data/ComputerGroup.tsx), which draws the face, the flag and the lamp by itself.
import { Children, useEffect, useId, useState, type ReactNode } from 'react';
import { useRouter as useAriaRouter } from 'react-aria/private/utils/openLink';
import { Link, type PressEvent } from 'react-aria-components';
import { BarePress } from '../controls/BarePress';
import { cx } from '../controls/Button';
import { SR_ONLY } from '../controls/SrOnly';
import { Icon } from '../icons';
import { Lamp, type LampState } from '../chat/Lamp';
import { ListFlag } from '../controls/useFlagPlace';
import { useHoverTip } from '../overlays/hoverTip';
import { Tooltip } from '../overlays/Popover';
import { PointFace } from '../PointSign';
import { ThingHover, type ThingCardProps } from '../thing/Thing';
import { useStoredPaneFlag } from './paneWidth';
import type { useNear } from './useNear';
import s from './AreaGroup.module.css';

export interface AreaGroupProps {
  /** Its name in the browser's memory: "notes.<computer id>". */
  id: string;
  name: string;
  /** The name as it is drawn, where it is not the plain name (AlikeName). */
  shown?: ReactNode;
  /** What stands before the name, 20 px: a computer's square, a folder's sign. */
  face?: ReactNode;
  flag?: string | undefined;
  /** Where that is, in words ("Ashburn, US East"): the flag says it. Leave it out where a card of the head says it. */
  place?: string | undefined;
  lamp?: LampState | undefined;
  /** The lamp's state in words. */
  lampLabel?: string | undefined;
  /** In the lamp's place, for a state that calls nobody (stopped, paused, starting) and so has no lamp. */
  mark?: ReactNode;
  /** Who in it needs the person, beside the lamp while it is folded: "ember". */
  who?: string | undefined;
  /** The head leads to the thing itself (a server's page); the arrow alone folds then. */
  link?: { href: string; onPress: (event: PressEvent) => void; current?: boolean; arrow: string } | undefined;
  /** Stands around the head: the card of the thing it names (a server's ServerHover). */
  around?: ((head: ReactNode) => ReactNode) | undefined;
  /** The open thing in it: its group opens when that changes, and the person can fold it again. */
  holds?: string | undefined;
  /** Its rows are list items (the left menu's own rows). */
  asList?: boolean;
  /** How many it holds, finished text. */
  count?: string | undefined;
  /** What the "+" makes here; shown while the pointer or the keyboard is on the head, always under a finger. */
  add?: { label: string; onPress: (event: PressEvent) => void; /** Why it is not possible: it stays and says so. */ off?: string | undefined } | undefined;
  /** Its three dots: what one can do with the thing. In the count's place; a "+" then stands before them. */
  dots?: { label: string; open: boolean; onPress: (event: PressEvent) => void; /** The pointer or the keyboard is on them. */ onNear?: () => void } | undefined;
  /** Open until the person folds it (default). false: folded until the person opens it. */
  first?: boolean;
  /** Open whatever is remembered: a search found something in it, or the open thing is in it. */
  force?: boolean;
  /** More on the name while the pointer rests on it. */
  tip?: string | undefined;
  /** A group in a group (a folder on a computer): a lighter head with its arrow in front, and its rows one small step further in. */
  small?: boolean;
  /** Its number shows only while the pointer or the keyboard is on the head (always under a finger). */
  calm?: boolean;
  /** Rows shown before "Show more" (default 8). */
  few?: number;
  /** "Show 12 more"; without it all rows stand. */
  moreLabel?: (n: number) => string;
  /** In a long list (useNear): its element, and whether it is near the visible part. Until then a folded one is its plain name. */
  near?: ReturnType<typeof useNear> | undefined;
  children: ReactNode;
}

/** The head of a group out of view: its name as a plain link, in the same height and at the same place (`faced`: a face stands before it). */
function PlainHead({ name, href, faced }: { name: string; href: string; faced: boolean }) {
  const to = useAriaRouter().useHref(href);
  return <div className={s.head} data-head=""><a className={cx(s.fold, s.leads)} href={to} data-row="">{faced && <span className={s.face} />}<bdi className={s.name}>{name}</bdi></a></div>;
}

/** Two marks, because a group can start open or folded: what the person did wins over how it starts. */
function useFold(id: string, first: boolean, holds?: string): [boolean, () => void] {
  const [folded, setFolded] = useStoredPaneFlag(`list.${id}`, 'fold');
  const [opened, setOpened] = useStoredPaneFlag(`list.${id}.open`, 'fold');
  // Opened for the open thing: not remembered, or in time every group would stand open.
  const [woken, setWoken] = useState(holds !== undefined);
  useEffect(() => setWoken(holds !== undefined), [holds]);
  const open = woken || (folded ? false : opened ? true : first);
  return [open, () => { setWoken(false); setFolded(open); setOpened(!open); }];
}

export function AreaGroup({ id, name, shown, face, flag, place, lamp, lampLabel, mark, count, add, dots, first = true, force = false, tip, few = 8, moreLabel, who, link, around, holds, asList, small, calm, near, children }: AreaGroupProps) {
  const [kept, toggle] = useFold(id, first, holds);
  const [all, setAll] = useState(false);
  const rows = useId();
  const why = useId();
  const open = kept || force;
  const list = Children.toArray(children);
  const rest = all || force || !moreLabel ? 0 : list.length - few;
  const where = useId();
  const says = flag && place ? where : undefined;
  const { on: { 'aria-description': more, ...named }, tip: nameTip } = useHoverTip<HTMLElement>(link ? undefined : tip);
  if (near && !near[1] && !open && link) {
    return <section ref={near[0]} className={cx(s.group, small && s.small, calm && s.calm)} aria-label={name} data-headed=""><PlainHead name={name} href={link.href} faced={!!face} /></section>;
  }
  const turn = <Icon name="chevron-right" size="sm" className={cx(s.turn, open && s.turned)} />;
  const inside = <>
    {small && turn}
    {face && <span className={s.face}><PointFace face={face} /></span>}
    <bdi className={s.name} {...named}>{shown ?? name}</bdi>{nameTip}
    {flag && <ListFlag flag={flag} place={place} id={where} className={s.flag} />}
    {lamp ? <Lamp state={lamp} label={lampLabel} /> : mark}
    {who && !open && <bdi className={s.who}>{who}</bdi>}
  </>;
  const Rows = asList ? 'ul' : 'div';
  const head = (
      <div className={s.head} data-head="" data-menu-open={dots?.open ? '' : undefined}>
        {link ? <>
          <Link className={cx(s.fold, s.leads)} href={link.href} onPress={link.onPress} aria-current={link.current ? 'page' : undefined} aria-describedby={says} data-row="">{inside}{count && <span className={s.end}><span className={s.count}>{count}</span></span>}</Link>
          <BarePress className={s.arrow} aria-label={link.arrow} aria-expanded={open} aria-controls={open ? rows : undefined} aria-disabled={force || undefined} data-arrow="" onPress={() => { if (!force) toggle(); }}><Icon name="chevron-right" size="sm" className={cx(s.turn, open && s.turned)} /></BarePress>
        </> : <button type="button" className={s.fold} aria-expanded={open} aria-controls={open ? rows : undefined} aria-disabled={force || undefined} aria-describedby={says} aria-description={says ? undefined : more} data-row="" onClick={() => { if (!force) toggle(); }}>
          {inside}
          <span className={s.end}>
            {count && <span className={s.count}>{count}</span>}
            {!small && turn}
          </span>
        </button>}
        {add && (add.off
          ? <><Tooltip content={add.off} placement="end"><BarePress className={s.add} aria-label={add.label} aria-describedby={why} aria-disabled><Icon name="plus" size="sm" /></BarePress></Tooltip><span id={why} className={SR_ONLY}>{add.off}</span></>
          : <BarePress className={s.add} aria-label={add.label} onPress={add.onPress}><Icon name="plus" size="sm" /></BarePress>)}
        {dots && <span data-more=""><BarePress className={cx(s.add, s.dots)} aria-label={dots.label} aria-haspopup="menu" aria-expanded={dots.open} onHoverStart={dots.onNear} onFocus={dots.onNear} onPress={dots.onPress}><Icon name="dots" size="sm" /></BarePress></span>}
      </div>
  );
  return (
    <section ref={near?.[0]} className={cx(s.group, small && s.small, calm && s.calm)} aria-label={name} data-headed="">
      {around ? around(head) : head}
      {open && (
        <Rows className={s.rows} id={rows}>
          {rest > 1 ? list.slice(0, few) : list}
          {rest > 1 && <button type="button" className={cx(s.row, s.more)} data-row="" onClick={() => setAll(true)}>{moreLabel?.(rest)}</button>}
        </Rows>
      )}
    </section>
  );
}

export interface AreaGroupRowProps {
  name: string;
  current?: boolean;
  /** At the row's end, shown on hover and focus. */
  end?: string | undefined;
  /** What the row's thing is: its card, on hover and focus (kit/thing). From the start, or the row is drawn anew. */
  card?: ThingCardProps | undefined;
  /** Stands at the end always, not only while the pointer is on the row: when it changed, or where it is. It gives way to a long name. */
  stands?: ReactNode;
  /** Another row has the same name: what stands at the end tells them apart, so a long name gives way to it. */
  tells?: boolean;
  /** Its three dots, in the place of what stands at the end. */
  dots?: { label: string; open: boolean; onPress: (event: PressEvent) => void } | undefined;
  onPress: () => void;
}

export function AreaGroupRow({ name, current, end, card, stands, tells, dots, onPress }: AreaGroupRowProps) {
  const row = (
    <button type="button" className={cx(s.row, dots && s.dotted)} data-tells={(tells && !!stands) || undefined} aria-current={current ? 'page' : undefined} data-row="" onClick={onPress}>
      <bdi className={s.name}>{name}</bdi>
      {stands && <span className={s.stands}>{stands}</span>}
      {end && <span className={s.when}>{end}</span>}
    </button>
  );
  const line = !dots ? row : (
    <div className={s.line} data-menu-open={dots?.open ? '' : undefined}>
      {row}
      <BarePress className={s.rowDots} aria-label={dots.label} aria-haspopup="menu" aria-expanded={dots.open} data-more="" onPress={dots.onPress}><Icon name="dots" size="sm" /></BarePress>
    </div>
  );
  return card ? <ThingHover thing={card}>{line}</ThingHover> : line;
}

/** Rows without a head to fold: the last used ones over the groups, or all of them where there is only one group. `title` is small
 *  and quiet; its "+" stands always. */
export function AreaGroupPlain({ title, add, children }: { title?: string; add?: { label: string; onPress: (event: PressEvent) => void } | undefined; children: ReactNode }) {
  return (
    <section className={cx(s.group, s.plain)} aria-label={title}>
      {title && <div className={s.plainHead} data-menu-title=""><h4 className={s.partTitle}>{title}</h4>{add && <BarePress className={s.rowDots} aria-label={add.label} onPress={add.onPress}><Icon name="plus" size="sm" /></BarePress>}</div>}
      <div className={s.plainRows}>{children}</div>
    </section>
  );
}

/** The level between a group and its rows, only a small heading over them: a notebook on a computer. */
export function AreaGroupPart({ title, children }: { title: string; children: ReactNode }) {
  return <section className={s.part} aria-label={title}><h4 className={s.partTitle}>{title}</h4>{children}</section>;
}

export function AreaRest({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const [open, toggle] = useFold(id, false);
  const rows = useId();
  return (
    <section className={s.rest} aria-label={title}>
      <button type="button" className={s.restHead} aria-expanded={open} aria-controls={open ? rows : undefined} data-row="" onClick={toggle}>
        <span>{title}</span>
        <Icon name="chevron-right" size="sm" className={cx(s.turn, open && s.turned)} />
      </button>
      {open && <div id={rows}>{children}</div>}
    </section>
  );
}

/** `action`: the one thing that helps. `more`: its "..." with any other way; null keeps that place empty, so that the actions of all rows
 *  end on one line where another row has one. */
export function AreaRestRow({ name, face, state, tip, action, more }: { name: string; face?: ReactNode; state: string; tip?: string | undefined; action?: ReactNode; more?: ReactNode }) {
  return (
    <div className={cx(s.restRow, more !== undefined && s.dotsLast)} title={tip}>
      {face && <span className={s.face}>{face}</span>}
      <span className={s.restWords}><bdi className={s.name}>{name}</bdi><span className={s.state}>{state}</span></span>
      {action && <span className={s.act}>{action}</span>}
      {more !== undefined && <span className={s.restMore}>{more}</span>}
    </div>
  );
}
