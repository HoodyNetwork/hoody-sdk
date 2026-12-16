// Compose: Cc and Bcc open on a press and close again while empty; a field with addresses stays.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };

describe('compose: Cc and Bcc fields', () => {
  it('Add Cc opens the field; Remove Cc closes it again while it is empty', async () => {
    await renderPage(page, { path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['compose.title']) }, WAIT);
    await userEvent.click(within(d).getByRole('button', { name: strings['compose.addCc'] }));
    expect(within(d).getByRole('textbox', { name: strings['compose.cc'] })).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: strings['compose.removeCc'] }));
    expect(within(d).queryByRole('textbox', { name: strings['compose.cc'] })).toBeNull();
    expect(within(d).getByRole('button', { name: strings['compose.addCc'] })).toBeInTheDocument();
    cleanup();
  });

  it('a Bcc with an address stays, with no Remove Bcc', async () => {
    await renderPage(page, { path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['compose.title']) }, WAIT);
    await userEvent.click(within(d).getByRole('button', { name: strings['compose.addBcc'] }));
    await userEvent.type(within(d).getByRole('textbox', { name: strings['compose.bcc'] }), 'bob@example.test{Enter}');
    expect(within(d).queryByRole('button', { name: strings['compose.removeBcc'] })).toBeNull();
    cleanup();
  });
});
