// The terminal SegmentedControl's widths, shared with what lays one out (FilterChips sizes its row by them), so the
// room a row gives and the room the control asks for are counted the same way (never imported by web code).
import { cellWidth } from '@term/prim';
import { GLYPH } from '@term/kit';

/** What a segment says, as far as its width goes. */
export interface SegmentWords { label: string; count?: number; badge?: string }

/** A badge as the terminal draws it after the label: "(2 months free)". */
export const badgeText = (x: Pick<SegmentWords, 'badge'>): string => (x.badge ? ` (${x.badge})` : '');
/** One segment as text: the label, then its count, then its badge. */
export const segText = (x: SegmentWords): string => `${x.count !== undefined ? `${x.label} ${x.count}` : x.label}${badgeText(x)}`;
/** Cells between two radio segments. */
export const RADIO_GAP = 2;
/** Cells the row needs: each segment is its mark, a space and its words, RADIO_GAP apart. */
export const rowNeed = (items: readonly SegmentWords[]): number =>
  items.reduce((n, x) => n + cellWidth(GLYPH.radioOn) + 1 + cellWidth(segText(x)), 0) + RADIO_GAP * Math.max(0, items.length - 1);
