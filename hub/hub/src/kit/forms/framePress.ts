// The whole box is the field. A box drawn around a text field with controls inside it (the message box, a field with a prefix or a
// suffix) takes a press anywhere that is not one of those controls: the text gets the focus, with the caret at its end when the press
// was below or after it. A press on the text itself stays the browser's own (caret where pressed, a drag selects). Works for touch too:
// a tap comes as a mouse press after it, a scroll does not. Give the box `cursor: text` where the field is not off.
// Words of their own in the box (a note, a file's name) are not the field: marked with OWN_WORDS they can be selected and read.
import type { MouseEvent as ReactMouseEvent, RefObject } from 'react';

type Field = HTMLInputElement | HTMLTextAreaElement;

/** Marks words in the box that a person may want to select. Give them `cursor: auto`. */
export const OWN_WORDS = { 'data-own-words': '' } as const;

/** What answers a press by itself. */
const CONTROL = 'a, button, input, textarea, select, label, summary, audio, video, [contenteditable], [tabindex], [role="listbox"], [role="menu"], [data-own-words]';

/** Is this press on the box itself: the first button, inside the box (a menu or dialog opened from it is drawn elsewhere, its presses
 *  come here through React alone), and not on a control in it. */
function onFrame(e: ReactMouseEvent<HTMLElement>): boolean {
  const at = e.target;
  if (e.defaultPrevented || e.button !== 0 || !(at instanceof Element) || !e.currentTarget.contains(at)) return false;
  const control = at.closest(CONTROL);
  return control === null || control === e.currentTarget || !e.currentTarget.contains(control);
}

function focusText(e: ReactMouseEvent<HTMLElement>, field: Field): void {
  const box = field.getBoundingClientRect();
  const after = e.clientY > box.bottom - 1 || (e.clientY >= box.top && (getComputedStyle(field).direction === 'rtl' ? e.clientX < box.left + 1 : e.clientX > box.right - 1));
  field.focus({ preventScroll: true });
  // A field without a caret of its own to set (type="email") says null.
  if (!after || field.selectionStart === null) return;
  field.setSelectionRange(field.value.length, field.value.length);
  field.scrollTop = field.scrollHeight;
}

/** The two handlers of the box around `ref`'s field. */
export function framePress(ref: RefObject<Field | null>): { onMouseDown: (e: ReactMouseEvent<HTMLElement>) => void; onClick: (e: ReactMouseEvent<HTMLElement>) => void } {
  const press = (e: ReactMouseEvent<HTMLElement>) => {
    const field = ref.current;
    if (!field || field.disabled || !onFrame(e)) return;
    // Else the press would take the focus away again, and a field being typed in would lose it for a moment.
    e.preventDefault();
    focusText(e, field);
  };
  return {
    onMouseDown: press,
    // A tap in a browser that sends no mouse press to a plain box (Safari on a phone) still sends its click. After a press that worked,
    // or a selection dragged out of the text, the field has the focus and this does nothing.
    // Nor does it after a selection dragged out of a note.
    onClick: (e) => {
      const doc = e.currentTarget.ownerDocument;
      const words = doc.getSelection();
      if (doc.activeElement === ref.current || (words && !words.isCollapsed && e.currentTarget.contains(words.anchorNode))) return;
      press(e);
    },
  };
}
