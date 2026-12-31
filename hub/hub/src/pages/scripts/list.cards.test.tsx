// Vitest: the scripts as cards. A card's first line holds the name and the description alone; the state and the row's buttons stand below
// it. Beside the name they had left it a few letters of width.
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

it('Cards: the state and the buttons are not in the line of the name', async () => {
  await renderPage(page);
  await screen.findByRole('table', { name: strings.title }, { timeout: 8000 });
  await screen.findAllByText(strings['status.failing'], undefined, { timeout: 8000 });
  await userEvent.click(screen.getByRole('radio', { name: 'Cards' }));
  await waitFor(() => expect(document.querySelector('[class*="cardTitle"]')).not.toBeNull());
  const tops = [...document.querySelectorAll('[class*="cardTop"]')];
  expect(tops.length).toBeGreaterThan(3);
  for (const top of tops) {
    expect(top.querySelector('strong')).not.toBeNull();
    expect(top.querySelector('button')).toBeNull();
    expect(top).not.toHaveTextContent(strings['status.working']);
    expect(top).not.toHaveTextContent(strings['status.failing']);
  }
  // Both are on the card, below.
  const failing = screen.getAllByText(strings['status.failing']).find((e) => e.closest('[class*="cardBody"]'));
  expect(failing).toBeDefined();
  expect(document.querySelectorAll('[class*="cardBottom"] button').length).toBeGreaterThanOrEqual(tops.length);
});
