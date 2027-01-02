// Pick: the one dropdown of the Hub, "list and detail". A closed field that says more than the name; opened, the list at the start
// side and at the end side everything about the row under the pointer or the focus. On a phone a full sheet with the detail folded
// under its row. Every kind (ComputerPick, ServerPick, ...) is this part with its own rows: none draws a list of its own.
//
//   - `rows` undefined: still loading. The caller's rows are the truth; the part keeps no choice of its own.
//   - One choice: `value`, `onChange`; a press chooses and closes. Several: `multiple`, `values`, `onChangeMany`; each press counts at once.
//   - A row with `disabledReason` stays in the list, says why, and is never chosen.
//   - The list opens 8 px under the field, or above it where there is more room, never past the window's edge.
//   - The focus is in the search box (or in the list, where there is none): arrows, Page Up and Down, Home and End move, Enter
//     chooses, Escape empties the search, then closes; letters search. Tab goes on to the detail and the foot.
//   - No row has anything to tell: no detail side, and the list is as wide as its field.
import { Fragment, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button as AriaButton } from 'react-aria-components';
import { BareButton } from '../controls/BareButton';
import { cx } from '../controls/Button';
import { Link, type LinkProps } from '../controls/Link';
import { ComputerSignSizeContext } from '../data/ComputerSign';
import { isComposing } from '../forms/ime';
import { unflagged } from '../format';
import { Icon } from '../icons';
import { jumpTakes } from '../jumpWait';
import { hubLocale } from '../lang';
import { useMedia } from '../media';
import groupLook from '../overlays/groupHead.module.css';
import { Tooltip } from '../overlays/Popover';
import { afterFrames, useIsPhone } from '../overlays/shared';
import type { PickerAdd } from '../pickers/AddRow';
import type { ListMore, ReadFailed } from '../pickers/pickerLogic';
import { PixelSign, type PixelSignName } from '../PixelSign';
import { ErrorState } from '../states/States';
import { useStrings } from '../strings';
import { cutGroups, findRows, groupRows, detailHeight, hasDetail, notesOf, noteUsed, PICK_DRAWN, PICK_ROOM, PICK_SEARCH_FROM, PICK_TALL, PICK_WHOLE, rowOff, splitHeight, stillGroups, usedOf, wholeRows, type PickBit, type PickFact, type PickGroup, type PickRow } from './pick.pure';
import { OneLine } from './OneLine';
import { PickFlag } from './PickFlag';
import { PickScene } from './PickScene';
import { PickShell, type PickFieldProps } from './PickShell';
import strings from './strings.en.json';
import s from './Pick.module.css';

interface PickBase extends PickFieldProps {
  rows: readonly PickRow[] | undefined;
  placeholder?: string | undefined;
  searchPlaceholder?: string | undefined;
  /** Given only where the list could not be read: it says so, with Try again. Rows already read stay. */
  status?: (ReadFailed & { /** The read that was pressed for is under way. */ retrying?: boolean }) | undefined;
  /** What `rows` leaves out of the whole list. */
  more?: ListMore | undefined;
  /** The foot's quiet action, also where the list is empty ("Get a new server"). Called once the list is gone. */
  add?: PickerAdd | undefined;
  emptyText?: string | undefined;
  loadingText?: string | undefined;
  /** The sign of this kind: in the empty state, and in a detail's scene where a row names none. */
  sign?: PixelSignName | undefined;
  /** Stands between the search and the list (the three providers of ModelPick). */
  top?: ReactNode | ((close: () => void) => ReactNode);
  /** Stands in the place of the search and the list for as long as it is given (the filters of ModelPick), then the keyboard goes back to
   *  the search. Escape asks for the list (`onEnd`) and leaves the window open. The terminal has room for both and leaves it out. */
  instead?: { node: ReactNode; onEnd: () => void } | undefined;
  /** Last used ids, newest first. Without it the picks of this visit count, kept under `memory` ("computer"). */
  recent?: readonly string[] | undefined;
  memory?: string | undefined;
  /** Open or closed as the place says (a press elsewhere opens it); absent: the field keeps it itself. */
  isOpen?: boolean | undefined;
  /** Told when the list opens or closes (a read that waits for it). */
  onOpenChange?: ((open: boolean) => void) | undefined;
  /** Where a row's detail stands: beside the list, or below its own row for narrow places (420 px wide; the arrow at the row's end
   *  or the right arrow key unfolds it). A window under 680 px takes `below` by itself. */
  detail?: 'beside' | 'below' | undefined;
  /** Never a detail side, also while loading. */
  plain?: boolean | undefined;
  /** A letter on the closed field takes the next choice that starts with it, as a browser's own list does. For a form's simple
   *  values only: a choice that moves the whole Hub (the realm) is never made by a stray letter. */
  letters?: boolean | undefined;
  /** Rows drawn at once where a list is longer than PICK_DRAWN and is scrolled through whole (every country). Near its end the next
   *  PICK_DRAWN join by themselves. */
  drawn?: number | undefined;
  /** What the closed field shows in place of the chosen row's `bits`. */
  fieldBits?: readonly PickBit[] | undefined;
  /** One quiet word after the name in the small (`toolbar`) field: a model's thinking level. */
  smallBit?: string | undefined;
  /** The row the closed field shows, where the list is another place's (a folder's own rows). */
  fieldRow?: PickRow | undefined;
  /** Which rows the open list shows now (a pressed provider, a short list that a search goes beyond). The closed field knows them all. */
  only?: ((row: PickRow, searching: boolean) => boolean) | undefined;
  /** Something is typed in the search box, or no more: rows that only a search shows can be read now. */
  onSearch?: ((searching: boolean) => void) | undefined;
  /** More rows are being read: a search that finds nothing yet says these words. */
  filling?: string | undefined;
  /** The foot's first row: turns the list into another one and keeps it open ("All models"). The arrows reach it after the last row. */
  turn?: { label: string; note?: string | undefined; back?: boolean; onPress: () => void } | undefined;
  /** Where the detail stands under its row, the chosen row's is unfolded as the list opens. */
  unfoldChosen?: boolean | undefined;
  /** Takes a press before it chooses; true: done, the list stays (a folder opens). */
  onRow?: ((row: PickRow) => boolean) | undefined;
  /** Backspace in an empty search box (one folder up). */
  onBack?: (() => void) | undefined;
  /** Where the list is now: another value empties the search and starts at the top. */
  at?: string | undefined;
  /** More in the foot, at its end ("Use this folder"). */
  foot?: ((close: () => void) => ReactNode) | undefined;
}

export interface PickOneProps extends PickBase {
  multiple?: false;
  value: string | undefined;
  onChange: (id: string) => void;
  /** The chosen row was pressed again: `onChange` stays silent, but a page that may move a choice nobody made (a better server
   *  arrives) now knows that this one was made. */
  onKeep?: ((id: string) => void) | undefined;
}

export interface PickManyProps extends PickBase {
  multiple: true;
  values: readonly string[];
  onChangeMany: (ids: string[]) => void;
}

export type PickProps = PickOneProps | PickManyProps;

/** Rows go on past the list's lower or upper edge: that edge is soft. */
const markMore = (el: HTMLElement | null) => {
  el?.toggleAttribute('data-more', el.scrollHeight - el.scrollTop - el.clientHeight > 4);
  el?.toggleAttribute('data-before', el.scrollTop > 4);
};
/** Where the list's headings and rows stand in it, and where the last one ends. */
function piecesIn(list: HTMLElement) {
  const zero = list.getBoundingClientRect().top - list.scrollTop;
  const pieces = [...list.children].flatMap((g) => (g.tagName === 'P' ? [g] : [...g.children])).map((x) => ({ x, top: Math.round(x.getBoundingClientRect().top - zero), bottom: Math.round(x.getBoundingClientRect().bottom - zero) }));
  return { pieces, full: Math.max(0, ...pieces.map((y) => y.bottom)) };
}
const isSearchKey = (e: KeyboardEvent) => e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey && !isComposing(e);

function Bits({ bits, className }: { bits: readonly PickBit[]; className?: string | undefined }) {
  return (
    <span className={cx(s.bits, className)}>
      {bits.map((b, i) => (
        <span key={i} className={cx(s.bit, (b.keep || b.tone) && s.keep, b.mono && s.mono)} {...(b.tone ? { 'data-state-bit': '' } : {})}>
          {b.tone ? <span className={b.mark ? s.drawn : s.dot} data-tone={b.tone} aria-hidden="true">{b.mark}</span> : null}
          {b.flag ? <PickFlag code={b.flag} /> : null}
          <bdi data-tip={b.text}>{b.text}</bdi>{' '}
        </span>
      ))}
    </span>
  );
}

/** `signed`: a row without a mark shows its sign, where no detail beside it does. */
const Lead = ({ row, signed = false }: { row: PickRow; signed?: boolean }) => (row.mark || row.flag || (signed && row.sign)
  ? <span className={s.lead} aria-hidden="true"><ComputerSignSizeContext value={20}>{row.mark ?? (row.flag ? <PickFlag code={row.flag} /> : <PixelSign name={row.sign!} size={16} />)}</ComputerSignSizeContext></span> : null);

/** What a link in the detail does besides leading to its page: the list closes, and the arrows go on in the list. */
interface LinkWays { onGo: () => void; onKeyDown: (e: LinkKey) => void }
type LinkKey = Parameters<NonNullable<LinkProps['onKeyDown']>>[0];

function Fact({ f, onGo, onKeyDown }: LinkWays & { f: PickFact }) {
  return (
    <>
      <dt data-way={f.href ? '' : undefined}>{f.tip ? <Tooltip content={f.tip}><AriaButton className={s.term}>{f.label}</AriaButton></Tooltip> : f.label}</dt>
      <dd className={cx(f.mono && s.mono)} data-way={f.href ? '' : undefined}>
        <span className={s.value}>
          {f.tone ? <span className={s.dot} data-tone={f.tone} aria-hidden="true" /> : null}
          {f.flag ? <PickFlag code={f.flag} /> : null}
          {f.mark ? <ComputerSignSizeContext value={16}>{f.mark}</ComputerSignSizeContext> : null}
          {f.href ? <Link variant="nav" href={f.href} onPress={onGo} onKeyDown={onKeyDown}><bdi>{f.value}</bdi></Link> : <bdi>{f.value}</bdi>}
        </span>
        {f.meter ? <span className={s.meter} aria-hidden="true"><i data-full={f.meter.used >= f.meter.max || undefined} data-low={f.meter.low || undefined} style={{ inlineSize: `${Math.min(100, (f.meter.used / Math.max(1, f.meter.max)) * 100)}%` }} /></span> : null}
      </dd>
    </>
  );
}

/** Everything about one row. `head` off: under its own row on a phone, where name and state stand above already. */
function Detail({ row, sign, head = true, ...ways }: LinkWays & { row: PickRow; sign?: PixelSignName | undefined; head?: boolean }) {
  const state = head ? row.bits?.find((b) => b.tone) : undefined;
  const big = row.facts?.filter((f) => f.big).slice(0, 3) ?? [];
  // The head says the state: the facts don't say it again.
  const facts = row.facts?.filter((f) => !big.includes(f) && !(state && f.tone && f.value === state.text)) ?? [];
  return (
    <>
      {head ? (
        <div className={s.scene}>
          {row.scene ? <span className={s.sceneSign} aria-hidden="true">{row.scene}</span> : <PickScene place={row.place} sign={row.sign ?? sign} />}
          <span className={s.sceneWords}>
            <strong className={cx(s.sceneName, row.mono && s.mono)}><bdi>{row.title ?? row.name}</bdi></strong>
            {state && !row.busy ? <Bits bits={[state]} /> : null}
          </span>
        </div>
      ) : null}
      {row.acts ? <div className={s.actSlot}>{row.acts}</div> : null}
      {big.length ? <dl className={s.readings}>{big.map((f) => <div key={f.label}><dt>{f.label}</dt><dd><bdi>{f.value}</bdi></dd></div>)}</dl> : null}
      {row.more ? <div className={s.moreSlot}>{typeof row.more === 'function' ? row.more() : row.more}</div> : null}
      {facts.length ? <dl className={s.facts}>{facts.map((f) => <Fact key={f.label} f={f} {...ways} />)}</dl> : null}
      {row.disabledReason ? <p className={cx(s.note, s.why)}>{row.disabledReason}</p> : row.note ? <p className={s.note}>{row.note}</p> : null}
    </>
  );
}

export function Pick(props: PickProps) {
  const { label, rows, placeholder, status, size = 'md', onOpenChange, fieldBits, loadingText } = props;
  const t = useStrings(strings);
  const phone = useIsPhone();
  const [own, setOwn] = useState(false);
  const open = props.isOpen ?? own;
  const setOpen = (next: boolean) => {
    setOwn(next);
    onOpenChange?.(next);
  };
  const failed = !!status;
  // '' is a choice where a row carries it ("Automatic"), else it means that nothing is chosen.
  const held = !props.multiple && (props.value || (props.value === '' && rows?.some((r) => r.id === ''))) ? props.value : undefined;
  const alone = useMemo(() => (held === undefined ? [] : [held]), [held]); // the same list until the choice changes: the groups go by it
  const ids = props.multiple ? props.values : alone;
  const chosen = ids.map((id) => rows?.find((r) => r.id === id)).filter((r): r is PickRow => !!r);
  const first = props.fieldRow ?? chosen[0];
  const empty = !rows ? (failed ? t('failedShort') : loadingText ?? t('loading')) : placeholder ?? (props.multiple ? t('none') : label);
  const detailed = hasDetail(rows) || (!rows && !props.plain);
  const tight = useMedia('(width < 680px)');
  const below = detailed && !phone && (tight || props.detail === 'below');
  // One more fact in the closed field, the first that isn't a state: the state stands in the list.
  const all = fieldBits ?? first?.bits ?? [];
  const bits = [all.find((b) => !b.tone) ?? all[0]].filter((b): b is PickBit => !!b);
  // The height it wants: its rows, about six with their headings where there are many, its edge, and what stands over and under them:
  // the page's own part, the search and the foot. A list that is still read, or has a part of its own over it (the models, which go on arriving
  // while it is open), counts as a long one: it opens in the same place whatever has loaded.
  const long = !rows || !!props.top;
  const tall = !detailed || below ? undefined : 2 + (long ? PICK_TALL : Math.min(PICK_TALL, splitHeight(rows))) + (props.top ? 65 : 0) + (long || rows.length >= PICK_SEARCH_FROM ? 48 : 0) + (long || props.turn || props.add || props.foot || props.multiple ? 48 : 0);
  const onKey = (e: KeyboardEvent): boolean => {
    if (!props.letters || props.multiple || !isSearchKey(e) || jumpTakes(e.key)) return false;
    const can = (rows ?? []).filter((r) => !rowOff(r)), from = can.findIndex((r) => r.id === held) + 1;
    const next = [...can.slice(from), ...can.slice(0, from)].find((r) => unflagged(r.name).slice(0, 1).localeCompare(e.key, hubLocale(), { sensitivity: 'base' }) === 0);
    if (next && next.id !== held && !e.repeat) props.onChange(next.id); // a key held down is taken, and moves one choice only
    return !!next;
  };
  return (
    <PickShell
      tall={tall} onKey={onKey}
      label={label} size={size} isDisabled={props.isDisabled} isInvalid={props.isInvalid} aria-describedby={props['aria-describedby']} className={props.className} fieldRef={props.fieldRef}
      isOpen={open} onOpenChange={setOpen} width={!detailed ? (notesOf(rows).length ? 'list' : 'plain') : below ? 'below' : 'wide'}
      field={first && (!props.multiple || chosen.length === 1 || props.fieldRow) ? (
        <>
          <Lead row={first} />
          <span className={cx(s.fieldName, first.mono && s.mono)} data-field-name=""><bdi style={first.font ? { fontFamily: first.font } : undefined}>{first.name}</bdi></span>{' '}
          {size === 'md' && bits.length ? <Bits bits={bits} className={s.fieldBits} /> : size === 'toolbar' && props.smallBit ? <Bits bits={[{ text: props.smallBit }]} className={s.fieldBits} /> : null}
        </>
      ) : chosen.length > 1 ? (
        <>
          <span className={s.chips}>{chosen.slice(0, 6).map((r) => <span key={r.id} className={s.chip}><Lead row={r} /><bdi>{r.name}</bdi></span>)}</span>
          <span className={s.count}>{t('count', { count: chosen.length })}</span>
        </>
      ) : <span className={s.placeholder} data-field-name="">{empty}</span>}
    >
      {(close) => <Panel {...props} ids={ids} phone={phone} below={below} beside={detailed && !phone && !below} notes={detailed ? [] : notesOf(rows)} close={close} />}
    </PickShell>
  );
}

function Panel(props: PickProps & { ids: readonly string[]; phone: boolean; below: boolean; beside: boolean; /** Said once at the foot of a list without details. */ notes: readonly string[]; close: () => void }) {
  const { label, rows: all, only, ids, phone, below, beside, notes, close, status, more, add, turn, top, sign, memory, recent, at: place, instead } = props;
  const t = useStrings(strings);
  const base = useId();
  const mouse = useMedia('(pointer: fine)');
  const [query, setQuery] = useState('');
  const [typed, setTyped] = useState(false);
  const [unfolded, setUnfolded] = useState<string | null>(props.unfoldChosen ? ids[0] ?? null : null);
  const searching = query.trim() !== '';
  const { onSearch, filling } = props;
  const tell = useRef(onSearch);
  tell.current = onSearch;
  useEffect(() => { tell.current?.(searching); }, [searching]);
  const rows = useMemo(() => (only ? all?.filter((r) => only(r, searching)) : all), [all, only, searching]);
  /** What joined the rows drawn at once, as one scrolled on. */
  const [joined, setJoined] = useState(0);
  // Where the list walks from place to place the box always stands: going away with a short place it would take the focus along.
  // Decided by the rows it was first drawn with: coming later it would push them all down. Typing brings it at any time.
  const [longAtFirst, setLongAtFirst] = useState<boolean>();
  if (longAtFirst === undefined && all) setLongAtFirst(all.length >= PICK_SEARCH_FROM);
  const showSearch = typed || searching || place !== undefined || (longAtFirst ?? (all?.length ?? 0) >= PICK_SEARCH_FROM);
  // Fixed as the list opens: a pick never moves the rows under the pointer.
  const [usedAtOpen] = useState(() => recent ?? usedOf(memory));
  const found = useMemo(() => (rows ? findRows(rows, query) : []), [rows, query]);
  // Nor does what is read meanwhile (stillGroups). A search, another place and what a press in here asks for make a new list.
  const view = `${place ?? ''}\n${query}`;
  const drawn = useRef<{ view: string; groups: readonly PickGroup[]; grew: boolean } | undefined>(undefined);
  const asked = useRef(false);
  const { every, grew } = useMemo(() => {
    const now = groupRows(found, usedAtOpen, t('used'), searching), was = drawn.current;
    if (!was || was.view !== view || asked.current) return { every: now, grew: false };
    const still = stillGroups(was.groups, now, rows ?? [], all);
    return { every: still.groups, grew: !still.fresh && (was.grew || still.late) };
  }, [found, usedAtOpen, searching, t, view, rows, all]);
  useLayoutEffect(() => { drawn.current = rows ? { view, groups: every, grew } : undefined; }, [rows, view, every, grew]);
  const askedNow = () => {
    asked.current = true;
    afterFrames(() => { asked.current = false; });
  };
  const count = useMemo(() => every.reduce((n, g) => n + g.rows.length, 0), [every]);
  const groups = useMemo(() => cutGroups(every, Math.max(PICK_DRAWN, props.drawn ?? 0) + joined, ids), [every, props.drawn, joined, ids]);
  const flat = useMemo(() => groups.flatMap((g) => g.rows), [groups]);
  const [hotId, setHotId] = useState<string | undefined>(ids[0]);
  const hot = flat.find((r) => r.id === hotId) ?? (searching ? flat.find((r) => !rowOff(r)) : flat.find((r) => ids.includes(r.id))) ?? flat[0];
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const [atAdd, setAtAdd] = useState(false);
  const aim = useRef<{ x: number; y: number; timer?: ReturnType<typeof setTimeout> }>({ x: 0, y: 0 });
  /** The row has more to unfold than it says itself. */
  const tells = (r: PickRow) => !!(r.facts?.length || r.more || (r.note && r.note !== r.line && (notes.length === 0 || (phone && notes.length > 1))));
  const optionId = (r: PickRow) => `${base}-o${flat.indexOf(r)}`;
  const failed = !!status;

  const reveal = (r: PickRow | undefined) => {
    if (r) document.getElementById(optionId(r))?.scrollIntoView({ block: 'nearest' });
  };
  // Opened: the focus goes where typing works at once, and the chosen row is in sight. On a touch screen no keyboard jumps up.
  useEffect(() => afterFrames(() => {
    if (!phone) (searchRef.current && mouse ? searchRef.current : listRef.current)?.focus({ preventScroll: true });
  }), []); // eslint-disable-line react-hooks/exhaustive-deps -- once, as the list opens

  // No row is cut as the list opens, nor after a search: a list that must scroll starts with a whole row and is as tall as whole rows
  // are. Measured, because a line may wrap and the page may leave less room than the list would like.
  const whole = !phone && (all?.length ?? 0) <= PICK_WHOLE;
  const [fit, setFit] = useState<number | null>(null);
  // List and detail keep the height they opened with.
  const [need, setNeed] = useState(0);
  const [box, setBox] = useState<number | null>(null);
  const room = useRef<number | null>(null);
  const fittedAt = useRef<string | undefined | null>(null);
  // Something else stands in the list's place. Back from under it the list is a new one: measured again, its marked row in sight.
  const covered = !!instead;
  useLayoutEffect(() => {
    if (!covered) return;
    fittedAt.current = null;
    setFit(null);
  }, [covered]);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (beside && list && list.scrollHeight > list.clientHeight) setNeed((was) => was || (whole ? list.scrollHeight + PICK_ROOM : Math.min(PICK_TALL, list.scrollHeight + PICK_ROOM)));
  }, [beside, whole, flat.length]);
  useEffect(() => afterFrames(() => {
    const list = listRef.current;
    if (!list || flat.length === 0) return;
    // Rows that came late take no room and scroll nothing.
    if (drawn.current?.grew) return markMore(list);
    const fresh = fittedAt.current !== (place ?? '');
    if (fresh) room.current = null;
    fittedAt.current = place ?? '';
    const { pieces, full } = piecesIn(list);
    const seen = fresh && ids.length && hot ? pieces.find((y) => y.x.id === optionId(hot) || y.x.querySelector(`[id="${optionId(hot)}"]`)) : undefined;
    // Trimmed already: the room is what it was before, or less where the page got tighter.
    const has = room.current !== null && fit !== null && list.clientHeight >= fit - 1 ? room.current : list.clientHeight;
    const { start, height } = wholeRows(pieces.map((y) => y.top), full, has, seen ?? null, list.scrollTop);
    if (!phone && full > has) {
      room.current = has;
      list.style.maxBlockSize = `${height}px`; // at once, so that the scroll below has its final room
      setFit(height);
      if (beside) setBox((was) => was ?? Math.max(height + PICK_ROOM, detailHeight(all ?? [])));
    }
    if (full > has) list.scrollTop = start;
    markMore(list);
  }), [place, flat.length, typed, covered]); // eslint-disable-line react-hooks/exhaustive-deps -- as the rows on show change, not as the pointer moves
  // The words of a read that failed while the list stood open come under the rows, not over them. With them, and with rows that come
  // late, the list scrolls in the height it had: the foot stays where it is too.
  const [failedFirst] = useState(failed);
  const failedLate = failed && !!rows && !failedFirst;
  const stood = useRef(0);
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const held = (grew || failedLate) && stood.current > 0;
    panel.style.flex = held ? 'none' : '';
    panel.style.blockSize = held ? `${stood.current}px` : '';
    if (!held) stood.current = panel.offsetHeight;
  }, [every, grew, failedLate, fit, box, need, typed, unfolded]);
  useEffect(() => () => clearTimeout(aim.current.timer), []);
  useEffect(() => afterFrames(() => markMore(listRef.current)));
  // The box appears with the first letter: the focus follows it, so the next letter lands in it.
  useLayoutEffect(() => {
    if (typed) searchRef.current?.focus({ preventScroll: true });
  }, [typed]);

  // Another place: a fresh list. Set while drawing, so the old search never meets the new rows.
  const [wasAt, setWasAt] = useState(place);
  if (wasAt !== place) {
    setWasAt(place);
    setQuery('');
    setHotId(undefined);
    setUnfolded(null);
    setFit(null);
    setJoined(0);
  }
  // Read or not, and not the rows themselves: a page that draws them anew must not throw an open list back to its start.
  const read = !!rows;
  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
    // The list was away while the place loaded: the keys come back to it.
    if (!phone && place !== undefined && !panelRef.current?.contains(document.activeElement)) (searchRef.current ?? listRef.current)?.focus({ preventScroll: true });
  }, [place, read, phone]);

  // The list is back: the keys go on in it.
  const wasCovered = useRef(false);
  useEffect(() => {
    if (wasCovered.current && !covered && !phone) (searchRef.current && mouse ? searchRef.current : listRef.current ?? searchRef.current)?.focus({ preventScroll: true });
    wasCovered.current = covered;
  }, [covered, phone]); // eslint-disable-line react-hooks/exhaustive-deps -- as the list comes back, not as a mouse is plugged in

  const choose = (r: PickRow | undefined) => {
    if (r?.way?.whole && rowOff(r)) { takeWay(r); return; }
    if (!r || rowOff(r) || props.onRow?.(r)) return;
    noteUsed(memory, r.id);
    if (props.multiple) {
      props.onChangeMany(ids.includes(r.id) ? ids.filter((x) => x !== r.id) : [...ids, r.id]);
      return;
    }
    if (r.id !== props.value) props.onChange(r.id);
    else props.onKeep?.(r.id);
    close();
  };
  const takeWay = (r: PickRow) => {
    if (!r.way) return;
    if (r.way.stays) {
      r.way.onPress();
      return;
    }
    close();
    afterFrames(r.way.onPress);
  };
  const unfold = (r: PickRow) => {
    setHotId(r.id);
    setUnfolded((was) => (was === r.id ? null : r.id));
  };
  const move = (to: number) => {
    const r = flat[Math.max(0, Math.min(flat.length - 1, to))];
    clearTimeout(aim.current.timer);
    setHotId(r?.id);
    reveal(r);
    // The heading of the first row comes along.
    if (to <= 0) listRef.current?.scrollTo({ top: 0 });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    // A word being composed keeps its keys, Escape too: it must not reach the window.
    if (isComposing(e)) {
      e.stopPropagation();
      return;
    }
    // The first Escape empties the search, the next one closes.
    if (e.key === 'Escape' && query) {
      e.preventDefault();
      e.stopPropagation();
      setQuery('');
      setHotId(undefined);
      searchRef.current?.focus({ preventScroll: true });
      return;
    }
    const at = hot ? flat.indexOf(hot) : -1;
    const to = { ArrowDown: at + 1 >= flat.length ? 0 : at + 1, ArrowUp: at <= 0 ? flat.length - 1 : at - 1, Home: 0, End: flat.length - 1, PageDown: at + 6, PageUp: at - 6 }[e.key];
    if (e.key === 'ArrowDown' && !phone && addRef.current && at + 1 >= flat.length) {
      e.preventDefault();
      addRef.current.focus();
    } else if (to !== undefined && !phone) {
      e.preventDefault();
      move(to);
    } else if (e.key === 'Enter' && e.target !== e.currentTarget) {
      // On a link or a label of an unfolded detail: its own key, not the row's.
    } else if (e.key === 'Enter' || (e.key === ' ' && e.target === listRef.current)) {
      e.preventDefault();
      if (hot?.way && rowOff(hot)) takeWay(hot);
      else choose(hot);
    } else if (below && hot && !query && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && tells(hot)) {
      e.preventDefault();
      unfold(hot);
    } else if (e.key === 'Backspace' && !query && props.onBack) {
      e.preventDefault();
      props.onBack();
    } else if (e.target !== searchRef.current && isSearchKey(e)) {
      e.preventDefault();
      setTyped(true);
      setQuery((q) => q + e.key);
      searchRef.current?.focus({ preventScroll: true });
    }
  };
  // On a link of the detail the arrows go on in the list, from the row the detail is about.
  const linkWays: LinkWays = {
    onGo: close,
    onKeyDown: (e) => {
      if (phone || !hot || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) { e.continuePropagation(); return; }
      e.preventDefault();
      (searchRef.current ?? listRef.current)?.focus({ preventScroll: true });
      const at = flat.indexOf(hot), last = flat.length - 1;
      move(e.key === 'ArrowDown' ? (at >= last ? 0 : at + 1) : at <= 0 ? last : at - 1);
    },
  };
  // "New ..." is the arrows' stop after the last row: up goes back to that row, down on to the first.
  const onAddKey = (e: KeyboardEvent) => {
    if (phone || flat.length === 0 || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    (searchRef.current ?? listRef.current)?.focus({ preventScroll: true });
    move(e.key === 'ArrowUp' ? flat.length - 1 : 0);
  };
  // On the way to the detail the pointer crosses other rows: a move that goes mostly sideways waits a moment before it counts.
  const onRowPointer = (e: PointerEvent, r: PickRow) => {
    if (e.pointerType === 'touch') return;
    const a = aim.current;
    const sideways = Math.abs(e.clientX - a.x) > Math.abs(e.clientY - a.y);
    if (e.clientX === a.x && e.clientY === a.y) return;
    a.x = e.clientX;
    a.y = e.clientY;
    clearTimeout(a.timer);
    if (r.id === hot?.id) return;
    if (sideways && beside) a.timer = setTimeout(() => setHotId(r.id), 90);
    else setHotId(r.id);
  };

  // At the foot stands the one note, or, with a pointer to walk over the rows, the marked row's. A phone unfolds different ones.
  const footed = notes.length === 1 || !phone ? notes : [];
  const pickable = found.filter((r) => !rowOff(r)).map((r) => r.id);
  const message = !rows && failed ? 'failed' : !rows ? 'loading' : flat.length === 0 ? (searching ? 'none' : 'empty') : null;
  const row = (r: PickRow) => {
    const on = ids.includes(r.id);
    const body = (
      <>
        {props.multiple ? <span className={s.tick} data-on={on || undefined} aria-hidden="true">{on ? <Icon name="check" size="sm" /> : null}</span> : null}
        <Lead row={r} signed={notes.length > 0} />
        {r.flat && !r.disabledReason && !r.line ? <OneLine name={r.name} tag={r.tag} bits={r.bits} /> : <span className={s.words}>
          <span className={cx(s.name, r.mono && s.mono)}><bdi data-tip={r.name} style={r.font ? { fontFamily: r.font } : undefined}>{r.name}</bdi>{r.tag ? <>{' '}<span className={s.tag}>{r.tag}</span></> : null}</span>
          {r.disabledReason ? <span className={s.reason}>{r.title ? <><bdi className={s.own}>{r.title}</bdi>{' '}<span className={s.because}>{r.disabledReason}</span></> : r.disabledReason}</span> : r.line ? <span className={s.line}>{r.line}</span> : r.bits?.length ? <Bits bits={r.bits} /> : null}
        </span>}
        {r.way ? (phone ? null : <span className={s.way} data-way="" data-quiet={r.way.quiet || undefined}>{r.way.label}</span>) : r.figure ? <span className={s.figure}>{r.figure}</span> : null}
        {on && !props.multiple ? <Icon name="check" size="sm" className={s.check} /> : null}
        {below && tells(r) ? <span className={s.turn} data-unfold="" data-open={unfolded === r.id || undefined} aria-hidden="true"><Icon name="chevron-down" size="sm" /></span> : null}
      </>
    );
    if (!phone) {
      const press = (e: MouseEvent) => {
        const hit = e.target as Element;
        if (hit.closest('[data-way]')) takeWay(r);
        else if (hit.closest('[data-unfold]')) unfold(r);
        else choose(r);
      };
      const option = (
        // The keys are the list's (one focus, aria-activedescendant); a row only takes the pointer, and a press leaves the focus there.
        <div key={r.id} id={optionId(r)} role="option" tabIndex={-1} aria-selected={on} aria-disabled={rowOff(r) || undefined} className={s.row} data-hot={(r === hot && !atAdd) || undefined} onMouseDown={(e) => e.preventDefault()} onPointerMove={(e) => onRowPointer(e, r)} onClick={press} onKeyDown={undefined}>
          {body}
        </div>
      );
      if (!below || unfolded !== r.id) return option;
      return <Fragment key={r.id}>{option}<div className={s.folded}><Detail row={r} sign={sign} head={!!r.title} {...linkWays} /></div></Fragment>;
    }
    const isOpen = unfolded === r.id;
    return (
      <div key={r.id} id={optionId(r)} role="listitem" className={s.phoneRow} data-open={isOpen || undefined}>
        <div className={s.phoneLine}>
          <button type="button" className={s.row} aria-pressed={on} aria-disabled={rowOff(r) || undefined} onClick={() => choose(r)}>{body}</button>
          {r.way ? <button type="button" className={s.way} onClick={() => takeWay(r)}>{r.way.label}</button> : null}
          {tells(r) ? (
            <button type="button" className={s.unfold} aria-expanded={isOpen} aria-label={t('details', { name: r.name })} onClick={() => setUnfolded(isOpen ? null : r.id)}><Icon name="chevron-down" size="sm" /></button>
          ) : null}
        </div>
        {isOpen ? <div className={s.folded}><Detail row={r} sign={sign} head={!!r.title} {...linkWays} /></div> : null}
      </div>
    );
  };

  const band = failed && rows ? <div className={s.band}><ErrorState size="compact" title={t('failed')} error={status?.error} onRetry={status?.onRetry} retrying={status?.retrying} /></div> : null;
  return (
    // The one key handler of the search box and the list.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- the controls inside have the focus; this only hears their Escape
    <div
      ref={panelRef} className={s.panel}
      onClickCapture={askedNow} onKeyDownCapture={(e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Backspace') askedNow(); }}
      // Focusable then, so that Escape is heard after a press on empty ground as well.
      tabIndex={instead ? -1 : undefined}
      onKeyDown={instead ? (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); instead.onEnd(); } } : undefined}
    >
      {top ? <div className={s.top}>{typeof top === 'function' ? top(close) : top}</div> : null}
      {instead ? <div className={s.instead} style={beside ? { flexBasis: (box ?? PICK_TALL) + 48 } : undefined}>{instead.node}</div> : null}
      {showSearch && !instead ? (
        <div className={s.find}>
          <Icon name="search" size="sm" className={s.lens} />
          <input
            ref={searchRef}
            className={s.search}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setTyped(true); // from now on the box stays, also where the list gets short: it holds the focus
              setHotId(undefined);
              listRef.current?.scrollTo({ top: 0 });
            }}
            onKeyDown={onKeyDown}
            placeholder={props.searchPlaceholder ?? t('search')}
            aria-label={t('searchIn', { label })}
            role={phone ? undefined : 'combobox'}
            aria-expanded={phone ? undefined : true}
            aria-controls={phone ? undefined : `${base}-list`}
            aria-activedescendant={!phone && hot ? optionId(hot) : undefined}
            autoComplete="off"
            spellCheck={false}
          />
          {searching ? <BareButton className={s.iconButton} aria-label={t('clearSearch')} onClick={() => { setQuery(''); searchRef.current?.focus(); }}><Icon name="x" size="sm" /></BareButton> : null}
          <span className={s.srOnly} role="status">{searching ? t('found', { count: found.length }) : ''}</span>
        </div>
      ) : null}
      {failedLate ? null : band}
      {instead ? null : message ? (
        <div className={s.message} aria-busy={message === 'loading' || undefined}>
          {message === 'loading' ? (
            <>
              <span className={s.srOnly} role="status">{t('loading')}</span>
              {[62, 48, 70, 54, 40].map((w) => <span key={w} className={s.bone} aria-hidden="true"><i /><span><b style={{ inlineSize: `${w}%` }} /><b style={{ inlineSize: `${w * 0.7}%` }} /></span></span>)}
            </>
          ) : message === 'failed' ? <ErrorState size="sm" title={t('failed')} error={status?.error} onRetry={status?.onRetry} retrying={status?.retrying} /> : (
            <div className={s.nothing}>
              {sign && message === 'empty' ? <PixelSign name={sign} size={32} /> : null}
              <p role={filling ? 'status' : undefined}>{filling ?? (message === 'empty' ? props.emptyText ?? t('empty') : t(more ? 'noMatchYet' : 'noMatch', { q: query.trim() }))}</p>
            </div>
          )}
        </div>
      ) : (
        <div className={s.split} data-detail={beside || undefined} style={beside ? { flexBasis: box ?? (place === undefined ? Math.max(splitHeight(all ?? []), need) : PICK_TALL) } : undefined}>
          <div
            ref={listRef}
            id={`${base}-list`}
            className={s.list}
            data-whole={whole || undefined}
            style={fit === null ? undefined : { maxBlockSize: fit }}
            aria-describedby={footed.length ? `${base}-note` : undefined}
            role={phone ? 'list' : 'listbox'}
            tabIndex={phone || (showSearch && mouse) ? -1 : 0}
            aria-label={label}
            aria-multiselectable={(!phone && props.multiple) || undefined}
            aria-activedescendant={!phone && hot ? optionId(hot) : undefined}
            onKeyDown={phone ? undefined : onKeyDown}
            onScroll={(e) => {
              const el = e.currentTarget;
              markMore(el);
              if (count > flat.length && el.scrollHeight - el.scrollTop - el.clientHeight < 600) setJoined((n) => n + PICK_DRAWN);
            }}
          >
            {groups.map((g) => (
              <div key={g.key} role={phone || !g.label ? undefined : 'group'} aria-label={g.label} className={s.group}>
                {g.label ? <div className={cx(groupLook.head, s.groupHead)} aria-hidden={phone ? undefined : true}><bdi>{g.label}</bdi></div> : null}
                {g.rows.map(row)}
              </div>
            ))}
            {count > flat.length ? <p className={s.end}>{t('cut', { n: flat.length })}</p> : null}
            {more ? <p className={s.end}>{t(more.state === 'loading' ? 'moreLoading' : 'moreMissing')}{more.onRetry ? <ErrorState size="compact" title="" error={more.error} onRetry={more.onRetry} /> : null}</p> : null}
          </div>
          {beside && hot ? <aside key={hot.id} className={s.detail} aria-label={t('details', { name: hot.name })}><Detail row={hot} sign={sign} {...linkWays} /></aside> : null}
        </div>
      )}
      {failedLate ? band : null}
      {/* All of them keep their room, so the window doesn't jump from row to row. */}
      {footed.length && !message && !instead ? (
        <div id={`${base}-note`} className={s.told}>
          {footed.map((n) => {
            const on = footed.length === 1 || n === hot?.note;
            return <p key={n} data-on={on || undefined} aria-hidden={!on || undefined}>{n}</p>;
          })}
        </div>
      ) : null}
      {turn || add || props.foot || (props.multiple && rows) ? (
        <footer className={s.foot}>
          {turn ? (
            <BareButton ref={addRef} className={s.add} data-turn="" onKeyDown={onAddKey} onFocus={() => setAtAdd(true)} onBlur={() => setAtAdd(false)} onClick={() => { (searchRef.current ?? listRef.current)?.focus({ preventScroll: true }); turn.onPress(); }}>
              <Icon name={turn.back ? 'arrow-left' : 'menu'} size="sm" />
              <span>{turn.label}</span>
              {turn.note ? <span className={s.addNote}>{turn.note}</span> : null}
              {turn.back ? null : <Icon name="chevron-right" size="sm" />}
            </BareButton>
          ) : null}
          {add ? (
            <BareButton ref={turn ? undefined : addRef} className={s.add} onKeyDown={onAddKey} onFocus={() => setAtAdd(true)} onBlur={() => setAtAdd(false)} onClick={() => { close(); afterFrames(add.onPress); }}>
              <Icon name="plus" size="sm" />
              <span>{add.label}</span>
              {add.note ? <span className={s.addNote}>{add.note}</span> : null}
            </BareButton>
          ) : null}
          {props.foot ? <span className={s.footEnd}>{props.foot(close)}</span> : null}
          {props.multiple ? (
            <>
              <BareButton className={s.quiet} disabled={pickable.every((id) => ids.includes(id))} onClick={() => props.onChangeMany([...new Set([...ids, ...pickable])])}>{t('all')}</BareButton>
              <BareButton className={s.quiet} disabled={ids.length === 0} onClick={() => props.onChangeMany([])}>{t('clear')}</BareButton>
              <span className={s.footCount} role="status">{ids.length ? t('count', { count: ids.length }) : t('none')}</span>
              <button type="button" className={s.done} onClick={close}>{t('done')}</button>
            </>
          ) : null}
        </footer>
      ) : null}
    </div>
  );
}
