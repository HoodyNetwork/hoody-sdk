// The Hub mark's geometry, one source for every place that draws it: the kit Icon `logo`, HoodyLoader
// and the QR code's centre; below it Hoody's own H, for a thing of Hoody (WorldArt's pin). The website's Hub icon (brand/icons/hoody-icon-hub.svg):
// a filled 16-unit square with a lowercase h cut out of it (evenodd), the Hoody logo's H without its top-right leg
// (2.5 units of padding, 2-unit bars, a tall top stem and a short foot). Drawn in the colour of its place; the pairs a
// place may use are pinned by kit/brandPairs.test.ts.
const square = 'M0 0h16v16H0z';
const upperStem = 'M2.5 2.5h2v6h-2z';
const lowerStem = 'M2.5 10.5h2v3h-2z';
/** The arch and its right leg as one shape: the website's bar (4.5 to 13.5 at 8.5) and leg (11.5 to 13.5 below it). */
const arch = 'M4.5 8.5h9v5h-2v-3h-7z';

export const HUB_MARK_VIEW_BOX = '0 0 16 16';
/** The square with the h cut out (fill-rule evenodd). */
export const HUB_MARK_PATH = `${square}${upperStem}${lowerStem}${arch}`;
/** The h's three cut-out parts, in the order a busy mark lights them: up the left (the lower stem, then the upper),
 *  then the arch across and down. */
export const HUB_MARK_PARTS = [lowerStem, upperStem, arch] as const;

/** Hoody's own H as an icon (the kit Icon `hoody`), for a thing that comes from Hoody and not from the Hub: the Hub mark's
 *  square and bars, so the two stand beside each other at 16 px, with the top-right leg and a bar that only touches corners. */
export const HOODY_SIGN_PATH = `${square}${upperStem}${lowerStem}M4.5 8.5h7v2h-7zM11.5 2.5h2v6h-2zM11.5 10.5h2v3h-2z`;

/** Hoody's own logo (hoody-logo.svg): a square of 28 units with the H cut out of it, five bars that touch only at their corners. */
export const HOODY_H_SIDE = 28;
export const HOODY_H_PARTS = ['M4 4h4v10h-4z', 'M20 4h4v10h-4z', 'M8 14h12v4h-12z', 'M4 18h4v6h-4z', 'M20 18h4v6h-4z'] as const;
