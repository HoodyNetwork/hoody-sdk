// The region a page is drawn in: the shell's content area (#hub-main), or the box of another page that shows it (a tile of
// the Board, marked data-page-tile). What a page measures or scrolls is its own region, never the page around it.
import { createContext, useCallback, useContext } from 'react';

export interface PageBox {
  readonly width: () => number;
  readonly subscribe: (changed: () => void) => () => void;
  /** The box's element: it scrolls the page. */
  readonly region: () => HTMLElement | null;
}
/** The box around a page; null: the page stands in the shell. */
export const PageBoxContext = createContext<PageBox | null>(null);

/** Whether this page is drawn in a box of another page. */
export const useInPageBox = (): boolean => useContext(PageBoxContext) !== null;

const main = (): HTMLElement | null => document.getElementById('hub-main');

/** The region an element of a page stands in. */
export const pageRegionOf = (el: Element | null | undefined): HTMLElement | null => el?.closest<HTMLElement>('[data-page-tile]') ?? main();

/** The part with this id in a region: two tiles of one page hold the same ids. No region: the document's. */
export const partOf = (region: Element | null, id: string): HTMLElement | null =>
  (region ? region.querySelector<HTMLElement>(`[id="${id.replace(/["\\]/g, '\\$&')}"]`) : document.getElementById(id));

/** Finds a part of the page that asks by its id: in a tile, only in that tile. */
export function usePagePart(): (id: string) => HTMLElement | null {
  const box = useContext(PageBoxContext);
  return useCallback((id: string) => partOf(box?.region() ?? null, id), [box]);
}

/** Where the keyboard is, for a page that would take it by itself: 'page' when it stands in the shell; in a tile 'inside' its
 *  page, on the 'tile' itself (the person just entered it), or 'elsewhere', where it stays. */
export type PageFocus = 'page' | 'inside' | 'tile' | 'elsewhere';
export function usePageFocus(): () => PageFocus {
  const box = useContext(PageBoxContext);
  return useCallback(() => {
    if (!box) return 'page';
    const region = box.region();
    const at = document.activeElement;
    if (!region || !at) return 'elsewhere';
    if (region.contains(at)) return 'inside';
    return at === region.closest('[role="region"][tabindex]') ? 'tile' : 'elsewhere';
  }, [box]);
}

/** Reads the region of the page that asks; the same function while the page stays where it is. */
export function usePageRegion(): () => HTMLElement | null {
  return useContext(PageBoxContext)?.region ?? main;
}
