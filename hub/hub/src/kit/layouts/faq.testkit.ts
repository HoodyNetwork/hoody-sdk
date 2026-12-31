// For tests: a page's questions stand behind the "?" of its head, in a panel at the page's edge. Open them as a person does,
// before looking for a question.
import { fireEvent } from '@testing-library/react';

const PANEL = '[data-hub-overlay="questions"]';

/** The question whose answer stands open in the panel (the first, where several are); null while every one is closed. */
export const openAnswer = (): string | null => document.querySelector(`${PANEL} li button[aria-expanded="true"]`)?.textContent ?? null;

/** Presses the "?" in `root` (the page by default) and returns the panel with every question. Open already: the "?" is not
 *  pressed. Throws when the page shows no questions. */
export function openQuestions(root: ParentNode = document): HTMLElement {
  const sign = root.querySelector<HTMLElement>('[data-faq-folded]');
  if (!sign) throw new Error('openQuestions: the page shows no questions');
  const panel = () => document.querySelector<HTMLElement>(PANEL);
  if (!panel()) fireEvent.click(sign);
  const open = panel();
  if (!open) throw new Error('openQuestions: the "?" opened no panel');
  return open;
}
