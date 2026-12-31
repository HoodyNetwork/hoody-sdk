// titleTips: every plain `title=` of the Hub is drawn as our own hover (the look of Tooltip), never as the browser's. One layer for
// all pages, put up once by app/main.tsx. The attribute stays in the page, so a screen reader keeps what it says; it is taken away
// only while the pointer rests there, because the browser would draw its own beside ours.
// What only repeats the words one sees is not shown; where those words are cut, it is. It also shows when a key reaches the element.
// On touch a tap on plain text shows it. A tap on a button or a link only does what the button does; a finger that rests on it shows
// its cut words instead, also those that have no hover of their own, and then the button is not pressed.
import btn from '../controls/Button.module.css';
import './tipStyle.css';
import { hubFrame } from '../hubFrame';

const DELAY = 400;
/** How long a finger rests on a button until it asks for the words, and how far it may tremble. */
const HOLD = 450;
const TREMBLE = 10;
const GAP = 8;
const EDGE = 8;
const WITH_TIP = '[title]:not(iframe):not([title=""]), [data-tip]';
const PRESSES = 'a, button, input, select, textarea, summary, [role="button"], [role="link"], [role="option"], [role^="menuitem"], [role="tab"], [role="row"]';
/** What stands for its content when a key reaches it: it shows the hover of a part of it. A window, a region or a scrolling box that
 *  takes the focus does not: the first part with a hover is nothing one has gone to. A table's row is a plain `tr`, without a role. */
const SPEAKS = `${PRESSES}, tr,[role="switch"], [role="checkbox"], [role="radio"], [role="combobox"], [role="treeitem"], [role="gridcell"]`;
const OPENS = 'a, button, [role="button"], [role="link"]';
let on = false;

/** Where clipTitle writes the text of a cut cell: this layer reads `data-tip`; without the layer the browser needs `title`. */
export const tipAttribute = (): 'data-tip' | 'title' => (on ? 'data-tip' : 'title');

const flat = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase();

/** Does the element, a part of it or the box around it show less than its words? */
export function cutText(el: Element): boolean {
  return [el, ...el.querySelectorAll('*'), ...(el.parentElement ? [el.parentElement] : [])].some((box) => {
    if (box.clientWidth <= 1) return false;
    const look = getComputedStyle(box);
    if (look.overflowX !== 'visible' && box.scrollWidth > box.clientWidth + 1) return true;
    return look.overflowY !== 'visible' && /^\d+$/.test(look.webkitLineClamp) && box.scrollHeight > box.clientHeight + 1;
  });
}

/** What the hover says, or null when it would only repeat what stands there. */
export function tipText(text: string, seen: string, cut: boolean): string | null {
  const says = text.trim();
  return !says || (!cut && flat(seen).includes(flat(says))) ? null : says;
}

/** What an element that is not under the pointer would show, or null. */
const wouldShow = (el: HTMLElement) => tipText(el.getAttribute('title') ?? el.dataset.tip ?? '', el.innerText ?? '', cutText(el));

const under = (el: Element, x: number, y: number) => {
  const box = el.getBoundingClientRect();
  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
};

/** The words of a row that are cut, each once, one under the other. Those of a list inside the row are not the row's. */
const cutWords = (row: Element) => [...new Set([...row.querySelectorAll<HTMLElement>(WITH_TIP)].filter((part) => part.closest('li, tr') === row && cutText(part)).map(wouldShow))].filter(Boolean).join('\n');

/** The text under a finger that ends before its last word, for a text nobody gave a hover. What scrolls is not cut. */
const cutUnder = (target: HTMLElement, x: number, y: number) => {
  // A row's or a card's link may lie over its words: they are looked for by their place.
  const row = target.closest('li, tr, article, [role="row"]') ?? target;
  for (const box of [...row.querySelectorAll<HTMLElement>('*')].reverse().concat(target)) {
    if (!(box instanceof HTMLElement) || !under(box, x, y)) continue;
    const look = getComputedStyle(box);
    const short = (/hidden|clip/.test(look.overflowX) && look.textOverflow === 'ellipsis' && box.scrollWidth > box.clientWidth + 1) || (/^\d+$/.test(look.webkitLineClamp) && box.scrollHeight > box.clientHeight + 1);
    if (short && box.clientWidth > 1) return box.innerText.trim().replace(/\s+/g, ' ');
  }
  return '';
};

export function installTitleTips(doc: Document = document): void {
  if (on) return;
  on = true;
  let at: HTMLElement | null = null;
  let taken: string | null = null;
  let bubble: HTMLElement | null = null;
  let wait = 0;
  let tapped = false;
  let rest = 0;
  let rested = false;
  let from = { x: 0, y: 0 };
  let watch: MutationObserver | null = null;

  const hide = () => {
    window.clearTimeout(wait);
    bubble?.remove();
    bubble = null;
  };
  const leave = () => {
    hide();
    watch?.disconnect();
    watch = null;
    if (at && taken !== null && !at.hasAttribute('title')) at.setAttribute('title', taken);
    at = null;
    taken = null;
  };
  const show = (el: HTMLElement, words?: string) => {
    hide();
    if (!el.isConnected) return;
    const says = words ?? tipText(taken ?? el.getAttribute('title') ?? el.dataset.tip ?? '', el.innerText ?? '', cutText(el));
    if (says === null) return;
    const tip = doc.createElement('div');
    tip.className = btn.tooltip ?? '';
    tip.dataset.titleTip = '';
    tip.dataset.placement = 'top'; // before it is measured: its size comes with it
    // The element itself says it to a screen reader.
    tip.setAttribute('aria-hidden', 'true');
    // React Aria writes 100000 into every menu and popover it opens: with the same number the later one in the page, this, is on top.
    tip.style.cssText = 'position:fixed;inset:0 auto auto 0;z-index:100000;pointer-events:none;white-space:pre-line';
    const text = doc.createElement('bdi');
    text.textContent = says;
    tip.append(text);
    doc.body.append(tip);
    const box = el.getBoundingClientRect();
    const own = tip.getBoundingClientRect();
    const above = box.top - GAP - own.height >= EDGE;
    const hub = hubFrame();
    const x = Math.max(hub.left + EDGE, Math.min(box.left + box.width / 2 - own.width / 2, hub.right - EDGE - own.width));
    // Where its step points (tipStyle.css): the middle of what one sees of the words, as the library writes it for the others.
    tip.dataset.placement = above ? 'top' : 'bottom';
    tip.style.setProperty('--trigger-anchor-point', `${Math.round(Math.max(14, Math.min(box.left + box.width / 2 - x, own.width - 14)))}px ${above ? Math.round(own.height) : 0}px`);
    tip.style.transform =`translate(${Math.round(x)}px, ${Math.round(above ? box.top - GAP - own.height : box.bottom + GAP)}px)`;
    bubble = tip;
  };
  const enter = (el: HTMLElement, soon: boolean) => {
    leave();
    at = el;
    const take = () => {
      const now = el.getAttribute('title');
      if (now === null) return;
      taken = now;
      el.removeAttribute('title');
      if (bubble) show(el);
    };
    take();
    // The page may write a new text while the pointer rests there.
    watch = new MutationObserver(take);
    watch.observe(el, { attributes: true, attributeFilter: ['title'] });
    if (soon) show(el);
    else wait = window.setTimeout(() => show(el), DELAY);
  };
  const owner = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>(WITH_TIP) : null);

  doc.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const el = owner(e.target);
    // The element it is at has lost its title for now, so it is not found by it: inside it only a nearer one counts.
    if (at && e.target instanceof Node && at.contains(e.target)) {
      if (el && el !== at && at.contains(el)) enter(el, false);
      return;
    }
    if (el) {
      enter(el, false);
      return;
    }
    leave();
    // A cut table cell gets its text only once the pointer is in it (clipTitle).
    wait = window.setTimeout(() => {
      const late = owner(e.target);
      if (late) enter(late, true);
    }, DELAY);
  }, true);
  // A row that is one link lies over its own words: what stands under the pointer there is looked for by its place.
  let frame = 0;
  doc.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || frame || !(e.target instanceof Element) || !e.target.matches('a, button, [role="link"], [role="button"]')) return;
    const over = e.target;
    const { clientX: x, clientY: y } = e;
    frame = window.requestAnimationFrame(() => {
      frame = 0;
      if (over.matches(WITH_TIP) || over.closest(WITH_TIP) || (at && at.contains(over))) return;
      const row = over.closest('li, tr, article, [role="row"]') ?? over.parentElement;
      const el = [...(row?.querySelectorAll<HTMLElement>(WITH_TIP) ?? [])].reverse().find((low) => under(low, x, y)) ?? null;
      const still = at && under(at, x, y);
      if (el && el !== at) enter(el, false);
      else if (at && !el && !still) leave();
    });
  }, { capture: true, passive: true });
  // A finger that lifts leaves the page too: what its tap opened stays until the next tap.
  doc.documentElement.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') leave(); });
  doc.addEventListener('pointerdown', (e) => {
    tapped = e.pointerType === 'touch';
    rested = false;
    window.clearTimeout(rest);
    if (e.pointerType !== 'touch') {
      hide();
      return;
    }
    const el = owner(e.target);
    leave();
    if (el && !el.closest(PRESSES)) enter(el, true);
    if (!(e.target instanceof HTMLElement)) return;
    const { target, clientX: x, clientY: y, pointerId } = e;
    const press = target.closest<HTMLElement>(PRESSES);
    if (!press && !bubble) {
      const words = cutUnder(target, x, y);
      if (words) show(target, words);
    }
    // A part that does something of its own under a resting finger (a tile's head is dragged, a chip opens its menu) keeps it.
    if (target.closest('[data-own-hold]')) return;
    from = { x, y };
    rest = window.setTimeout(() => {
      if (!bubble) {
        const row = press?.closest('li, tr');
        const words = (row && row.querySelector(OPENS) === press && cutWords(row)) || cutUnder(target, x, y) || (el && wouldShow(el));
        if (!words) return;
        show(press ?? target, words);
      }
      rested = true;
      // What the finger began is over: React Aria lets go of the press, and the click that may still follow is taken below.
      target.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId, pointerType: 'touch' }));
    }, HOLD);
  }, true);
  const lift = (e: PointerEvent) => {
    if (!e.isTrusted) return;
    window.clearTimeout(rest);
    // A tap on the words of a row that opens another page: they go with it.
    const was = e.target;
    if (tapped && bubble) window.setTimeout(() => { if (was instanceof Node && !was.isConnected) leave(); }, DELAY);
  };
  doc.addEventListener('pointerup', lift, true);
  doc.addEventListener('pointercancel', lift, true);
  doc.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' && Math.hypot(e.clientX - from.x, e.clientY - from.y) > TREMBLE) window.clearTimeout(rest);
  }, { capture: true, passive: true });
  doc.addEventListener('click', (e) => {
    if (!rested) return;
    rested = false;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  // A resting finger also asks for the page's own menu of a row: that menu comes alone.
  doc.addEventListener('contextmenu', (e) => {
    if (tapped) window.setTimeout(() => {
      if (!e.defaultPrevented) return;
      window.clearTimeout(rest);
      hide();
    });
  }, true);
  doc.addEventListener('focusin', (e) => {
    if (tapped) return;
    const target = e.target;
    if (!(target instanceof HTMLElement) || !target.matches(':focus-visible')) return;
    leave(); // a title taken away under the pointer is back
    const el = target.matches(WITH_TIP) ? target : target.matches(SPEAKS) ? target.querySelector<HTMLElement>(WITH_TIP) : null;
    // What opens a row stands for the whole row: with nothing to say of its own, it shows the words that are cut beside it, not those
    // of a list inside the row. A box to tick or to write in before it is not what opens the row.
    const row = !el || wouldShow(el) === null ? target.closest('li, tr') : null;
    const words = row && row !== target && row.querySelector(OPENS) === target ? cutWords(row) : '';
    if (words) show(target, words);
    else if (el) show(el);
  });
  doc.addEventListener('focusout', () => { if (!tapped) leave(); });
  doc.addEventListener('keydown', (e) => {
    tapped = false;
    rested = false;
    if (e.key === 'Escape') hide();
  }, true);
  doc.addEventListener('scroll', hide, true);
}
