// The pure rules of PickerPanel: what the search shows and in what order. No React, so each rule has a unit
// test (pickerLogic.test.ts). Folding is the kit's one fold (matchesSearch: case and accents ignored, every
// word of the query must appear, any order).
import type { ReactNode } from 'react';
import { matchesSearch } from '../data/DataTableViewLogic';
import type { IconName } from '../icons';

export interface PickerItem {
  /** The value that goes in and out of the panel; also searched, so a short handle can be typed. */
  id: string;
  label: string;
  description?: string;
  /** A short facts line under the label ("3 computers · current"). */
  facts?: string;
  /** A short muted word on the label's line, right after it ("Stopped"). */
  note?: string;
  /** Drawn at the end of the label's line (a place, a realm chip); searched through `keywords`. */
  aside?: ReactNode;
  /** Trailing readings in column order, including their units. Also searchable. */
  figures?: readonly string[];
  /** More words the search matches (what `aside` draws). */
  keywords?: readonly string[];
  /** Rows with the same group sit under one heading, in order of first appearance. */
  group?: string;
  /** The group's heading when it is not the group itself (the group is then only its identity: two groups can share
   *  a heading's words and stay apart). Searched in place of the group. */
  groupLabel?: string;
  /** The row cannot be picked. It stays a keyboard stop, so its reason can be read. */
  isDisabled?: boolean;
  /** Shown instead of the description on a disabled row. */
  disabledReason?: string;
  icon?: IconName;
  /** A small mark drawn before the label in place of `icon` (a colour dot for a realm). Decorative: give it aria-hidden, the row's name stays its text. */
  lead?: ReactNode;
  /** A country (ISO code or its flag) drawn right before the label at the kit's flag gap (CountryFlag with text). The
   *  flag is decorative: the row's name stays its label. Use it rather than a flag `lead` or a flag in the label. */
  flag?: string;
}

/** True when a row cannot be picked. */
export const itemOff = (i: PickerItem): boolean => Boolean(i.isDisabled);

/** The rows a query leaves, in their given order. A blank query leaves all. */
export function filterItems(items: readonly PickerItem[], query: string): PickerItem[] {
  if (query.trim() === '') return [...items];
  return items.filter((i) => matchesSearch([i.label, i.description, i.facts, i.note, ...(i.figures ?? []), ...(i.keywords ?? []), i.groupLabel ?? i.group, i.id], query));
}

/** Picked rows first (each half keeps its given order). `first` is fixed when the panel opens, so ticking a row never moves it. */
export function orderItems(items: readonly PickerItem[], first: ReadonlySet<string>): PickerItem[] {
  if (first.size === 0) return [...items];
  return [...items.filter((i) => first.has(i.id)), ...items.filter((i) => !first.has(i.id))];
}

export interface PickerGroup<T = PickerItem> {
  /** Stable identity, or null for ungrouped rows. */
  title: string | null;
  /** Heading of the first row, or the group name. */
  label: string | null;
  rows: T[];
}

/** Preserve the original rows and their order. Only the ungrouped section moves to the front. */
export function groupRows<T>(items: readonly T[], keyOf: (row: T) => string | undefined, labelOf?: (row: T) => string | undefined): PickerGroup<T>[] {
  const groups = new Map<string | null, PickerGroup<T>>();
  const out: PickerGroup<T>[] = [];
  for (const item of items) {
    const title = keyOf(item) ?? null;
    let group = groups.get(title);
    if (!group) {
      group = { title, label: labelOf?.(item) ?? title, rows: [] };
      groups.set(title, group);
      if (title === null) out.unshift(group);
      else out.push(group);
    }
    group.rows.push(item);
  }
  return out;
}

/** Group picker items by identity while keeping their translated headings. */
export function groupItems(items: readonly PickerItem[]): PickerGroup[] {
  return groupRows(items, (item) => item.group, (item) => item.groupLabel);
}

/**
 * The rows as they are drawn, top to bottom: sections (one per group, ungrouped rows under no heading), picked rows first
 * inside each section, and sections holding a picked row before the rest (ungrouped first, then by first appearance).
 * Keyboard order is this order, so what the arrows do always matches what the eye sees.
 */
export function arrange(items: readonly PickerItem[], first: ReadonlySet<string>): PickerGroup[] {
  if (first.size === 0) return groupItems(items);
  const groups = groupItems(items).map((g) => ({ ...g, rows: orderItems(g.rows, first) }));
  const rank = (g: PickerGroup) => (g.rows.some((i) => first.has(i.id)) ? 0 : 1);
  return groups.map((g, at) => ({ g, at })).sort((a, b) => rank(a.g) - rank(b.g) || a.at - b.at).map((x) => x.g);
}

/** What the rows given to a picker leave out of the caller's list: 'loading', the rest is still being read; 'missing', it
 *  is not here (the read of it failed, with `error`, or the list is longer than a page reads). */
export type ListMore = { state: 'loading' | 'missing' } & (ReadFailed | { error?: undefined; onRetry?: undefined });

/** A read that failed. "Try again" only stands beside what went wrong, so the error is always given with it: a list whose caller
 *  leaves it out would say "Loading" for good. */
export interface ReadFailed {
  error: unknown;
  onRetry?: (() => void) | undefined;
}

/** The most rows a picker draws at once: a list of thousands opens as fast as a short one, and its search finds the others. */
export const DRAWN_MAX = 200;

/** The groups with only their first `max` rows, counted top to bottom. A group that keeps every row stays the same object. */
export function cutRows(groups: readonly PickerGroup[], max: number): PickerGroup[] {
  const out: PickerGroup[] = [];
  let left = max;
  for (const g of groups) {
    if (left <= 0) break;
    out.push(g.rows.length <= left ? g : { ...g, rows: g.rows.slice(0, left) });
    left -= g.rows.length;
  }
  return out;
}

/** The next value after pressing row `id`: single picks it; multi toggles it, and never goes under `minPicked`. */
export function toggled(mode: 'single' | 'multi', value: readonly string[], id: string, minPicked: number): { next: string[]; blocked: boolean } {
  if (mode === 'single') return { next: [id], blocked: false };
  if (value.includes(id)) {
    if (value.length <= minPicked) return { next: [...value], blocked: true };
    return { next: value.filter((x) => x !== id), blocked: false };
  }
  return { next: [...value, id], blocked: false };
}
