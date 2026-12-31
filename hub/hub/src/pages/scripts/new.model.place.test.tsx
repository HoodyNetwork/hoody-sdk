// New script, first step: the model that builds the script has its name above it and stands right under the words, before the
// other ways and the examples.
import { expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

it('the model is named, right under the description', async () => {
  await renderPage(page, { path: '/scripts/new' });
  const words = await screen.findByRole('textbox', { name: strings['flow.what.describe'] }, { timeout: 8000 });
  // The label; the field says the word once more for a screen reader.
  const name = (await screen.findAllByText('Model', undefined, { timeout: 8000 }))[0]!;
  const after = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  expect(after(words, name)).toBe(true);
  expect(after(name, screen.getByText(strings['new.examples']))).toBe(true);
  expect(after(name, screen.getByRole('button', { name: strings['flow.what.ideaCard'] }))).toBe(true);
});
