// Vitest: the Product updates switch in the Emails section (fixture transport). It shows what the profile says (on
// unless the account turned it off), sits beside Support replies, and is drawn only where the profile reports it. A
// press saves it and the row says Saved; an unknown outcome locks it with Check again only; a refusal is said on the row
// and the switch keeps the value the profile shows; the API's refusal of a change not made by the account itself
// (INSUFFICIENT_PERMISSIONS) is said in plain words, whole; any other 403 keeps the words for its own code; a change
// refused before it was sent is said as not sent.
import { renderPage, userEvent, waitFor, within } from '@app/testing';
import { bootFixtureCore } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetMailAsks } from './data';
import { locks } from './parts/locks';
import page from './page';
import kitStates from '@kit/states/strings.en.json';
import strings from './strings.en.json';

beforeEach(() => {
  bootFixtureCore();
  locks.clear();
  resetMailAsks();
});

const emails = async (): Promise<HTMLElement> => {
  await waitFor(() => expect(document.querySelector('[data-section="emails"]')).not.toBeNull(), { timeout: 8000 });
  return document.querySelector<HTMLElement>('[data-section="emails"]')!;
};
const updates = async (): Promise<HTMLElement> => within(await emails()).findByRole('switch', { name: strings['mail.updates'] }, { timeout: 8000 });
const support = async (): Promise<HTMLElement> => within(await emails()).findByRole('switch', { name: strings['mail.support'] }, { timeout: 8000 });

describe('the product updates email', () => {
  it('is a switch in the Emails section beside Support replies, on as the profile says, and its help names what it covers', async () => {
    await renderPage(page, { path: '/account?section=emails' });
    const sw = await updates();
    await waitFor(() => expect(sw).toBeEnabled(), { timeout: 8000 });
    expect(sw).toBeChecked();
    expect(sw).toHaveAccessibleDescription(strings['mail.updatesHelp']);
    expect(await support()).toBeChecked();
  });

  it('reads off when the profile says off, and Support replies keeps its own value', async () => {
    await renderPage(page, { path: '/account?section=emails', state: 'updates-mail-off' });
    expect(await updates()).not.toBeChecked();
    expect(await support()).toBeChecked();
  });

  it('a press saves the new value and the row says so', async () => {
    await renderPage(page, { path: '/account?section=emails' });
    const sw = await updates();
    await waitFor(() => expect(sw).toBeEnabled(), { timeout: 8000 });
    await userEvent.click(sw);
    const box = await emails();
    // The row's Saved line comes only from the settled change, after the send (the switch moves as soon as it is pressed).
    await waitFor(() => expect(box.querySelector('[data-outcome="done"]')).not.toBeNull(), { timeout: 8000 });
    await waitFor(() => expect(sw).toBeEnabled(), { timeout: 8000 });
    expect(sw).not.toBeChecked();
    expect(within(box).queryByRole('alert')).toBeNull();
  });

  it('an unknown outcome locks the switch and offers Check again, nothing else; Support replies stays free', async () => {
    await renderPage(page, { path: '/account?section=emails', state: 'updates-mail-pending' });
    const sw = await updates();
    await waitFor(() => expect(sw).toBeEnabled(), { timeout: 8000 });
    await userEvent.click(sw);
    const box = await emails();
    await within(box).findByRole('button', { name: strings['check.again'] }, { timeout: 8000 });
    // The section's one button is Check again: no Stop tracking before a check could not tell, no Try again.
    expect(within(box).getAllByRole('button').map((b) => b.textContent?.trim().toLowerCase())).toEqual([strings['check.again'].toLowerCase()]);
    expect(within(box).queryByRole('button', { name: strings['check.startOver'] })).toBeNull();
    expect(await updates()).toBeDisabled();
    expect(await support()).toBeEnabled();
  });

  it('a refusal is said on the row and the switch keeps the value the profile shows', async () => {
    await renderPage(page, { path: '/account?section=emails', state: 'updates-mail-failed' });
    const sw = await updates();
    await waitFor(() => expect(sw).toBeEnabled(), { timeout: 8000 });
    await userEvent.click(sw);
    const box = await emails();
    await waitFor(() => expect(within(box).getByRole('alert')).toBeInTheDocument(), { timeout: 8000 });
    expect(await updates()).toBeChecked();
    expect(await updates()).toBeEnabled();
  });

  it('a change refused as not the account\'s own says so in plain words; nothing is shown as changed', async () => {
    await renderPage(page, { path: '/account?section=emails', state: 'updates-mail-not-own' });
    const sw = await updates();
    await waitFor(() => expect(sw).toBeEnabled(), { timeout: 8000 });
    await userEvent.click(sw);
    const box = await emails();
    await waitFor(() => expect(box).toHaveTextContent(strings['mail.updatesNotOwn']), { timeout: 8000 });
    // Said whole: the outcome line wraps (a SettingGroup row), it is never cut.
    expect(box.querySelector('[data-outcome="failed"]')?.closest('[data-setting-group]')).not.toBeNull();
    expect(await updates()).toBeChecked();
  });

  it('a 403 with another code (a suspended account) keeps the words for that code, never "not the account itself"', async () => {
    await renderPage(page, { path: '/account?section=emails', state: 'updates-mail-banned' });
    const sw = await updates();
    await waitFor(() => expect(sw).toBeEnabled(), { timeout: 8000 });
    await userEvent.click(sw);
    const box = await emails();
    await waitFor(() => expect(box).toHaveTextContent(kitStates['err.banned']), { timeout: 8000 });
    expect(box).not.toHaveTextContent(strings['mail.updatesNotOwn']);
    expect(await updates()).toBeChecked();
  });

  it('a change refused before it was sent is said as not sent, with the words for its code', async () => {
    await renderPage(page, { path: '/account?section=emails', state: 'updates-mail-not-sent' });
    const sw = await updates();
    await waitFor(() => expect(sw).toBeEnabled(), { timeout: 8000 });
    await userEvent.click(sw);
    const box = await emails();
    await waitFor(() => expect(box.querySelector('[data-outcome="not_sent"]')).not.toBeNull(), { timeout: 8000 });
    expect(box).toHaveTextContent(kitStates['err.demoReadOnly']);
    expect(await updates()).toBeChecked();
  });

  it('while the profile loads both switches are drawn and neither can be pressed', async () => {
    await renderPage(page, { path: '/account?section=emails', state: 'emails-loading' });
    expect(await updates()).toBeDisabled();
    expect(await support()).toBeDisabled();
  });

  it('a profile that does not report it draws no Product updates row; Support replies stays', async () => {
    await renderPage(page, { path: '/account?section=emails', state: 'updates-mail-absent' });
    await support();
    await waitFor(() => expect(within(document.querySelector<HTMLElement>('[data-section="emails"]')!).queryByRole('switch', { name: strings['mail.updates'] })).toBeNull(), { timeout: 8000 });
  });
});
