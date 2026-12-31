// The open place a page names itself when its address names none (AreaList `here`), for the menu's rows below that page.
import { createContext, useSyncExternalStore } from 'react';
import type { AreaId } from './areas';

/** Whether the Bots' jump key opens AI & Bots at the latest chat (AppShell `areas`); under a theme it opens the Bots page. */
export const LatestChatKey = createContext(false);

let here: string | null = null;
const heard = new Set<() => void>();
export function tellAreaHere(tail: string | null): void {
  if (tail === here) return;
  here = tail;
  for (const fn of heard) fn();
}
const listen = (fn: () => void) => {
  heard.add(fn);
  return () => { heard.delete(fn); };
};
/** The phone's "More": the lower bar hands it over, the title of a page opens the same menu with it. */
let more: (() => void) | null = null;
export function setMenuOpener(open: () => void): () => void {
  more = open;
  return () => { if (more === open) more = null; };
}
export const openMenu = (): void => more?.();

/** The area whose places that menu shows after a press on its sign; null: the open page's own, as each time it opens. */
let picked: AreaId | null = null;
export function pickArea(area: AreaId | null): void {
  if (area === picked) return;
  picked = area;
  for (const fn of heard) fn();
}
export const usePickedArea = (): AreaId | null => useSyncExternalStore(listen, () => picked, () => null);

export const useAreaHere = (): string | null => useSyncExternalStore(listen, () => here, () => null);
