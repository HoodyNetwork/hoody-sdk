// The card scope and a frame's corner in a look, kept apart from CardEdge.tsx so CutFrame.tsx can read them without an
// import cycle (CardEdge imports CutFrame's outline). CardEdge's CardScope, CardScopeReset and useCardCut provide and
// read this context; a plain CutFrame reads it and, in a look that rounds its cards, provides it as well, so a card
// inside a CutFrame is a nested card there (in a square look a CutFrame passes it through, as it always did).
import { createContext } from 'react';

/** Inside a card (true), inside a settings drawer's top-level sections ('panel-sections'), or outermost (false). */
export const InCard = createContext<boolean | 'panel-sections'>(false);

/** The kit's card cut in px (tokens.css --card-cut in the default look; CardEdge's CARD_CUT). */
export const KIT_CARD_CUT = 16;

/** A plain frame's corner in a look: its own size where the look cuts cards as the kit does (16 px); otherwise its own
 *  size scaled by the look's --card-cut over the kit's, so a 24 px frame stays half again an ordinary card's corner in
 *  a look that cuts 8 px, and no frame is cut in a look that cuts no card (Fresh, Studio). */
export function lookFrameCut(own: number, lookCut: number): number {
  if (lookCut === KIT_CARD_CUT) return own;
  if (!(lookCut > 0) || !(own > 0)) return 0;
  return Math.round(((own * lookCut) / KIT_CARD_CUT) * 100) / 100;
}
