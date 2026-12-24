// The phone tab bar's tier cut: how many items fit (slots = floor((barWidth - B) / --hit-narrow), at least 2) and which
// stay, in this order of keeping: More, AI, Home, Bots, then the other tabs in the nav's order. The kept tabs draw in
// the nav's order (More last); a tab cut returns to the drawer. The default Hub (FULL's own nav) is never cut: its four
// tabs and More share the bar at any width. Applied at once on resize or zoom.
import { useMemo, useSyncExternalStore } from 'react';
import type { PageManifest } from '@kit/page';
import { drawnTabs, fullShellNav, type DrawnTab, type ShellNav } from './navDoc';

/** The bar's own inline room kept free (B): none, the items share the whole width. */
export const TAB_BAR_RESERVE = 0;
/** The fewest items the bar keeps. */
export const TAB_FLOOR = 2;
/** --hit-narrow where the stylesheet cannot be read (kit/tokens.css). */
const HIT_NARROW_PX = 44;
const KEEP_FIRST = ['ai', 'home', 'bots'];

/** The items that fit in `barWidth` px, never fewer than the floor. */
export const tabSlots = (barWidth: number, hit: number = HIT_NARROW_PX): number =>
  Math.max(TAB_FLOOR, Math.floor((barWidth - TAB_BAR_RESERVE) / Math.max(1, hit)));

/** The tabs kept of `tabs` (in their order) when `slots` items fit and More takes one when drawn. */
export function cutTabs(tabs: readonly string[], more: boolean, slots: number): string[] {
  const room = Math.max(0, slots - (more ? 1 : 0));
  if (tabs.length <= room) return [...tabs];
  const rank = (id: string) => {
    const i = KEEP_FIRST.indexOf(id);
    return i < 0 ? KEEP_FIRST.length + tabs.indexOf(id) : i;
  };
  const keep = new Set([...tabs].sort((a, b) => rank(a) - rank(b)).slice(0, room));
  return tabs.filter((t) => keep.has(t));
}

function hitNarrow(): number {
  if (typeof document === 'undefined') return HIT_NARROW_PX;
  const v = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hit-narrow'));
  return Number.isFinite(v) && v > 0 ? v : HIT_NARROW_PX;
}

let now: number | null = null;
const measure = (): number => (now = tabSlots(window.innerWidth, hitNarrow()));
const subscribe = (onChange: () => void) => {
  const on = () => {
    measure();
    onChange();
  };
  // The window may have changed size while no bar was there to hear it.
  measure();
  window.addEventListener('resize', on);
  return () => window.removeEventListener('resize', on);
};
/** The tab bar's slots now: it spans the viewport's width (BottomNav.module.css). A zoom is a resize. */
export function useTabSlots(): number {
  return useSyncExternalStore(subscribe, () => now ?? measure(), () => Number.POSITIVE_INFINITY);
}

/** The tabs the bar draws now (page ids): the nav's served tabs after the cut; the default Hub's are never cut. The
 *  drawer leaves out exactly these. */
export function useBarTabs(nav: ShellNav, pages: readonly PageManifest[]): readonly DrawnTab[] {
  const slots = useTabSlots();
  const all = useMemo(() => drawnTabs(nav, pages), [nav, pages]);
  return useMemo(() => {
    if (nav === fullShellNav()) return all;
    const keep = cutTabs(all.map((t) => t.page.id), nav.more !== 'none', slots);
    return keep.length === all.length ? all : all.filter((t) => keep.includes(t.page.id));
  }, [all, nav, slots]);
}
