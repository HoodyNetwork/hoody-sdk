// While sending is off, the subject and the message stay selectable and copyable: read-only, not disabled.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };

describe('compose while sending is paused', () => {
  it('Subject and Message are read-only, not disabled', async () => {
    await renderPage(page, { state: 'suspended', path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    for (const name of [strings['compose.subject'], strings['compose.body']]) {
      const box = await within(d).findByRole('textbox', { name }, WAIT);
      await waitFor(() => expect(box).toHaveAttribute('readonly'), WAIT);
      expect(box).not.toBeDisabled();
    }
    cleanup();
  });
});
