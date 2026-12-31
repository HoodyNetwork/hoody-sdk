// What the search window lists, as a test reads it.
import { screen } from '@testing-library/react';

/** A row's name and where it is, without the hint of what Enter does. */
export const said = (row: Element): string => {
  const copy = row.cloneNode(true) as Element;
  copy.querySelectorAll('[aria-hidden="true"]').forEach((x) => x.remove());
  return copy.textContent ?? '';
};

/** What was found: without the last row, which hands the words to the agent. */
export const foundRows = (): string[] => screen.queryAllByRole('menuitem').map(said).filter((x) => !x.startsWith('Ask '));
