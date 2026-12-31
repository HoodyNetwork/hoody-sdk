// pickerFocus.web.ts: the browser part of the model pickers' focus moves (ModelChooser,
// ProviderDirectory). They give the focus to a control by its id, to the first button inside a box, and ask whether
// the focus fell to the page body. On the web that is the document; the terminal's sibling
// (pickerFocus.web.term.ts) answers the same questions from its focus scope, so the pickers themselves are shared.
import { type RefObject } from 'react';

export interface PickerFocus {
  /** The control that has the focus now is the one the picker knows as `id` (an opener it will come back to). The
   *  web finds controls by id in the document and keeps nothing; the terminal remembers the focused control. */
  mark(id: string | null | undefined): void;
  /** Focuses an element the picker holds a ref to (a view's heading, the row that follows one that left). */
  toEl(el: HTMLElement | null | undefined): void;
  /** Focuses the control with this id. False when there is none (the caller falls back, usually to its heading). */
  toId(id: string | null | undefined): boolean;
  /** Focuses the first control matching `selector` inside a box, given as the box or as its id. False when there is none. */
  toFirst(box: string | Element | null | undefined, selector: 'button' | 'button:not([disabled])' | 'input' | 'input:not([disabled])'): boolean;
  /** The focus fell to nothing (the page body): the focused control left. */
  fell(): boolean;
  /** `target` (an event's relatedTarget) is a node inside `root`. */
  holds(root: Element | null | undefined, target: unknown): boolean;
  /** Runs `fn` once the next frame is drawn (a control that is only there after the paint). */
  later(fn: () => void): void;
}

const WEB: PickerFocus = {
  mark: () => undefined,
  toEl: (el) => {
    el?.focus();
  },
  toId: (id) => {
    const el = id ? document.getElementById(id) : null;
    if (!el) return false;
    el.focus();
    return true;
  },
  toFirst: (box, selector) => {
    const el = (typeof box === 'string' ? document.getElementById(box) : box)?.querySelector<HTMLElement>(selector);
    if (!el) return false;
    el.focus();
    return true;
  },
  fell: () => !document.activeElement || document.activeElement === document.body,
  holds: (root, target) => target instanceof Node && !!root?.contains(target),
  later: (fn) => {
    requestAnimationFrame(() => fn());
  },
};

/** The picker's focus moves. `root` is the picker's own root element: the terminal looks ids up inside it (it has no
 *  document); the web does not need it. */
export function usePickerFocus(_root?: RefObject<Element | null>): PickerFocus {
  return WEB;
}

/** Escape on a control of the picker that does not take it itself, for a caller whose picker is a step with a way back. On the
 *  web the key bubbles to the caller's own box, which has the handler, so there is nothing to do here. */
export function useBackKey(_back: (() => void) | undefined): void {}
