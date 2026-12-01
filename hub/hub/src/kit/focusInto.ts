// Giving the focus to the first control inside a box (a chooser that just opened under its Change button, or the way
// out a refusal points to). On the web that is the first input, button or tab stop found in the box's elements; the
// terminal sibling (focusInto.term.ts) asks its focus scope, since kit controls there are not elements.
const FOCUSABLE = 'input:not([disabled]), button:not([disabled]), [tabindex="0"]';

const into = (box: HTMLElement | null): void => { box?.querySelector<HTMLElement>(FOCUSABLE)?.focus(); };

/** A function that moves the focus to the first control inside the box it is given (nothing when it has none). Call
 *  the hook inside the layer that holds the box: a drawer or a dialog keeps its own focus. */
export function useFocusInto(): (box: HTMLElement | null) => void {
  return into;
}
