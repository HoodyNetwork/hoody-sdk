// Where a hover card stands: beside what it is about (after it in the line), or under or over it, or before it in the line, in
// the first place where it covers neither that thing nor a button, a link or a field near it, all of it inside the box that
// scrolls the thing (so never on a header, a tab strip or a message box around that box). Beside the thing it slides up or down past such a control, always touching the
// thing's own line. No such place: no card. Pure numbers; HoverCard.tsx measures.
export interface Box { left: number; top: number; right: number; bottom: number }

/** The gap to the thing, in px. */
export const GAP = 6;
/** How much further under or over the thing it may stand, in px: near enough to cross into. */
const STEP = 16;

const apart = (a: Box, b: Box): boolean => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
const within = (a: Box, area: Box): boolean => a.left >= area.left && a.right <= area.right && a.top >= area.top && a.bottom <= area.bottom;

/** The part both boxes hold. */
export const common = (a: Box, b: Box): Box => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });
/** The smallest box that holds both. */
export const around = (a: Box, b: Box): Box => ({ left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) });

/** The card's corner, or null where it has no place. `keep`: what it never covers; `rtl`: the line runs to the left. */
export function placeCard(thing: Box, card: { width: number; height: number }, area: Box, keep: readonly Box[], rtl: boolean): { left: number; top: number } | null {
  const [toLeft, toRight] = [thing.left - GAP - card.width, thing.right + GAP];
  // Under or over: from the start of the words, pushed in where the box ends.
  const along = Math.max(area.left, Math.min(rtl ? thing.right - card.width : thing.left, area.right - card.width));
  // Beside: from its top on the line to its foot on the line, the nearest to the first that is clear. It can only become clear
  // where it ends at a control's edge or at the box's.
  const [low, high] = [Math.min(thing.top, thing.bottom - card.height), thing.top];
  const tops = [high, low, area.bottom - card.height, area.top, ...keep.flatMap((k) => [k.top - card.height, k.bottom])]
    .filter((top) => top >= low && top <= high)
    .sort((a, b) => b - a);
  // Under and over: a control on the line itself can be higher than the words, so the card steps past its edge, a little.
  const [under, over] = [thing.bottom + GAP, thing.top - GAP - card.height];
  const places = [
    ...tops.map((top) => ({ left: rtl ? toLeft : toRight, top })),
    ...[under, ...keep.map((k) => k.bottom).filter((y) => y > under && y <= under + STEP)].sort((a, b) => a - b).map((top) => ({ left: along, top })),
    ...[over, ...keep.map((k) => k.top - card.height).filter((y) => y < over && y >= over - STEP)].sort((a, b) => b - a).map((top) => ({ left: along, top })),
    ...tops.map((top) => ({ left: rtl ? toRight : toLeft, top })),
  ];
  return places.find((at) => {
    const box = { ...at, right: at.left + card.width, bottom: at.top + card.height };
    return within(box, area) && apart(box, thing) && keep.every((k) => apart(box, k));
  }) ?? null;
}
