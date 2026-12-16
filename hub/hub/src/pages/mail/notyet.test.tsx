// Vitest: an account Email is not offered to yet (not on the activation pilot: GET /mail/platform-domains lists nothing
// and activate answers 403 MAIL_PLATFORM_DOMAIN_NOT_AVAILABLE) gets one calm sentence where the first-use step would be:
// no error band, no endless loading, no Create mailbox that can only be refused. An account that is offered a domain still
// gets the first-use step.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

describe('Email not offered to this account yet', () => {
  it('the inbox shows the calm "not available for your account yet" state, settled, with no error and no Create', async () => {
    await renderPage(page, { state: 'notPilot' });
    expect(await screen.findByText(strings['notYet.title'])).toBeInTheDocument();
    expect(screen.getByText(strings['notYet.body'])).toBeInTheDocument();
    expect(screen.queryByText(strings['empty.mail.title'])).toBeNull();
    expect(screen.queryByRole('button', { name: strings['empty.mail.action'] })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull());
    cleanup();
  });

  it('the Addresses screen says the same, with no Create mailbox', async () => {
    await renderPage(page, { state: 'notPilot', path: '/mail/addresses' });
    expect(await screen.findByText(strings['notYet.title'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['empty.mail.action'] })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    cleanup();
  });

  it('an account that is offered a domain still gets the first-use step', async () => {
    await renderPage(page, { state: 'firstUse' });
    expect(await screen.findByText(strings['empty.mail.title'])).toBeInTheDocument();
    expect(screen.queryByText(strings['notYet.title'] as string)).toBeNull();
    cleanup();
  });
});
