// Each Billing head has one Add funds with one sign and no dollar. The two ways to pay are named and drawn where one
// chooses between them, in the window it opens: a bank card and a coin.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, within } from '@app/testing';
import page from './page';
import fundsStrings from './parts/Funds.strings.en.json';
import strings from './strings.en.json';

describe('Add funds', () => {
  it.each(['/billing?view=plans', '/billing?view=wallet', '/billing?view=servers'])('one button with one sign on %s', async (path) => {
    await renderPage(page, { path });
    const button = await screen.findByRole('button', { name: strings['addFunds.name'] }, { timeout: 8000 });
    expect(button).toHaveTextContent(strings.addFunds);
    expect(button.querySelectorAll('svg')).toHaveLength(1);
    expect(button.querySelector('[data-px="dollar"]')).toBeNull();
    expect(button).not.toHaveTextContent('$');
    cleanup();
  });

  it('its window names both payment methods, each with its own drawing', async () => {
    await renderPage(page, { path: '/billing?view=wallet&sheet=funds' });
    const dialog = await screen.findByRole('dialog');
    const group = await within(dialog).findByRole('radiogroup', { name: strings['top.method'] }, { timeout: 8000 });
    const drawn = [fundsStrings.cards, strings['top.crypto']].map((name) => {
      const way = within(group).getByRole('radio', { name: new RegExp('^' + name) });
      return (way.closest('label') ?? way).querySelector('svg[data-sign]')?.getAttribute('data-sign');
    });
    expect(drawn).toEqual(['paycard', 'coin']);
  });
});
