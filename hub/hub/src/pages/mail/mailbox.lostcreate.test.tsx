// First mailbox, New mailbox's domains, the Home widget, Email not offered yet, and a verified domain:
//   - a first mailbox whose answer was lost, proved made by Check again, shows the address as it was
//     pressed (never the fields as they are later), and the fields are read-only while the create is held;
//   - the offered domains' Try again inside New mailbox reads only the domains again: the drawer
//     stays open with the typed name (the page's loading never replaces the screen);
//   - the Home widget's compact Create mailbox is a text button that opens New mailbox;
//   - Email not offered yet, or no mailbox yet: the page has no Compose that could only be off;
//   - a verified domain with every record found says Check now finishes setup.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { PD_MAIN, world } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
afterEach(() => cleanup());

describe('a lost first-mailbox create proved by Check again', () => {
  it('the fields are read-only while held, and the address shown is the one pressed', async () => {
    // From the press on, the mailboxes' reads again answer late: the receipt's id is not in the list yet.
    let late = false;
    const slowList = reply(routes.mailboxes, () => answers.slow({ items: [], next_cursor: null }, 60_000), { when: () => late });
    await renderPage(page, { path: '/mail/addresses?new=mailbox', rules: [slowList, ...world({ empty: true, create: 'lostApplied' as never })] });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newMailbox']) }, WAIT);
    const box = within(d).getByRole('textbox', { name: strings['addr.local'] });
    await userEvent.type(box, 'hello');
    const create = within(d).getByRole('button', { name: strings['addr.create'] });
    await waitFor(() => expect(create.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    late = true;
    await userEvent.click(create);
    const check = await within(d).findByRole('button', { name: strings['held.check'] }, WAIT);
    // Held: what the create asked for can't be changed meanwhile.
    await userEvent.type(box, 'x');
    expect(box).toHaveAttribute('readonly');
    expect((box as HTMLInputElement).value).toBe('hello');
    await userEvent.click(check);
    const open = await screen.findByRole('button', { name: strings['addr.openInbox'] }, WAIT);
    const made = open.closest('[role="dialog"]') as HTMLElement;
    expect(within(made).getByText(`hello@${PD_MAIN.name}`)).toBeInTheDocument();
    expect(within(made).queryByText(/^hellox@/)).toBeNull();
  });
});

describe('the offered domains\' Try again in New mailbox', () => {
  it('reads only the domains again: the drawer and the typed name stay', async () => {
    let fail = true;
    let again = 0;
    let open!: () => void;
    const gate = new Promise<void>((r) => { open = r; });
    const domains = reply(routes.platformDomains, async () => {
      if (fail) return answers.refused(500, 'SERVER_ERROR');
      again++;
      await gate;
      return answers.ok({ items: [{ id: PD_MAIN.id, name: PD_MAIN.name, is_default: true, subdomains: true, usable: true }] });
    });
    await renderPage(page, { state: 'firstUse', path: '/mail/addresses?new=mailbox', rules: [domains] });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newMailbox']) }, WAIT);
    await waitFor(() => expect(within(d).getByText(strings['domains.failed'])).toBeInTheDocument(), WAIT);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['addr.local'] }), 'hello');
    fail = false;
    await userEvent.click(within(d).getByRole('button', { name: /try again/i }));
    // While they are read again: the same drawer, with the name and the band.
    await waitFor(() => expect(again).toBe(1), WAIT);
    expect(screen.getByRole('dialog', { name: new RegExp(strings['addr.newMailbox']) })).toBe(d);
    expect((within(d).getByRole('textbox', { name: strings['addr.local'] }) as HTMLInputElement).value).toBe('hello');
    expect(within(d).getByText(strings['domains.failed'])).toBeInTheDocument();
    await act(async () => { open(); await gate; });
    // Read: the band goes, the name is still there.
    await waitFor(() => expect(within(d).queryByText(strings['domains.failed'])).toBeNull(), WAIT);
    const now = screen.getByRole('dialog', { name: new RegExp(strings['addr.newMailbox']) });
    expect((within(now).getByRole('textbox', { name: strings['addr.local'] }) as HTMLInputElement).value).toBe('hello');
  });
});

describe('the Home widget with no mailbox yet', () => {
  it('Create mailbox is a text button, and pressing it opens New mailbox', async () => {
    const r = await renderPage({ ...page, load: () => import('./widget') }, { state: 'firstUse' });
    const create = await screen.findByRole('button', { name: strings['empty.mail.action'] }, WAIT);
    expect(screen.queryByRole('link', { name: strings['empty.mail.action'] })).toBeNull();
    await userEvent.click(create);
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/mail/addresses'), WAIT);
    expect(r.router.state.location.search).toMatchObject({ new: 'mailbox' });
  });
});

describe('Email not offered yet', () => {
  it('the page has no Compose', async () => {
    await renderPage(page, { state: 'notPilot' });
    await screen.findByText(strings['notYet.title'], undefined, WAIT);
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull(), WAIT);
    expect(screen.queryByRole('button', { name: strings['compose'] })).toBeNull();
    expect(screen.queryByText(strings['compose.noBoxYet'])).toBeNull();
  });

  it('an account offered a domain gets its first step instead: Create mailbox, on, and no Compose that could only be off', async () => {
    await renderPage(page, { state: 'firstUse' });
    const create = await screen.findByRole('button', { name: strings['empty.mail.action'] }, WAIT);
    await waitFor(() => expect(create.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    expect(screen.queryByRole('button', { name: strings['compose'] })).toBeNull();
  });
});

describe('a verified domain with every record found', () => {
  it('says Check now finishes setup', async () => {
    const ID = 'd00000000000000000000009';
    const n = 'new.example.test';
    const row = {
      id: ID, name: n, name_unicode: n, state: 'verified', review: null, mx_state: 'ok', dkim_state: 'ok', catch_all_enabled: false, catch_all_mailbox_id: null,
      realm_ids: [], last_check_at: NOW - 600, next_check_at: NOW + 600, created_at: NOW - 86400, revision: 1,
      dns_records: [
        { record: 'proof', type: 'TXT', name: `_hoody.${n}`, value: 'hoody-verify=1', observed: ['hoody-verify=1'] },
        { record: 'mx', type: 'MX', name: n, value: 'mx1.hoody.email', priority: 10, observed: ['mx1.hoody.email'] },
        { record: 'dkim', type: 'CNAME', name: `hdy1._domainkey.${n}`, value: 'hdy1.dkim.hoody.email', observed: ['hdy1.dkim.hoody.email'] },
      ],
    };
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [reply(routes.domain, () => answers.ok(row))] });
    expect(await screen.findByText(strings['domain.verifiedAllFound'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(strings['domain.verifiedBand'])).toBeNull();
    expect(screen.queryByText(strings['domain.verifiedSignBand'])).toBeNull();
  });
});
