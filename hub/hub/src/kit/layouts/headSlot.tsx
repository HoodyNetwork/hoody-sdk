// The header and the table can mount in either order, and the header can go away while the list stays.
// Key by the nearest layout root so a kept page or a nested page never borrows another page's controls.
import { type ReactNode, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import split from './ListDetailPage.module.css';
import s from './PageHeader.module.css';

type Place = 'tabs' | 'tools';
type Source = { home: HTMLElement; host: HTMLElement; place: Place; count?: (shown: boolean) => void; search?: (shown: boolean) => void };
interface Slots {
  head?: HTMLElement;
  room: number;
  full: number;
  sizes: WeakMap<Element, number>;
  observe?: () => void;
  sources: Set<Source>;
}

const pages = new WeakMap<Element, Slots>();
const pageOf = (el: Element) => el.closest(`[data-page-body], .${split.page}`);
const embedded = '[role="dialog"], [data-drawer-body], [data-detail-scroll], [data-card-cut], td, aside';

function slotsOf(page: Element): Slots {
  let slots = pages.get(page);
  if (!slots) {
    slots = { room: 0, full: 0, sizes: new WeakMap(), sources: new Set() };
    pages.set(page, slots);
  }
  return slots;
}

// Keep the portal target itself. moveBefore also keeps browser state (including the caret and IME).
// Older browsers blur on append, so restore the same control without scrolling the page.
function placeIn(host: HTMLElement, parent: HTMLElement) {
  if (host.parentElement === parent) return;
  if (host.isConnected && parent.isConnected && typeof parent.moveBefore === 'function') {
    parent.moveBefore(host, null);
    return;
  }
  const active = host.ownerDocument.activeElement;
  const focus = active instanceof HTMLElement && host.contains(active) ? active : null;
  const input = focus instanceof HTMLInputElement ? focus : null;
  const start = input?.selectionStart;
  const end = input?.selectionEnd;
  parent.append(host);
  if (focus) {
    focus.focus({ preventScroll: true });
    if (input && start != null && end != null) input.setSelectionRange(start, end);
  }
}

function fitRow(row: HTMLElement, slots: Slots, natural: WeakMap<Element, number>, setOverflow: (value: boolean) => void) {
  const { sizes, room } = slots;
  if (!room) return;
  const width = (el: Element | null) => el ? sizes.get(el) ?? 0 : 0;
  const gap = width(row.querySelector('[data-head-gap]'));
  const square = width(row.querySelector(`.${s.signSize}`));
  const titles = row.querySelector(`.${s.titles}`);
  const extra = row.querySelector('[data-head-extra]');
  const primary = row.querySelector(`.${s.primary}`);
  const marks = primary?.querySelector(`.${s.marks}`);
  const folded = row.hasAttribute('data-overflow');
  const plain = row.hasAttribute('data-plain');
  const sign = row.hasAttribute('data-sign');
  const crowded = row.hasAttribute('data-crowded');

  // Only a measurement of the expanded part can replace its return width.
  let used = 0;
  let removed = 0;
  for (const part of row.children) {
    if (part === extra || part.matches('[data-head-slot], [data-head-gap]')) continue;
    const entry = part.hasAttribute('data-head-entry');
    const constrained = (part === titles && crowded) || (part === primary && (plain || sign)) ||
      (entry && folded) || (crowded && part.classList.contains(s.actions!));
    if (!constrained || !natural.has(part)) natural.set(part, width(part));
    const size = natural.get(part) ?? 0;
    if (entry && size) removed += size + gap;
    if (size) used += size + (used ? gap : 0);
  }
  slots.full = used;
  const short = () => used > room;
  const fold = removed > 0 && short();
  if (fold) used += (extra ? (width(extra) || square) + gap : 0) - removed;
  if (marks && !plain && !sign) natural.set(marks, width(marks));
  const decoration = marks ? natural.get(marks) ?? 0 : 0;
  const hideMarks = decoration > 0 && short();
  if (hideMarks) used -= decoration;
  const icon = !!primary?.querySelector(`.${s.foldable}`) && short();
  if (icon && primary) used -= (natural.get(primary) ?? 0) - (hideMarks ? decoration : 0) - square;
  const below = short();
  const transfer = fold && !folded && row.contains(row.ownerDocument.activeElement?.closest('[data-head-entry]') ?? null);
  row.toggleAttribute('data-overflow', fold);
  setOverflow(fold);
  if (transfer) row.querySelector<HTMLElement>('[data-head-menu] :is(button, a)')?.focus({ preventScroll: true });
  row.toggleAttribute('data-plain', hideMarks);
  row.toggleAttribute('data-sign', icon);
  row.toggleAttribute('data-crowded', below);

  if (below) row.style.setProperty('--title-room', `${room}px`);
  else row.style.removeProperty('--title-room');
}

// Search has a fixed width independent of the toolbar. The view strip uses the
// same gaps in both places. Neither decision depends on the previous fit.
function arrange(slots: Slots) {
  const { head, sizes, room } = slots;
  const width = (el: Element | null) => el ? sizes.get(el) ?? 0 : 0;
  const first: Partial<Record<Place, Source>> = {};
  for (const source of slots.sources) {
    const prev = first[source.place];
    if (!prev || (prev.home.compareDocumentPosition(source.home) & Node.DOCUMENT_POSITION_PRECEDING)) first[source.place] = source;
  }
  const row = head?.querySelector<HTMLElement>('[data-head-row]');
  const gap = width(row?.querySelector('[data-head-gap]') ?? null);
  const search = row?.querySelector<HTMLElement>('[data-head-slot="tools"]');
  const table = first.tools;
  const moveSearch = !!search && !search.hasAttribute('data-head-search') && !!table?.host.firstElementChild;
  for (const source of slots.sources) {
    const owns = first[source.place] === source;
    if (!owns) placeIn(source.host, source.home);
    source.count?.(owns && !!head?.hasAttribute('data-head-count'));
    source.search?.(owns && moveSearch);
  }
  if (table) placeIn(table.host, moveSearch && search ? search : table.home);
  const field = search?.hasChildNodes() ? width(head?.querySelector(`.${s.searchSize}`) ?? null) : 0;
  const need = slots.full + (field ? gap + field : 0);
  row?.toggleAttribute('data-search-below', !!field && need > room);

  const tabs = first.tabs;
  if (!tabs) return;
  const target = row?.querySelector<HTMLElement>('[data-head-slot="tabs"]');
  const list = tabs.host.querySelector('[role="tablist"]');
  const below = row?.contains(tabs.home) && head?.querySelector<HTMLElement>('[data-head-below]');
  const fits = room > 0 && list && need + gap + width(list) <= room;
  placeIn(tabs.host, fits && target ? target : below || tabs.home);
}

export function connectHead(head: HTMLElement | null, setOverflow: (value: boolean) => void, local = false) {
  if (!head) return;
  const page = local || head.closest(embedded) ? head : pageOf(head) ?? head;
  const row = head.querySelector<HTMLElement>('[data-head-row]');
  const measure = row?.hasAttribute('data-column-row') ? row : head;
  const natural = new WeakMap<Element, number>();
  const slots = slotsOf(page);
  slots.head = head;
  slots.full = 0;
  const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(entries => {
    if (slots.head !== head) return;
    for (const entry of entries) {
      if (entry.target === measure) slots.room = entry.contentRect.width;
      else slots.sizes.set(entry.target, entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width);
    }
    if (row) fitRow(row, slots, natural, setOverflow);
    arrange(slots);
  });
  const seen = new Set<Element>();
  const observe = () => {
    const parts = new Set<Element>([measure]);
    for (const part of head.querySelectorAll(`[data-head-row] > *, .${s.searchSize}, .${s.signSize}, .${s.foldable}, .${s.marks}`)) parts.add(part);
    for (const { host, place } of slots.sources) {
      if (place === 'tabs') for (const part of host.querySelectorAll('[role="tablist"]')) parts.add(part);
    }
    for (const part of seen) {
      if (parts.has(part)) continue;
      observer?.unobserve(part);
      seen.delete(part);
    }
    for (const part of parts) {
      if (seen.has(part)) continue;
      seen.add(part);
      observer?.observe(part, { box: part === measure ? 'content-box' : 'border-box' });
    }
    arrange(slots);
  };
  slots.observe = observe;
  const changes = new MutationObserver(records => {
    // Hidden words can change without resizing the button. Measure the new
    // contents expanded, leaving the tab and toolbar portals alone.
    if (row && records.some(({ target }) => {
      const node = target instanceof Element ? target : target.parentElement;
      return node === row || node?.closest(`.${s.titles}, .${s.actions}, .${s.primary}, .${s.hint}`);
    })) {
      row.removeAttribute('data-overflow');
      row.removeAttribute('data-sign');
      row.removeAttribute('data-plain');
      row.removeAttribute('data-crowded');
      row.style.removeProperty('--title-room');
      observer?.unobserve(measure);
      seen.delete(measure);
    }
    observe();
  });
  changes.observe(head, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['data-head-count', 'data-head-entry', 'data-head-search'] });
  observe();
  return () => {
    changes.disconnect();
    observer?.disconnect();
    if (slots.head !== head) return;
    delete slots.head;
    delete slots.observe;
    slots.room = 0;
    arrange(slots);
  };
}

/** The local position stays in React's tree. Only the host owned by this component moves. */
interface SlotProps {
  place: Place;
  local?: boolean;
  children?: ReactNode;
  onHeadSearch?: (shown: boolean) => void;
  onHeadCount?: (shown: boolean) => void;
}

export function HeadSlot({ place, local, children, onHeadCount, onHeadSearch }: SlotProps) {
  return local || typeof document === 'undefined' ? <>{children}</> : <MovingSlot place={place} onHeadCount={onHeadCount} onHeadSearch={onHeadSearch}>{children}</MovingSlot>;
}

function MovingSlot({ place, children, onHeadCount, onHeadSearch }: SlotProps) {
  const owner = useRef<Element | null>(null);
  const [host] = useState(() => {
    const el = document.createElement('div');
    el.className = s.host!;
    if (place === 'tabs') el.setAttribute('data-view-strip', '');
    return el;
  });
  // Attach before the portal children's layout effects look for their container.
  const attach = useCallback((home: HTMLDivElement | null) => {
    if (!home) return;
    const page = pageOf(home);
    const region = home.closest(`[data-head-main], .${split.listBody}`);
    if (!page || home.closest(embedded) ||
        (place === 'tools' && (!region || pageOf(region) !== page))) {
      home.append(host);
      return () => host.remove();
    }
    owner.current = page;
    const slots = slotsOf(page);
    const source = { place, home, host, count: onHeadCount, search: onHeadSearch };
    slots.sources.add(source);
    home.append(host);
    const changes = new MutationObserver(() => slots.observe?.());
    changes.observe(host, { childList: true, subtree: true });
    slots.observe?.();
    return () => {
      changes.disconnect();
      owner.current = null;
      slots.sources.delete(source);
      host.remove();
      slots.observe?.();
    };
  }, [host, place, onHeadCount, onHeadSearch]);

  // A split opening, closing or reordering its children need not resize the header.
  useLayoutEffect(() => {
    const page = owner.current;
    const slots = page && pages.get(page);
    if (page && slots?.head) arrange(slots);
  });
  return (
    <>
      <div ref={attach} className={s.home} data-head-home={place} />
      {createPortal(children, host)}
    </>
  );
}
