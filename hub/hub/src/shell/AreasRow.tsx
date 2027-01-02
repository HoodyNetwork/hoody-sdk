// The one row of the menu with areas: a sign, a name, a flag, a state or a count, and an arrow that opens the thing's
// parts right below it. Every panel draws its things and pages with these, so the look has one place.
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Button, Link, type PressEvent } from 'react-aria-components';
import { ActionMenu, PixelSign, type MenuEntry, type PixelSignName } from '@kit';
import { cx } from '@kit/controls/Button';
import { SR_ONLY } from '@kit/controls/SrOnly';
import { ListFlag } from '@kit/controls/useFlagPlace';
import { Lamp } from '@kit/chat/Lamp';
import { NewDot, newName, NewSaid } from '@kit/data/Marks';
import { Icon } from '@kit/icons';
import { Branch } from '@kit/layouts/Branch';
import { Tooltip } from '@kit/overlays/Popover';
import type { PageManifest } from '@kit/page';
import { PointFace, PointSign } from '@kit/PointSign';
import type { MenuAction } from '@kit/overlays/Menu.model';
import { LineMark } from '@kit/overlays/MenuSign';
import { quick } from '@kit/quick/ask';
import { useStrings } from '@kit/strings';
import { ownMenu } from '@kit/thing/ownMenu';
import { ThingHover, ThingSign, type ThingCardProps } from '@kit/thing/Thing';
import { ComputerHover } from './rowActions/ComputerHover';
import { PickBox, useChooseEntry } from './rowActions/Picked';
import { HAS_MENU, warmRowActions } from './rowActions/RowActions';
import { PINS_MAX, THINGS_MAX, type AreaId } from './areas';
import { countText } from './context';
import { NavItemsProbes, type NavItem } from './navCount';
import { preloadPage } from './preload';
import own from './areas.strings.en.json';
import s from './AreasMenu.module.css';
import q from './computerPlaces/calm.module.css';

export type RowState = 'running' | 'waits' | 'failed' | 'stopped' | 'paused' | 'soon' | 'unsure';

export interface MenuPins {
  has: (id: string) => boolean;
  toggle: (id: string) => void;
  full: boolean;
}
export interface MenuContext {
  area: AreaId;
  /** After a press that leads somewhere without a link of this file. */
  follow: () => void;
  go: (href: string, event: PressEvent) => void;
  path: string;
  search: Readonly<Record<string, string>>;
  pins: MenuPins;
  /** The phone's sheet or a window that floats: no tooltips there. */
  touch: boolean;
  /** The places above the list: beside the title, and the row under it (AreasNew PanelHead draws there). */
  slots?: { tools: HTMLElement | null; row: HTMLElement | null };
}
const Menu = createContext<MenuContext | null>(null);
export const MenuProvider = Menu.Provider;
export function useMenu(): MenuContext {
  const menu = useContext(Menu);
  if (!menu) throw new Error('A row of the menu stands outside the menu');
  return menu;
}

// One open row per area, for as long as this page of the browser lives. Absent: the person has touched none.
const opened = new Map<AreaId, string | null>();
const heard = new Set<() => void>();
function setOpened(area: AreaId, id: string | null): void {
  if (opened.has(area) && opened.get(area) === id) return;
  opened.set(area, id);
  for (const fn of heard) fn();
}
const listen = (fn: () => void) => {
  heard.add(fn);
  return () => { heard.delete(fn); };
};
const firsts = new Map<AreaId, string | undefined>();

/** Opens the row of the open page. What stands open at first is not its matter. */
export function useOpenPage(current: string | undefined): void {
  const { area } = useMenu();
  useEffect(() => { if (current) setOpened(area, current); }, [area, current]);
}

/** Opens the open page's thing when the page changes; `first` stands open until the person opens or closes a row. */
export function useOpenHere(current: string | undefined, first?: string): void {
  const { area } = useMenu();
  useOpenPage(current);
  useEffect(() => {
    if (firsts.get(area) === first) return;
    firsts.set(area, first);
    for (const fn of heard) fn();
  }, [area, first]);
}
function useOpen(id: string): [boolean, () => void] {
  const { area } = useMenu();
  const read = useCallback(() => (opened.has(area) ? opened.get(area) : firsts.get(area)) === id, [area, id]);
  const open = useSyncExternalStore(listen, read, () => false);
  return [open, useCallback(() => setOpened(area, open ? null : id), [area, id, open])];
}

/** A titled group. `to`: the page its title opens; `current`: that page is open, so the title has the mark. `add`: what its "+" makes. `none`: said while it has no rows. `lamp`: the whole group needs the person, said once
 *  at its title, not on every row. `note`: what all its rows share, quiet at the title's end. `runs`: running apps, their points in the look's
 *  color for it. `beside`: it stands above a list of computers with their places and has the size of sign of that list. */
export function Group({ title, to, lamp, note, add, none, runs, beside, children }: { title?: string; to?: { href: string; current: boolean }; lamp?: boolean; note?: string; add?: { href: string; label: string } | null; none?: ReactNode; runs?: boolean; beside?: boolean; children?: ReactNode }) {
  const { follow, go } = useMenu();
  const id = useId();
  return (
    <section className={s.group} data-runs={runs ? '' : undefined} data-beside={beside ? '' : undefined} aria-labelledby={title ? id : undefined}>
      {title && <div className={cx(s.title, to?.current && s.current)} data-menu-title="">
        <h3 id={id}>{to ? <Link className={s.titleLink} href={to.href} aria-current={to.current ? 'page' : undefined} data-row="" onPress={(event) => go(to.href, event)}>{title}</Link> : title}</h3>
        {lamp && <span className={s.titleLamp} aria-hidden="true"><Lamp state="needs" /></span>}
        {/* Not on the bdi itself: it has its own direction, so in Arabic its margins would push it over the title. */}
        {note && <span className={s.titleNote}><bdi>{note}</bdi></span>}
        {add && <Tooltip content={add.label} placement="end"><Link className={s.add} href={add.href} aria-label={add.label} onPress={follow}><Icon name="plus" size="sm" /></Link></Tooltip>}
      </div>}
      <ul className={s.rows}>{children}</ul>
      {none && <p className={s.none}>{none}</p>}
    </section>
  );
}

export function PinMark() {
  return <LineMark name="pin" />;
}

export interface RowProps {
  /** The row's name in the menu's memory, and as a pin: a page id, "bot/<key>", "computer/<id>", "mail/<address>". */
  id: string;
  name: string;
  /** The name as it is drawn, where it is not the plain name (AlikeName). */
  shown?: ReactNode;
  face: ReactNode;
  /** Without an address the row only opens its parts, or runs `onPress`. */
  href?: string;
  onPress?: () => void;
  page?: PageManifest;
  flag?: string;
  /** Where that is, in words ("Ashburn, US East"): the flag says it. Leave it out where the row's own card says it. */
  place?: string;
  state?: RowState;
  /** The face carries the lamp of the state already: the row says it in words only. */
  lit?: boolean;
  /** Something in it nobody has seen: the dot before its face, and its name in strong type. */
  fresh?: boolean;
  /** What can be done with the thing: three dots where the pin stands, with the pin as their last entry. */
  menu?: MenuEntry[];
  /** The same dots where the page draws the menu itself: a folder of Files. It has all the browser's own menu does for a link, so a
   *  right click on the row opens it too. */
  more?: { readonly open: boolean; readonly onNear?: () => void; readonly onPress: (at: Element) => void } | undefined;
  /** The computer this row is, by id: its three dots open the one menu every list of computers has (kit/quick). */
  computer?: string;
  /** With many computers: the face gives way to a box while the pointer is on the row, to choose several. */
  several?: boolean;
  /** The state in words, for those who do not see its colour. */
  word?: string;
  count?: number;
  capped?: boolean;
  /** `new`: unread, blue. `waits`: orange. Otherwise a plain count. */
  countTone?: 'new' | 'waits' | 'failed';
  tag?: string;
  /** The computer the Hub works with now: a word, never the mark of the open page. */
  used?: string;
  current?: boolean;
  /** The chosen one of a few (the realm shown): the blue words of the open page's row, without its ground, which one row has. */
  checked?: boolean;
  pin?: boolean;
  tip?: string;
  /** What it does now or did last, on a second line: the row is 44 px high then. */
  sub?: ReactNode;
  tipLines?: string[];
  /** What the row's thing is (kit/thing: a mailbox, a Bot, a realm): its card in the tip's place, as a computer has it. Give it from
   *  the start, with the name alone while nothing more is known: a row that gets its card later is drawn anew and loses the focus. */
  card?: ThingCardProps | undefined;
  children?: ReactNode;
}

/** The card of a row that names no thing: its sign, its name and what it is for. Without `tip` none opens. */
function pageCard(name: string, face: ReactNode, tip: string | undefined, lines?: readonly string[]): ThingCardProps {
  return { kind: 'page', name, face, line: tip, extra: lines?.length ? <ul className={s.cardLines}>{lines.map((x) => <li key={x}>{x}</li>)}</ul> : undefined, says: lines?.length ? lines.join('. ') : undefined };
}

/** Works, needs you, failed: the one lamp of the Hub. Stopped and paused call nobody and keep their quiet mark. */
function StateMark({ state }: { state: RowState }) {
  if (state === 'stopped' || state === 'paused' || state === 'soon' || state === 'unsure') return <span className={s.state} data-state={state} />;
  return <Lamp state={state === 'waits' ? 'needs' : state === 'running' ? 'working' : 'failed'} />;
}

/** The three dots of a computer: only a button. The menu itself is drawn once, beside the page. */
function RowMore({ computer, name, mark, several, own: pin }: { computer: string; name: string; mark: ReactNode; several?: boolean | undefined; own: MenuAction[] | undefined }) {
  const a = useStrings(own);
  const choose = useChooseEntry(computer);
  const entries = several ? [choose, ...(pin ?? [])] : pin;
  const open = useSyncExternalStore(quick.subscribe, () => quick.menu()?.computer === computer, () => false);
  const label = a('actionsOf', { name });
  return (
    <span className={s.more1} data-more="">
      <Tooltip content={label} placement="top">
        <Button className={s.dots} aria-label={label} aria-haspopup="menu" aria-expanded={open} onHoverStart={warmRowActions} onFocus={warmRowActions}
          onPress={(e) => quick.openMenu({ at: e.target, computer, name, mark: <>{mark}</>, own: entries })}><Icon name="dots" size="sm" /></Button>
      </Tooltip>
    </span>
  );
}

// The open page is marked once: a row leaves the mark to its part while that part is in sight.
const Holds = createContext<((by: 1 | -1) => void) | null>(null);

export function Row({ id, name, shown, face, href, onPress, page, flag, place, state, lit, fresh, menu: acts, more, computer: isComputer, several, word, count, capped, countTone, tag, used, current: here, checked, pin, sub, tip, tipLines, card, children }: RowProps) {
  const a = useStrings(own);
  const menu = useMenu();
  const computer = HAS_MENU ? isComputer : undefined;
  const [open, toggle] = useOpen(id);
  const below = !!children;
  const pinned = menu.pins.has(id);
  const parts = useId();
  const pinIt = () => { if (pinned || !menu.pins.full) menu.pins.toggle(id); };
  const [held, setHeld] = useState(0);
  const hold = useCallback((by: 1 | -1) => setHeld((n) => n + by), []);
  const current = here && !held;
  // A row that stands under another one takes the mark from it, as a part does.
  const above = useContext(Holds);
  useLayoutEffect(() => {
    if (!here || !above) return;
    above(1);
    return () => above(-1);
  }, [here, above]);
  // The page's view loads while the pointer rests on its link.
  const ahead = () => { if (page) preloadPage(page); };
  const where = useId();
  // A computer's card says where it is; its flag does not say it too.
  const spot = computer ? undefined : place;
  const says = flag && spot ? where : undefined;
  // The pin or the three dots stand beside the link, over its end: the name's line keeps their place free, whatever it holds.
  const tools = !!acts || !!more || !!computer || (!!pin && !menu.touch);
  // The card's state is read with the link: the same word is not said a second time.
  const heard = word && word !== card?.state?.label ? word : undefined;
  const marks = <>
    {state && <span className={lit ? undefined : s.mark}>{!lit && <StateMark state={state} />}{heard && <span className={SR_ONLY}> {heard}</span>}</span>}
    {!!count && <span className={s.mark}><span className={s.count} data-tone={countTone}>{countText(count, capped)}</span></span>}
  </>;
  const first = <>
    <span className={cx(s.name, newName(fresh))}>{shown ?? name}</span>
    {fresh && <NewSaid label={a('fresh')} />}
    {tag && <span className={s.tag}>{tag}</span>}
    {used && <span className={s.used}>{used}</span>}
    {flag && <ListFlag flag={flag} place={spot} id={where} className={s.flag} />}
    {tools ? <span className={s.slot}>{marks}</span> : marks}
  </>;
  const inside = <>
    <span className={s.lead}>{fresh && <NewDot at="row" />}<PointFace face={face} /></span>
    {sub ? <span className={s.two}><span className={s.line}>{first}</span><span className={s.sub}>{sub}</span></span> : first}
  </>;
  const main = href
    ? <Link className={s.go} href={href} aria-current={current ? 'page' : undefined} aria-describedby={says} data-row="" data-here={here ? '' : undefined}
      onPress={(event) => { onPress?.(); menu.go(href, event); }} onHoverStart={ahead} onFocus={ahead} onPressStart={ahead}>{inside}</Link>
    : <Button className={s.go} onPress={onPress ?? toggle} aria-expanded={onPress ? undefined : open} aria-current={checked ? 'true' : undefined} aria-describedby={says} data-row="">{inside}</Button>;
  const line = (
      // The link inside has the focus; the line hears a right click and "." on it.
      <div data-menu-row="" className={cx(s.row, current && s.current, checked && s.chosen, below && s.opens, !!sub && s.tall, (pin || acts || more || computer) && s.pins1, (acts || more || computer) && s.acts, computer && several && s.picks)} {...(more ? ownMenu(more.onPress) : {})}>
        {main}
        {computer && several && <PickBox id={computer} name={name} />}
        {computer && <RowMore computer={computer} name={name} mark={face} several={several} own={pin ? [{ id: 'pin', label: a(pinned ? 'unpin' : 'pinIt'), isDisabled: !pinned && menu.pins.full, disabledReason: a('pinFull'), onAction: pinIt }] : undefined} />}
        {acts && <span className={s.more1} data-more=""><ActionMenu size="sm" label={a('actionsOf', { name })} about={{ name, mark: face ? <>{face}</> : card && <ThingSign kind={card.kind} name={card.name} state={card.state} colour={card.colour} provider={card.provider} size={32} /> }} items={pin
          ? [...acts, '-', { id: 'pin', label: a(pinned ? 'unpin' : 'pinIt'), isDisabled: !pinned && menu.pins.full, disabledReason: a('pinFull'), onAction: pinIt }] : acts} /></span>}
        {more && <span className={s.more1} data-more=""><Tooltip content={a('actionsOf', { name })} placement="top">
          <Button className={s.dots} aria-label={a('actionsOf', { name })} aria-haspopup="menu" aria-expanded={more.open} data-thing-dots="" onHoverStart={more.onNear} onFocus={more.onNear} onPress={(e) => more.onPress(e.target)}><Icon name="dots" size="sm" /></Button>
        </Tooltip></span>}
        {/* The tips of these buttons open above them: at the end stands the row's card. */}
        {/* The pin stands in the menu; the key "p" on the row presses this one. */}
        {pin && (computer || acts) && <button type="button" hidden data-pin="" onClick={pinIt} />}
        {pin && !acts && !computer && !menu.touch && <Tooltip content={pinned ? a('unpin') : menu.pins.full ? a('pinFull') : a('pinIt')} placement="top">
          <Button className={s.pin} aria-label={a(pinned ? 'unpinNamed' : 'pinNamed', { name })} aria-pressed={pinned} data-pin="" excludeFromTabOrder
            onPress={pinIt}><PinMark /></Button>
        </Tooltip>}
        {below && <Button className={s.turn} aria-label={a('partsOf', { name })} aria-expanded={open} aria-controls={open ? parts : undefined} data-arrow="" onPress={toggle}>
          <Icon name="chevron-right" size="sm" />
        </Button>}
      </div>
  );
  return (
    <li className={cx(open && below && s.open)}>
      {/* Every row has the one card, a thing its own and a page what it is for. It stands around the whole line: the keys find the row's
          parts beside its link. */}
      {computer ? <ComputerHover id={computer} name={name}>{line}</ComputerHover> : <ThingHover thing={card ?? pageCard(name, face, tip, tipLines)}>{line}</ThingHover>}
      {open && below && <Holds.Provider value={hold}><div className={s.parts}><Branch id={parts} label={a('partsOf', { name })}>{children}</Branch></div></Holds.Provider>}
    </li>
  );
}

/** One part of an opened row. `off`: why it is not possible now; it stays readable and does nothing. `outside`: opens in a
 *  new tab. `stay`: the press leads nowhere, so the menu stays as it is. */
export function Part({ sign, name, href, onPress, current, dot, word, count, atLeast, calm, off, tip, outside, stay }: {
  sign?: PixelSignName; name: ReactNode; href?: string; onPress?: () => void; current?: boolean; dot?: RowState; /** What the lamp says, for who does not see it. */ word?: string; count?: number | undefined; /** There may be more: "3+". */ atLeast?: boolean | undefined; /** Quiet words and sign. */ calm?: boolean; off?: string; tip?: string | undefined; outside?: boolean; stay?: boolean;
}) {
  const menu = useMenu();
  const hold = useContext(Holds);
  useLayoutEffect(() => {
    if (!current || !hold) return;
    hold(1);
    return () => hold(-1);
  }, [current, hold]);
  const inside = <>
    <span className={cx(s.partSign, calm && q.sign)}>{sign && <PointSign><PixelSign name={sign} size={16} /></PointSign>}</span>
    <bdi className={s.name}>{name}</bdi>
    {dot && <span className={s.mark}><StateMark state={dot} />{word && <span className={SR_ONLY}> {word}</span>}</span>}
    {!!count && <span className={s.mark}><span className={s.count}> {countText(count, atLeast)}</span></span>}
  </>;
  const look = cx(s.part, calm && q.row, current && s.current, off && s.off);
  return (
    <li>
      <ThingHover thing={pageCard(typeof name === 'string' ? name : '', sign && <PixelSign name={sign} size={20} />, off ?? tip)}>
        {href && !off
          ? <Link className={look} href={href} aria-current={current ? 'page' : undefined} data-row="" {...(outside ? { target: '_blank', rel: 'noreferrer' } : {})}
            onPress={(event) => { onPress?.(); if (outside) menu.follow(); else menu.go(href, event); }}>{inside}</Link>
          : <Button className={look} aria-disabled={off ? true : undefined} data-row="" onPress={() => { if (off) return; onPress?.(); if (!stay) menu.follow(); }}>{inside}</Button>}
      </ThingHover>
    </li>
  );
}

/** The last row of a list, quiet: it makes one more ("New realm", with a plus) or shows more of the list (three dots). It
 *  looks the same under a row, on its line, and under a whole list. */
export function Quiet({ name, icon = 'plus', href, onPress, current }: { name: string; icon?: 'plus' | 'dots'; href?: string; onPress?: () => void; current?: boolean }) {
  const menu = useMenu();
  const look = cx(s.part, s.quiet, current && s.current);
  const inside = <><span className={s.partSign}><PointSign><Icon name={icon} size="sm" /></PointSign></span><span className={s.name}>{name}</span></>;
  return (
    <li>
      {href
        ? <Link className={look} href={href} aria-current={current ? 'page' : undefined} data-row="" onPress={(event) => { onPress?.(); menu.go(href, event); }}>{inside}</Link>
        : <Button className={look} data-row="" onPress={onPress}>{inside}</Button>}
    </li>
  );
}

/** What is going on with an opened thing, and the button for it. */
export function Says({ tone, action, stack, children }: { tone?: 'waits' | 'failed'; /** The button under a longer text. */ stack?: boolean; action?: { label: string; href: string } | ReactNode; children: ReactNode }) {
  const menu = useMenu();
  const link = action && typeof action === 'object' && 'href' in action && 'label' in action ? (action as { label: string; href: string }) : null;
  return (
    <li className={cx(s.says, stack && s.stack)} data-tone={tone} data-aside="">
      <span>{children}</span>
      {link ? <Link className={s.act} href={link.href} data-row="" onPress={(event) => menu.go(link.href, event)}>{link.label}</Link> : (action as ReactNode)}
    </li>
  );
}

/** The things a page names itself (its Boards, notes, schedules), as parts of its row. */
export function NamedParts({ page, sign }: { page: PageManifest; sign?: PixelSignName }) {
  const [items, setItems] = useState<readonly NavItem[]>([]);
  const update = useCallback((_: string, rows: readonly NavItem[] | null) => setItems(rows ?? []), []);
  return <>
    <NavItemsProbes pages={[page]} onItems={update} />
    {items.slice(0, THINGS_MAX).map((item) => <Part key={item.id} name={item.label} href={item.to} sign={sign} />)}
  </>;
}

export { PINS_MAX };
