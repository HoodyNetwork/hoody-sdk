// While sending is off, an email that nothing is written in yet has every field off in one look: From, To, Subject and Message
// alike, without a hint to write. (A draft with words in it is read-only instead, so they can be copied: compose.sendsafety.)
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };

describe('compose while sending is paused', () => {
  it('From, To, Subject and Message are off alike', async () => {
    await renderPage(page, { state: 'suspended', path: '/mail?new=1' });
    const d = await screen.findByRole('region', { name: strings['compose.title'] }, WAIT);
    for (const name of [strings['compose.from'], strings['compose.to'], strings['compose.subject'], strings['compose.body']]) {
      await waitFor(() => expect(within(d).getByRole('textbox', { name })).toBeDisabled(), WAIT);
      expect(within(d).getByRole('textbox', { name }).getAttribute('placeholder') ?? '').toBe('');
    }
    cleanup();
  });
});
