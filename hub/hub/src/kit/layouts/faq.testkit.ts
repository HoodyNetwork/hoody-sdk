// For tests: a page starts with its questions closed (one row, "Questions" and their number). Open them as a person does,
// by pressing that row, before looking for a question.
import { fireEvent } from '@testing-library/react';

/** Opens the closed "Questions" row in `root` (the page by default) and returns the section. Open already: nothing is
 *  pressed. Throws when there is none. */
export function openQuestions(root: ParentNode = document): HTMLElement {
  const row = root.querySelector<HTMLElement>('[data-faq-title]');
  if (!row) throw new Error('openQuestions: the page shows no questions');
  if (row.getAttribute('aria-expanded') !== 'true') fireEvent.click(row);
  return row.closest<HTMLElement>('#faq')!;
}
