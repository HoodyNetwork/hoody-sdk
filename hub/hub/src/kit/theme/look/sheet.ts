// Puts a document's own look on the page as a constructed style sheet (CSSOM: the Hub's content security policy allows
// no <style>). A browser without constructed sheets draws the usual look. Loaded with import() only when a look with its
// own colours is drawn (OwnLook.tsx, shell/ownLook.ts): the Hub without one loads none of this.
import type { Json } from '../v3/walk';
import { hubLookCss, pageLookCss } from './css';
import { madeSeeds } from './made';

/** Adds the text as the last sheet; returns its removal, or null when this browser or the text cannot. */
function adopt(css: string): (() => void) | null {
  if (typeof CSSStyleSheet === 'undefined' || !('adoptedStyleSheets' in document)) return null;
  const sheet = new CSSStyleSheet();
  try {
    sheet.replaceSync(css);
  } catch {
    return null;
  }
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  return () => {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
  };
}

const text = (make: () => string): string | null => {
  try {
    return make();
  } catch {
    return null; // a value outside the lists: the reader refuses it long before this; the usual look stays
  }
};

let turn = 0;
/** Draws `look` on the whole Hub. `name` sets the name on <html> (shell/prefs.ts setOwnLook, the one writer of
 *  data-hx-look); every drawing has a new one, so what redraws on a change of look (corner lines, the light) does.
 *  Returns the removal; null when nothing was drawn. */
export function drawHubLook(look: Json, name: (own: string | null) => void): (() => void) | null {
  const seeds = madeSeeds(look);
  const css = seeds && text(() => hubLookCss(seeds));
  const drop = css ? adopt(css) : null;
  if (!drop) return null;
  const mine = `own-${++turn}`;
  name(mine);
  return () => {
    name(null);
    drop();
  };
}

/** Draws `look` in the box data-hx-own-look="<id>" alone; the removal, or null when nothing was drawn. */
export function drawPageLook(look: Json, id: string): (() => void) | null {
  const seeds = madeSeeds(look);
  const css = seeds && text(() => pageLookCss(seeds, id));
  return css ? adopt(css) : null;
}
