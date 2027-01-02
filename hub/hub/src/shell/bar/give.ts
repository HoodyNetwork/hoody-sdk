import { useLayoutEffect, type RefObject } from 'react';

/** How many steps the bar can give way (bar.module.css, `data-give`). */
export const STEPS = 6;
/** The search stays at least this wide while there are words left to give up; in a narrow bar it is small anyway. */
const roomy = (bar: number): number => (bar < 780 ? 160 : 180);
/** Under this the search loses its last word: 100 for its container (bar.module.css, barsearch) and its padding. */
const WORD = 120;
/** So many of them are taken for whole names in the path: "Payment due", "working", then "Connect". */
const NAMES = 3;
/** So many bars are remembered: a few places with their way back, in one width or two. */
const KEPT = 40;

/** What was measured for one bar: its step, whether its names are whole, and how wide its parts then stood. */
interface Fit { give: string | undefined; giveAi: string | undefined; names: string | undefined; wide: string }
/** What the bar carries of it, as `data-give`, `data-give-ai` and `data-names`. */
const STEP = ['give', 'giveAi', 'names'] as const;

/** What a part is called or answers to takes no room, nor does what a sign draws: another place to go back to is no other bar. */
const NO_ROOM = /^(?:id|title|tabindex|aria-.*|data-(?:hovered|pressed|focused|focus-visible))$/;
/** Room the pages and the chat keep for themselves is written on the root too, and says nothing about the bar. */
const NOT_THE_BAR = /--(?:bar-room|conversation-width|chat-own):[^;]*;?/g;
const rootSays = (): string => Array.from(document.documentElement.attributes, ({ name, value }) => {
  const said = name === 'style' ? value.replace(NOT_THE_BAR, '').trim() : value;
  return name === 'style' && !said ? '' : `${name}=${said}`;
}).filter(Boolean).join('\n');
const barSays = (el: HTMLElement): string => {
  const parts: string[] = [];
  // A computer's state has the same room with its dot, with the signal's bars and with any word (bar.module.css .computer).
  // Words only for a screen reader (`hidden`) have none.
  const inSign = (n: Node) => (n.parentNode instanceof SVGElement || (n instanceof Element && n.hasAttribute('hidden')) || (n.parentNode instanceof Element && n.parentNode.hasAttribute('data-state-bit')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT);
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, inSign);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!(n instanceof Element)) { parts.push(n.nodeValue ?? ''); continue; }
    parts.push(`<${n.tagName}`);
    for (const { name, value } of n.attributes) if (!NO_ROOM.test(name)) parts.push(`${name}=${value}`);
  }
  return parts.join('\n');
};
const widths = (el: HTMLElement): string => Array.from(el.children, (part) => (part as HTMLElement).offsetWidth).join(' ');

const put = (el: HTMLElement, was: Fit): void => {
  for (const name of STEP) {
    const value = was[name];
    if (el.dataset[name] === value) continue;
    if (value === undefined) delete el.dataset[name];
    else el.dataset[name] = value;
  }
};

/** Words are longer in some languages, and so are names: what fits is measured, not told from the bar's width. Step by step the words
 *  beside the signs go until the search has its room and nothing stands outside; only then does the search get smaller itself.
 *  Measuring makes the browser lay out the page several times over, and a change of page touches the bar without changing what fits:
 *  the same words in the same width and look take the step they had. */
export function useGive(ref: RefObject<HTMLElement | null>, field: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const known = new Map<string, Fit>();
    let width = -1;
    const measure = () => {
      const search = field.current?.querySelector('button');
      const full = () => el.scrollWidth > el.clientWidth + 1 || (field.current?.offsetWidth ?? Infinity) < roomy(el.clientWidth) - 1;
      const tight = () => full() || (el.clientWidth >= 780 && (search?.offsetWidth ?? Infinity) < WORD);
      const cut = () => [...el.querySelectorAll<HTMLElement>('[data-hub-bar-path] [data-field-name] > bdi')].some((name) => name.scrollWidth > name.clientWidth);
      let step = 0;
      delete el.dataset.give;
      delete el.dataset.giveAi;
      delete el.dataset.names;
      // The names of the realm and the computer come before the words beside the signs: they are whole if giving up the words
      // up to "Connect" makes the room. Otherwise they share what there is (bar.module.css --name), as in a bar without that room.
      if (el.clientWidth >= 780 && cut()) {
        el.dataset.names = '';
        // As below: where only the search is short of its word, the word for AI beside it goes alone.
        if (!full() && tight()) {
          el.dataset.giveAi = '';
          if (!tight()) return;
          delete el.dataset.giveAi;
        }
        for (; step <= NAMES; step += 1) {
          if (step) el.dataset.give = String(step);
          if (!tight()) return;
        }
        step = 0;
        delete el.dataset.give;
        delete el.dataset.names;
      }
      // Only the word for AI, in the same frame as the search, takes the search's room (Arabic): then it goes and the others stay.
      if (!full() && tight()) {
        el.dataset.giveAi = '';
        if (!tight()) return;
        delete el.dataset.giveAi;
      }
      let fits = full() ? -1 : 0;
      while (step < STEPS && tight()) {
        el.dataset.give = String(++step);
        if (fits < 0 && !full()) fits = step;
      }
      // The search has all the room it can get and still no word: then the other words are not given up for nothing.
      if (fits >= 0 && fits < step && tight()) {
        if (fits) el.dataset.give = String(fits);
        else delete el.dataset.give;
      }
    };
    const key = () => `${width}\n${rootSays()}\n${barSays(el)}`;
    const fit = () => {
      measure();
      width = el.clientWidth; // words can change before the new width is told: what is measured belongs to the width it was measured in
      const k = key();
      known.delete(k);
      known.set(k, { give: el.dataset.give, giveAi: el.dataset.giveAi, names: el.dataset.names, wide: widths(el) });
      if (known.size > KEPT) known.delete(known.keys().next().value!);
    };
    /** Words or look changed: nothing is laid out for a bar that is known. */
    const again = () => {
      const was = known.get(key());
      if (!was) return fit();
      put(el, was);
    };
    /** Sizes changed. A known bar whose parts stand as they were measured is left alone; else something the key does not name has changed. */
    const sized = () => {
      width = el.clientWidth;
      const was = known.get(key());
      if (!was || STEP.some((name) => was[name] !== el.dataset[name]) || was.wide !== widths(el)) fit();
    };
    const size = new ResizeObserver(sized);
    size.observe(el);
    for (const part of el.children) size.observe(part);
    // A word that is out of sight changes no size: its text is watched too.
    const text = new MutationObserver(again);
    text.observe(el, { childList: true, characterData: true, subtree: true });
    // Another look makes the same words narrower without any part changing its size.
    const look = new MutationObserver(again);
    look.observe(document.documentElement, { attributes: true });
    // So does a font that arrives late: what was measured without it no longer holds. A browser without the font list only misses this one look.
    const font = () => { known.clear(); fit(); };
    const fonts = document.fonts as FontFaceSet | undefined;
    fonts?.addEventListener?.('loadingdone', font);
    fit();
    return () => {
      size.disconnect();
      text.disconnect();
      look.disconnect();
      fonts?.removeEventListener?.('loadingdone', font);
    };
  }, [ref, field]);
}
