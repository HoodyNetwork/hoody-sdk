// Forwarding: the destinations tab is "Forwarding addresses" (never one more "Addresses");
// an empty Rules list says what comes first and offers it; a rule paused because its address paused says so and offers
// the way there, its own Pause named "Pause rule"; the new rule's source is labelled "Mailbox", the only confirmed address
// is picked, and every drawer says why its button waits; a destination must be a whole email address.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { world } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);

async function rowMenu(rowText: string): Promise<HTMLElement> {
  await waitFor(() => expect(screen.getAllByRole('row').some((r) => (r.textContent ?? '').includes(rowText))).toBe(true), WAIT);
  const row = screen.getAllByRole('row').find((r) => (r.textContent ?? '').includes(rowText))!;
  await userEvent.click(within(row).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
  return screen.findByRole('menu', undefined, WAIT);
}

describe('Forwarding: names and the first step', () => {
  it('the tab is Forwarding addresses', async () => {
    await renderPage(page, { path: '/mail/forwarding' });
    expect(await screen.findByRole('tab', { name: strings['fwd.tab.destinations'] }, WAIT)).toBeInTheDocument();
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
  it('the pill says why, Pause is Pause rule, and the band above offers the addresses', async () => {
    await renderPage(page, { path: '/mail/forwarding', rules: world({ fwdPaused: true }) });
    await waitFor(() => expect(document.body.textContent).toContain(strings['fwd.rule.waiting']), WAIT);
    const menu = await rowMenu(strings['fwd.rule.waiting']);
    expect(within(menu).getByRole('menuitem', { name: new RegExp(strings['fwd.pause']) })).toBeInTheDocument();
    expect(strings['fwd.pause']).toBe('Pause rule');
    await userEvent.keyboard('{Escape}');
    // One way to the addresses on the screen (house rule: never the same action twice in one place): the band's.
    await userEvent.click(screen.getByRole('button', { name: strings['fwd.openAddresses'] }));
    await waitFor(() => expect(screen.getByRole('tab', { name: strings['fwd.tab.destinations'] })).toHaveAttribute('aria-selected', 'true'), WAIT);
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
