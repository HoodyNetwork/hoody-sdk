// Parts that stay in sight at the top of whatever scrolls around them, one under the other (the path and the search line of a
// folder, the heading of its table). The browser keeps them there (position: sticky); each only has to begin where the part over
// it ends, and that height is the part's own: it takes a second line in a narrow pane or another language. So it is measured when
// it changes, never while anything scrolls, and written on the nearest [data-pin-scope] for the styles of the parts under it.
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { useRouteRendered } from '../nav';

function scrollerOf(el: Element): HTMLElement | null {
  let p = el.parentElement;
  while (p && !/auto|scroll/.test(getComputedStyle(p).overflowY)) p = p.parentElement;
  return p;
}

/** The inset of the box that scrolls around `el`: what sticks begins inside it, what a key brings into view counts from its edge. */
function insetAround(el: Element): number {
  const around = scrollerOf(el);
  return around ? Number.parseFloat(getComputedStyle(around).paddingBlockStart) || 0 : 0;
}

const marginOf = (el: HTMLElement): number => Number.parseFloat(getComputedStyle(el).scrollMarginBlockStart) || 0;

/** An address written later than this after the asking is another one (an opened file): the list stays where it is then. */
const ADDRESS_MS = 1000;

/** Scrolls up to the beginning of `el`, below what stays, when it lies above that. */
function toStart(el: HTMLElement | null): void {
  const around = el && scrollerOf(el);
  if (!around) return;
  const above = around.getBoundingClientRect().top + marginOf(el) - el.getBoundingClientRect().top;
  if (above > 1) around.scrollTop -= above;
}

/** Another search, filter or order of the same list (`context`) begins at its first row: the search line stays in reach half way down,
 *  and the rows it finds begin above what is in sight. Back and Forward bring their own place with them, and so does another list.
 *  Drawn only in a table whose top stays; it draws nothing. */
export function PinnedStart({ list, context, asked }: { list: RefObject<HTMLElement | null>; context: string; asked: string }): null {
  const was = useRef({ context, asked });
  const since = useRef(0);
  // When Back was rendered; Infinity until it is. The search of that entry comes back a moment after its address (DataTableView).
  const back = useRef(-Infinity);
  const rendered = useRouteRendered();
  useEffect(() => {
    const onBack = (): void => { back.current = Infinity; since.current = 0; };
    // Capture: ahead of the router's own listener, which draws the other order before the next listener is called.
    window.addEventListener('popstate', onBack, true);
    return () => { window.removeEventListener('popstate', onBack, true); };
  }, []);
  useLayoutEffect(() => {
    const last = was.current;
    was.current = { context, asked };
    if (last.context === context && last.asked === asked) return;
    const now = performance.now();
    since.current = last.context === context && now - back.current > ADDRESS_MS ? now : 0;
    if (since.current) toStart(list.current);
  }, [list, context, asked]);
  // What was asked is written in the address, and the router then puts the scroll back where that address had it.
  useEffect(() => rendered(() => {
    if (since.current && performance.now() - since.current < ADDRESS_MS) toStart(list.current);
    since.current = 0;
    if (back.current === Infinity) back.current = performance.now();
  }), [list, rendered]);
  return null;
}

/** Until the returned function is called: a row, or a control in or over the rows, that a key reaches while it lies under what stays
 *  comes out from under it. Firefox leaves one where it is when some of it is in sight. */
export function clearOfPins(box: HTMLElement): () => void {
  const clear = (on: EventTarget | null): void => {
    if (!(on instanceof HTMLElement) || !box.contains(on) || !on.matches(':focus-visible')) return;
    // From the table outwards: its own box of rows counts as one that scrolls in a list and in a low window, and never does.
    const edge = scrollerOf(box)?.getBoundingClientRect().top;
    if (edge === undefined) return;
    const r = on.getBoundingClientRect();
    const free = edge + marginOf(on);
    if (r.bottom > edge && r.top < free) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  const onFocus = (e: FocusEvent): void => { clear(e.target); };
  // More stays in a higher window than in a low one: what has the focus may come to lie under it.
  const onResize = (): void => { clear(document.activeElement); };
  box.addEventListener('focusin', onFocus);
  window.addEventListener('resize', onResize);
  return () => { box.removeEventListener('focusin', onFocus); window.removeEventListener('resize', onResize); };
}

const pins = new Map<Element, { scope: HTMLElement; name: string }>();
let watch: ResizeObserver | undefined;

/** One observer for all parts: it is called between the layout and the painting of a frame, so the first heights cost no layout of
 *  their own, and everything is read before anything is written. Rounded down: the part below begins under the last pixel of this
 *  one, so no row shows through between two of them at a zoomed size. */
function onSizes(sizes: ResizeObserverEntry[]): void {
  const found = sizes.flatMap(({ target, borderBoxSize }) => {
    const pin = pins.get(target);
    return pin ? [{ ...pin, high: Math.floor(borderBoxSize?.[0]?.blockSize ?? target.getBoundingClientRect().height), inset: insetAround(target) }] : [];
  });
  for (const { scope, name, high, inset } of found) {
    for (const [key, value] of [[name, `${high}px`], ['--pin-inset', `${inset}px`]] as const) {
      if (scope.style.getPropertyValue(key) !== value) scope.style.setProperty(key, value);
    }
  }
}

/** Writes the height of `el` as `name` on its scope until the returned function is called. */
export function pinHeight(el: HTMLElement, name: '--pin-bar' | '--pin-tools'): () => void {
  const scope = el.closest<HTMLElement>('[data-pin-scope]');
  if (!scope || typeof ResizeObserver === 'undefined') return () => undefined;
  pins.set(el, { scope, name });
  watch ??= new ResizeObserver(onSizes);
  watch.observe(el, { box: 'border-box' });
  return () => { watch?.unobserve(el); pins.delete(el); scope.style.removeProperty(name); };
}
