// A row draws its field's name apart from the field, which says the same name itself (aria-label). A native label also puts
// the cursor into its field on a click; this does the same for a name that is no label element.
import type { MouseEvent } from 'react';

const NO_TEXT = ['hidden', 'checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'image'];

/** The fields a person types into, without the hidden inputs a part keeps for forms and autofill. */
const typed = (cell: Element): HTMLElement[] =>
  [...cell.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')]
    .filter((el) => !(el instanceof HTMLInputElement && NO_TEXT.includes(el.type)) && !el.hidden && !el.closest('[aria-hidden="true"], [hidden]'));

/** For the onClick of a row's drawn name: `cell` holds the row's value. Only a row with exactly one typed field has a
 *  field its name can mean, and never one with a label of its own (an amount under the row's choice); a link or a button
 *  inside the name keeps its click. */
export function focusNamed(e: MouseEvent, cell: Element | null): void {
  if (!cell || (e.target instanceof Element && e.target.closest('a, button'))) return;
  const [field, second] = typed(cell);
  if (field && !second && !(field as HTMLInputElement).labels?.length) field.focus();
}
