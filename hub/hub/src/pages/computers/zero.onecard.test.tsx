// Vitest: with no server yet, the invite zero state is one card: its title, the two paid offers, then "or" and the invite
// code's field with its button. Never a second card stacked over or under it, and the field is named once.
import { describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import { onboardingStrings as offer } from '../onboarding/fixtures.links';
import page from './page';
import strings from './strings.en.json';

describe('the Computers invite zero state', () => {
  it('is one card: the title, the offers, "or", the code\'s title, its field and button, in that order', async () => {
    await renderPage(page, { state: 'empty', path: '/computers' });
    const field = await screen.findByLabelText(strings['zero.invite.label'], {}, { timeout: 8000 });
    expect(document.querySelectorAll('[data-empty-place]')).toHaveLength(0);
    expect(document.querySelectorAll('[data-arrival]')).toHaveLength(1);
    const order = [
      screen.getByText(strings['zero.buy.title']),
      document.querySelector('[data-offers]')!,
      screen.getByText(offer['offer.or'], { exact: true }),
      screen.getByRole('heading', { name: offer['offer.codeTitle'] }),
      screen.getByText(offer['offer.code']),
      field,
      screen.getByRole('button', { name: strings['zero.invite.go'] }),
    ];
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The code's title stands for the field's drawn label; the name is still the field's own.
    expect(screen.queryByText(strings['zero.invite.label'], { exact: true })).toBeNull();
  });
});
