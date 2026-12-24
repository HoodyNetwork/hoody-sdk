// Vitest: what the page says about two-step sign-in when it cannot tell, and when the account has no password.
// A status that could not be read is unknown: its help never says on or off. An account with no password is never
// told that a password alone signs in.
import { bootFixtureCore } from '@core';
import { renderPage, screen } from '@app/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

beforeEach(() => {
  bootFixtureCore();
});

describe('two-step sign-in words', () => {
  it('an unreadable status claims neither on nor off', async () => {
    await renderPage(page, { state: 'twofa-unreadable' });
    const help = await screen.findByText(strings['2fa.unreadHelp'], {}, { timeout: 8000 });
    expect(help.textContent).not.toMatch(/\b(is|are) (not )?(on|off)\b(?! or )/i);
    expect(help.textContent).toMatch(/could not tell/i);
  });

  it('an account with no password is not told that a password alone signs in', async () => {
    await renderPage(page, { state: 'no-password' });
    const help = await screen.findByText(strings['2fa.leadOffNoPassword'], {}, { timeout: 8000 });
    expect(help.closest('[data-section="security"]')).not.toHaveTextContent(/password alone/i);
  });

  it('an account with a password and two-step sign-in off is told that a password alone is not enough', async () => {
    await renderPage(page, { state: 'twofa-off' });
    expect(await screen.findByText(strings['2fa.leadOff'], {}, { timeout: 8000 })).toHaveTextContent(/password alone/i);
  });
});
