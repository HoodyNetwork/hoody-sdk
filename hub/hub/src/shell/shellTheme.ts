// What a theme gives the shell and the page inside it, resolved once from its normalized document: the ready-made
// themes (readyTheme.ts) and a preview (themePreview.ts) both come through here, so neither can leave a part out.
import type { ThemeLayout } from '@kit/layouts/composed/ThemeLayout';
import { blockIds, CURRENT } from '@kit/theme/v3/catalogue';
import { resolve, type Normalized } from '@kit/theme/v3/read';
import type { Json } from '@kit/theme/v3/walk';
import { frameOf, type FrameTokens } from './frame';
import { fullDocument, shellOf, tokensOf, type ShellDoc } from './grid/shellGrid';
import { shellNavOf, type ShellNav } from './navDoc';

export interface ShellTheme {
  /** Its shell document (grid/shellGrid.ts), its frame (the layout tokens) and its nav (navDoc.ts). */
  readonly shell: ShellDoc;
  readonly frame: FrameTokens;
  readonly nav: ShellNav;
  /** Its pages' arrangements and table density, provided around the page (AppShell). */
  readonly layout: ThemeLayout;
  /** Its own look: colours written out, or Hoody by name (ownLook.ts draws it). Absent ("account"): the person's Style. */
  readonly look?: Json;
}

/** The theme of a normalized document; throws when the shell cannot resolve it. Every block of the catalogue counts as
 *  served: a page draws only the blocks it has, so one this load does not serve draws nothing anyway. */
export function shellThemeOf(doc: Normalized, preview: boolean): ShellTheme {
  const served = { pages: new Set(CURRENT.pageIds), destinations: new Set(CURRENT.destinationIds), blocks: blockIds(CURRENT) };
  const { pages, asFull, density, tiles, own } = resolve(doc, fullDocument(), served, CURRENT, 'desktop', {});
  const look = (doc.look ?? null) as Json;
  return Object.freeze({
    shell: shellOf(doc),
    frame: frameOf(tokensOf(doc)),
    nav: shellNavOf(doc),
    layout: Object.freeze({ pages, asFull, density, preview, ...(tiles.length ? { tiles, own } : {}) }),
    ...(look !== null && typeof look === 'object' ? { look } : {}),
  });
}
