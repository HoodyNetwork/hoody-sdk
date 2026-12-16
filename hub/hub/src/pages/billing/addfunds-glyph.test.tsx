// Each Billing header names the payment methods and shows their marks beside Add funds.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

describe('Add funds shows both payment methods', () => {
  it.each(['/billing', '/billing?view=wallet', '/billing?view=servers'])('%s', async (path) => {
    await renderPage(page, { path });
    const button = await screen.findByRole('button', { name: strings['addFunds.name'] }, { timeout: 8000 });
    expect(button).toHaveTextContent(strings.addFunds);
    expect(button.querySelectorAll('[aria-hidden="true"] > svg')).toHaveLength(2);
    expect(button.querySelector('[data-glyph-mark], [data-px="dollar"]')).toBeNull();
    expect(button).not.toHaveTextContent('$');
    cleanup();
  });
});
