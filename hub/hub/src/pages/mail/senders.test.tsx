// Senders: with no mailbox at all the list says to create one and offers it (never a role
// to blame, and no header button beside it); the add drawer says where the rule goes, shows what to type, refuses what is not an address or a domain and
// says why; a realm view that hides the account-wide rules offers the switch to All realms beside its note.
import { describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld } from '@core';
import { world } from './fixtures';
import page from './page';
import lanes from './parts/Lanes.strings.en.json';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const REALM_VIEW = { realms: [], realmId: fixtureWorld.realms[0]!.id, computers: [] };

describe('Senders with no mailbox: create one first', () => {
  for (const list of ['', '?list=optout'] as const) {
    it(`the list's empty state says so and offers Create mailbox (${list || 'block'})`, async () => {
      await renderPage(page, { state: 'empty', path: `/mail/senders${list}`, shell: REALM_VIEW });
      expect((await screen.findAllByText(strings['compose.noBoxYet'], undefined, WAIT)).length).toBeGreaterThan(0);
      const create = screen.getByRole('button', { name: strings['empty.mail.action'] });
      expect(create.getAttribute('aria-disabled')).not.toBe('true');
      // Create mailbox is the one accent: the header offers no add button beside it, and no role the
      // person does not lack is named.
      expect(screen.queryByRole('button', { name: list ? lanes['optout.add'] : strings['senders.addBlock'] })).toBeNull();
      expect(document.body.textContent).not.toContain(strings['role.needDelete']);
      expect(document.body.textContent).not.toContain(strings['role.needEdit']);
      cleanup();
    });
  }
});

describe('the unsubscribed', () => {
  it('the button and its window say what they do, and the list says why addresses are dotted out', async () => {
    await renderPage(page, { path: '/mail/senders?list=optout' });
    const add = await screen.findByRole('button', { name: lanes['optout.add'] }, WAIT);
    expect(await screen.findByText(/keeps only the first letter and the domain/, undefined, WAIT)).toBeInTheDocument();
    await userEvent.click(add);
    const d = await screen.findByRole('dialog', { name: new RegExp(lanes['optout.add']) }, WAIT);
    expect(within(d).getByRole('button', { name: lanes['optout.go'] })).toBeInTheDocument();
    cleanup();
  });
});

describe('Senders with no mailbox here, at the mailbox limit', () => {
  it('Create mailbox is off and says the limit, as Mail and Addresses do', async () => {
    // The account's mailboxes all sit in other realms: none here, yet the limit is reached.
    await renderPage(page, { path: '/mail/senders', shell: REALM_VIEW, rules: world({ empty: true, mailboxesFull: true }) });
    const create = await screen.findByRole('button', { name: strings['empty.mail.action'] }, WAIT);
    const why = strings['limit.off'].replace('{{what}}', strings['limit.what.max_mailboxes']);
    await waitFor(() => expect(create).toHaveAccessibleDescription(why), WAIT);
    expect(create.getAttribute('aria-disabled')).toBe('true');
    cleanup();
  });
});

describe('Senders add drawer', () => {
  it('all realms: says it applies to all mailboxes, shows a placeholder, and Add waits for an address with the reason', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/mail/senders?new=1' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['senders.addBlock']) }, WAIT);
    expect(within(d).getByText(strings['senders.applyAll'])).toBeInTheDocument();
    const field = within(d).getByRole('textbox', { name: strings['senders.address'] });
    expect(field).toHaveAttribute('placeholder', strings['senders.placeholderAddress']);
    const add = within(d).getByRole('button', { name: strings['senders.blockGo'] });
    expect(add.getAttribute('aria-disabled')).toBe('true');
    expect(within(d).getAllByText(strings['need.address']).length).toBeGreaterThan(0);
    await user.type(field, 'a@');
    expect(add.getAttribute('aria-disabled')).toBe('true');
    // Something typed that is not an address yet: the words say so, never "Enter…" as if the field were empty.
    expect(within(d).getAllByText(strings['need.addressBad']).length).toBeGreaterThan(0);
    await user.type(field, 'example.test');
    await waitFor(() => expect(add.getAttribute('aria-disabled')).not.toBe('true'));
    cleanup();
  });

  it('a domain rule asks for a domain', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/mail/senders?new=1' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['senders.addBlock']) }, WAIT);
    await user.click(within(d).getByRole('radio', { name: strings['senders.match.domain'] }));
    const field = within(d).getByRole('textbox', { name: strings['senders.domain'] });
    expect(field).toHaveAttribute('placeholder', strings['senders.placeholderDomain']);
    expect(within(d).getAllByText(strings['need.domain']).length).toBeGreaterThan(0);
    await user.type(field, 'nodot');
    expect(within(d).getByRole('button', { name: strings['senders.blockGo'] }).getAttribute('aria-disabled')).toBe('true');
    await user.type(field, '.example');
    await waitFor(() => expect(within(d).getByRole('button', { name: strings['senders.blockGo'] }).getAttribute('aria-disabled')).not.toBe('true'));
    cleanup();
  });

  it('a realm view: says the one mailbox it applies to', async () => {
    await renderPage(page, { path: '/mail/senders?new=1', shell: REALM_VIEW });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['senders.addBlock']) }, WAIT);
    expect(within(d).getByText(/^Applies to .+@.+\.$/)).toBeInTheDocument();
    expect(within(d).queryByText(strings['senders.applyAll'])).toBeNull();
    cleanup();
  });
});

describe('Senders in a realm view: the way to the account-wide rules', () => {
  it('offers Switch to All realms beside the note, which switches the view', async () => {
    const setRealm = vi.fn();
    await renderPage(page, { path: '/mail/senders', shell: { ...REALM_VIEW, setRealm } });
    const go = await screen.findByRole('button', { name: strings['senders.switchAll'] }, WAIT);
    await userEvent.click(go);
    expect(setRealm).toHaveBeenCalledWith('all');
    cleanup();
  });

  it('all realms: no switch is offered', async () => {
    await renderPage(page, { path: '/mail/senders' });
    await screen.findByText(strings['senders.accountNote'], undefined, WAIT);
    expect(screen.queryByRole('button', { name: strings['senders.switchAll'] })).toBeNull();
    cleanup();
  });
});
