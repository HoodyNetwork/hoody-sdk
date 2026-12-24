// Card footprints: a dashboard card's fixed place on the grid when a theme's arrangement
// sizes it. Opt-in: a Widget with no footprint (prop or WidgetFootprint context) renders exactly as before, so the
// default Hub (FULL) does not change. With one, the card's span follows FOOTPRINT_SPAN clamped to the grid's tracks, and
// its body takes a fixed height and scrolls inside (Layouts.module.css "Card footprints"). Level cards (Realms, Shortcuts)
// keep their own level body.
import { createContext, useContext } from 'react';

/** The size classes a theme may give a card. Not the agent SizeClass (kit/agent/useSizeClass), which is a width class. */
export type CardFootprint = 'xs' | 's' | 'm' | 'l' | 'xl' | 'full';

export const CARD_FOOTPRINTS: readonly CardFootprint[] = ['xs', 's', 'm', 'l', 'xl', 'full'];

/** Tracks wanted at the widest grid (4 tracks); `full` is the whole row. xl = l until the grid has a fifth track. */
export const FOOTPRINT_SPAN: Readonly<Record<CardFootprint, number | 'row'>> = { xs: 1, s: 1, m: 2, l: 3, xl: 3, full: 'row' };

/** Body height in footprint mode: `fit` = as high as its content up to the xs cap. Mirrors the CSS custom properties.
 *  xl = l until the grid has a fifth track. */
export const FOOTPRINT_BODY: Readonly<Record<CardFootprint, number | 'fit'>> = { xs: 'fit', s: 240, m: 320, l: 360, xl: 360, full: 360 };

/** The xs body's most height before it scrolls: room for a compact body (one key fact and its main action). The tallest
 *  is Shortcuts' key and All shortcuts on a touch screen (44 px targets), 146 px; Email's count and Write an email 126. */
export const FOOTPRINT_XS_MAX = 152;

/** The dashboard's track count at a content width (Layouts.module.css `.dashGrid` and its @container rules). */
export function dashTracks(contentWidth: number): number {
  if (contentWidth < 600) return 1;
  if (contentWidth < 1180) return 2;
  if (contentWidth < 1560) return 3;
  return 4;
}

/** Tracks a card of footprint `fp` spans on a grid of `tracks` tracks: never more than the grid has. */
export function footprintSpan(fp: CardFootprint, tracks: number): number {
  const want = FOOTPRINT_SPAN[fp];
  const n = Math.max(1, Math.floor(tracks));
  return want === 'row' ? n : Math.min(want, n);
}

/** A footprint for every Widget below it that names none itself (Home sets it per card from the theme arrangement). */
export const WidgetFootprint = createContext<CardFootprint | undefined>(undefined);

/** The footprint the card being drawn has (undefined: none, the card is drawn as it always was). A card's body reads it
 *  to switch to its compact form; same data, no read of its own. */
export function useCardFootprint(): CardFootprint | undefined {
  return useContext(WidgetFootprint);
}

/** Whether a card with footprint `fp` draws its compact body: at `xs`, or up to `upTo` for a card that needs more room
 *  than an s body has (Your computer: `s`). No footprint: never. */
export function compactFootprint(fp: CardFootprint | undefined, upTo: 'xs' | 's' = 'xs'): boolean {
  if (fp === undefined) return false;
  return CARD_FOOTPRINTS.indexOf(fp) <= CARD_FOOTPRINTS.indexOf(upTo);
}
