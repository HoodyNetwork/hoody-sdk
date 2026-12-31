// For tests: what an approval offers beyond its two answers to this call (Allow for this session, Allow everything, Add a reason) stands behind
// the card's one button "More".
import { fireEvent, screen, within } from '@testing-library/react';
import strings from './slim.strings.en.json';

/** Presses More on every card drawn (or on those inside `at`) that has not been opened. */
export function openMore(at?: HTMLElement): void {
  for (const b of (at ? within(at) : screen).getAllByRole('button', { name: strings['gate.more'] })) fireEvent.click(b);
}
