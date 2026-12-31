// Forwarding: the destinations tab is "Forwarding addresses" (never one more "Addresses");
// an empty Rules list says what comes first and offers it; a rule paused because its address paused says so and offers
// the way there, its own Pause named "Pause rule"; the new rule's source is labelled "Mailbox", the only confirmed address
// is picked, and every drawer says why its button waits; a destination must be a whole email address.
import { describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { world } from './fixtures';
import { fwdLine, fwdMenu } from './forwarding.testkit';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);

describe('Forwarding: names and the first step', () => {
  it('the card under the rules is Forwarding addresses', async () => {
    await renderPage(page, { path: '/mail/forwarding' });
    expect(await screen.findByRole('heading', { name: strings['fwd.tab.destinations'] }, WAIT)).toBeInTheDocument();
    expect(strings['fwd.tab.destinations']).toBe('Forwarding addresses');
    cleanup();
  });

  it('no rules and no confirmed address: the empty Rules state says to add one first and offers it', async () => {
    await renderPage(page, { state: 'empty', path: '/mail/forwarding' });
    expect(await screen.findByText(strings['empty.rules.body'], undefined, WAIT)).toBeInTheDocument();
    const add = screen.getAllByRole('button', { name: strings['fwd.addDest'] }).at(-1)!;
    await userEvent.click(add);
    expect(await screen.findByRole('dialog', { name: new RegExp(strings['fwd.addDest']) }, WAIT)).toBeInTheDocument();
    cleanup();
  });
});

describe('Forwarding: a rule paused by its address', () => {
  it('its state says why, Pause is Pause rule, and its menu brings the addresses on the same page into view', async () => {
    const shown = vi.fn();
    const before = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) { shown(this.id); };
    try {
      await renderPage(page, { path: '/mail/forwarding', rules: world({ fwdPaused: true }) });
      const menu = await fwdMenu('rule', strings['fwd.rule.waiting']);
      expect(within(menu).getByRole('menuitem', { name: new RegExp(strings['fwd.pause']) })).toBeInTheDocument();
      expect(strings['fwd.pause']).toBe('Pause rule');
      await userEvent.click(within(menu).getByRole('menuitem', { name: new RegExp(strings['fwd.openAddresses']) }));
      await waitFor(() => expect(shown).toHaveBeenCalledWith('mail-fwd-dests'), WAIT);
      // The address that paused it stands there, with its own way out.
      expect(await fwdLine('address', 'ada@example.com')).toHaveTextContent(strings['fwd.state.paused_bounce']);
    } finally {
      Element.prototype.scrollIntoView = before;
    }
    cleanup();
  });
});

describe('Forwarding drawers', () => {
  it('Add forwarding address: a whole email address, with the reason until there is one', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/mail/forwarding?tab=destinations&new=destination' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['fwd.addDest']) }, WAIT);
    const go = within(d).getByRole('button', { name: strings['fwd.addGo'] });
    expect(within(d).getAllByText(strings['need.address']).length).toBeGreaterThan(0);
    await user.type(within(d).getByRole('textbox', { name: strings['senders.address'] }), 'a@');
    expect(go.getAttribute('aria-disabled')).toBe('true');
    await user.type(within(d).getByRole('textbox', { name: strings['senders.address'] }), 'example.test');
    await waitFor(() => expect(go.getAttribute('aria-disabled')).not.toBe('true'));
    cleanup();
  });

  it('New rule: the source is labelled Mailbox and the only confirmed address is picked', async () => {
    await renderPage(page, { path: '/mail/forwarding?new=rule' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['fwd.newRule']) }, WAIT);
    expect(within(d).getByRole('button', { name: new RegExp(strings['filter.mailbox']) })).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: new RegExp(strings['addr.mailbox']) })).toBeNull();
    await waitFor(() => expect(within(d).getByRole('checkbox', { name: 'ada@example.com' })).toBeChecked(), WAIT);
    await waitFor(() => expect(within(d).getByRole('button', { name: strings['fwd.createRule'] }).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    cleanup();
  });

  it('New rule with nothing picked says why Create waits', async () => {
    const user = userEvent.setup();
    const two = [
      reply(routes.destinations, () => answers.ok({ items: ['ada@example.com', 'bob@example.com'].map((address, i) => ({ id: `6e000000000000000000000${i + 1}`, address, state: 'confirmed', pause_reason: null, confirm_sends: 1, last_confirm_at: NOW - 3600, created_at: NOW - 7200, updated_at: NOW - 3600 })) })),
    ];
    await renderPage(page, { path: '/mail/forwarding?new=rule', rules: two });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['fwd.newRule']) }, WAIT);
    await within(d).findByRole('checkbox', { name: 'bob@example.com' }, WAIT);
    expect(within(d).getAllByText(strings['need.destination']).length).toBeGreaterThan(0);
    await user.click(within(d).getByRole('checkbox', { name: 'bob@example.com' }));
    await waitFor(() => expect(within(d).queryAllByText(strings['need.destination'])).toHaveLength(0));
    cleanup();
  });
});
