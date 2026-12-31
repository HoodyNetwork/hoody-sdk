// Every row that runs over sideways (tabs, chips, filters) is pushed with the mouse as it is with a finger: pulled, or by the wheel over
// it. Heard once for the whole Hub (app/main.tsx), so a new row has it by itself. A finger needs nothing from here: the browser scrolls.
//   - A pull begins after PULL px. Until then the press is held back, for a tab of React Aria is chosen as soon as it is pressed; a
//     press that stays short is handed on when it ends, a pull presses nothing.
//   - What is pulled for another reason keeps its own: a tab that can be moved (draggable), a field, text one may mark.
//   - The wheel moves the row only when it began to turn there: a page that scrolls by under the pointer is never caught. At the row's
//     end it is the page's again.

/** So far the mouse goes before a press is a pull. */
const PULL = 6;
/** A row is low; a box higher than this is something else (a table, a page). */
const ROW_MAX = 160;
/** Turns of the wheel closer together than this are one. */
const TURN_MS = 250;
/** Told to the row's own keeper (Tabs.tsx): the person moved it, so the open tab is not brought back into view. */
export const HAND_SCROLL = 'strip-hand-scroll';

const OWN_PULL = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [draggable="true"], pre, code, table, [role="grid"], [role="slider"], [role="separator"]';

/** The row that runs over sideways around `at`, if there is one. */
export function rowAround(at: EventTarget | null): HTMLElement | null {
  for (let el = at instanceof Element ? at : null; el && el !== document.body; el = el.parentElement) {
    if (!(el instanceof HTMLElement) || el.scrollWidth <= el.clientWidth + 1 || !el.clientWidth) continue;
    const { overflowX, overflowY } = getComputedStyle(el);
    if (overflowX !== 'auto' && overflowX !== 'scroll') continue;
    const down = (overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 1;
    return down || el.offsetHeight > ROW_MAX || !el.querySelector('a, button, [role="tab"]') || el.querySelector('table, pre') ? null : el;
  }
  return null;
}

/** Whether the press at `at` has a pull of its own: the tab around a handle to move it counts whole. */
const hasOwnPull = (at: Element): boolean => at.closest(OWN_PULL) !== null || at.closest('[role="tab"]')?.querySelector('[draggable="true"]') != null;

const moved = (row: HTMLElement) => row.dispatchEvent(new Event(HAND_SCROLL));

/** A row that snaps to its items (a phone's Board) would take every small step back: while it is moved from here it does not snap. */
const snap = (row: HTMLElement, on: boolean) => { if (on) row.style.removeProperty('scroll-snap-type'); else row.style.setProperty('scroll-snap-type', 'none'); };

export function installRowPull(): () => void {
  let held: { row: HTMLElement; at: Element; down: PointerEvent; x: number; pulls: boolean; own: boolean } | null = null;
  let handingOn = false;
  /** Sends the pressed one an event of ours, which is not heard here. */
  const tell = (at: Element, event: PointerEvent) => {
    handingOn = true;
    try { at.dispatchEvent(event); } finally { handingOn = false; }
  };

  const end = () => {
    if (handingOn) return;
    if (held?.pulls) {
      held.row.style.removeProperty('cursor');
      snap(held.row, true);
    }
    held = null;
  };

  const onDown = (e: PointerEvent) => {
    if (handingOn) return;
    end();
    if (e.pointerType !== 'mouse' || e.button !== 0 || !(e.target instanceof Element) || hasOwnPull(e.target)) return;
    const row = rowAround(e.target);
    // Below the row's own box stands its scrollbar.
    if (!row || (e.target === row && e.offsetY >= row.clientHeight)) return;
    // One that opens something by a long hold needs the press at once; it is taken back when a pull begins.
    const own = e.target.closest('[data-own-hold]') !== null;
    held = { row, at: e.target, down: e, x: e.clientX, pulls: false, own };
    if (!own) e.stopPropagation();
  };

  // Neither text is marked nor a link's ghost pulled along; what the press would have focused is focused when it is handed on. One
  // with a long hold has its press already, and is focused before what it opens takes the focus.
  const onMouseDown = (e: MouseEvent) => {
    if (!held || e.button !== 0) return;
    e.preventDefault();
    if (held.own) focus(held.at);
  };

  const onMove = (e: PointerEvent) => {
    if (!held || e.pointerId !== held.down.pointerId) return;
    if (!(e.buttons & 1)) return end(); // let go where the page could not hear it
    if (!held.pulls) {
      const [dx, dy] = [e.clientX - held.down.clientX, e.clientY - held.down.clientY];
      if (Math.abs(dx) <= PULL || Math.abs(dx) < Math.abs(dy)) return;
      held.pulls = true;
      moved(held.row);
      if (held.own) tell(held.at, new PointerEvent('pointercancel', { bubbles: true, pointerId: e.pointerId, pointerType: 'mouse' }));
      held.row.setPointerCapture(e.pointerId);
      held.row.style.cursor = 'grabbing';
      snap(held.row, false);
    }
    held.row.scrollLeft -= e.clientX - held.x;
    held.x = e.clientX;
  };

  const onUp = (e: PointerEvent) => {
    if (!held || e.pointerId !== held.down.pointerId || e.button !== 0) return;
    const { at, down, pulls, own } = held;
    end();
    if (pulls) {
      const stop = (click: MouseEvent) => { click.preventDefault(); click.stopPropagation(); };
      window.addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', stop, true), 0);
      return;
    }
    if (own) return;
    // The same press, now that it is one. Its release is the one that is on its way.
    tell(at, new PointerEvent('pointerdown', {
      bubbles: true, cancelable: true, composed: true, view: window, pointerId: down.pointerId, pointerType: 'mouse', isPrimary: true, width: down.width, height: down.height, pressure: 0.5,
      button: 0, buttons: 1, clientX: down.clientX, clientY: down.clientY, screenX: down.screenX, screenY: down.screenY,
      ctrlKey: down.ctrlKey, metaKey: down.metaKey, shiftKey: down.shiftKey, altKey: down.altKey,
    }));
    focus(at);
  };

  let turn = { at: 0, row: null as HTMLElement | null };
  let over: HTMLElement | null = null;
  const onWheel = (e: WheelEvent) => {
    const row = over;
    const now = e.timeStamp;
    if (now - turn.at > TURN_MS) turn = { at: now, row };
    turn.at = now;
    if (!row || turn.row !== row || e.deltaX !== 0 || e.deltaY === 0 || e.shiftKey || e.ctrlKey || e.metaKey) return;
    const step = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * row.clientWidth : e.deltaY;
    const was = row.scrollLeft;
    moved(row);
    snap(row, false); // until the pointer leaves the row: one turn may be less than half an item
    row.scrollLeft += getComputedStyle(row).direction === 'rtl' ? -step : step;
    if (row.scrollLeft !== was) e.preventDefault();
  };
  const leave = () => {
    if (!over) return;
    over.removeEventListener('wheel', onWheel);
    if (!(held?.pulls && held.row === over)) snap(over, true);
    over = null;
  };
  // A wheel that may stop the page's own scroll is heard on the row alone, and only while the pointer is on it: heard on the whole page
  // it would hold back every scroll.
  const onOver = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || (over && e.target instanceof Node && over.contains(e.target))) return;
    leave();
    over = rowAround(e.target);
    over?.addEventListener('wheel', onWheel, { passive: false });
  };
  // Elsewhere it is only noted that the wheel turns.
  const onAnyWheel = (e: WheelEvent) => {
    if (!over || !(e.target instanceof Node && over.contains(e.target))) turn = { at: e.timeStamp, row: null };
  };

  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('mousedown', onMouseDown, true);
  document.addEventListener('pointermove', onMove, true);
  document.addEventListener('pointerup', onUp, true);
  document.addEventListener('pointercancel', end, true);
  document.addEventListener('pointerover', onOver, { capture: true, passive: true });
  document.addEventListener('wheel', onAnyWheel, { capture: true, passive: true });
  return () => {
    end();
    leave();
    document.removeEventListener('pointerdown', onDown, true);
    document.removeEventListener('mousedown', onMouseDown, true);
    document.removeEventListener('pointermove', onMove, true);
    document.removeEventListener('pointerup', onUp, true);
    document.removeEventListener('pointercancel', end, true);
    document.removeEventListener('pointerover', onOver, true);
    document.removeEventListener('wheel', onAnyWheel, true);
  };
}

/** As a press by mouse focuses: without the keyboard's ring. */
function focus(at: Element): void {
  const how: FocusOptions & { focusVisible?: boolean } = { preventScroll: true, focusVisible: false };
  at.closest<HTMLElement>('a[href], button:not(:disabled), [tabindex]')?.focus(how);
}
