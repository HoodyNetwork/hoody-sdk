// The drawn object before a page's title: one of the website's own things (its computer, its folder, our Bot), without a box or a plate.
// A page names it in its manifest (`art`), the router says it here (PageArtProvider) and PageHeader draws it: a page never
// draws it itself. A page whose object is not drawn yet names none, and its title starts at the page's edge.
// The files are cut to what is visible (scripts/page-art.ts), so the middle of the file is the middle of the object, and the head
// sets that on the middle of the title's capitals (PageHeader.module.css .art; measured in headart.spec.ts).
// Decoration: the title says the same, so assistive technology hears nothing of it.
import { createContext, useContext, type CSSProperties, type ReactNode } from 'react';
import { artBox } from './artBox';
import s from './PageArt.module.css';

/** The files in pageart/, each with its width and height in pixels. */
export const ART = {
  bot: [166, 136],
  chain: [165, 119],
  chip: [153, 147],
  computer: [150, 150],
  disk: [154, 146],
  folder: [158, 143],
  plane: [216, 99],
  shield: [114, 127],
  toolbox: [180, 125],
} as const satisfies Readonly<Record<string, readonly [width: number, height: number]>>;

export type PageArtName = keyof typeof ART;

const boxOf = (art: PageArtName) => artBox(ART[art][0] / ART[art][1]);

/** What the head's row needs to know of its object: its width and height in sizes (--art of the head). */
export function artVars(art: PageArtName): CSSProperties {
  const { w, h } = boxOf(art);
  return { '--art-w': w.toFixed(4), '--art-h': h.toFixed(4) } as CSSProperties;
}

/** The object itself. It fills the place the head gives it. */
export function PageArt({ art }: { art: PageArtName }) {
  return <span className={`${s.pageArt} ${s[art]}`} aria-hidden="true" data-page-art={art} />;
}

const Art = createContext<PageArtName | undefined>(undefined);

/** Says which object the page inside has. */
export function PageArtProvider({ art, children }: { art: PageArtName | undefined; children: ReactNode }) {
  return <Art.Provider value={art}>{children}</Art.Provider>;
}

/** The object of the page this is drawn in; undefined for a page without one, and outside a page. */
export const usePageArt = (): PageArtName | undefined => useContext(Art);
