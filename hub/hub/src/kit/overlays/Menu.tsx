// ActionMenu: the row/overflow "⋯" menu, a popover from 600 px and a bottom tray below. Use Select instead for a form
// value, and kit/pick for a list one picks from. The look is that of kit/pick ("More air"): a head with the
// thing's sign, name and one fact (`about`), groups with short titles, the Hub's pixel signs (MenuSign), at most one short line
// under an entry and the rest behind an "i" (hover, or the entry reached by key; on a phone a press unfolds it).
// A lead column (a sign, a MenuThumb picture or the on/off box), the shortcut hint at the end in mono. Destructive items always end the
// menu after a divider, whatever order the page passes. Items that open a dialog or drawer (`opens`) end with "…". A
// disabled item can carry its reason, shown under its label; any item can carry a description there, which a disabled
// item's reason replaces. A disabled item stays in the arrow-key order (aria-disabled, its reason as its accessible
// description): choosing it does nothing and leaves the menu open. A copy item (`copy`) copies its text, says "Copied"
// on the item for COPIED_MS and then closes the menu, with no toast.
// Groups (`MenuGroup`) declare their kind: plain, one-of (`select: 'one'`, menuitemradio, a blue check on the
// page's `current`) or on/off (`select: 'many'`, menuitemcheckbox with the kit box). A legacy item with `checked` is an
// on/off choice in a run of its own. A reason is said once: reasons shared by two or more disabled items of a
// section, and a group's `note`, show as one note at the top of the section that describes exactly those items.
// A `footer` holds at most two actions in the menu's last section ("Menu actions"), after the danger area,
// sticky at the bottom of the scrolling menu (MenuFooter's look): arrows, typeahead and Enter reach it as any item.
// Any open menu closes when its context ends (a realm switch, sign-out); the phone tray is also counted by the overlay
// stack and gives focus to the page title when its trigger is gone, as Dialog and Drawer do.
import './windowStyle.css';
import { type ReactElement, type ReactNode, type RefObject, useCallback, useEffect,useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dialog as AriaDialog, Header, Heading, Menu, MenuItem, MenuSection, MenuTrigger, Modal, ModalOverlay, Popover as AriaPopover, Pressable, Separator, Text } from 'react-aria-components';
import { IconButton, anchorProps, cx } from '../controls/Button';
import { Kbd } from '../controls/Kbd';
import linkStrings from '../controls/Link.strings.en.json';
import { copyText } from '../data/Ids';
import { OwnDirection } from '../data/OwnDirection';
import { frameEdge, hubFrame } from '../hubFrame';
import { CardScopeReset } from '../layouts/CardEdge';
import { Icon, type IconName } from '../icons';
import { PixelSign } from '../PixelSign';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import menuStrings from './Menu.strings.en.json';
import strings from './strings.en.json';
import corner from './cutCorner.module.css';
import groupLook from './groupHead.module.css';
import s from './Menu.module.css';
import { type FooterActions, menuFooterClass } from './MenuFooter';
import { actIcon } from './menuActs';
import { menuAnchors } from './menuAnchor';
import { MenuSign } from './MenuSign';
import { DANGER_STANDS_MS, type StillItem, type StillSection, isDangerous, stillSections } from './Menu.still';
import { POPOVER_OFFSET, useCloseOnContextEnd, useCloseOnLeave, useEndsAtRest, useFocusReturn, useIsPhone, useOverlayStack } from './shared';
// The model (items, sections, reasons, initial focus, footer) is shared with the terminal build: Menu.model.ts.
import { COPIED_MS, LIST_BACK, type MenuAbout, type MenuAction, type MenuList, type MenuSectionModel, type PlainAction, footerSection, listShown, menuInitialKey, menuLabel, menuSections, shortHelp, titledGroups } from './Menu.model';

export { COPIED_MS, footerSection, menuInitialKey, menuLabel, menuSections, runMenuAction } from './Menu.model';
export type { MenuAbout, MenuAction, MenuEntry, MenuGroup, MenuList, MenuSectionModel, PlainAction } from './Menu.model';

/** A small layout picture for a menu row's lead place (22×16): `cells` are [x, y, w, h] in grid units. */
export function MenuThumb({ cells }: { cells: readonly (readonly [x: number, y: number, w: number, h: number])[] }) {
  const w = Math.max(1, ...cells.map(([x, , cw]) => x + cw));
  const h = Math.max(1, ...cells.map(([, y, , ch]) => y + ch));
  const gx = 22 / w;
  const gy = 16 / h;
  return (
    <svg className={s.thumb} viewBox="0 0 22 16" width="22" height="16" aria-hidden="true" focusable="false">
      {cells.map(([x, y, cw, ch], k) => (
        <rect key={k} x={x * gx + 0.5} y={y * gy + 0.5} width={Math.max(0, cw * gx - 1)} height={Math.max(0, ch * gy - 1)} rx="1" />
      ))}
    </svg>
  );
}

/** The class of a menu's footer section: MenuFooter's look, reaching across the menu's padding. ActionMenu's
 *  footer uses it; a host's own React Aria Menu gives it to its last MenuSection. */
export const menuFooterSectionClass = cx(s.section, s.footer, menuFooterClass);

/** The class of a host menu's search row: a wrapper around a kit SearchField, the first child of the menu's scroller
 *  (before the Menu, inside a React Aria Autocomplete). It stays at the top while the list scrolls. */
export const menuSearchClass = s.search;

/** The stepped frame of every menu, for a host with a React Aria Menu of its own: `<Popover className={menuPopoverClass}><MenuFrame>…`. */
export const menuPopoverClass = s.popover ?? '';
/** The space React Aria keeps between a popover and the edge of the window. */
const EDGE = 12;
export function MenuFrame({ children }: { children: ReactNode }) {
  return <div className={cx(s.frame, corner.outer)} data-menu-frame=""><div className={cx(s.inside, corner.inner)}>{children}</div></div>;
}

export interface ActionMenuProps {
  /** Entries in display order. What is a button on the page already is not repeated here. */
  items: MenuList;
  /** The head: whose menu this is. Without it a `title` alone stands there. */
  about?: MenuAbout | undefined;
  /** Accessible name and tooltip of the default "⋯" trigger. */
  label?: string;
  /** A custom trigger (a kit Button). Defaults to an IconButton with dots. `null` (with `anchor`): no trigger of the menu's
   *  own; it opens only through `isOpen`, from the page's gesture on the thing it is about (a tab's right-click). */
  trigger?: ReactElement | null;
  /** Position the popover against this element instead of the trigger (a tab whose menu it is). Unset: the trigger,
   *  as before. The phone tray does not use it. */
  anchor?: RefObject<Element | null>;
  /** Kit icon to show with the label. */
  icon?: IconName;
  /** The default trigger's size; 'toolbar' is a toolbar control (`--tb-ctl-h`, so a toolbar size scope sets it). */
  size?: 'sm' | 'md' | 'toolbar';
  /** Preferred position relative to the trigger. 'end top': beside it, with the window's whole height to use (a row of the left menu). */
  placement?: 'bottom start' | 'bottom end' | 'top start' | 'top end' | 'end top';
  /** Controlled open state, for opening from a key (`.` / Shift F10 on a row). */
  isOpen?: boolean;
  /** Receive a request to open or close. */
  onOpenChange?: (open: boolean) => void;
  /** Below 600 px the menu is a bottom tray; `'popover'` keeps it anchored, as Popover's `phone` does. */
  phone?: 'tray' | 'popover';
  /** The tray's title, the row's subject ("Row actions · atlas-01"); defaults to `label`, then "More actions". */
  title?: string;
  /** The title is data (a path, a stored name), not a sentence: it keeps its own direction (OwnDirection). */
  titleIsData?: boolean;
  /** The default dots trigger without the three-dot look (the Board's menu). */
  plain?: boolean;
  /** At most two actions kept at the bottom of the menu, the primary first: the last section, after the
   *  danger area, sticky while the menu scrolls. Plain items: no danger tone, no on/off choice. */
  footer?: FooterActions<PlainAction & { tone?: 'default' }>;
  overflow?: readonly MenuAction[];
  footerNote?: string;
}

/** How the person last acted: a menu opened with no focus strategy of React Aria's (a caller's key handler setting
 *  `isOpen`: Board '.', Tabs Shift+F10) is a keyboard open when the last input was a key. The listeners are
 *  installed once, when this module loads. */
let lastInput: 'keyboard' | 'pointer' = 'pointer';
/** Where the person last acted: the button a menu was opened from. */
let lastAt: EventTarget | null = null;
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', (e) => { lastInput = 'keyboard'; lastAt = e.target; }, true);
  document.addEventListener('pointerdown', (e) => { lastInput = 'pointer'; lastAt = e.target; }, true);
}

/** The pointers held down right now, by id: a tray opened by a mouse press start arms. A release the document
 *  never sees (made in another window) is reconciled: the window losing focus, or the pointer moving with no button held,
 *  forgets it. */
const held = new Set<number>();
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', (e) => { held.add(e.pointerId); }, true);
  for (const e of ['pointerup', 'pointercancel'] as const) document.addEventListener(e, (ev) => { held.delete(ev.pointerId); }, true);
  document.addEventListener('pointermove', (e) => { if (e.buttons === 0) held.delete(e.pointerId); }, true);
  window.addEventListener('blur', () => { held.clear(); });
}

/** Tray events stay in the tray: React bubbles a portal's events to the trigger's owners, and a click, double click,
 *  right click or drag on the tray's title or scrim must not reach the row the trigger sits in. */
const keepIn = (e: { stopPropagation: () => void }) => e.stopPropagation();

/** The whole help beside its "i", over everything: the menu scrolls and is cut to its frame, so the bubble stands on the page itself.
 *  Only for the eye; a screen reader has the text as the entry's description. */
function HelpBubble({ text, at }: { text: string; at: DOMRect }) {
  const width = 280;
  const rtl = document.documentElement.dir === 'rtl';
  // Beside the menu, at the entry's height, so no other entry is covered. Without room there: under the "i", or over it near the screen's end.
  const hub = hubFrame();
  const beside = rtl ? at.left - 24 - width >= hub.left + 12 : at.right + 24 + width <= hub.right - 12;
  const low = at.bottom + 140 > window.innerHeight;
  const under = Math.max(hub.left + 12, Math.min(hub.right - width - 12, at.right - width));
  const place = {
    left: beside ? (rtl ? at.left - 24 - width : at.right + 24) : under,
    ...(low ? { bottom: window.innerHeight - (beside ? at.bottom + 8 : at.top - 6) } : { top: beside ? at.top - 8 : at.bottom + 6 }),
  };
  return <div className={s.bubble} aria-hidden="true" data-menu-help="" style={{ width, ...place }}><MenuFrame>{text}</MenuFrame></div>;
}

/** The entries as they were when a press on a row of the open menu began, until it ends: what is read meanwhile can add, move or take
 *  away a row, and the press would end on another one or on none. The second is to be called when a row acts: what it changes shows
 *  at once. */
function useStillWhilePressed<T>(open: boolean, menu: RefObject<HTMLElement | null>, now: T): readonly [T, () => void] {
  const [pressed, setPressed] = useState(false);
  const drawn = useRef(now);
  if (!pressed || !open) drawn.current = now;
  useEffect(() => {
    if (!open) return;
    let wait = 0;
    const end = (ms: number) => {
      window.clearTimeout(wait);
      wait = window.setTimeout(() => setPressed(false), ms);
    };
    const down = (e: PointerEvent) => {
      // Not the menu's scrollbar, nor another button: those can end without a word.
      const row = e.button === 0 && e.target instanceof Element ? e.target.closest('[role^="menuitem"]') : null;
      if (!row || !menu.current?.contains(row)) return;
      window.clearTimeout(wait);
      setPressed(true);
    };
    // Opened by a press that is still down: it can be drawn onto a row and end there.
    if (held.size > 0 && lastInput === 'pointer') setPressed(true);
    // The click is what chooses, and it comes after the release; a press that became a scroll has none.
    const up = () => end(300);
    const over = () => end(0);
    // A move with no button held: the press ended where the document never saw it.
    const moved = (e: PointerEvent) => { if (e.buttons === 0) over(); };
    document.addEventListener('pointermove', moved, true);
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('click', over, true);
    document.addEventListener('pointercancel', over, true);
    window.addEventListener('blur', over);
    return () => {
      window.clearTimeout(wait);
      document.removeEventListener('pointermove', moved, true);
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('click', over, true);
      document.removeEventListener('pointercancel', over, true);
      window.removeEventListener('blur', over);
      setPressed(false);
    };
  }, [open, menu]);
  return [drawn.current, useCallback(() => setPressed(false), [])];
}

/** The rows of the open menu, each in the place it was first drawn in (Menu.still.ts); the second is to be called when a row acts whose
 *  own answer is another list. A dangerous row that has just come under the pointer takes no press. */
function useStillRows(open: boolean, menu: RefObject<HTMLElement | null>, now: readonly MenuSectionModel[]): readonly [StillSection[], () => void] {
  const drawn = useRef<StillSection[] | undefined>(undefined);
  const own = useRef(false);
  // The rows that came, or moved, while the menu was open, and when.
  const since = useRef(new Map<string, number>());
  const { sections, replaced } = stillSections(open ? drawn.current : undefined, now, own.current);
  const ids = sections.flatMap((x) => x.items.map((i) => i.action.id)).join('\n');
  const danger = useRef(new Set<string>());
  useLayoutEffect(() => {
    danger.current = new Set(sections.flatMap((x) => x.items.filter((i) => isDangerous(i.action)).map((i) => i.action.id)));
    if (!open) {
      drawn.current = undefined;
      own.current = false;
      since.current.clear();
      return;
    }
    const before = new Set(drawn.current?.flatMap((x) => x.items.map((i) => i.action.id)));
    if (drawn.current) for (const id of ids.split('\n')) if (replaced || !before.has(id)) since.current.set(id, performance.now());
    if (replaced) own.current = false;
    drawn.current = sections;
  });
  // Rows that join at the end take the room below; the menu keeps its place and its side, and scrolls when there is none.
  const count = useRef(0);
  const stood = useRef(0);
  useLayoutEffect(() => {
    const list = menu.current;
    const grown = open && count.current > 0 && !replaced && sections.length > count.current;
    count.current = open ? sections.length : 0;
    if (!open || !list) return;
    const tray = list.closest<HTMLElement>('[data-hub-tray]');
    const box = tray ?? list.closest<HTMLElement>('[data-menu-frame]');
    if (!box) return;
    if (!grown) { stood.current = box.offsetHeight; return; }
    // A tray, and a menu above its button, stand on their lower edge: growing would lift every row.
    if (tray) tray.style.maxHeight = `${stood.current}px`;
    const pop = list.closest<HTMLElement>('[data-placement]');
    pop?.style.setProperty('--menu-room', `${pop.dataset.placement === 'top' ? stood.current : Math.max(stood.current, window.innerHeight - EDGE - box.getBoundingClientRect().top)}px`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the rows by their ids
  }, [open, ids]);
  useEffect(() => {
    if (!open) return undefined;
    let refused: Element | null = null;
    const down = (e: PointerEvent) => {
      refused = null;
      const row = e.target instanceof Element ? e.target.closest<HTMLElement>('[role^="menuitem"]') : null;
      if (!row || !menu.current?.contains(row)) return;
      const id = row.dataset.key ?? '', at = since.current.get(id);
      if (at === undefined || !danger.current.has(id) || performance.now() - at >= DANGER_STANDS_MS) return;
      refused = row;
      e.stopPropagation();
    };
    const rest = (e: Event) => {
      if (!refused || !(e.target instanceof Node) || !refused.contains(e.target)) return;
      e.stopPropagation();
      if (e.type === 'mousedown' || e.type === 'click') e.preventDefault();
      if (e.type === 'click') refused = null;
    };
    const REST = ['mousedown', 'pointerup', 'mouseup', 'touchstart', 'touchend', 'click'] as const;
    // On the window, before React hears of it.
    window.addEventListener('pointerdown', down, true);
    for (const k of REST) window.addEventListener(k, rest, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      for (const k of REST) window.removeEventListener(k, rest, true);
    };
  }, [open, menu]);
  return [sections, useCallback(() => { own.current = true; }, [])];
}

/** What a row draws of a line under its label. */
const drawnLine = (text: string | undefined) => {
  const h = shortHelp(text ?? '');
  return h.more ? h.line : text;
};

/** A value of a list in two parts, so that where the room ends it is cut in the middle and its end stays to be read. */
function ends(value: string): [string, string] {
  const cut = value.lastIndexOf('…') + 1;
  if (cut > 0) return [value.slice(0, cut), value.slice(cut)];
  const end = /\.[a-z0-9-]+$/i.exec(value)?.[0] ?? '';
  return [value.slice(0, value.length - end.length), end];
}

/** A list one picks from, with one or two actions under its last rule ("Another folder…", "Manage…"): they stand at the menu's foot as
 *  its `footer` does, and only the rows above them scroll. So the way to what is not in the list is in sight in any window.
 *  Rows that came while the menu was open are never the foot, and it stays the foot over them: nothing that was there moves. */
function closingSection(all: readonly StillSection[]): { at: number; foot: StillSection } | undefined {
  const at = all.findLastIndex((x) => !x.late);
  const last = all[at];
  if (!last?.rule || last.danger || last.select !== undefined || last.label !== undefined || last.notes.length > 0 || last.items.length > 2) return undefined;
  return all.slice(0, at).some((x) => x.select === 'one') ? { at, foot: { ...last, rule: false } } : undefined;
}

/** Where the rows happen to end whole at the menu's edge (or at its foot), the menu gets lower by less than a row or two, so that the last
 *  one is cut through its middle: a whole row in the fade reads as one that is switched off, and none in it as the end of the list. */
function cutLastRow(list: HTMLElement) {
  if (list.scrollTop > 0 || list.scrollHeight - list.clientHeight <= 1 || list.closest('[data-hub-tray]')) return;
  const foot = list.querySelector(':scope > [data-menu-footer]');
  const edge = foot ? foot.getBoundingClientRect().top : list.getBoundingClientRect().bottom;
  const seen = [...list.querySelectorAll('[role^="menuitem"]')].filter((r) => !foot?.contains(r)).map((r) => r.getBoundingClientRect()).filter((r) => r.top < edge);
  const last = seen.at(-1);
  if (!last || seen.length < 2 || (edge - last.top > last.height * 0.3 && edge - last.top < last.height * 0.7)) return;
  const cut = edge - last.top >= last.height * 0.7 ? last : seen.at(-2);
  if (cut) list.style.maxHeight = `${Math.round(list.clientHeight - (edge - cut.top - cut.height / 2))}px`;
}

/** The menus whose first list has been drawn. */
const opened = new WeakSet<HTMLElement>();

/** Given its first group, says on the menu whether more rows follow below, for the fade there (Menu.module.css), and how much of it its
 *  foot covers, so that a row reached by key stands above it. Measured, not a scroll timeline: not every browser has those. */
const watchRows = (first: HTMLElement | null) => {
  const list = first?.parentElement;
  if (!list) return undefined;
  const look = () => {
    const foot = list.querySelector<HTMLElement>(':scope > [data-menu-footer]');
    if (foot) list.style.setProperty('--foot-h', `${foot.offsetHeight}px`);
    list.toggleAttribute('data-rows-follow', list.scrollHeight - list.clientHeight - list.scrollTop > 1);
  };
  const sizes = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(look);
  // The groups too: one that gets lower (a line wraps anew) changes how far the menu scrolls, not the menu's own size.
  const all = () => { look(); for (const x of [list, ...list.children]) sizes?.observe(x); };
  all();
  const rows = new MutationObserver(all);
  rows.observe(list, { childList: true, subtree: true });
  list.addEventListener('scroll', look, { passive: true });
  // Once, before the menu is first painted: React Aria has given it its room by then. Another list in the open menu ("replaced") is not
  // cut: React Aria places it anew by its whole height, and has not done so yet.
  list.style.removeProperty('max-height');
  const frame = opened.has(list) ? 0 : requestAnimationFrame(() => { cutLastRow(list); look(); });
  opened.add(list);
  return () => {
    cancelAnimationFrame(frame);
    sizes?.disconnect();
    rows.disconnect();
    list.removeEventListener('scroll', look);
  };
};

/** Open a menu of commands from one labelled button. */
export function ActionMenu({ items: itemsNow, about, label, trigger, anchor, icon = 'dots', size = 'md', placement = 'bottom end', isOpen, onOpenChange, phone = 'tray', title, titleIsData, plain, footer: footerNow, overflow: overflowNow, footerNote }: ActionMenuProps) {
  const [ownOpen, setOwnOpen] = useState(false);
  const open = isOpen ?? ownOpen;
  const menuRef = useRef<HTMLDivElement>(null);
  const [{ given, footer, overflow }, pressDone] = useStillWhilePressed(open, menuRef, { given: itemsNow, footer: footerNow, overflow: overflowNow });
  const t = useStrings(strings);
  const tl = useStrings(linkStrings);
  const tray = useIsPhone() && phone === 'tray';
  const titleId = useId();
  const tm = useStrings(menuStrings);
  const named = about?.name ?? title ?? label ?? t('more');
  // An entry with a `list` was chosen: its few entries stand in the menu's place until Back or the menu closes.
  const [listOf, setListOf] = useState<string | null>(null);
  const tk = useStrings(kitStrings);
  const inList = listShown(given, listOf, tk('action.back'), true);
  // In the tray the way back is a button of its head, beside its Close.
  const items = (tray && inList ? inList.items.filter((e) => e === '-' || e.id !== LIST_BACK) : inList?.items) ?? titledGroups(given, { share: tm('menu.share'), take: tm('menu.take') });
  const menuId = useId();
  const given0 = menuSections(items, menuId);
  if (!inList && overflow?.length) {
    for (const section of menuSections(overflow, `${menuId}-overflow`)) {
      given0.push({ ...section, key: `overflow-${section.key}`, rule: given0.length > 0 });
    }
  }
  const [all, ownNext] = useStillRows(open, menuRef, given0);
  const given1 = footerSection(inList ? undefined : footer, all, menuId);
  const closing = inList || given1 ? undefined : closingSection(all);
  const sections = closing ? all.slice(0, closing.at) : all;
  const foot: StillSection | undefined = given1 ?? closing?.foot;
  const shown = [...sections, ...(foot ? [foot] : []), ...(closing ? all.slice(closing.at + 1) : [])];
  const actions = new Map(shown.flatMap((x) => x.items.map((i) => [i.action.id, i.action] as const)));
  // The lead column is menu-wide: kept on every row once any row has an icon, a picture or a box.
  const large = [...actions.values()].some((a) => a.sign);
  // An entry whose page names no sign gets the one of its action (menuActs). A choice in a group has its check instead.
  const signOf = (i: MenuAction, select: MenuSectionModel['select']) => {
    if (i.icon) return i.icon;
    if (select !== undefined || i.checked !== undefined || i.sign || i.picture) return undefined;
    return i.copy !== undefined ? 'copy' as const : actIcon(i.id) ?? (i.tone === 'danger' ? 'trash' as const : i.external ? 'external' as const : undefined);
  };
  const signed = shown.some((x) => x.items.some((i) => signOf(i.action, x.select) !== undefined));
  const anyLead = large || signed || [...actions.values()].some((a) => a.icon || a.picture || a.checked !== undefined) || shown.some((x) => x.select === 'many');
  const pictures = [...actions.values()].some((a) => a.picture);
  // A row with a line under its label (a reason or a description) is two lines tall, or more when the line wraps: the
  // tray's floor and reserves then keep the tallest such row whole (Menu.module.css .tray[data-two-line]).
  const twoLine = shown.some((x) => x.items.some((i) => i.line !== undefined && i.action.value === undefined));
  // In the left menu it opens from the button into the page: the other way it would cover the strip beside the menu.
  const beside = useMemo(() => open && lastAt instanceof Element && lastAt.closest('[data-hub-sidebar]') !== null, [open]);
  const setOpen = (o: boolean) => {
    if (isOpen === undefined) setOwnOpen(o);
    onOpenChange?.(o);
  };
  // A navigation (Back included), its page hiding or a Dialog/Drawer opening closes the menu, tray or popover.
  useCloseOnLeave(open, () => setOpen(false), () => menuRef.current?.closest('[data-hub-tray], [data-placement]') ?? menuRef.current);
  const over = useEndsAtRest(menuRef);
  useCloseOnContextEnd(open, () => setOpen(false));
  useOverlayStack('tray', open && tray);
  useFocusReturn(open && tray);
  // A tray opened by a mouse press start (React Aria opens on press start for a mouse) must not take that
  // press's release as a choice: rows ignore pointers until the press ends. Touch and keyboard open with no press held.
  const [arming, setArming] = useState(false);
  useEffect(() => {
    if (!open || !tray || held.size === 0 || lastInput !== 'pointer') return;
    setArming(true);
    const end = () => setArming(false);
    // A move with no button held: the press ended where the document never saw it.
    const moved = (e: PointerEvent) => {
      if (e.buttons === 0) end();
    };
    document.addEventListener('pointerup', end, { once: true, capture: true });
    document.addEventListener('pointercancel', end, { once: true, capture: true });
    document.addEventListener('pointermove', moved, true);
    window.addEventListener('blur', end, { once: true });
    return () => {
      document.removeEventListener('pointerup', end, true);
      document.removeEventListener('pointercancel', end, true);
      document.removeEventListener('pointermove', moved, true);
      window.removeEventListener('blur', end);
      setArming(false);
    };
  }, [open, tray]);
  const [copied, setCopied] = useState<{ id: string; ok: boolean } | null>(null);
  // A copy's check (or warning) shows in the lead place, even on a menu with no other lead (a text-only menu).
  // A list has none: its rows are a name and a value, and the answer stands where the value was.
  const lead = !inList && (anyLead || copied !== null);
  const timer = useRef<number | undefined>(undefined);
  // Bumped at every close and at unmount: a copy's write that settles after the menu it was chosen in
  // has closed belongs to that menu, so it neither marks a reopened menu Copied nor arms the timer that would close it.
  const copyGen = useRef(0);
  const setOpenRef = useRef(setOpen);
  setOpenRef.current = setOpen;
  useEffect(() => { if (open && anchor && trigger === null && menuRef.current) menuAnchors.set(menuRef.current, anchor); }, [open, anchor, trigger]);
  const focusKey = menuInitialKey(sections) ?? foot?.items[0]?.action.id;
  const focusNow = useRef(focusKey);
  focusNow.current = focusKey;
  // A reason or description wraps to as many lines as it needs, so a row can
  // be taller than the two-line token row. While a two-line tray is open its tallest row as drawn is kept on the tray
  // (--tray-row-m), which its floor and its reserves (--tray-r1/--tray-r3, read by Toaster) take: nothing cuts that row.
  // The rows are taken from the menu's DOM whenever its children change (a row added, removed, or drawn again as a new
  // node by a regroup), and each is observed for its own size.
  useEffect(() => {
    if (!open || !tray || !twoLine || typeof ResizeObserver === 'undefined') return;
    let host: HTMLElement | null = null;
    let rows = new Set<HTMLElement>();
    let frame = 0;
    let tries = 0;
    let tree: MutationObserver | null = null;
    const keep = () => {
      if (!host) return;
      const tallest = Math.max(0, ...[...rows].map((r) => r.getBoundingClientRect().height));
      host.style.setProperty('--tray-row-m', `${Math.ceil(tallest * 100) / 100}px`);
    };
    const sizes = new ResizeObserver(keep);
    // The rows drawn now: new ones observed, gone ones no longer, then measured again.
    const sync = (menu: HTMLElement) => {
      const now = new Set(menu.querySelectorAll<HTMLElement>('[role^="menuitem"]'));
      for (const r of rows) if (!now.has(r)) sizes.unobserve(r);
      for (const r of now) if (!rows.has(r)) sizes.observe(r);
      rows = now;
      keep();
    };
    // The menu mounts with the tray, in the commit that opens it or the next frames: look until it is there.
    const find = () => {
      frame = 0;
      const menu = menuRef.current;
      host = menu?.closest<HTMLElement>('[data-hub-tray]') ?? null;
      if (!menu || !host) {
        if (tries++ < 10) frame = requestAnimationFrame(find);
        return;
      }
      tree = new MutationObserver(() => sync(menu));
      tree.observe(menu, { childList: true, subtree: true });
      sync(menu);
    };
    find();
    return () => {
      cancelAnimationFrame(frame);
      tree?.disconnect();
      sizes.disconnect();
      host?.style.removeProperty('--tray-row-m');
    };
  }, [open, tray, twoLine]);
  useEffect(
    () => () => {
      copyGen.current++;
      window.clearTimeout(timer.current);
    },
    [],
  );
  // A close (Esc, a click outside) ends the Copied moment too: its timer must not close a reopened menu.
  useEffect(() => {
    if (open) return;
    copyGen.current++;
    setCopied(null);
    setListOf(null);
    window.clearTimeout(timer.current);
  }, [open]);
  // A keyboard open lands React Aria's focus on the first (or, from ArrowUp, the last) item; move it to the item
  // the rule names. A controlled open from a key (the caller sets isOpen; React Aria has no strategy then) leaves focus
  // on the menu itself or outside it: after a key, that moves to the rule's item too. A pointer open focuses the menu
  // itself and stays so; any other item already holds the person's own focus.
  useEffect(() => {
    if (!open || focusKey === undefined) return;
    const id = window.setTimeout(() => {
      const menu = menuRef.current;
      const at = document.activeElement;
      const rows = menu ? [...menu.querySelectorAll<HTMLElement>('[role^="menuitem"]')] : [];
      if (!menu) return;
      const edge = at === rows[0] || at === rows[rows.length - 1];
      const fromKey = lastInput === 'keyboard' && (at === menu || !(at instanceof Node) || !menu.contains(at));
      if (!edge && !fromKey) return;
      // The key of the list as drawn now: a list that came in this very moment has another first row.
      const target = rows.find((r) => r.dataset.key === focusNow.current);
      if (target && target !== at) target.focus();
    }, 0);
    return () => window.clearTimeout(id);
    // Only on opening: later arrows are the person's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  // The row the keyboard is on may go while the menu stays open (More gives way to the rows behind it, a check's one row to the
  // whole list): the row now in its place takes the focus. React Aria would leave it on the menu, and the next arrow would start
  // at the top again.
  const drawn = shown.flatMap((x) => x.items.map((i) => i.action.id));
  const heldRow = useRef<string | undefined>(undefined);
  const wasDrawn = useRef<readonly string[]>([]);
  /** The row the keyboard goes to with the next change of the rows (into a `list`, and back). */
  const goTo = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!open) return;
    const note = (at: EventTarget | null) => {
      const row = at instanceof Element ? at.closest<HTMLElement>('[role^="menuitem"]') : null;
      if (row && menuRef.current?.contains(row)) heldRow.current = row.dataset.key;
      // On something else than a row (the tray's Close): the focus stays there. The menu itself is where a gone row leaves it.
      else if (at instanceof Element && at !== menuRef.current && at !== document.body) heldRow.current = undefined;
    };
    const on = (e: FocusEvent) => note(e.target);
    note(document.activeElement);
    document.addEventListener('focusin', on);
    return () => { document.removeEventListener('focusin', on); heldRow.current = undefined; wasDrawn.current = []; };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const before = wasDrawn.current, held = heldRow.current;
    wasDrawn.current = drawn;
    const asked = goTo.current;
    goTo.current = undefined;
    if (lastInput !== 'keyboard') return;
    const wanted = asked !== undefined && drawn.includes(asked) ? asked : undefined;
    if (wanted === undefined && (held === undefined || drawn.includes(held))) return;
    const next = wanted ?? drawn[Math.min(Math.max(before.indexOf(held ?? ''), 0), drawn.length - 1)];
    const id = window.setTimeout(() => {
      [...(menuRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])].find((r) => r.dataset.key === next)?.focus();
    }, 0);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `drawn` by its ids
  }, [open, drawn.join('\n')]);
  // A failed copy is said on its row for a moment, then the menu closes. When that row has gone, nothing is said any more: the
  // rows now there stay open.
  useEffect(() => {
    if (!copied || copied.ok || drawn.includes(copied.id)) return;
    window.clearTimeout(timer.current);
    setCopied(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `drawn` by its ids
  }, [copied, drawn.join('\n')]);
  // A menu that grows while it is open ("More") keeps its place: it takes the room below it and scrolls in it, so no row moves away
  // from the pointer. One that stands above its button has its room above the rows, so it keeps its height.
  const [room, setRoom] = useState<number | undefined>(undefined);
  useEffect(() => { if (!open) setRoom(undefined); }, [open]);
  // Where the new rows do not fit, the list moves up by half, once: some of them are in sight, and that there are more is seen.
  useEffect(() => {
    if (room === undefined || lastInput === 'keyboard') return;
    const frame = requestAnimationFrame(() => {
      const list = menuRef.current;
      if (list) list.scrollTop = Math.min(list.scrollHeight - list.clientHeight, Math.round(list.clientHeight / 2));
    });
    return () => cancelAnimationFrame(frame);
  }, [room]);
  const choose = (i: MenuAction) => {
    if (i.isDisabled) return;
    pressDone();
    if (i.list || i.id === LIST_BACK) {
      // Into the list the keyboard goes to its first entry, back to the row that led there. What a copy still says ends here.
      copyGen.current++;
      setCopied(null);
      window.clearTimeout(timer.current);
      ownNext();
      goTo.current = i.list ? i.list[0]?.id : (listOf ?? undefined);
      setListOf(i.list ? i.id : null);
      return;
    }
    if (i.copy === undefined) {
      if (i.stays) {
        if (i.relists) ownNext();
        const pop = menuRef.current?.closest<HTMLElement>('[data-placement]');
        const box = pop?.querySelector('[data-menu-frame]')?.getBoundingClientRect();
        if (pop && box) setRoom(pop.dataset.placement === 'top' ? box.height : window.innerHeight - EDGE - box.top);
      }
      i.onAction();
      return;
    }
    const mine = copyGen.current;
    void copyText(i.copy).then((ok) => {
      // The copy happened either way, so its action runs; only the menu it was chosen in shows and closes on it.
      if (mine !== copyGen.current) {
        if (ok) i.onAction();
        return;
      }
      setCopied({ id: i.id, ok });
      if (ok) i.onAction();
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        setCopied(null);
        setOpenRef.current(false);
      }, COPIED_MS);
    });
  };
  const leadOf = (i: MenuAction, select: MenuSectionModel['select']) => {
    if (copied?.id === i.id) return <Icon name={copied.ok ? 'check' : 'warn'} />;
    if (select === 'many' || i.checked !== undefined)
      return (
        <span className={s.box} data-box="" data-on={i.checked || undefined}>
          {i.checked && <Icon name="check" size="sm" />}
        </span>
      );
    if (i.sign) return <PixelSign name={i.sign} size={32} />;
    if (i.picture) return i.picture;
    const icon = signOf(i, select);
    return icon ? <MenuSign icon={icon} /> : null;
  };
  // The whole help of one entry: beside its "i" while the pointer rests there or a key reached the entry; on a phone unfolded below it.
  const [help, setHelp] = useState<{ id: string; text: string; at: DOMRect } | null>(null);
  const [unfolded, setUnfolded] = useState<string | null>(null);
  useEffect(() => {
    if (open) return;
    setHelp(null);
    setUnfolded(null);
  }, [open]);
  useEffect(() => {
    const menu = menuRef.current;
    if (!open || tray || !menu) return;
    let wait: number | undefined;
    const reached = (e: FocusEvent) => {
      // The pointer focuses the entry it rests on, after its "i" was reached: only keys change the help here.
      if (lastInput !== 'keyboard') return;
      window.clearTimeout(wait);
      setHelp(null);
      const info = (e.target as HTMLElement).querySelector<HTMLElement>('[data-help]');
      if (!info) return;
      wait = window.setTimeout(() => setHelp({ id: info.dataset.help ?? '', text: info.dataset.text ?? '', at: info.getBoundingClientRect() }), 400);
    };
    const gone = () => setHelp(null);
    menu.addEventListener('focusin', reached);
    menu.addEventListener('scroll', gone);
    return () => {
      window.clearTimeout(wait);
      menu.removeEventListener('focusin', reached);
      menu.removeEventListener('scroll', gone);
    };
  }, [open, tray]);
  // Below 600 px a bottom tray: a modal dialog named by its visible title, holding a visible Close and the menu
  // (named by the same title). Scrim, Close, Escape and a choice close it; focus returns to the trigger.
  const note = footerNote && <p id={`${menuId}-note`} className={s.note}>{footerNote}</p>;
  // A copy's answer for people who do not see its row change: the focus stays on that row, so its new words alone are not read.
  const answer = [...actions.values()].some((a) => a.copy !== undefined) && (
    <span className={s.offscreen} role="status">{copied ? tk(copied.ok ? 'copy.done' : 'copy.failed') : ''}</span>
  );
  const mark = about?.mark ?? (about?.sign ? <PixelSign name={about.sign} size={32} /> : null);
  const nameOf = titleIsData && !about && title !== undefined ? <OwnDirection text={title} /> : about ? <bdi>{named}</bdi> : named;
  const back = () => choose({ id: LIST_BACK, label: '', onAction: () => undefined });
  /** The head of a list, in one row: the way back (the row itself; a button of its own in the tray), whose list it is, and which. */
  const listHead = inList && (
    <>
      <Icon name="arrow-left" />
      {mark && <span className={s.aboutMark} aria-hidden="true">{mark}</span>}
      <span className={s.offscreen}>{tk('action.back')}</span>
      {(about || title !== undefined) && <strong className={cx(s.aboutName, s.listOf)} aria-hidden="true">{nameOf}</strong>}
      <span className={about || title !== undefined ? s.listName : s.aboutName} aria-hidden="true">{inList.label}</span>
    </>
  );
  const head = !inList && (about || title !== undefined) && (
    <div className={s.about}>
      {mark && <span className={s.aboutMark} aria-hidden="true">{mark}</span>}
      <span className={s.aboutWords}>
        <strong className={s.aboutName}>{nameOf}</strong>
        {about?.fact && <span className={s.aboutFact}>{about.fact}</span>}
      </span>
    </div>
  );
  const wrap = (menu: ReactElement) =>
    tray ? (
      <ModalOverlay
        isDismissable
        className={s.trayScrim}
        onClick={keepIn}
        onDoubleClick={keepIn}
        onContextMenu={keepIn}
      >
        <Modal className={s.tray} data-hub-tray="" data-arming={arming || undefined} data-two-line={twoLine || undefined}>
          <AriaDialog className={s.trayDialog} aria-labelledby={titleId}>
            {/* The tray is a new surface (CardScopeReset): its Close keeps its own look under a card or a ButtonStrip trigger. */}
            <CardScopeReset>
              <div className={s.trayHead} data-tray-head="" onDragStart={keepIn}>
                {inList && <span className={s.trayBack}><IconButton icon="arrow-left" label={tk('action.back')} onPress={back} /></span>}
                {mark && <span className={s.aboutMark} aria-hidden="true">{mark}</span>}
                <span className={s.trayWords}>
                  <Heading slot="title" id={titleId} className={s.trayTitle}>{nameOf}</Heading>
                  {!inList && about?.fact && <span className={s.aboutFact}>{about.fact}</span>}
                </span>
                {inList && <span className={s.listName}>{inList.label}</span>}
                <IconButton icon="x" label={t('close')} shortcut="Esc" onPress={() => setOpen(false)} />
              </div>
              <div className={s.trayBody} onDragStart={keepIn}>
                {menu}
                {note}
                {answer}
              </div>
            </CardScopeReset>
          </AriaDialog>
        </Modal>
      </ModalOverlay>
    ) : (
      <AriaPopover placement={beside && placement === 'bottom end' ? 'bottom start' : placement} offset={POPOVER_OFFSET} {...frameEdge()} className={cx(s.popover, inList && s.wide)} {...(room === undefined ? {} : { style: { ['--menu-room' as string]: `${room}px` } })} {...(anchor ? { triggerRef: anchor } : {})}>
        <CardScopeReset><MenuFrame>{head}{menu}{note}{answer}</MenuFrame></CardScopeReset>
        {help && createPortal(<HelpBubble text={help.text} at={help.at} />, document.body)}
      </AriaPopover>
    );
  return (
    <MenuTrigger isOpen={open} onOpenChange={setOpen}>
      {trigger === null ? (
        // No trigger of its own: MenuTrigger still needs a pressable child for its ids and state. Hidden, out of the
        // tab order and disabled, it is never pressed or seen; it carries the menu's name for the menu's aria-labelledby.
        <Pressable isDisabled>
          <button type="button" hidden tabIndex={-1} aria-label={label ?? t('more')} data-menu-anchored="" />
        </Pressable>
      ) : (
        (trigger ?? <IconButton icon={icon} label={label ?? t('more')} size={size} more={icon === 'dots' && !plain} />)
      )}
      {!over && wrap(
        <Menu
          ref={menuRef}
          aria-describedby={footerNote ? `${menuId}-note` : undefined}
          className={s.menu}
          data-menu-foot={foot ? '' : undefined}
          data-pictures={pictures || undefined}
          data-large={large || undefined}
          data-list={inList ? '' : undefined}
          {...(tray ? { 'aria-labelledby': titleId } : { 'aria-label': label ?? t('more') })}
          onAction={(key) => {
            const i = actions.get(String(key));
            if (i) choose(i);
          }}
        >
          {shown.map((x: StillSection, at) => {
            const head = x.label ?? (x.notes.length > 0 ? x.name : undefined);
            return (
              <MenuSection
                key={x.key}
                id={x.key}
                className={x === foot ? menuFooterSectionClass : s.section}
                data-menu-footer={x === foot ? '' : undefined}
                {...(at === 0 ? { ref: watchRows } : {})}
                // The name without a visible label (a Header, when there is one, names the section instead).
                aria-label={x === foot ? t('menuActions') : x.label === undefined && x.name !== undefined ? x.name : undefined}
                {...(x.select === 'one'
                  ? { selectionMode: 'single' as const, selectedKeys: x.current != null ? [x.current] : [], onSelectionChange: () => undefined }
                  : x.select === 'many'
                    ? { selectionMode: 'multiple' as const, selectedKeys: x.items.flatMap((i) => (i.action.checked ? [i.action.id] : [])), onSelectionChange: () => undefined }
                    : {})}
              >
                {/* The way back is the head of a list: it has the head's own line below it. */}
                {x.rule && !(inList && at === 1 && !tray) && <Separator className={s.sep} />}
                {(x.label !== undefined || x.notes.length > (x.lateNotes?.length ?? 0)) ? (
                  <Header className={s.header}>
                    {/* The header's only named content is the label (or, without one, the group's name kept off screen),
                        so a note never joins the group's name. */}
                    {head !== undefined && <span className={x.label !== undefined ? cx(groupLook.head, s.head) : s.offscreen}>{head}</span>}
                    {x.notes.map((n) => (
                      <span key={n.id} id={n.id} className={x.lateNotes?.includes(n.id) ? s.offscreen : s.note} {...(x.emptyNotes?.includes(n.id) ? { style: { visibility: 'hidden' as const } } : { 'data-note': '' })} aria-hidden="true">
                        <Icon name="info" size="sm" />
                        <span>{n.text}</span>
                      </span>
                    ))}
                  </Header>
                ) : x.lateNotes?.length ? <Header className={s.offscreen}>{x.notes.map((n) => <span key={n.id} id={n.id} aria-hidden="true">{n.text}</span>)}</Header> : null}
                {x.items.map(({ action: i, line, describedBy, lateLine, roomFor }: StillItem) => {
                  const current = x.select === 'one' && x.current === i.id;
                  // A reason stands whole; a description is one short line, the rest waits behind the "i".
                  const short = line && !i.caution && line.text === i.description && !(i.isDisabled && i.disabledReason) ?shortHelp(line.text) : undefined;
                  const whole = unfolded === i.id;
                  /** The row keeps the room of the words it was drawn with (Menu.still.ts), whatever it says now. */
                  const held = roomFor !== undefined && !whole;
                  const isBack = inList !== null && i.id === LIST_BACK;
                  const done = copied?.id === i.id ? copied : null;
                  // A row of a list: its name, its value at the end, and the copy sign on the row one is at. The answer to a press
                  // stands in the place of the value.
                  const inRow = inList && !isBack && (
                    <>
                      <Text slot="label" className={cx(s.label, s.valueName)}>
                        {i.spoken === undefined ? menuLabel(i) : <><span aria-hidden="true">{menuLabel(i)}</span><span className={s.offscreen}>{i.spoken}</span></>}
                      </Text>
                      {done ? <span className={cx(s.value, s.said)} data-ok={done.ok || undefined}>{done.ok ? t('copied') : t('copyFailed')}</span>
                        : i.act !== undefined ? <span className={s.act} aria-hidden="true">{i.act}</span>
                        : <span id={line?.id} slot={line && 'description'} className={cx(s.value, i.isDisabled && s.valueWhy)} title={i.valueTip}>{i.isDisabled || i.value === undefined ? i.value : <bdi className={s.ends}><span>{ends(i.value)[0]}</span><span>{ends(i.value)[1]}</span></bdi>}</span>}
                      {i.act === undefined && <span className={s.copySign} data-ok={done?.ok || undefined} data-shown={done ? '' : undefined} aria-hidden="true">{!i.isDisabled && <Icon name={done ? (done.ok ? 'check' : 'warn') : 'copy'} />}</span>}
                    </>
                  );
                  return (
                    <MenuItem
                      key={i.id}
                      id={i.id}
                      // The line under the label is this item's own element with its own id, and a note is the
                      // section's: React Aria's description slot checks for its element only when the item mounts, so
                      // a line or note that comes or goes on an open menu would leave aria-describedby wrong.
                      aria-describedby={describedBy.length ? describedBy.join(' ') : undefined}
                      {...(!i.isDisabled && i.href ? anchorProps(i.href, i) : {})}
                      {...(!i.isDisabled && i.onPress ? { onPress: i.onPress } : {})}
                      textValue={menuLabel(i)}
                      shouldCloseOnSelect={i.copy === undefined && !i.isDisabled && !i.stays && !i.list}
                      // Not a React Aria disabledKey (that drops it from the arrow-key order): aria-disabled is set
                      // here (React Aria forwards no aria-disabled of its own for an enabled item) and `choose`
                      // ignores it.
                      ref={(el: HTMLDivElement | null) => {
                        if (!el) return;
                        if (i.isDisabled) el.setAttribute('aria-disabled', 'true');
                        else el.removeAttribute('aria-disabled');
                      }}
                      data-unavailable={i.isDisabled || undefined}
                      // A row of a list draws no line under its name, so it keeps no room for one.
                      data-room-kept={(held && !line && !inList) || undefined}
                      className={cx(s.item, i.tone === 'danger' && s.danger, current && s.current, copied?.id === i.id && s.copied, isBack && s.back)}
                    >
                      {isBack ? listHead : inRow || <>
                      {lead && (
                        <span className={s.lead} data-lead="">
                          {leadOf(i, x.select)}
                        </span>
                      )}
                      <span className={s.labels}>
                        {/* A line that came late has no room of its own: the pointer reads it at the label. */}
                        <Text slot="label" className={s.label} title={lateLine ? line?.text : undefined}>
                          {copied?.id === i.id ? (copied.ok ? t('copied') : t('copyFailed')) : i.spoken === undefined ? menuLabel(i) : (
                            <><span aria-hidden="true">{menuLabel(i)}</span><span className={s.offscreen}>{i.spoken}</span></>
                          )}
                        </Text>
                        {held && (
                          <span className={cx(s.reason, i.caution && !i.isDisabled && s.caution)} style={{ position: 'relative' }} title={line?.text} aria-hidden="true">
                            <span style={{ visibility: 'hidden' }}>{drawnLine(roomFor)}</span>
                            {line && <span style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>{short?.more ? short.line : line.text}</span>}
                          </span>
                        )}
                        {line && (
                          <>
                          {!held && !lateLine && short?.more && !whole && short.line && <span className={s.reason} aria-hidden="true">{short.line}</span>}
                          <span className={held || lateLine || (short?.more && !whole) ? s.offscreen : cx(s.reason, i.oneLine && s.oneLine, i.caution && !i.isDisabled && s.caution)} id={line.id} slot="description">
                            {i.oneLine ? <bdi>{line.text}</bdi> : line.text}
                            {i.external && !i.isDisabled && <span className={s.offscreen}> {tl('ext.newTab')}</span>}
                          </span>
                          </>
                        )}
                      </span>
                      {!lateLine && short?.more && line && (
                        // Not a control of its own (an entry holds none): the help is the entry's description already. A press here never runs the entry.
                        <span
                          className={s.help}
                          data-help={i.id}
                          data-text={line.text}
                          aria-hidden="true"
                          title={tray ? tm('menu.about', { name: i.label }) : undefined}
                          onPointerEnter={(e) => { if (!tray && e.pointerType !== 'touch') setHelp({ id: i.id, text: line.text, at: e.currentTarget.getBoundingClientRect() }); }}
                          onPointerLeave={() => setHelp(null)}
                          onPointerDown={keepIn}
                          onPointerUp={keepIn}
                          onMouseDown={keepIn}
                          onMouseUp={keepIn}
                          onClick={(e) => { keepIn(e); e.preventDefault(); if (tray) setUnfolded(whole ? null : i.id); }}
                        >
                          <Icon name="info" size="sm" />
                        </span>
                      )}
                      {current && copied?.id !== i.id ? (
                        <span className={s.currentMark} data-current="">
                          <Icon name="check" />
                        </span>
                      ) : (
                        i.shortcut && copied?.id !== i.id && <Kbd>{i.shortcut}</Kbd>
                      )}
                      {i.external && <Icon name="external" size="sm" tone="muted" />}
                      {i.list && <Icon name="chevron-right" size="sm" tone="muted" />}
                      </>}
                    </MenuItem>
                  );
                })}
              </MenuSection>
            );
          })}
        </Menu>,
      )}
    </MenuTrigger>
  );
}
