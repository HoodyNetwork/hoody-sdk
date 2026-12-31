// The scroll places of what a person looks at: noted as they scroll, in whichever box of the page, and put back after a step
// back. Content may still be loading then, so it is tried for a short while, and never against the person.
const TRY_MS = 3000;
let restoring = false;
let stop = () => undefined as void;

const main = () => document.getElementById('hub-main');
/** The page that is shown. Others can stay loaded beside it, before or after it, so its boxes are counted from it. */
const pageIn = (root: Element) => root.querySelector('[data-hub-page]:not([data-hub-page-hidden])') ?? root;

/** Where a box stands: '' for the content area itself, else the numbers of its place in each parent, from the shown page on. */
function pathOf(box: Element, root: Element): string | null {
  if (box === root) return '';
  const page = pageIn(root);
  if (!page.contains(box)) return null;
  const out: number[] = [];
  for (let el: Element = box; el !== page; el = el.parentElement!) {
    if (out.length > 40) return null;
    out.unshift(Array.prototype.indexOf.call(el.parentElement!.children, el));
  }
  return `/${out.join('.')}`;
}
function boxAt(path: string, root: Element): Element | null {
  if (path === '') return root;
  let el: Element | null = pageIn(root);
  for (const n of path.slice(1).split('.').filter(Boolean)) el = el?.children[Number(n)] ?? null;
  return el;
}

/** A chat and the Feed find their own end: a question that came in meanwhile is read from its first line. */
const ownEnd = (box: Element) => box.matches('[role="log"], [role="feed"]');

/** Tells each scroll by the person or the page, not those of a restore. -1: at the end of a chat, which finds it again by itself. */
export function followScroll(note: (at: string, top: number) => void): () => void {
  const on = (e: Event) => {
    const root = main();
    const box = e.target;
    if (restoring || !root || !(box instanceof Element) || !root.contains(box) || box.scrollHeight - box.clientHeight < 8) return;
    const at = pathOf(box, root);
    if (at !== null) note(at, ownEnd(box) && box.scrollHeight - box.clientHeight - box.scrollTop < 4 ? -1 : box.scrollTop);
  };
  document.addEventListener('scroll', on, { passive: true, capture: true });
  return () => document.removeEventListener('scroll', on, { capture: true });
}

/** How long after its press an arrow back may still lead somewhere: its page can have to load first. */
const BACK_MS = 5000;
let backAt = -Infinity;
/** Notes whether the last press was on an arrow back inside a page (kit Icon marks them); any other press ends it. Keys that press
 *  nothing do not count, and a question asked on the way ("Leave without saving?") is part of it. */
export function followBackPress(): () => void {
  const on = (e: Event) => {
    if (e.type === 'keydown' && !['Enter', ' '].includes((e as KeyboardEvent).key)) return;
    const el = e.target instanceof Element ? e.target.closest('a, button') : null;
    if (el?.closest('[role="dialog"], [role="alertdialog"]') && !main()?.contains(el)) {
      if (backAt !== -Infinity) backAt = performance.now();
      return;
    }
    backAt = el && main()?.contains(el) && el.querySelector('[data-icon-back]') ? performance.now() : -Infinity;
  };
  const kinds = ['pointerdown', 'keydown'] as const;
  for (const k of kinds) document.addEventListener(k, on, { capture: true, passive: true });
  return () => { for (const k of kinds) document.removeEventListener(k, on, { capture: true }); };
}
/** Whether the way just gone was an arrow back; asked once for each press. */
export function wasBackPress(): boolean {
  const was = performance.now() - backAt < BACK_MS;
  backAt = -Infinity;
  return was;
}

// Where each address of this tab was scrolled to when it was left, the latest last. A thing opened from its list is the same place
// in the trail as the list; here the list keeps its own scroll.
const LEFT_MAX = 40;
const leftAtAddress = new Map<string, Readonly<Record<string, number>>>();
export function noteLeft(address: string, places: Readonly<Record<string, number>>): void {
  leftAtAddress.delete(address);
  leftAtAddress.set(address, places);
  if (leftAtAddress.size > LEFT_MAX) leftAtAddress.delete(leftAtAddress.keys().next().value!);
}
export const leftScroll = (address: string): Readonly<Record<string, number>> | undefined => leftAtAddress.get(address);
export const forgetLeft = (): void => leftAtAddress.clear();

/** The noted places as their boxes stand now: another tab of the same thing has boxes of its own at the same spots, and a box that is
 *  no more has no place. While places are being put back they stay as they are. */
export function readAgain(places: Readonly<Record<string, number>>): Readonly<Record<string, number>> {
  const root = main();
  if (restoring || !root) return places;
  return Object.fromEntries(Object.entries(places).flatMap(([at, top]) => {
    const box = boxAt(at, root);
    return box ? [[at, top === -1 && ownEnd(box) ? -1 : box.scrollTop]] : [];
  }));
}

/** The content area stands at its top. Within one page the router carries the place of the entry before over to the new one once it has
 *  drawn it, which may be a second later. `drawn` calls `before` just ahead of that and `then` right after it, with whether it was this
 *  entry: then the area goes back to where it stood just before, at its top or where the page or the person scrolled to meanwhile. (Read
 *  there and not from the scroll event, which comes a frame after a page's own scroll.) */
export function startAtTop(drawn: (then: (mine: boolean) => void, before: () => void) => () => void): void {
  stop();
  const root = main();
  if (!root) return;
  root.scrollTop = 0;
  let stood = 0;
  const off = drawn((mine) => {
    stop();
    if (mine && root.scrollTop !== stood) root.scrollTop = stood;
  }, () => { stood = root.scrollTop; });
  stop = () => {
    off();
    stop = () => undefined;
  };
}

/** `page`: the page the places are of. The one left before stays drawn until it is there. */
export function restoreScroll(places: Readonly<Record<string, number>>, page?: string): void {
  stop();
  // The content area has a place also where nobody scrolled: at its top. The router would carry over the place of the page one left.
  let todo = Object.entries({ '': 0, ...places }).filter(([, top]) => top >= 0).map(([at, top]) => ({ at, top, still: 0 }));
  restoring = true;
  const until = performance.now() + TRY_MS;
  let frame = 0;
  const kinds = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
  const end = () => {
    cancelAnimationFrame(frame);
    restoring = false;
    for (const k of kinds) document.removeEventListener(k, end, { capture: true });
    stop = () => undefined;
  };
  const step = () => {
    const root = main();
    const shown = root && pageIn(root).getAttribute('data-hub-page');
    if (root && (!page || !shown || shown === page)) for (const x of todo) {
      const box = boxAt(x.at, root);
      if (box && Math.abs(box.scrollTop - x.top) > 1) box.scrollTop = x.top;
      x.still = box && Math.abs(box.scrollTop - x.top) <= 1 ? x.still + 1 : 0;
    }
    // Each box is held for some frames, then left alone: the page and the router put their own places a moment after the page is drawn.
    todo = todo.filter((x) => x.still <= 20);
    if (todo.length === 0 || performance.now() > until) end();
    else frame = requestAnimationFrame(step);
  };
  for (const k of kinds) document.addEventListener(k, end, { capture: true, passive: true });
  stop = end;
  frame = requestAnimationFrame(step);
}
