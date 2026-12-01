// Keeps a focused control of a drawer's form clear of its docked summary: placed inside the summary (KeySummary). The
// terminal Hub has no page to scroll (PlateRoom.term.tsx draws nothing).
import { useLayoutEffect, useRef, type ReactElement, type RefObject } from "react";

/**
 * While the summary is pinned on the footer, the drawer body keeps that much room at its end for scrolling a field
 * into view (scroll-padding), so a focused control is never left under the plate. A plate that scrolls with the form
 * (a phone) keeps none. A box or a choice card is focused on its hidden input, which the browser does not scroll to:
 * its card is brought into view instead (with the same room kept), only when the keyboard moved the focus (Tab, an
 * arrow): a pointer press is never scrolled under the pointer, and a window coming back keeps its place. When the plate
 * appears or grows over the focused control, that control is brought clear of it.
 */
function useClearOfPlate(ref: RefObject<HTMLSpanElement | null>) {
  useLayoutEffect(() => {
    const at = ref.current;
    if (!at || typeof ResizeObserver === "undefined") return;
    const plate = at.closest<HTMLElement>("[data-form-section=summary]");
    const body = at.closest<HTMLElement>("[data-drawer-body]");
    if (!plate || !body) return;
    const doc = body.ownerDocument;
    // The plate and its fade: the room kept at the body's end (fit, below).
    const end = () => body.getBoundingClientRect().bottom - (parseFloat(body.style.scrollPaddingBlockEnd) || 0);
    const field = (el: Element | null): el is HTMLElement =>
      el instanceof HTMLElement && el !== body && body.contains(el) && !plate.contains(el);
    let grown = 0;
    let tall = 0;
    // The focused control when the plate appears or grows (a first change from a box: the plate lands on it).
    const clear = () => {
      cancelAnimationFrame(grown);
      grown = requestAnimationFrame(() => {
        const el = doc.activeElement;
        if (!field(el)) return;
        const card = el.closest("label") ?? el;
        if (card.getBoundingClientRect().bottom > end()) card.scrollIntoView({ block: "nearest" });
      });
    };
    const fit = () => {
      const pinned = getComputedStyle(plate).position === "sticky";
      // The plate and the fade drawn above its rule (FormSection.module.css ::before): fields fade out under both.
      const fade = parseFloat(getComputedStyle(plate, "::before").blockSize) || 0;
      const h = plate.getBoundingClientRect().height;
      body.style.scrollPaddingBlockEnd = pinned ? `${Math.ceil(h + fade)}px` : "";
      if (pinned && h > tall) clear();
      tall = h;
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(plate);
    watch.observe(body);
    // When the keyboard last moved the focus: a focus with no key just before it (a press, a window back) is left be.
    let keyAt = -Infinity;
    const MOVES = new Set(["Tab", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End", "PageDown", "PageUp"]);
    const key = (e: KeyboardEvent) => {
      if (MOVES.has(e.key)) keyAt = performance.now();
    };
    const press = () => {
      keyAt = -Infinity;
    };
    let frame = 0;
    // After the browser's own focus scroll (a frame later), so that scroll cannot undo this one.
    const shown = (e: FocusEvent) => {
      const el = e.target;
      if (!field(el instanceof Element ? el : null) || performance.now() - keyAt > 300) return;
      const target = el as HTMLElement;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // Still the focused control: a focus that moved on meanwhile is not scrolled to.
        if (!target.isConnected || doc.activeElement !== target) return;
        const card = target.closest("label") ?? target;
        const r = card.getBoundingClientRect();
        if (r.bottom > end() || r.top < body.getBoundingClientRect().top) card.scrollIntoView({ block: "nearest" });
      });
    };
    doc.addEventListener("keydown", key, true);
    doc.addEventListener("pointerdown", press, true);
    body.addEventListener("focusin", shown);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(grown);
      watch.disconnect();
      doc.removeEventListener("keydown", key, true);
      doc.removeEventListener("pointerdown", press, true);
      body.removeEventListener("focusin", shown);
      body.style.scrollPaddingBlockEnd = "";
    };
  }, [ref]);
}

/** Marks the summary it sits in; draws nothing. */
export function PlateRoom(): ReactElement | null {
  const at = useRef<HTMLSpanElement>(null);
  useClearOfPlate(at);
  return <span ref={at} hidden />;
}
