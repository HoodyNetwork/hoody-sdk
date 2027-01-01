// Tabs: a strip of tabs joined to the panels they open (joined.module.css, Tabs.module.css), optionally sticky, the open tab in the URL
// (`param`). Use `SegmentedControl` instead for a choice that owns no panel. Standalone for pages that are not a
// DetailPage (account, a drawer with sections, a pane). On narrow containers the bar scrolls sideways with faded
// edges, and the current tab is scrolled into view.
import { flushSync } from 'react-dom';
import { type DragEvent, type KeyboardEvent, type MouseEvent, type ReactNode, type Ref, type RefObject, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Menu, MenuItem, Popover, Tab, TabList, TabPanel, Tabs as AriaTabs, Tooltip as AriaTooltip, TooltipTriggerStateContext, type Key } from 'react-aria-components';
import { useTooltipTriggerState } from 'react-stately';
import { computerColor } from '@core';
import { Icon, type IconName } from '../icons';
import { PixelSign, type PixelSignName } from '../PixelSign';
import { useSearchParam } from '../nav';
import { frameEdge } from '../hubFrame';
import { ActionMenu, MenuFrame, type MenuEntry } from '../overlays/Menu';
import { stillList } from '../overlays/Menu.still';
import { useCloseOnContextEnd, useCloseOnLeave, useIsPhone } from '../overlays/shared';
import { TipParts } from '../overlays/TipParts';
import { motionOff } from '../perf';
import { useStrings } from '../strings';
import { TOOLTIP_DELAY_MS, cx } from './Button';
import { useAnswerFirst } from './answerFirst';
import btn from './Button.module.css';
import strings from './tabs.strings.en.json';
import s from './Tabs.module.css';
import joined from './joined.module.css';
import { HAND_SCROLL } from './rowPull';
import { useTabAir, withoutAir } from './tabAir';
import more from './TabsMore.module.css';
import menu from '../overlays/Menu.module.css';
import moreStrings from './TabsMore.strings.en.json';
import { CardScopeReset } from '../layouts/CardEdge';
import { TAB_MARKS_MAX, TAB_MARKS_PHONE, badgeParts, dropIndex, markLine, marksMoreText, marksNeedLook, shownMarks } from './Tabs.pure';
import { useRowFit } from '../media';
import { isOwnEnter } from '../forms/ime';

// The pure rules live in Tabs.pure.ts (shared with the terminal); their names stay importable from here.
export { dropIndex } from './Tabs.pure';

/** One small mark after a tab's label (TabItem.marks). */
export interface TabMark {
  id: string;
  icon: IconName;
  /** What it stands for ("Telegram"). */
  name: string;
  /** Its state in words, after the name in the tooltip ("Running", "Can be set up"). */
  state: string;
  /** Not in use: drawn grey. */
  quiet?: boolean;
  /** A dot at the mark's corner: filled for one that needs a look (`warn`) or failed (`danger`), a ring for one that
   *  stands still (`still`: paused). Its words are `state`; the colour never stands alone. */
  dot?: 'warn' | 'danger' | 'still';
}

export interface TabItem<K extends string = string> {
  id: K;
  /** A resolved string. */
  label: string;
  /** A small colored pixel sign before the label, in the strip and in its More menu. Decoration: the label is the tab's name.
   *  Give it to every tab of a strip or to none. The terminal draws the label alone. */
  sign?: PixelSignName;
  /** A small count or status after the label. */
  badge?: ReactNode;
  /**
   * The unit of a number badge, given its count: `(n) => (n === 1 ? 'task' : 'tasks')`. The tab then reads "3 tasks"
   * (at most 10 characters), in its accessible name. Only the count is visible. A number badge is a number or a
   * count string ("12", "99+"); any other badge, and every badge without a unit, renders as given.
   */
  badgeUnit?: (n: number) => string;
  /** `attention`: the badge counts what waits for the person, so it stands on the accent, as the count of a list's section that
   *  needs them does. Left out: a plain muted count. The terminal draws both alike; the unit says what the count is. */
  badgeTone?: 'attention';
  /**
   * Something on this tab needs a look, seen from the bar ("No access rules" on Permissions): a warn icon after the
   * label in the warning tone, and this sentence as the kit tooltip while the pointer rests on the tab or the tab has
   * the keyboard focus, and as the tab's accessible description. Leave it out while there is nothing to warn about.
   */
  warn?: string;
  /**
   * What the tab holds, as small one-colour marks after the label in place of a count (the chat apps of a Bot): those in
   * use in ink, the others (`quiet`) grey. At most five are drawn, three on a phone, then "+2". The tab stays one press
   * target: the kit tooltip names every mark while the pointer rests on the tab or the tab has the keyboard focus, and
   * `says` is the tab's accessible description, one sentence for all of them.
   */
  marks?: { items: readonly TabMark[]; says: string };
  /** The panel. Omit on every item to render only the bar (the page draws the body itself). */
  content?: ReactNode;
  /** A route tab: the tab is a link (the page passes `value` from its own route). */
  href?: string;
  isDisabled?: boolean;
}

/**
 * Editable tabs: each handler turns its gesture on. Mouse, keyboard and touch reach every one:
 * rename by double-click, F2 or the ⋯ menu; reorder by drag, Alt+Shift+←/→ or the menu's Move left/right;
 * the ⋯ menu by its button (the open tab; `menuButton: false` drops it), a right-click or long press, or Shift+F10 / the menu key.
 * The page owns the list: it applies a rename or a move and passes the new `items`.
 */
export interface TabsEdit<K extends string = string> {
  /** A new name, trimmed; an empty or unchanged one is never sent. */
  onRename?: (id: K, label: string) => void;
  /** Move tab `id` to index `to` of `items`. */
  onMove?: (id: K, to: number) => void;
  /** The page's own entries for a tab's ⋯ menu (Duplicate, Delete…), after Rename and Move. */
  menu?: (id: K) => readonly MenuEntry[];
  /** A middle-click on an enabled tab (a browser's close-tab gesture), never while a tab is being renamed. A pointer
   *  shortcut only: the page offers the same action in the tab's ⋯ menu. */
  onMiddleClick?: (id: K) => void;
  /** Draw the ⋯ button after the tabs (default true). `false`: no button; the tab menu still opens on a tab (right-click,
   *  long press, Shift+F10, the menu key) and drops from that tab. The page then offers the same rows in a menu of its own. */
  menuButton?: boolean;
  /** The in-place rename as it goes: `{ id, draft }` when it starts and on each keystroke, `null` when it ends (kept
   *  or not). Said only on a change: never on mount, and never when the tabs unmount mid-rename (a page that drops its
   *  tabs with a rename open learns it from its own state). A page holds its data while a draft is typed, as its own
   *  rename dialog would. */
  onEditing?: (state: { id: K; draft: string } | null) => void;
  /** The longest name the rename field takes (the page's own limit): typing or pasting past it is cut there, as a
   *  page's rename dialog field does. Unset: no limit. */
  maxLength?: number;
}

/** The narrowest a rename field is, for a tab with a short name. */
const RENAME_MIN = 96;

/** What a page can ask of editable tabs from outside them (its own menu's Rename). */
export interface TabsEditHandle<K extends string = string> {
  /** Start the in-place rename of tab `id`, as F2 does (an enabled tab, with `edit.onRename`). It starts two frames later,
   *  after a menu it was chosen in has handed focus back, so the field keeps focus. */
  rename: (id: K) => void;
}

interface CommonProps<K extends string> {
  /** Keep this many tabs in the strip when at least two others can share a menu. Ignored for editable tabs. */
  shown?: number;
  items: readonly TabItem<K>[];
  /** Accessible name of the tab bar. */
  label: string;
  /** Stick the bar to the top of its scroll container (under a detail header). */
  sticky?: boolean;
  /** Content shown after the tabs, at the bar's end (a count, a small action). */
  end?: ReactNode;
  /** A control on the strip's own row before the tabs (a page's menu of them). Never stacks, never scrolls. */
  before?: ReactNode;
  /** A control on the strip's own row right after the last tab, outside the scroll (a New tab button that stays in
   *  reach however many tabs there are). Never stacks, unlike `end`. */
  after?: ReactNode;
  /** The computer's colour: a band at the top of the bar, so it stays on screen with the sticky bar. Normalised
   * here; a missing or invalid colour draws nothing. */
  accent?: string;
  /** With `accent`: `always` (default) shows the band at every width; `narrow` only below 600 px of content, where a
   * detail header above the bar scrolls away and carries its own band at wider widths. */
  accentWhen?: 'always' | 'narrow';
  className?: string;
  panelClassName?: string;
  /**
   * Bar-only tabs (no item `content`): the page body for the open tab. It renders as that tab's
   * panel, so the tab names a panel that exists (aria-controls) and the body is labelled by the tab.
   * Without it, the tabs name no panel at all.
   */
  children?: ReactNode;
  /** Rename, reorder and a per-tab ⋯ menu. Without it the bar is plain. */
  edit?: TabsEdit<K>;
  /** With `edit`, the handle a page's own menu uses to start a rename in place. */
  editRef?: Ref<TabsEditHandle<K>>;
  /** A tab something the page drags (not a tab) would land on: drawn as a drop place. The page finds it under the
   *  pointer by the tab label's `data-tab-id`. */
  dropTargetId?: K | null;
  /** The bar shares its row with toolbar controls (a strip's own buttons beside it): the tabs and the `before` and `after`
   *  slots are one height, that of the row's other controls, and the open tab's underline is level with their lower edge.
   *  The row draws the line under itself; the bar draws none. */
  toolbarRow?: boolean;
  /** The strip stands on the page itself, over its cards: from its line down the page gets the open tab's ground, over the page's
   *  whole width. Without it the open tab has the ground the strip stands on (a card, a drawer). A page head's own tabs
   *  (PageLead) have it already. The terminal draws no ground. */
  onPage?: boolean;
  /** `manual`: the arrow keys only move along the tabs, and Enter or Space opens one. For tabs that open something over the
   *  page, which would take the keyboard away on the first arrow. Default: the arrows open as they go. */
  keyboardActivation?: 'automatic' | 'manual';
}

export interface TabsProps<K extends string = string> extends CommonProps<K> {
  /** The open tab (controlled). Ignored when `param` is set. */
  value?: K;
  /** Receive the next value after a user edit. */
  onChange?: (value: K) => void;
  /** Keep the open tab in the URL under this search parameter (the first tab leaves it clean). */
  param?: string;
  /** With `param`: push a history entry per switch instead of replacing it. */
  push?: boolean;
}

/**
 * A sideways-scrolling strip (tabs, a section nav on a phone): fades the edges that have more beyond
 * them and keeps the current item in view (a cut label must never be the only sign of more).
 * Put `ref` on the scrolling element and `fadeClassName` in its classes; `current` is the current
 * item's key, `selector` finds its element inside the strip.
 */
export function useStripEdges<E extends HTMLElement = HTMLDivElement>(current: string | undefined, selector = '[data-selected]') {
  const { ref, edges } = useOverflowEdges<E>(current, selector);
  return { ref, edges, fadeClassName: cx(edges.start && s.fadeStart, edges.end && s.fadeEnd) };
}

/**
 * The chevron beside a side of a strip that has more, so the strip says so even when the fade lies over
 * empty space. Null while that side has nothing beyond it. `side` is logical: a press scrolls toward that side and
 * the chevron points to it, right to left as well (the direction is read at the press; the icon mirrors in CSS). A pointer shortcut only (hidden from assistive tech,
 * out of the tab order): keyboard users move with the arrow keys, which scroll the strip. Pair it with
 * `useStripEdges` and put it beside the scrolling element, in the same flex row, so it never covers a label.
 */
export function StripMore({ side, edges, scroller }: { side: 'start' | 'end'; edges: StripEdges; scroller: RefObject<HTMLElement | null> }) {
  if (!edges[side]) return null;
  const attention = side === 'start' ? edges.startBadge : edges.endBadge;
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      data-more={side}
      data-attention={attention ? '' : undefined}
      className={s.more}
      onClick={() => {
        const el = scroller.current;
        if (!el) return;
        el.dispatchEvent(new Event(HAND_SCROLL));
        const rtl = getComputedStyle(el).direction === 'rtl';
        const toward = (side === 'start' ? -1 : 1) * (rtl ? -1 : 1);
        const step = Math.max(80, el.clientWidth * 0.6);
        const fromStart = Math.max(0, rtl ? -el.scrollLeft : el.scrollLeft);
        const rest = side === 'start' ? fromStart : el.scrollWidth - el.clientWidth - fromStart;
        // Within one step of the edge, an instant scroll aimed past it: the clamp lands on the edge even when the strip's
        // width changes on the way (a chevron mounting or unmounting).
        if (rest <= step) el.scrollTo({ left: toward * el.scrollWidth, behavior: 'auto' });
        else el.scrollBy({ left: toward * step, behavior: motionOff() ? 'auto' : 'smooth' });
      }}
    >
      <Icon name={side === 'start' ? 'chevron-left' : 'chevron-right'} size="sm" />
    </button>
  );
}

/**
 * Which sides of a strip have more beyond them, and which of those hide a badge: a clipped tab's count or
 * mark at that edge, so its chevron carries a dot instead of the badge going unseen ("Chat apps 2" on a phone).
 */
type StripEdges = { start: boolean; end: boolean; startBadge?: boolean; endBadge?: boolean };

/** What holds the items of a strip: its list of tabs, the one box in it, or the strip itself. */
const listOf = (el: HTMLElement): HTMLElement => {
  const only = el.children.length === 1 ? el.children[0] : null;
  return el.querySelector<HTMLElement>('[role="tablist"]') ?? (only instanceof HTMLElement && only.children.length > 1 && !only.matches('a, button, [role="button"]') ? only : el);
};

/**
 * A strip that runs over ends in the middle of an item, never between two: one half of it peeks out, so one sees that there is more
 * without the arrow. Where it would end elsewhere the gaps grow a little, PEEK_GAP at most; where that does not do it they stay as
 * they are. Only at the strip's start: once it was moved, nothing shifts under the pointer.
 */
const PEEK_GAP = 36;
function peek(el: HTMLElement): void {
  const list = listOf(el);
  if (Math.abs(el.scrollLeft) > 1 || !el.clientWidth) return;
  list.style.removeProperty('column-gap');
  if (el.scrollWidth <= el.clientWidth + 1) return;
  const box = el.getBoundingClientRect();
  const rtl = getComputedStyle(el).direction === 'rtl';
  const items = [...list.children].map((x) => x.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => ({ at: rtl ? box.right - r.right : r.left - box.left, wide: r.width }));
  const base = parseFloat(getComputedStyle(list).columnGap) || 0;
  for (let more = 0; more <= PEEK_GAP; more += 1) {
    const cut = items.map((x, i) => ({ out: el.clientWidth - x.at - i * more, wide: x.wide })).find((x) => x.out < x.wide);
    // The fade lies over its last 28 px.
    if (cut && cut.out >= Math.max(32, cut.wide * 0.35) && cut.out <= cut.wide * 0.75) {
      if (more) list.style.columnGap = `${base + more}px`;
      return;
    }
  }
}
const SCROLL_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);

/** Fade the edges that have more tabs beyond them, and keep the current tab visible. */
function useOverflowEdges<E extends HTMLElement = HTMLDivElement>(current: string | undefined, selector = '[data-selected]') {
  const ref = useRef<E>(null);
  const [edges, setEdges] = useState<StripEdges>({ start: false, end: false, startBadge: false, endBadge: false });
  // The person scrolled the strip since the current tab last changed: keeping it in view stops until it changes, so a
  // press is never undone when the other edge appears. Only input marks it (a sideways wheel, a touch, pen or
  // middle-button press, a mouse press on the strip's own scrollbar, a scroll key, a chevron), never a scroll event: a layout clamp or the hook's own write is not the person's.
  const byHand = useRef(false);
  const frame = useRef(0);
  const kept = useRef<string | undefined>(undefined);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const hand = () => {
      byHand.current = true;
      cancelAnimationFrame(frame.current);
    };
    const onWheel = (e: WheelEvent) => {
      if (e.deltaX !== 0 || e.shiftKey) hand();
    };
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button === 1) hand();
      // A mouse press on a visible scrollbar of the strip itself (below its content box) is the start of a drag by hand.
      else if (e.button === 0 && e.target === el && el.offsetHeight > el.clientHeight && e.offsetY >= el.clientHeight) hand();
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (SCROLL_KEYS.has(e.key)) hand();
    };
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      const left = Math.abs(el.scrollLeft);
      // The strip's own chevrons (beside it, in its row) take their width from it. Overflow they alone cause is none:
      // hidden, they give that width back and the tabs fit, so a chevron never stays only because it is shown.
      let chevrons = 0;
      for (const c of el.parentElement?.children ?? []) if (c !== el && c.hasAttribute('data-more')) chevrons += (c as HTMLElement).offsetWidth;
      const over = max > chevrons + 1;
      const start = over && left > 1;
      const end = over && max - left > 1;
      // A badge on a clipped tab (screen sides, read back to logical ones for right to left).
      let leftBadge = false;
      let rightBadge = false;
      if (start || end) {
        const box = el.getBoundingClientRect();
        for (const b of el.querySelectorAll<HTMLElement>(`.${s.badge}, [data-tab-look]`)) {
          const tab = (b.closest('[role="tab"]') ?? b).getBoundingClientRect();
          // An oversized tab can never fit. In that case track the badge itself.
          const r = tab.width <= box.width ? tab : b.getBoundingClientRect();
          if (r.left < box.left - 1) leftBadge = true;
          else if (r.right > box.right + 1) rightBadge = true;
        }
      }
      const rtl = (start || end) && getComputedStyle(el).direction === 'rtl';
      const startBadge = start && (rtl ? rightBadge : leftBadge);
      const endBadge = end && (rtl ? leftBadge : rightBadge);
      setEdges((prev) => {
        const next = { start, end, startBadge, endBadge };
        return prev.start === start && prev.end === end && prev.startBadge === startBadge && prev.endBadge === endBadge ? prev : next;
      });
    };
    el.addEventListener('scroll', update, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: true });
    el.addEventListener('pointerdown', onPointer);
    el.addEventListener('keydown', onKey);
    el.addEventListener(HAND_SCROLL, hand);
    // The overflow also changes inside a scroller of the same width, with no scroll: the tabs or items grow (a rename, a
    // late font) or one is added. So the scroller's children are watched too, those added later included.
    // The gaps are set first: they are part of what runs over.
    const sized = () => {
      peek(el);
      update();
    };
    sized();
    const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(sized);
    ro?.observe(el);
    for (const child of el.children) ro?.observe(child);
    // The whole subtree is watched: a badge that moves from one tab to another of the same
    // width changes no size, yet which side hides a badge changes. So does a tab's mark that comes to need a look once its
    // state is read (data-tab-look, an attribute alone). Only the scroller's own children get a size watch.
    const mo = typeof MutationObserver === 'undefined' ? undefined : new MutationObserver((records) => {
      for (const r of records) {
        if (r.target === el) {
          for (const n of r.addedNodes) if (n instanceof Element) ro?.observe(n);
          for (const n of r.removedNodes) if (n instanceof Element) ro?.unobserve(n);
        }
      }
      sized();
    });
    mo?.observe(el, { childList: true, subtree: true, characterData: true, attributeFilter: ['data-tab-look'] });
    return () => {
      el.removeEventListener('scroll', update);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('pointerdown', onPointer);
      el.removeEventListener('keydown', onKey);
      el.removeEventListener(HAND_SCROLL, hand);
      ro?.disconnect();
      mo?.disconnect();
    };
  }, []);
  useEffect(() => {
    // Keep the current tab clear of the faded edges, scrolling only the bar. A frame later: the
    // tab collection renders its items after the first commit.
    if (kept.current !== current) {
      kept.current = current;
      byHand.current = false;
    }
    if (byHand.current) return;
    frame.current = requestAnimationFrame(() => {
      const el = ref.current;
      const tab = el?.querySelector<HTMLElement>(selector);
      if (byHand.current || !el || !tab) return;
      const box = el.getBoundingClientRect();
      const r = tab.getBoundingClientRect();
      // Clear of both edges where it fits, 32 px each; with less room it still stands whole. One wider than the strip shows its
      // first letters. The start always wins:
      // cleared of one edge after the other, a chevron comes and goes, each time with another width, and the strip never
      // comes to rest (a chip on a phone's Board). For the same reason a tab too wide never takes the strip back to its very
      // start, unless it is the first: the start's chevron would go, the tab would fit, and move out again.
      const rtl = getComputedStyle(el).direction === 'rtl';
      const spare = (box.width - r.width) / 2;
      const at = Math.abs(el.scrollLeft) + (rtl ? box.right - r.right : r.left - box.left);
      const pad = Math.min(32, spare >= 0 ? spare : Math.max(0, at - 2));
      const start = rtl ? box.right - r.right - pad : r.left - pad - box.left;
      const end = rtl ? box.left - r.left + pad : r.right + pad - box.right;
      const by = start < 0 ? start : Math.max(0, Math.min(start, end));
      if (by !== 0) el.scrollLeft += rtl ? -by : by;
    });
    return () => cancelAnimationFrame(frame.current);
    // Again when an edge appears or goes: its chevron narrows the bar; not after a scroll by hand.
  }, [current, selector, edges.start, edges.end]);
  return { ref, edges };
}

/**
 * The end slot moves to its own row under the strip when the tabs and the end do not fit on one row, so
 * it never squeezes the tab list. Both widths are natural ones (the list is max-content; the end is max-content,
 * capped at the bar), so the answer does not depend on where the end sits now.
 */
/** The strip's own controls beside its list (the ⋯ button, the before and after slots): direct children of this bar's strip. */
const ownSlots = (bar: Element): HTMLElement[] => [...bar.querySelectorAll<HTMLElement>(`:scope > .${s.strip} > .${s.tabMenu}`)];

/** What the tabs need with the usual room between them: more room never closes the gaps, or sends the end to a row of its own. */
const usualNeed = (el: HTMLElement): number => withoutAir(el, () => {
  const { style } = listOf(el);
  const peeks = style.columnGap;
  if (!peeks) return el.scrollWidth;
  const at = el.scrollLeft;
  style.removeProperty('column-gap');
  const need = el.scrollWidth;
  style.columnGap = peeks;
  // A row at its end was pushed back by the narrower width.
  if (el.scrollLeft !== at) el.scrollLeft = at;
  return need;
});

function useEndStacks(
  bar: RefObject<HTMLDivElement | null>,
  endEl: RefObject<HTMLDivElement | null>,
  scroller: RefObject<HTMLDivElement | null>,
  on: boolean,
  slots: string,
): boolean {
  const [stacked, setStacked] = useState(false);
  const check = useRef(() => undefined as void);
  check.current = () => {
    const b = bar.current;
    const e = endEl.current;
    const list = scroller.current?.querySelector('[role="tablist"]');
    if (!on || !b || !e || !list) return setStacked(false);
    const cs = getComputedStyle(b);
    const inner = b.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    // Every control on this strip's row beside the list: the ⋯ button, and the before/after slots when they are set.
    // Only the strip's own (its direct children): an editable Tabs inside a slot or the end is never counted.
    const menu = ownSlots(b).reduce((w, el) => w + el.getBoundingClientRect().width, 0);
    const need = withoutAir(list, () => list.getBoundingClientRect().width) + menu + (parseFloat(cs.columnGap) || 0) + e.getBoundingClientRect().width;
    setStacked(need > inner + 0.5);
  };
  // After every render (a tab, its label or the end's content may have changed), and on every resize of the bar, the
  // list, the end or the strip's own controls. Setting the same value again renders nothing. The controls come and go
  // (the ⋯ wrapper mounts once a tab can have a menu): every render observes the ones now drawn.
  const ro = useRef<{ obs: ResizeObserver; seen: Set<Element> } | null>(null);
  useLayoutEffect(() => {
    check.current();
    const r = ro.current;
    if (r && bar.current) for (const el of ownSlots(bar.current)) if (!r.seen.has(el)) { r.seen.add(el); r.obs.observe(el); }
  });
  useEffect(() => {
    if (!on || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(() => check.current());
    const seen = new Set<Element>();
    for (const el of [bar.current, endEl.current, scroller.current?.querySelector('[role="tablist"]'), ...(bar.current ? ownSlots(bar.current) : [])]) if (el) { seen.add(el); obs.observe(el); }
    ro.current = { obs, seen };
    return () => { obs.disconnect(); ro.current = null; };
  }, [on, bar, endEl, scroller, slots]);
  return on && stacked;
}

/** How a warned tab asks for its tip: at once (keyboard focus), after the kit tooltip's delay (a resting pointer), or
 *  shut, at once (the focus left) or after the tooltip's close delay (the pointer left: it may be on its way to the tip,
 *  whose own hover then keeps it open, WCAG 1.4.13). */
type WarnAsk = 'focus' | 'hover' | 'off' | 'offNow';

/** Tells the bar how a warned tab asks for its tip, from the tab's own hover and focus-visible state, and shuts the tip
 *  at once when the tab goes (unmounted, or no longer warned). Draws nothing. */
function WarnTipWatch<K extends string>({ id, hovered, focused, onAsk }: { id: K; hovered: boolean; focused: boolean; onAsk: (id: K, ask: WarnAsk) => void }) {
  const was = useRef<WarnAsk>('off');
  useEffect(() => {
    const ask: WarnAsk = focused ? 'focus' : hovered ? 'hover' : was.current === 'focus' ? 'offNow' : 'off';
    if (ask !== was.current) onAsk(id, ask);
    was.current = ask;
  }, [id, hovered, focused, onAsk]);
  useEffect(() => () => onAsk(id, 'offNow'), [id, onAsk]);
  return null;
}

/** A tab's marks (TabItem.marks). Decoration: the tab's description says them, its tooltip names them. The marks are plain;
 *  one dot after them says that one of them needs the person (red: one failed), and the tooltip says which. */
function Marks({ items, max }: { items: readonly TabMark[]; max: number }) {
  const { shown, more } = shownMarks(items, max);
  const look = !marksNeedLook(items) ? undefined : items.some((m) => m.dot === 'danger') ? 'danger' : 'warn';
  return (
    <span className={s.marks} aria-hidden="true" data-tab-look={look}>
      {shown.map((m) => (
        <span key={m.id} className={s.mark} data-mark={m.id} data-quiet={m.quiet || undefined} data-dot={m.dot}>
          <Icon name={m.icon} />
        </span>
      ))}
      {more > 0 && <span className={s.marksMore}>{marksMoreText(more)}</span>}
    </span>
  );
}

function tabBadge(x: TabItem) {
  if (x.badge === undefined) return null;
  const { count, unit } = badgeParts(x.badge, x.badgeUnit);
  return (
    <span className={s.badge} data-tone={x.badgeTone}>
      {count}
      {unit !== null && <span className={s.badgeUnit}>{` ${unit}`}</span>}
    </span>
  );
}

function MoreMenu<K extends string>({ items: given, anchor, label, open, setOpen, choose, marksMax, warnBase }: {
  items: readonly TabItem<K>[];
  anchor: RefObject<HTMLDivElement | null>;
  label: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  choose: (id: K) => void;
  marksMax: number;
  warnBase: string;
}) {
  // While it is open no row moves (kit/overlays/Menu.still.ts): a tab that comes late joins at the end, one that goes stays, off.
  const drawn = useRef<readonly TabItem<K>[] | undefined>(undefined);
  const items = stillList(open ? drawn.current : undefined, given, (x) => ({ ...x, isDisabled: true }));
  useLayoutEffect(() => { drawn.current = open ? items : undefined; });
  // ActionMenu has text rows only. Links and rich rows need its underlying menu and row styles.
  const rich = items.some((x) => x.href !== undefined || x.badge !== undefined || x.marks || x.warn || x.sign);
  const close = () => setOpen(false);
  useCloseOnContextEnd(open && rich, close);
  useCloseOnLeave(open && rich, close);
  // The menu opens by state, without a trigger of React Aria: its popover then keeps the focus on itself, where arrows and Enter do
  // nothing (ActionMenu repairs the same, overlays/Menu.tsx). The first choice that can be taken gets it.
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || !rich) return undefined;
    const id = window.setTimeout(() => {
      if (list.current && !list.current.contains(document.activeElement)) list.current.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')?.focus();
    }, 0);
    return () => window.clearTimeout(id);
  }, [open, rich]);
  if (!rich) {
    return (
      <ActionMenu
        trigger={null}
        anchor={anchor}
        label={label}
        isOpen={open}
        onOpenChange={setOpen}
        items={items.map((x) => ({ id: x.id, label: x.label, isDisabled: x.isDisabled, onAction: () => choose(x.id) }))}
      />
    );
  }
  return (
    <Popover aria-label={label} triggerRef={anchor} placement="bottom end" offset={4} {...frameEdge()} isOpen={open} onOpenChange={setOpen} className={menu.popover}>
      <CardScopeReset>
        <MenuFrame>
        {/* eslint-disable-next-line jsx-a11y/no-autofocus -- the person opened the menu from the tab and its arrows now move among choices */}
        <Menu ref={list} aria-label={label} className={menu.menu} autoFocus="first" onClose={close}>
          {items.map((x) => (
            <MenuItem
              key={x.id}
              id={x.id}
              textValue={x.label}
              className={cx(menu.item, more.row)}
              href={x.isDisabled ? undefined : x.href}
              isDisabled={x.isDisabled}
              aria-describedby={x.warn || x.marks ? `${warnBase}-${x.id}` : undefined}
              onAction={() => choose(x.id)}
            >
              {x.sign && <PixelSign name={x.sign} size={16} className={s.sign} />}
              <span className={more.name}>{x.label}</span>
              {x.warn && <Icon name="warn" size="sm" tone="warn" />}
              {x.marks && <Marks items={x.marks.items} max={marksMax} />}
              {tabBadge(x)}
            </MenuItem>
          ))}
        </Menu>
        </MenuFrame>
      </CardScopeReset>
    </Popover>
  );
}

function TabsView<K extends string>({ items, shown, label, sticky, end, before, after, accent, accentWhen = 'always', className, panelClassName, children, value, onChange, edit, editRef, dropTargetId, toolbarRow, onPage, keyboardActivation = 'automatic' }: CommonProps<K> & { value: K | undefined; onChange: (v: K) => void }) {
  const current = items.some((x) => x.id === value && !x.isDisabled) ? value : items.find((x) => !x.isDisabled)?.id;
  const limit = !edit && shown !== undefined && Number.isInteger(shown) && shown >= 0 && items.length > shown + 1 ? shown : items.length;
  const row = limit === items.length ? items : items.slice(0, limit);
  const overflow = items.slice(limit);
  // The first overflow id keeps the menu tab and its focus stable across choices. Only the panel changes.
  const triggerId = overflow[0]?.id;
  const active = overflow.find((x) => x.id === current);
  const selected = active ? triggerId : current;
  const attention = overflow.some((x) => x.warn || x.badgeTone === 'attention' || (x.marks && marksNeedLook(x.marks.items)));
  const tm = useStrings(moreStrings);
  const anchor = useRef<HTMLDivElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  if (moreOpen && triggerId === undefined) setMoreOpen(false);
  const { ref, edges } = useOverflowEdges(current);
  // Close the gaps to --sp-3 before allowing the strip to scroll.
  const rowKey = row.map((x) => `${x.id}\u0001${String(x.badge ?? '')}\u0001${x.marks?.items.length ?? ''}`).join('\u0002');
  const tight = useRowFit(ref, 1, triggerId === undefined ? rowKey : `${rowKey}\u0002${active?.label ?? tm('more')}\u0001${String(active?.badge ?? '')}\u0001${attention}`, true, usualNeed) === 1;
  useTabAir(ref, !toolbarRow && !tight, '[role="tablist"]');
  const marksMax = useIsPhone() ? TAB_MARKS_PHONE : TAB_MARKS_MAX;
  const panels = items.some((x) => x.content !== undefined);
  const body = !panels && children !== undefined && current !== undefined;
  // Bar only, no body: React Aria still points the selected tab at a panel id, which would name an
  // element that does not exist (axe aria-valid-attr-value, critical). The bar draws no panel, so
  // its tabs name none. Strips on mount and when the bar turns panel-less; the observer below catches every later
  // set (a selection change sets the attribute again, late tabs arrive with it).
  const panelless = !panels && !body;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!panelless || !el) return;
    const strip = () => {
      for (const tab of el.querySelectorAll('[role="tab"][aria-controls]')) tab.removeAttribute('aria-controls');
    };
    strip();
    // The tab collection renders its items after the first commit: catch them as they arrive.
    const mo = new MutationObserver(strip);
    mo.observe(el, { subtree: true, childList: true, attributeFilter: ['aria-controls'] });
    return () => mo.disconnect();
  }, [panelless, ref]);
  const t = useStrings(strings);
  const barRef = useRef<HTMLDivElement>(null);
  const band = computerColor({ color: accent });
  const endRef = useRef<HTMLDivElement>(null);
  const stacked = useEndStacks(barRef, endRef, ref, Boolean(end), `${before !== undefined}|${after !== undefined}|${Boolean(edit) && edit?.menuButton !== false}`);
  const [editing, setEditing] = useState<K | null>(null);
  const [draft, setDraft] = useState('');
  const [menuFor, setMenuFor] = useState<K | null>(null);
  const [said, setSaid] = useState('');
  // A tab's warning (TabItem.warn): which tab's tip it is, the kit tooltip state that shows it (its delays: the warm-up
  // before a resting pointer, the close delay that lets the pointer reach the tip), the element it stands against, and
  // the ids its description reads from.
  const [warnFor, setWarnFor] = useState<K | null>(null);
  const warnTip = useTooltipTriggerState({ delay: TOOLTIP_DELAY_MS });
  const warnTipNow = useRef(warnTip);
  warnTipNow.current = warnTip;
  const warnForNow = useRef(warnFor);
  warnForNow.current = warnFor;
  // The pointer is on the tip itself. A move straight from the tab onto the tip reaches the tip's own hover (which holds
  // it open) before the tab's leave is told here, so that leave must not start a close nothing would cancel.
  const onTip = useRef(false);
  const askWarn = useCallback((id: K, ask: WarnAsk) => {
    const tip = warnTipNow.current;
    if (ask === 'focus' || ask === 'hover') {
      setWarnFor(id);
      tip.open(ask === 'focus');
    } else if (warnForNow.current === id && (ask === 'offNow' || !onTip.current)) tip.close(ask === 'offNow');
  }, []);
  const warnAnchor = useMemo<RefObject<Element | null>>(
    () => ({
      get current() {
        const id = warnForNow.current;
        return id === null ? null : ([...(ref.current?.querySelectorAll<HTMLElement>('[data-tab-warn], [data-tab-marks]') ?? [])].find((x) => (x.dataset.tabWarn ?? x.dataset.tabMarks) === id) ?? null);
      },
    }),
    [ref],
  );
  const warnBase = useId();
  // Drawn only while that tab still has its warning, or its marks (the same tip: their names, one line each).
  const tipOf = warnFor === null ? undefined : items.find((x) => x.id === warnFor);
  const warnTipText = tipOf?.warn;
  const tipMarks = tipOf?.marks?.items ?? [];
  const warnShown = warnTip.isOpen && (warnTipText !== undefined || tipMarks.length > 0);
  // A tip that went away under a resting pointer (Escape, a scroll, the warning gone) never hears the pointer leave it:
  // once it is shut the pointer is on no tip, or a later leave of the tab would never close the next one.
  useEffect(() => {
    if (!warnShown) onTip.current = false;
  }, [warnShown]);
  // Escape shuts the tip, and only the tip (the kit tooltips' rule, Button.tsx useTooltipEscape): outside an overlay the
  // key stops here, so a page's own Escape (closing a computer's detail) does not run on the same press; inside a
  // dialog or drawer the tip shuts first, synchronously, and the overlay closes on the same press.
  useEffect(() => {
    if (!warnShown) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (warnAnchor.current?.closest('[role="dialog"], [role="alertdialog"]')) {
        flushSync(() => warnTipNow.current.close(true));
        return;
      }
      warnTipNow.current.close(true);
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [warnShown, warnAnchor]);
  const dragged = useRef<K | null>(null);
  // The tab being dragged (drawn dimmed) and where it would land: a bar before or after the tab under the pointer.
  const [dragging, setDragging] = useState<K | null>(null);
  const [drop, setDrop] = useState<{ id: K; after: boolean } | null>(null);
  /** How the open menu was opened: on a tab (focus returns to the open tab) or by its ⋯ button. */
  const opener = useRef<'tab' | null>(null);
  const indexOf = (id: K) => items.findIndex((x) => x.id === id);
  const enabled = (id: K) => items.some((x) => x.id === id && !x.isDisabled);
  // The tab an event is about: the label under the pointer, or the focused tab's label for a key.
  const tabOf = (el: EventTarget | null): K | null => {
    const node = el instanceof Element ? el : null;
    const tab = node?.closest('[data-tab-id]') ?? node?.closest('[role="tab"]')?.querySelector('[data-tab-id]');
    const id = tab?.getAttribute('data-tab-id');
    return id !== null && id !== undefined && items.some((x) => x.id === id) ? (id as K) : null;
  };
  const editingRef = useRef<K | null>(null);
  editingRef.current = editing;
  // The rename's course for the page, only when it changes (the first render, with no rename, says nothing).
  const onEditing = useRef(edit?.onEditing);
  onEditing.current = edit?.onEditing;
  const saidEdit = useRef<string | null>(null);
  useEffect(() => {
    const now = editing === null ? null : JSON.stringify([editing, draft]);
    if (now === saidEdit.current) return;
    saidEdit.current = now;
    onEditing.current?.(editing === null ? null : { id: editing, draft });
  }, [editing, draft]);
  // The tab being renamed is gone (the page removed it): the rename ends, its draft dropped, and the page hears null.
  useEffect(() => {
    if (editing !== null && !items.some((x) => x.id === editing)) setEditing(null);
  }, [editing, items]);
  const labelEl = (id: K | undefined) => [...(ref.current?.querySelectorAll<HTMLElement>('[data-tab-id]') ?? [])].find((el) => el.dataset.tabId === id);
  // Focus goes back to the open tab once a rename or a tab's menu ends: never to the body, the ⋯ button or a
  // tab that is not open (focusing a tab selects it). A frame later, after the field or menu has gone.
  // A rename that began meanwhile keeps focus in its field.
  const focusOpenTab = () =>
    requestAnimationFrame(() => {
      if (editingRef.current === null) labelEl(current)?.closest<HTMLElement>('[role="tab"]')?.focus();
    });
  // The rename field sits over the tab, outside it (a tab holds no other control): where to draw it.
  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const startRename = (id: K) => {
    if (!edit?.onRename || !enabled(id)) return;
    const tab = labelEl(id)?.closest<HTMLElement>('[role="tab"]');
    const sc = ref.current;
    if (!tab || !sc) return;
    setMenuFor(null);
    const a = tab.getBoundingClientRect();
    const b = sc.getBoundingClientRect();
    // Wider than a short tab, the field stays inside the strip: past its end it would scroll the tabs and bring the chevrons.
    const width = Math.max(a.width, RENAME_MIN);
    const left = a.left - b.left + sc.scrollLeft;
    const start = getComputedStyle(sc).direction === 'rtl' ? sc.clientWidth - sc.scrollWidth : 0; // right to left, the strip scrolls below 0
    setBox({ left: Math.max(start, Math.min(left, start + sc.scrollWidth - width)), top: a.top - b.top, width, height: a.height });
    setDraft(items.find((x) => x.id === id)?.label ?? '');
    setEditing(id);
  };
  const stopRename = (keep: boolean) => {
    if (editing === null) return;
    const name = draft.trim();
    const was = items.find((x) => x.id === editing)?.label;
    setEditing(null);
    focusOpenTab();
    if (keep && name && name !== was) edit?.onRename?.(editing, name);
  };
  const move = (id: K, to: number) => {
    const from = indexOf(id);
    if (!edit?.onMove || from < 0 || to < 0 || to >= items.length || to === from) return;
    edit.onMove(id, to);
    setSaid(t('tabs.moved', { name: items[from]?.label ?? '', n: to + 1, total: items.length }));
  };
  const onKeyDownCapture = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target === anchor.current && e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      setMoreOpen(true);
      return;
    }
    if (!edit || editing !== null) return;
    const id = tabOf(e.target);
    if (id === null) return;
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (step !== 0 && e.altKey && e.shiftKey && edit.onMove) {
      e.preventDefault();
      e.stopPropagation();
      // The arrow names a side of the screen: right to left, the tab on the left is the next one.
      move(id, indexOf(id) + (getComputedStyle(e.currentTarget).direction === 'rtl' ? -step : step));
    } else if (e.key === 'F2' && edit.onRename) {
      e.preventDefault();
      e.stopPropagation();
      startRename(id);
    } else if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
      e.preventDefault();
      e.stopPropagation();
      opener.current = 'tab';
      setMenuFor(id);
    }
  };
  const onDoubleClick = (e: MouseEvent<HTMLDivElement>) => {
    const id = tabOf(e.target);
    if (id !== null) startRename(id);
  };
  // The middle button: its press would start the browser's autoscroll (held off on a tab); its click closes.
  const onMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if (e.button === 1 && edit?.onMiddleClick && tabOf(e.target) !== null) e.preventDefault();
  };
  const onAuxClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.button !== 1 || !edit?.onMiddleClick || editing !== null) return;
    const id = tabOf(e.target);
    if (id === null || !enabled(id)) return;
    e.preventDefault();
    edit.onMiddleClick(id);
  };
  const onContextMenu = (e: MouseEvent<HTMLDivElement>) => {
    const id = tabOf(e.target);
    if (id === null || editing !== null) return;
    e.preventDefault();
    opener.current = 'tab';
    setMenuFor(id);
  };
  // Where a drag over this event's tab would land: the side is the pointer's half of that tab (its reading order in a
  // right-to-left strip). In a gap between tabs, where the bar is drawn, it is the nearer tab's. Null off the tabs,
  // and on a spot that leaves the dragged tab where it is.
  const dropAt = (e: DragEvent<HTMLDivElement>): { id: K; after: boolean; to: number } | null => {
    const from = dragged.current === null ? -1 : indexOf(dragged.current);
    const hit = e.target instanceof Element ? e.target : null;
    let tab = hit?.closest('[role="tab"]') ?? null;
    if (!tab && hit && (hit === e.currentTarget || hit.getAttribute('role') === 'tablist')) {
      let best = Infinity;
      for (const el of e.currentTarget.querySelectorAll('[role="tab"]')) {
        const r = el.getBoundingClientRect();
        const d = Math.max(r.left - e.clientX, e.clientX - r.right, 0);
        if (d < best) [best, tab] = [d, el];
      }
    }
    const id = tabOf(tab);
    if (from < 0 || id === null || !tab) return null;
    const r = tab.getBoundingClientRect();
    const right = e.clientX >= r.left + r.width / 2;
    const after = getComputedStyle(tab).direction === 'rtl' ? !right : right;
    const to = dropIndex(from, indexOf(id), after);
    return to === null ? null : { id, after, to };
  };
  const endDrag = () => {
    dragged.current = null;
    setDragging(null);
    setDrop(null);
  };
  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (dragged.current === null) return;
    const at = dropAt(e);
    if (at?.id !== drop?.id || at?.after !== drop?.after) setDrop(at && { id: at.id, after: at.after });
    // No drop where the tab would stay put: the pointer shows it, and no bar is drawn.
    if (!at) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };
  const onDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setDrop(null);
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    const from = dragged.current;
    const at = dropAt(e);
    endDrag();
    if (from === null || !at) return;
    e.preventDefault();
    move(from, at.to);
  };
  // The menu hands focus back (to its button, or the tab it was opened on) a frame after it closes: a rename
  // chosen there starts after that, or the field would lose focus at once and end the edit.
  const afterMenu = (fn: () => void) => requestAnimationFrame(() => requestAnimationFrame(fn));
  const menuTab = menuFor ?? current;
  const menuItems = (id: K | undefined): MenuEntry[] => {
    if (id === undefined) return [];
    const i = indexOf(id);
    const own = edit?.menu?.(id) ?? [];
    // Left and right are sides of the screen. Right to left, the tab on the left is the next one, and the kit Icon
    // mirrors an arrow, so the other arrow is the one drawn pointing left.
    const rtl = barRef.current !== null && getComputedStyle(barRef.current).direction === 'rtl';
    const [toLeft, toRight] = rtl ? [i + 1, i - 1] : [i - 1, i + 1];
    const outside = (to: number) => to < 0 || to > items.length - 1;
    return [
      ...(edit?.onRename ? [{ id: 'tabs.rename', label: t('tabs.rename'), icon: 'pen' as const, shortcut: 'F2', isDisabled: !enabled(id), onAction: () => afterMenu(() => startRename(id)) }] : []),
      ...(edit?.onMove
        ? [
            { id: 'tabs.left', label: t('tabs.moveLeft'), icon: rtl ? ('arrow-right' as const) : ('arrow-left' as const), shortcut: 'Alt+Shift+←', isDisabled: outside(toLeft), onAction: () => move(id, toLeft) },
            { id: 'tabs.right', label: t('tabs.moveRight'), icon: rtl ? ('arrow-left' as const) : ('arrow-right' as const), shortcut: 'Alt+Shift+→', isDisabled: outside(toRight), onAction: () => move(id, toRight) },
          ]
        : []),
      ...(own.length > 0 ? ['-' as const, ...own] : []),
    ];
  };
  // The page's Rename runs after its own menu has handed focus back, like this bar's menu does (afterMenu).
  const renameNow = useRef(startRename);
  renameNow.current = startRename;
  useImperativeHandle(editRef, () => ({ rename: (id: K) => void requestAnimationFrame(() => requestAnimationFrame(() => renameNow.current(id))) }), []);
  // Without the ⋯ button the menu drops from the tab it is about, read when it opens and as it is placed.
  const buttonless = edit?.menuButton === false;
  const menuTabNow = useRef(menuTab);
  menuTabNow.current = menuTab;
  const tabAnchor = useMemo<RefObject<Element | null>>(
    () => ({
      get current() {
        const id = menuTabNow.current;
        const el = [...(ref.current?.querySelectorAll<HTMLElement>('[data-tab-id]') ?? [])].find((x) => x.dataset.tabId === id);
        return el?.closest('[role="tab"]') ?? null;
      },
    }),
    [ref],
  );
  const editingItem = editing === null ? undefined : items.find((x) => x.id === editing);
  const renameField =
    editingItem && box ? (
      <input
        className={s.rename}
        style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
        aria-label={t('tabs.renameLabel', { name: editingItem.label })}
        value={draft}
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the person just asked to rename this tab
        autoFocus
        onFocus={(e) => e.currentTarget.select()}
        {...(edit?.maxLength !== undefined ? { maxLength: edit.maxLength } : {})}
        onChange={(e) => setDraft(edit?.maxLength !== undefined ? e.currentTarget.value.slice(0, edit.maxLength) : e.currentTarget.value)}
        onKeyDown={(e) => {
          // The strip's own keys (F2, moves, the menu) are not for the field.
          e.stopPropagation();
          // An input method's Enter picks a candidate; the name is kept on the person's own Enter only.
          if (isOwnEnter(e)) {
            e.preventDefault();
            stopRename(true);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            stopRename(false);
          }
        }}
        onBlur={(e) => {
          if (e.relatedTarget && !(e.relatedTarget instanceof HTMLIFrameElement)) { stopRename(true); return; }
          // A frame on the page may have taken the keyboard by itself; the field gets it back at once (overlays/typingStays.ts), and
          // half a name must not be kept meanwhile. A press elsewhere or another window ends the rename, a moment later than before.
          const at = e.currentTarget;
          setTimeout(() => {
            const back = at.ownerDocument.activeElement === at && at.ownerDocument.hasFocus();
            if (at.isConnected && !back) stopRename(true);
          }, 0);
        }}
      />
    ) : null;
  const tabLabel = (x: TabItem<K>) => (
      <span
        className={s.label}
        data-tab-id={x.id}
        draggable={edit?.onMove && !x.isDisabled ? true : undefined}
        onDragStart={
          edit?.onMove && !x.isDisabled
            ? (e) => {
                dragged.current = x.id;
                setDragging(x.id);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', x.label);
              }
            : undefined
        }
        // Ends every drag: a drop, a drop elsewhere, Escape.
        onDragEnd={endDrag}
      >
        {x.label}
      </span>
  );
  return (
    <>
      <AriaTabs
        selectedKey={selected}
        onSelectionChange={(k: Key) => {
          if (k !== triggerId && String(k) !== current) onChange(String(k) as K);
        }}
        keyboardActivation={keyboardActivation}
        className={cx(s.tabs, className)}
      >
        <div ref={barRef} data-sticky-tabs={sticky || undefined} className={cx(s.bar, !toolbarRow && joined.row, onPage && joined.host, sticky && s.sticky, band && s.hasAccent)} data-stacked={stacked || undefined} data-toolbar-row={toolbarRow ? '' : undefined}>
          {band && <span className={s.accent} aria-hidden="true" data-tab-accent={band} data-accent-when={accentWhen} style={{ ['--computer' as string]: band }} />}
          <div className={s.strip} data-hug={after !== undefined || undefined}>
            {before !== undefined && (
              <span className={s.tabMenu} data-tabs-before="">
                {before}
              </span>
            )}
            <StripMore side="start" edges={edges} scroller={ref} />
            <div
              ref={ref}
              className={cx(s.scroller, edges.start && s.fadeStart, edges.end && s.fadeEnd)}
              data-tight={tight || undefined}
              onKeyDownCapture={edit || triggerId !== undefined ? onKeyDownCapture : undefined}
              {...(edit ? { onDoubleClick, onContextMenu, onDragOver, onDragLeave, onDrop, onMouseDown, onAuxClick } : {})}
            >
              <TabList aria-label={label} className={s.list}>
                {row.map((x) => (
                  <Tab key={x.id} id={x.id} href={x.href} isDisabled={x.isDisabled} className={cx(s.tab, !toolbarRow && joined.tab)} data-drop={drop?.id === x.id ? (drop.after ? 'after' : 'before') : undefined} data-dragging={dragging === x.id || undefined} data-drop-target={dropTargetId === x.id || undefined} {...(x.warn ? { 'data-tab-warn': x.id } : x.marks ? { 'data-tab-marks': x.id } : {})} {...(x.warn || x.marks ? { 'aria-describedby': `${warnBase}-${x.id}` } : {})}>
                    {({ isHovered, isFocusVisible }) => (
                      <>
                        {x.sign && <PixelSign name={x.sign} size={16} className={s.sign} />}
                        {edit ? tabLabel(x) : <span className={s.label}>{x.label}</span>}
                        {x.warn ? <Icon name="warn" size="sm" tone="warn" /> : null}
                        {x.marks ? <Marks items={x.marks.items} max={marksMax} /> : null}
                        {x.warn || x.marks ? <WarnTipWatch id={x.id} hovered={isHovered} focused={isFocusVisible} onAsk={askWarn} /> : null}
                        {tabBadge(x)}
                      </>
                    )}
                  </Tab>
                ))}
                {triggerId !== undefined && (
                  <Tab
                    id={triggerId}
                    key={triggerId}
                    ref={(node) => {
                      anchor.current = node;
                      // Tab forwards labelling attributes only.
                      node?.setAttribute('aria-haspopup', 'menu');
                      node?.setAttribute('aria-expanded', String(moreOpen));
                    }}
                    className={cx(s.tab, !toolbarRow && joined.tab)}
                    aria-describedby={attention ? warnBase : undefined}
                    onPress={() => setMoreOpen(true)}
                  >
                    <span className={s.label}>{active?.label ?? tm('more')}</span>
                    {active && tabBadge(active)}
                    {attention && <span className={more.dot} data-tab-look="warn" aria-hidden="true" />}
                    <Icon name="chevron-down" size="sm" />
                  </Tab>
                )}
              </TabList>
              {renameField}
            </div>
            <StripMore side="end" edges={edges} scroller={ref} />
            {after !== undefined && (
              <span className={s.tabMenu} data-tabs-after="">
                {after}
              </span>
            )}
            {edit && menuTab !== undefined ? (
              buttonless ? (
                <ActionMenu
                  items={menuItems(menuTab)}
                  label={t('tabs.actions', { name: items.find((x) => x.id === menuTab)?.label ?? '' })}
                  trigger={null}
                  anchor={tabAnchor}
                  placement="bottom start"
                  isOpen={menuFor !== null}
                  onOpenChange={(o) => {
                    if (o) return;
                    setMenuFor(null);
                    // Every open is on a tab: focus goes back to the open tab, unless a rename chosen there takes it.
                    afterMenu(focusOpenTab);
                    opener.current = null;
                  }}
                />
              ) : (
                <span className={s.tabMenu}>
                  <ActionMenu
                    items={menuItems(menuTab)}
                    label={t('tabs.actions', { name: items.find((x) => x.id === menuTab)?.label ?? '' })}
                    size="sm"
                    isOpen={menuFor !== null}
                    onOpenChange={(o) => {
                      setMenuFor(o ? (menuFor ?? current ?? null) : null);
                      // Opened on a tab (right-click, Shift+F10): focus goes back to the open tab, unless a rename
                      // chosen there is taking it.
                      if (!o && opener.current === 'tab') afterMenu(focusOpenTab);
                      if (!o) opener.current = null;
                    }}
                  />
                </span>
              )
            ) : null}
            {edit ? (
              <span className={s.srOnly} aria-live="polite">
                {said}
              </span>
            ) : null}
          </div>
          {end && (
            <div ref={endRef} className={s.end}>
              {end}
            </div>
          )}
        </div>
        {onPage && <span className={cx(joined.host, joined.sheet)} aria-hidden="true" data-page-sheet="" />}
        {panels &&
          row.map((x) => (
            <TabPanel key={x.id} id={x.id} className={cx(s.panel, panelClassName)}>
              {x.content}
            </TabPanel>
          ))}
        {panels && active && (
          <TabPanel key={active.id} id={triggerId} className={cx(s.panel, panelClassName)}>
            {active.content}
          </TabPanel>
        )}
        {body && (
          // Keyed by the open tab: React Aria keeps a panel's first id, so without the key a switch leaves the tab naming
          // a panel id that does not exist (axe aria-valid-attr-value). The body is the open tab's, so it starts afresh on a switch.
          <TabPanel key={current} id={selected} className={cx(s.bodyPanel, panelClassName)}>
            {children}
          </TabPanel>
        )}
      </AriaTabs>
      {attention && <span id={warnBase} hidden>{tm('attention')}</span>}
      {triggerId !== undefined && (
        <MoreMenu
          items={overflow}
          label={tm('more')}
          anchor={anchor}
          open={moreOpen}
          setOpen={setMoreOpen}
          marksMax={marksMax}
          warnBase={warnBase}
          choose={(id) => {
            setMoreOpen(false);
            if (id !== current) onChange(id);
          }}
        />
      )}
      {/* Outside the tabs: React Aria builds the tab collection by rendering its children a second time, out of
          sight, which would draw the tip and the descriptions twice. */}
      {/* The description of each tab with a warning or marks, read by its aria-describedby; never drawn (the tip draws it). */}
      {items.map((x) =>
        x.warn || x.marks ? (
          <span key={x.id} id={`${warnBase}-${x.id}`} hidden>
            {[x.warn, x.marks?.says].filter(Boolean).join(' ')}
          </span>
        ) : null,
      )}
      {warnTipText !== undefined || tipMarks.length > 0 ? (
        <TooltipTriggerStateContext.Provider value={warnTip}>
          <AriaTooltip
            triggerRef={warnAnchor}
            placement="bottom"
            offset={tipMarks.length === 0 ? 8 : 11}
            className={btn.tooltip}
            data-tp-card={tipMarks.length === 0 ? undefined : ''}
            onPointerEnter={() => (onTip.current = true)}
            onPointerLeave={() => (onTip.current = false)}
          >
            {tipMarks.length === 0 ? (
              warnTipText
            ) : (
              <TipParts>
                <span className={btn.tipStack}>
                  {warnTipText !== undefined && <span>{warnTipText}</span>}
                  {tipMarks.map((m) => (
                    <span key={m.id} className={s.tipMark}>
                      <Icon name={m.icon} size="sm" />
                      {markLine(m)}
                    </span>
                  ))}
                </span>
              </TipParts>
            )}
          </AriaTooltip>
        </TooltipTriggerStateContext.Provider>
      ) : null}
    </>
  );
}

function UrlTabs<K extends string>({ param, push, onChange, ...rest }: CommonProps<K> & { param: string; push?: boolean; onChange?: (v: K) => void }) {
  const [value, setValue] = useSearchParam(param);
  const first = rest.items[0]?.id;
  return (
    <StripView
      {...rest}
      value={(value as K | undefined) ?? first}
      onChange={(v) => {
        setValue(v === first ? undefined : v, { replace: !push });
        onChange?.(v);
      }}
    />
  );
}

/** A strip alone shows the pressed tab first, and the page changes right after (answerFirst.ts). Not when the strip draws the panels itself, can be
 *  edited, or has tabs that only open something ("manual"): there the tab and what it shows stay one step. */
function StripView<K extends string>({ value, onChange, ...rest }: CommonProps<K> & { value: K | undefined; onChange: (v: K) => void }) {
  const alone = !rest.edit && rest.keyboardActivation !== 'manual' && rest.children === undefined && rest.items.every((x) => x.content === undefined);
  const [shown, choose] = useAnswerFirst<K | undefined>(value, (v) => { if (v !== undefined) onChange(v); }, alone);
  return <TabsView {...rest} value={shown} onChange={choose} />;
}

/** The tab strip and its panels; with `param` the open tab lives in the URL, else it is controlled by `value`. */
export function Tabs<K extends string = string>({ param, push, value, onChange, ...rest }: TabsProps<K>) {
  if (param) return <UrlTabs {...rest} param={param} push={push} onChange={onChange} />;
  return <StripView {...rest} value={value} onChange={(v) => onChange?.(v)} />;
}
