// What stands open now and was opened from a place that comes and goes itself: the left menu's panel when the menu is folded. Menus,
// popovers, cards and windows say here that they stand; the place asks whether one of them is its own, and sends them away when it goes.
// They are drawn outside of it, so neither the pointer nor the page's tree tells which is whose: the press or key that opened one does.

/** `card`: comes and goes with the pointer; it holds the place, but nobody is at work in it. `window`: has a close of its own, which may
 *  ask first, so the place never closes it. */
interface Stands {
  kind: 'menu' | 'card' | 'window';
  close: () => void;
  /** Its box on the page. */
  box?: (() => Element | null | undefined) | undefined;
}
export interface OpenedHere {
  readonly kind: Stands['kind'];
  /** Whether this spot of the page is in it. */
  has: (at: EventTarget | null) => boolean;
}

const standing = new Map<Stands, Element | null>();
const places = new Map<Element, () => void>();
/** The place of the last press or key. One in a menu counts as one where that menu was opened, so what its entry opens is the place's too. */
let lastPlace: Element | null = null;

const has = (x: Stands, at: EventTarget | null) => at instanceof Node && x.box?.()?.contains(at) === true;
const placeOf = (at: EventTarget | null): Element | null => {
  for (const [x, place] of standing) if (has(x, at)) return place;
  return at instanceof Node ? ([...places.keys()].find((p) => p.contains(at)) ?? null) : null;
};
const note = (e: Event) => { lastPlace = placeOf(e.target); };
// "click" too: a screen reader and another button's own press send only that.
const ACTS = ['pointerdown', 'keydown', 'click'] as const;

/** Says that it stands, until the returned function is called. `from`: what it belongs to, where no press opened it (a card). */
export function standsOpen(x: Stands, from?: Element | null): () => void {
  const place = from === undefined ? lastPlace : placeOf(from);
  standing.set(x, place);
  return () => {
    if (!standing.delete(x) || !place) return;
    places.get(place)?.();
  };
}

/** What was opened from this place and still stands. */
export const openedFrom = (place: Element): OpenedHere[] =>
  [...standing].filter(([, p]) => p === place).map(([x]) => ({ kind: x.kind, has: (at) => has(x, at) }));

/** The place goes: its menus and cards go with it. */
export function closeOpenedFrom(place: Element): void {
  for (const [x, p] of [...standing]) if (p === place && x.kind !== 'window') x.close();
}

/** Makes an element such a place; `closed` is told each time one of its own has closed. Returns what ends it. */
export function openingPlace(place: Element, closed: () => void): () => void {
  if (places.size === 0) for (const k of ACTS) document.addEventListener(k, note, true);
  places.set(place, closed);
  return () => {
    places.delete(place);
    if (lastPlace === place) lastPlace = null;
    if (places.size === 0) for (const k of ACTS) document.removeEventListener(k, note, true);
  };
}
