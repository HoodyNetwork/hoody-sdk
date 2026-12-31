// A press somewhere else brought something onto the Board (Open on the Apps page, New terminal, Add to Board). Whoever pressed twice,
// or a few times, pressed that button: the presses that follow at once must not reach what is drawn under the pointer next.
//   - From the press or the arrival on, presses on that spot are held back until none came for GAP_MS, and never for longer than MAX_MS.
//   - A press somewhere else is meant for what stands there: it goes through, and ends the hold.
//   - Without a press just before (an address, Back, the keyboard) nothing is held back.
//   - A frame takes its own presses where the page can't see them, so frames take none meanwhile (board.module.css).
//   - Keys are left alone: typing goes where it went.
const GAP_MS = 400;
const MAX_MS = 2_500;
/** A press this long ago can still be the one that brought the person here. */
const RECENT_MS = 1_500;
/** As far as a hand moves between two clicks. */
const NEAR_PX = 24;
const PRESSES = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick'] as const;

let end: (() => void) | null = null;
let last = { at: -Infinity, x: 0, y: 0 };
// This module is loaded with the links, so it has seen the press that uses one. The terminal Hub never loads it (pressHold.term.ts):
// there even asking for the document fails. A test without a page has none.
const doc = typeof document === 'undefined' ? undefined : document;
doc?.addEventListener?.('pointerdown', (ev) => { last = { at: performance.now(), x: ev.clientX, y: ev.clientY }; }, true);

/** `byHand`: whether a person made the event. Only those are held; one a script sends is meant as it is. */
export function holdPresses(byHand: (ev: Event) => boolean = (ev) => ev.isTrusted): void {
  const root = doc?.documentElement;
  if (!doc || !root || performance.now() - last.at > RECENT_MS) return;
  end?.();
  const { x, y } = last, until = performance.now() + MAX_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(timer);
    for (const type of PRESSES) doc.removeEventListener(type, held, true);
    root.removeAttribute('data-presses-held');
    if (end === stop) end = null;
  };
  const wait = () => {
    clearTimeout(timer);
    timer = setTimeout(stop, Math.max(0, Math.min(GAP_MS, until - performance.now())));
  };
  // Only a press held from its start on: one that was down before belongs to what it was pressed on, its end too.
  let begun = false;
  const held = (e: Event) => {
    const ev = e as MouseEvent;
    // A click made by a key has no pointer behind it.
    if (!byHand(ev) || (ev.type === 'click' && ev.detail === 0)) return;
    if (ev.type === 'pointerdown') {
      if (Math.hypot(ev.clientX - x, ev.clientY - y) > NEAR_PX) return stop();
      begun = true;
      wait();
    }
    if (!begun) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
  };
  for (const type of PRESSES) doc.addEventListener(type, held, true);
  root.setAttribute('data-presses-held', '');
  end = stop;
  wait();
}
