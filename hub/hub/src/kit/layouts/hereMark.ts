// The one "here" mark of the page (data-hub-here, the pulse styled in here.css): a settings section a jump landed on
// (Layouts.tsx) or a question a FAQ link opened (Faq.tsx). One element at a time, whichever kind: a new mark ends the last.
// Web only: the terminal draws its own mark (Layouts.term.tsx, Faq.term.tsx).

/** How long a mark says "here": the length of --dur-4, which reduced motion zeroes. */
export const HERE_MS = 1200;

let here: { el: HTMLElement; timer: number } | null = null;

/** Ends the mark, or only one inside `within` (a page or section that unmounts; null: nothing to end). */
export function clearHere(within?: Element | null): void {
  if (!here || (within !== undefined && !within?.contains(here.el))) return;
  // A test file's environment may be gone by the time a stray mark is cleared: there is then no timer left to stop.
  if (typeof window !== 'undefined') window.clearTimeout(here.timer);
  here.el.removeAttribute('data-hub-here');
  here = null;
}

/** Marks `el` "here" for HERE_MS; any earlier mark ends first, and a new mark on the same element restarts it. */
export function markHere(el: HTMLElement): void {
  clearHere();
  // Off for one style pass (cleared above) so the pulse starts over.
  void el.offsetWidth;
  el.setAttribute('data-hub-here', '');
  const timer = window.setTimeout(() => {
    if (here?.el === el) clearHere();
  }, HERE_MS);
  here = { el, timer };
}
