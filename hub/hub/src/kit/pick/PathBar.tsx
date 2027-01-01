// PathBar: where am I, and anywhere else fast. One field over the whole width: one folder up, the computer, then the real path as it is
// written, "/ home / ada / logs": every folder a link, one slash between two. Only the open folder, in bold, has an arrow: it lists the
// folders beside it. Where the room runs out, copy, pin and the last folders go into one "…" at the end, then the computer's name
// gets shorter, then the first folders fold into one button that lists them; the open folder and the one above it always stay. A narrow
// bar has the computer on a line of its own, and on a phone nothing folds: the path slides, with the open folder in sight. A press on the free room (or Ctrl+L) turns the path into text, with folder names completed by Tab. The host reads and goes; this part
// only asks for one folder at a time (`reads.want`), and only while a list is open or something is typed.
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { Popover as AriaPopover } from 'react-aria-components';
import { BareButton } from '../controls/BareButton';
import { cx } from '../controls/Button';
import { Link } from '../controls/Link';
import { CopyButton, CopyStatus, useCopy } from '../data/Ids';
import { isComposing } from '../forms/ime';
import { frameEdge } from '../hubFrame';
import { Icon, type IconName } from '../icons';
import { compareNatural } from '../lang';
import { useElementWidth } from '../layouts/PaneSeparator';
import groupLook from '../overlays/groupHead.module.css';
import { afterFrames, useIsPhone } from '../overlays/shared';
import { PixelSign, type PixelSignName } from '../PixelSign';
import { useMedia } from '../media';
import { useStrings } from '../strings';
import { ownMenu } from '../thing/ownMenu';
import { ThingDots } from '../thing/Thing';
import { foldOf, piecesOf, typedPath, type PathPiece } from './pathBar.pure';
import { PickShell } from './PickShell';
import { PICK_WHOLE } from './pick.pure';
import { useWholeRows } from './wholeList';
import p from './Pick.module.css';
import strings from './pathbar.strings.en.json';
import s from './PathBar.module.css';

/** One folder's names, read by the host. `dir`: the folder these are of (absolute, no "/" at its end); null: none yet. */
export interface PathReads {
  dir: string | null;
  entries: readonly { name: string; dir: boolean }[];
  reading: boolean;
  /** gone: there is no such folder. other: it can't be read, whatever it is. */
  failed: null | 'gone' | 'other';
  want: (dir: string | null) => void;
}

/** A folder to jump to, on this computer or another. */
export interface PathPlace {
  id: string;
  path: string;
  name: string;
  /** Said where it is on another computer, or where there are several. */
  computer?: string;
  sign?: PixelSignName;
  /** Instead of the sign: a storage service's own mark, 16 px. */
  mark?: ReactNode;
}

export interface PathBarMenu { asked: string | undefined; open: (at: Element, path: string) => void }

export interface PathBarProps {
  path: string;
  computerName: string;
  /** The computer's own dropdown, first in the field. */
  computer?: ReactNode;
  reads: PathReads;
  onGo: (path: string) => void;
  /** The address of a folder: its name is a link then, also for a new tab. */
  hrefOf?: ((path: string) => string) | undefined;
  /** A typed path that is a file. Without it the file's folder opens. */
  onFile?: ((folder: string, name: string) => void) | undefined;
  /** The named places on this computer, in the last list. */
  places?: readonly PathPlace[];
  pinned?: readonly PathPlace[];
  recent?: readonly PathPlace[];
  onPlace?: (place: PathPlace) => void;
  onPin?: (on: boolean) => void;
  /** The host's menu of a folder: a right click or "." on its name, three dots in the place of its slash while one points at it, and for
   *  the open folder a row in the "…" at the end. `asked`: the folder whose menu is open. */
  menu?: PathBarMenu;
  /** Ctrl+L belongs to this one. */
  active?: boolean;
  /** false: the host has a field of its own for a typed path. */
  typed?: boolean;
  /** A path as it is written in full, for copying and the hover text: a host whose start is "~" gives paths from "/" and says "~/src" here. */
  full?: (path: string) => string;
  /** How a name is shown (control characters written out). */
  show?: (name: string) => string;
}

const up = (path: string) => path.slice(0, path.lastIndexOf('/')) || '/';
const leafOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);
const join = (dir: string, name: string) => (dir === '/' ? `/${name}` : `${dir}/${name}`);
const asIs = (name: string) => name;

/** Counts up once the fonts are there: what was measured before is measured again. */
function useFonts(): number {
  const [fonts, setFonts] = useState(0);
  useEffect(() => { void document.fonts?.ready.then(() => setFonts(1)); }, []);
  return fonts;
}

/** What stands around a name, px (PathBar.module.css): its own room, the slash behind it (narrower on a phone, wider where its dots can take that place),
 *  the arrow of the last one, the "…" at the start, and the free room that always stays at the end, to press for typing. */
const AROUND = { name: 10, near: 10, slash: 14, dots: 20, arrow: 20, fold: 32, free: 12 } as const;

/** The width of every piece with what stands around it, measured on `ruler`, which holds every name as it is drawn. */
function useWidths(pieces: readonly PathPiece[], ruler: RefObject<HTMLElement | null>, show: (name: string) => string, slash: number, leads: boolean): readonly number[] {
  const fonts = useFonts();
  const [widths, setWidths] = useState<readonly number[]>([]);
  useLayoutEffect(() => {
    if (!ruler.current) return;
    const last = pieces.length - 1;
    setWidths([...ruler.current.children].map((x, i) => Math.ceil(x.getBoundingClientRect().width) + AROUND.name + (i === last ? (leads ? AROUND.arrow : 0) : i === 0 && show('/') === '/' ? 0 : slash)));
  }, [pieces, ruler, fonts, show, slash, leads]);
  return widths;
}
const Ruler = ({ of, pieces, show }: { of: RefObject<HTMLSpanElement | null>; pieces: readonly PathPiece[]; show: (name: string) => string }) => (
  <span ref={of} className={s.ruler} aria-hidden="true">{pieces.map((x, i) => <span key={x.path} data-name={show(x.name)} data-now={i === pieces.length - 1 ? '' : undefined} />)}</span>
);

const foldersOf = (reads: PathReads, dir: string) => (reads.dir === dir ? reads.entries.filter((e) => e.dir) : [])
  .slice()
  .sort((a, b) => Number(a.name.startsWith('.')) - Number(b.name.startsWith('.')) || compareNatural(a.name, b.name));

type TrackProps = Pick<PathBarProps, 'path' | 'onGo' | 'hrefOf' | 'full' | 'show'> & Required<Pick<PathBarProps, 'full' | 'show'>> & {
  reads: PathReads | undefined; onType: (() => void) | undefined; free?: RefObject<HTMLButtonElement | null>; menu?: PathBarMenu | undefined;
  pieces: readonly PathPiece[]; widths: readonly number[]; slash: number;
  /** How wide the path wants to be, px, where something beside it gives way first. */
  want?: number | undefined;
};

/** The pieces themselves, folded to the room there is: "/ home / ada / logs", or "… / ada / logs". */
function Track({ path, pieces, widths, slash, want, reads, onGo, hrefOf, onType, free, full, show, menu }: TrackProps) {
  const t = useStrings(strings);
  const track = useRef<HTMLDivElement>(null);
  const room = useElementWidth(track, true);
  // On a phone and under a finger nothing folds: the whole path stands in its row, slid to the open folder at its end.
  const phone = useIsPhone();
  const touch = useMedia('(hover: none)');
  const slides = phone || touch;
  const row = useRef<HTMLOListElement>(null);
  const [before, setBefore] = useState(false);
  useLayoutEffect(() => {
    const el = row.current;
    if (!slides || !el) return undefined;
    const see = () => setBefore(el.scrollLeft > 1);
    // A wheel turned up and down slides it too, where there is no finger.
    const turn = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const was = el.scrollLeft;
      el.scrollLeft += e.deltaY;
      if (el.scrollLeft !== was) e.preventDefault(); // at its end the page moves on
    };
    el.scrollLeft = el.scrollWidth;
    see();
    el.addEventListener('scroll', see, { passive: true });
    el.addEventListener('wheel', turn, { passive: false });
    return () => { el.removeEventListener('scroll', see); el.removeEventListener('wheel', turn); };
  }, [slides, path, room, widths]);
  const cut = !slides && room && widths.length === pieces.length ? foldOf(widths, room - AROUND.free + 1, AROUND.fold + slash) : 0; // 1: the browser rounds
  const folded = pieces.slice(0, cut);
  const last = pieces.length - 1;
  // With a pointer the menu's dots take the place of the slash; a finger has the menu of the open folder at the end of the bar.
  const dots = menu !== undefined && slash === AROUND.dots ? menu : undefined;
  const piece = (x: PathPiece, i: number) => {
    const name = show(x.name);
    const now = i === last;
    const href = hrefOf?.(x.path);
    const link = { className: s.name!, title: t('goTo', { name: full(x.path) }), 'data-path-piece': '', 'data-literal': '' };
    return (
      // The links inside have the focus; the item hears a right click and "." on them.
      <li key={x.path} className={s.piece} style={{ minInlineSize: Math.min(widths[i] ?? 0, now ? 88 : 64) }} data-now={now ? '' : undefined} data-top={i === 0 ? '' : undefined} {...(menu ? { ...ownMenu((at) => menu.open(at, x.path)), 'data-asked': menu.asked === x.path ? '' : undefined } : {})}>
        {now ? (
          reads ? <Beside path={x.path} name={name} title={full(x.path)} reads={reads} onGo={onGo} show={show} />
            : <strong className={s.name} title={full(x.path)} aria-current="location" data-path-piece="" data-literal="">{name}</strong>
        ) : href === undefined ? <button type="button" {...link} onClick={() => onGo(x.path)}>{name}</button>
          : <Link variant="plain" {...link} href={href}>{name}</Link>}
        {/* "/" is its own slash: none stands behind it. */}
        {now || (i === 0 && name === '/') ? null : <span className={s.end} data-dots={dots ? '' : undefined} style={{ inlineSize: slash }}><i aria-hidden="true">/</i>{dots ? <ThingDots name={name} onMenu={(at) => dots.open(at, x.path)} /> : null}</span>}
      </li>
    );
  };
  return (
    // A path is read from the left in every language.
    <div ref={track} className={s.track} dir="ltr" style={{ flexBasis: want }}>
      <ol ref={row} className={s.pieces} data-slides={slides || undefined} data-before={(slides && before) || undefined} aria-label={t('path')} title={full(path)}>
        {folded.length > 0 ? (
          <li className={s.piece} data-between="">
            <Jump
              label={t('deeper')} look={s.fold} onPick={onGo} field={<Icon name="dots" size="sm" />}
              groups={[{ rows: folded.map((x) => ({ key: x.path, name: show(x.name), ...(x.path === '/' ? {} : { line: full(x.path) }), sign: x.path === '/' ? 'disk' as const : 'folder' as const, value: x.path })) }]}
            />
            <span className={s.end} style={{ inlineSize: slash }}><i aria-hidden="true">/</i></span>
          </li>
        ) : null}
        {pieces.slice(cut).map((x, i) => piece(x, cut + i))}
      </ol>
      {onType ? <button ref={free} type="button" className={s.free} aria-label={t('type')} title={t('type')} onClick={onType} /> : <span className={s.free} data-still="" />}
    </div>
  );
}

/** The path alone, for a window that has a frame and buttons of its own: the same pieces and "…", no box around them. `onType`: the
 *  host's own field for a typed path. Without `reads` the open folder is its name alone. A root with a name ("~") says it with `show`. */
export function PathTrack({ path, reads, onGo, onType, full = asIs, show = asIs }: Pick<PathBarProps, 'path' | 'onGo' | 'full' | 'show'> & { reads?: PathReads | undefined; onType?: () => void }) {
  const ruler = useRef<HTMLSpanElement>(null);
  const pieces = useMemo(() => piecesOf(path), [path]);
  const widths = useWidths(pieces, ruler, show, AROUND.slash, reads !== undefined);
  return (
    <div className={cx(p.pick, s.bar, s.bare)}>
      <Ruler of={ruler} pieces={pieces} show={show} />
      <Track path={path} pieces={pieces} widths={widths} slash={AROUND.slash} reads={reads} onGo={onGo} onType={onType} full={full} show={show} />
    </div>
  );
}

/** Up to this width of the bar the computer stands on a line of its own over its path, which has the whole row then. */
const TWO_LINES = 600;
/** The bar's own edges with the way up, the least a computer's name takes and what stands around it, and the buttons at the end, px. */
const BAR = { start: 50, host: 104, computer: 13, copy: 36, pin: 36, recent: 52, more: 40 } as const;

export function PathBar({ path, computerName, computer, reads, onGo, hrefOf, onFile, places = [], pinned = [], recent = [], onPlace, onPin, menu, active = true, typed = true, full = asIs, show = asIs }: PathBarProps) {
  const t = useStrings(strings);
  const phone = useIsPhone();
  const touch = useMedia('(hover: none)');
  const [typing, setTyping] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const free = useRef<HTMLButtonElement>(null);
  const isPinned = pinned.some((x) => x.path === path && !x.computer);
  const close = useCallback((back: boolean) => {
    setTyping(false);
    if (back) requestAnimationFrame(() => free.current?.focus({ preventScroll: true }));
  }, []);
  // Another folder is open: what was being typed was for the one before.
  useEffect(() => setTyping(false), [path]);
  useEffect(() => {
    if (!active || !typed) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'l' && !document.querySelector('[role="dialog"], [role="alertdialog"]')) {
        e.preventDefault();
        setTyping(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, typed]);

  // Who gives way first: the buttons at the end go into one, then the computer's name gets shorter, then the first folders fold.
  const ruler = useRef<HTMLSpanElement>(null);
  const pieces = useMemo(() => piecesOf(path), [path]);
  const slash = phone || touch ? AROUND.near : menu ? AROUND.dots : AROUND.slash;
  const widths = useWidths(pieces, ruler, show, slash, true);
  const need = widths.reduce((sum, w) => sum + w, AROUND.free);
  const room = useElementWidth(box, true) ?? 0;
  const two = Boolean(computer) && (phone || (room > 0 && room <= TWO_LINES));
  const host = useRef<HTMLDivElement>(null);
  const fonts = useFonts();
  const [hostWide, setHostWide] = useState(0);
  useLayoutEffect(() => {
    const el = host.current;
    if (!el || two) return;
    // As wide as its name wants it, whatever it has now.
    el.style.flex = 'none';
    const wide = Math.ceil(el.getBoundingClientRect().width);
    el.style.flex = '';
    setHostWide(wide);
  }, [two, room, fonts, computerName]);
  const tools = BAR.copy + (onPin ? BAR.pin : 0) + (onPlace ? BAR.recent : 0);
  // Under a finger the "…" is there with any room: it has the open folder's menu, which has no dots to point at then.
  const tight = phone || (touch && menu !== undefined) || (room > 0 && BAR.start + (computer && !two ? hostWide + BAR.computer : 0) + need + tools > room);

  // Where folders fold even beside the shortest computer name, the path asks only for what is left of it: the name takes the rest back.
  const most = room - BAR.start - BAR.host - BAR.computer - BAR.more;
  const cut = computer && !two && tight && !touch && room > 0 ? foldOf(widths, most - AROUND.free, AROUND.fold + slash) : 0;
  const want = cut > 0 ? Math.min(most, AROUND.fold + slash + widths.slice(cut).reduce((sum, w) => sum + w, AROUND.free) + 2) : need;

  const [copied, copy] = useCopy();
  const more = useRef<HTMLSpanElement>(null);
  const jumps: Group<() => void>[] = onPlace ? [
    ...(pinned.length ? [{ label: t('g.pinned'), rows: pinned.map((x) => rowOf(x, 'pin', onPlace)) }] : []),
    ...(recent.length ? [{ label: t('g.recent'), rows: recent.map((x) => rowOf(x, 'recent', onPlace)) }] : []),
    ...(places.length ? [{ label: t('g.places', { name: computerName }), rows: places.map((x) => rowOf(x, 'place', onPlace)) }] : []),
  ] : [];
  const acts: Row<() => void>[] = [
    { key: 'copy', name: t('copy'), icon: 'copy', value: () => copy(full(path)) },
    ...(onPin ? [{ key: 'pin', name: t(isPinned ? 'unpin' : 'pin'), icon: isPinned ? 'star-filled' as const : 'star' as const, value: () => onPin(!isPinned) }] : []),
    ...(typed ? [{ key: 'type', name: phone ? t('type').replace(/ ?[(（].*$/u, '') : t('type'), icon: 'pen' as const, value: () => setTyping(true) }] : []),
    ...(menu ? [{ key: 'menu', name: t('menu'), icon: 'files' as const, value: () => { afterFrames(() => { const at = more.current?.querySelector('button'); if (at) menu.open(at, path); }); } }] : []),
  ];
  const run = (act: () => void) => act();
  // First on its own line, behind the way up on one: the keys go in the order one sees. The key keeps it the same part in both.
  const place = computer ? <div key="computer" ref={host} className={s.computer}>{computer}</div> : null;
  return (
    <div className={s.whole}>
      <div ref={box} className={cx(p.pick, s.bar)} data-typing={typing || undefined} data-two={two || undefined}>
        <Ruler of={ruler} pieces={pieces} show={show} />
        {two ? place : null}
        <BareButton key="up" className={s.tool} aria-label={t('up')} title={t('up')} disabled={path === '/'} onClick={() => onGo(up(path))}><Icon name="arrow-up" size="sm" /></BareButton>
        {two ? null : place}
        {typing ? <Typed path={path} computerName={computerName} reads={reads} onGo={onGo} onFile={onFile} onClose={close} anchor={box} show={show} /> : (
          <Track path={path} pieces={pieces} widths={widths} slash={slash} want={two ? undefined : want} reads={reads} onGo={onGo} hrefOf={hrefOf} onType={typed ? () => setTyping(true) : undefined} free={free} full={full} show={show} menu={menu} />
        )}
        {typing ? null : tight ? (
          <span ref={more} className={s.tools}>
            <Jump label={t('more')} {...(jumps.length ? { find: t('findPlace') } : {})} look={s.more} groups={[{ rows: acts }, ...jumps]} onPick={run} field={<Icon name={copied === 'copied' ? 'check' : 'dots'} size="sm" />} />
            <CopyStatus state={copied} />
          </span>
        ) : (
          <span className={s.tools}>
            <CopyButton text={full(path)} label={t('copy')} />
            {onPin ? <BareButton className={s.tool} aria-pressed={isPinned} aria-label={t(isPinned ? 'unpin' : 'pin')} title={t(isPinned ? 'unpin' : 'pin')} onClick={() => onPin(!isPinned)}><Icon name={isPinned ? 'star-filled' : 'star'} size="sm" /></BareButton> : null}
            {onPlace ? <Jump className={s.recent} label={t('recent')} find={t('findPlace')} empty={t('noRecent')} groups={jumps} onPick={run} field={<Icon name="history" size="sm" />} /> : null}
          </span>
        )}
      </div>
    </div>
  );
}

interface Row<T> { key: string; name: string; line?: string; sign?: PixelSignName; mark?: ReactNode; icon?: IconName; value: T }
interface Group<T> { label?: string; rows: readonly Row<T>[] }
const rowOf = (x: PathPlace, kind: string, go: (place: PathPlace) => void): Row<() => void> => ({
  key: `${kind}:${x.id}`, name: x.name, sign: x.sign ?? 'folder', mark: x.mark, value: () => go(x),
  ...(kind === 'place' ? {} : { line: x.computer ? `${x.computer} · ${x.path}` : x.path }),
});

/** A button that opens a list in the Hub's one dropdown form: `field` is what stands in it, `look` how it is drawn. */
function Jump<T>({ label, title = label, find, empty, groups, now, onPick, onOpen, field, className, look }: { label: string; title?: string; find?: string; empty?: string; groups: readonly Group<T>[]; now?: string | undefined; onPick: (value: T) => void; onOpen?: (open: boolean) => void; field: ReactNode; className?: string | undefined; look?: string | undefined }) {
  const [open, setOpen] = useState(false);
  const turn = (next: boolean) => { setOpen(next); onOpen?.(next); };
  return (
    <span className={cx(s.jump, className)} title={title}>
      <PickShell label={label} size="toolbar" field={field} isOpen={open} onOpenChange={turn} width="plain" className={cx(s.arrow, look)}>
        {(close) => <Rows label={label} find={find} empty={empty} groups={groups} now={now} onPick={(v) => { close(); onPick(v); }} />}
      </PickShell>
    </span>
  );
}

/** What a list is made of, for its height: headings and rows. */
const PIECES = `.${p.groupHead}, [role=option]`;

function Rows<T>({ label, find, empty, groups, now, onPick }: { label: string; find: string | undefined; empty: string | undefined; groups: readonly Group<T>[]; now: string | undefined; onPick: (value: T) => void }) {
  const t = useStrings(strings);
  const id = useId();
  const [words, setWords] = useState('');
  const want = words.trim().toLowerCase();
  const kept = groups.map((g) => ({ ...g, rows: g.rows.filter((r) => !want || `${r.name} ${r.line ?? ''}`.toLowerCase().includes(want)) })).filter((g) => g.rows.length > 0);
  const flat = kept.flatMap((g) => g.rows);
  const [hot, setHot] = useState<string | undefined>(now);
  const at = Math.max(0, flat.findIndex((r) => r.key === hot));
  const list = useRef<HTMLDivElement>(null);
  // The keys go to the search, or to the list where there is none: after mounting, never by autoFocus. That one focuses before the
  // window this list may stand over knows the list as its own, and the window closes.
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => afterFrames(() => (box.current ?? list.current)?.focus({ preventScroll: true })), []);
  useEffect(() => { list.current?.querySelector('[data-hot]')?.scrollIntoView({ block: 'nearest' }); }, [at]);
  useWholeRows(list, { rows: [want, ...flat.map((r) => r.key)].join('\n'), isRow: PIECES });
  const onKey = (e: KeyboardEvent) => {
    // A key of a word being composed is that word's: it picks no row and closes nothing.
    if (isComposing(e)) { e.stopPropagation(); return; }
    // The first Escape empties the search, the second one closes, as in every list of the Hub.
    if (e.key === 'Escape' && words) { e.preventDefault(); e.stopPropagation(); setWords(''); setHot(now); return; }
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (step && flat.length) { e.preventDefault(); setHot(flat[(at + step + flat.length) % flat.length]!.key); }
    if (e.key === 'Enter' && flat[at]) { e.preventDefault(); onPick(flat[at].value); }
  };
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- the keys of the field or the list inside
    <div className={p.panel} onKeyDown={onKey}>
      {find ? (
        <div className={p.find}>
          <Icon name="search" size="sm" className={p.lens} />
          <input ref={box} className={p.search} aria-label={find} aria-controls={`${id}-list`} {...(flat[at] ? { 'aria-activedescendant': `${id}-${at}` } : {})} placeholder={find} value={words} spellCheck="false" autoComplete="off" onChange={(e) => { setWords(e.target.value); setHot(undefined); }} />
        </div>
      ) : null}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a list without a search field takes the keys itself */}
      <div ref={list} id={`${id}-list`} role="listbox" aria-label={label} className={p.list} data-whole={flat.length <= PICK_WHOLE || undefined} {...(find ? {} : { tabIndex: 0,...(flat[at] ? { 'aria-activedescendant': `${id}-${at}` } : {}) })}>
        {flat.length === 0 ? <p className={p.end}>{want ? t('none') : empty ?? t('alone')}</p> : kept.map((g, i) => (
          <div key={g.label ?? i} className={p.group} role="group" aria-label={g.label}>
            {g.label ? <div className={cx(groupLook.head, p.groupHead)}>{g.label}</div> : null}
            {g.rows.map((r) => (
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus -- the keys are on the panel
              <div key={r.key} id={`${id}-${flat.indexOf(r)}`} role="option" aria-selected={r.key === now} className={p.row} data-hot={r.key === flat[at]?.key ? '' : undefined} onPointerMove={() => setHot(r.key)} onClick={() => onPick(r.value)}>
                <span className={p.lead}>{r.icon ? <Icon name={r.icon} size="sm" /> : r.mark ?? <PixelSign name={r.sign ?? 'folder'} size={16} />}</span>
                <span className={p.words}><span className={p.name}><bdi data-literal="">{r.name}</bdi></span>{r.line ? <span className={p.line} data-literal="">{r.line}</span> : null}</span>
                {r.key === now ? <Icon name="check" size="sm" className={p.check} /> : null}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** The open folder, with the folders beside it behind its name (the top one: those in it), read only while that list is open. */
function Beside({ path, name, title, reads, onGo, show }: { path: string; name: string; title: string; reads: PathReads; onGo: (path: string) => void; show: (name: string) => string }) {
  const t = useStrings(strings);
  const top = path === '/';
  const of = up(path);
  const rows = foldersOf(reads, of).map((e) => ({ key: join(of, e.name), name: show(e.name), sign: 'folder' as const, value: join(of, e.name) }));
  return (
    <Jump
      label={t(top ? 'inside' : 'beside', { name })} title={title} look={s.here} find={t('find')} groups={[{ rows }]} now={top ? undefined : path}
      empty={reads.failed ? t('failed') : reads.dir !== of || reads.reading ? t('reading') : t('alone')}
      onOpen={(open) => reads.want(open ? of : null)} onPick={(to) => { if (to !== path) onGo(to); }}
      field={<span className={s.hereName} aria-current="location" data-path-piece="" data-literal="">{name}</span>}
    />
  );
}

/** The path as text. Tab completes a folder's name, the arrows choose one, Enter goes, Esc leaves it as it was. */
function Typed({ path, computerName, reads, onGo, onFile, onClose, anchor, show }: Pick<PathBarProps, 'path' | 'computerName' | 'reads' | 'onGo' | 'onFile'> & { onClose: (back: boolean) => void; anchor: React.RefObject<HTMLDivElement | null>; show: (name: string) => string }) {
  const t = useStrings(strings);
  const [value, setValue] = useState(path);
  const [touched, setTouched] = useState(false);
  const [hot, setHot] = useState(-1);
  const [asked, setAsked] = useState<{ to: string; at: string } | null>(null);
  const [bad, setBad] = useState<{ path: string; near: string | null } | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const { want } = reads;
  useEffect(() => { field.current?.focus(); field.current?.select(); return () => want(null); }, [want]);
  const cut = value.lastIndexOf('/');
  const dir = typedPath(value.slice(0, cut + 1), path) ?? path;
  const leaf = value.slice(cut + 1);
  const listing = touched && !asked && !bad;
  useEffect(() => { if (asked) want(asked.at); else if (listing) want(dir); }, [want, asked, listing, dir]);
  const options = useMemo(() => (listing ? foldersOf(reads, dir).filter((e) => e.name.toLowerCase().startsWith(leaf.toLowerCase()) && (leaf.startsWith('.') || !e.name.startsWith('.'))).slice(0, 50) : []), [listing, reads, dir, leaf]);

  // What was typed is looked for in its folder, and where that is missing too, in the one above: so the nearest one is known.
  useEffect(() => {
    if (!asked || reads.dir !== asked.at || reads.reading) return;
    const { to, at } = asked;
    if (reads.failed === 'gone' && at !== '/') { setAsked({ to, at: up(at) }); return; }
    setAsked(null);
    const found = at === up(to) ? reads.entries.find((e) => e.name === leafOf(to)) : undefined;
    if (reads.failed || to === '/' || found?.dir) { onClose(true); if (to !== path) onGo(to); }
    else if (found) { onClose(true); if (onFile) onFile(at, found.name); else onGo(at); }
    else setBad({ path: to, near: at });
  }, [asked, reads, onGo, onFile, onClose, path]);

  const go = (words: string) => {
    const to = typedPath(words, path);
    if (to === null) setBad({ path: words, near: null });
    else setAsked({ to, at: up(to) });
  };
  const list = useRef<HTMLDivElement>(null);
  useWholeRows(list, { rows: [value, ...options.map((x) => x.name)].join('\n'), isRow: PIECES });
  const type = (next: string) => { setValue(next); setTouched(true); setHot(-1); setBad(null); setAsked(null); };
  const take = (name: string) => type(`${value.slice(0, cut + 1)}${name}/`);
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (isComposing(e)) { e.stopPropagation(); return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(true); }
    else if (e.key === 'Enter') { e.preventDefault(); go(options[hot] ? `${value.slice(0, cut + 1)}${options[hot].name}` : value); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!touched) setTouched(true);
      else if (options.length) setHot((h) => (e.key === 'ArrowDown' ? (h + 1) % options.length : (h <= 0 ? options.length : h) - 1));
    } else if (e.key === 'Tab' && !e.shiftKey && options.length) {
      e.preventDefault();
      const names = options.map((x) => x.name);
      let same = names[0]!;
      for (const n of names) while (!n.toLowerCase().startsWith(same.toLowerCase())) same = same.slice(0, -1);
      if (hot >= 0) take(names[hot]!);
      else if (names.length === 1) take(names[0]!);
      else if (same.length > leaf.length) type(value.slice(0, cut + 1) + same);
      else setHot(0);
    }
  };
  return (
    <>
      <input
        ref={field} className={s.input} value={value} dir="ltr" spellCheck="false" autoComplete="off" autoCapitalize="off" role="combobox" aria-expanded={options.length > 0} aria-controls={`${id}-names`} aria-autocomplete="list"
        aria-label={t('typed', { name: computerName })} aria-invalid={bad ? true : undefined} aria-describedby={bad ? `${id}-bad` : undefined} {...(hot >= 0 ? { 'aria-activedescendant': `${id}-name-${hot}` } : {})}
        onChange={(e) => type(e.target.value)} onKeyDown={onKey}
        onBlur={(e) => { if (!(e.relatedTarget instanceof Element && e.relatedTarget.closest('[data-path-more]'))) onClose(false); }}
      />
      <AriaPopover triggerRef={anchor} isOpen={options.length > 0 || bad !== null} isNonModal placement="bottom start" offset={8} {...frameEdge()} containerPadding={12} className={cx(p.pick, p.pop)} data-width="plain" data-path-more="">
        <div className={p.frame}>
          <div className={p.inside}>
            {bad ? (
              <div id={`${id}-bad`} role="alert" className={s.bad}>
                <span>{bad.near === null ? t('bad') : t('gone', { path: show(bad.path), name: computerName })}</span>
                {bad.near !== null ? <button type="button" className={p.way} onClick={() => { onClose(true); if (bad.near !== path) onGo(bad.near!); }}>{t('nearest', { path: show(bad.near) })}</button> : null}
              </div>
            ) : (
              <div ref={list} id={`${id}-names`} role="listbox" aria-label={t('typed', { name: computerName })} className={p.list} data-whole={options.length <= PICK_WHOLE || undefined}>
                {options.map((e, i) => (
                  // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus -- the field has the keys
                  <div key={e.name} id={`${id}-name-${i}`} role="option" aria-selected={i === hot} className={p.row} data-hot={i === hot ? '' : undefined} onMouseDown={(ev) => ev.preventDefault()} onPointerMove={() => setHot(i)} onClick={() => go(`${value.slice(0, cut + 1)}${e.name}`)}>
                    <span className={p.lead}><PixelSign name="folder" size={16} /></span>
                    <span className={p.words}><span className={p.name}><bdi data-literal="">{show(e.name)}</bdi></span></span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </AriaPopover>
    </>
  );
}
