// A person whose own plan has no sending (no recipients at all) who may edit a mailbox shared with them: that mailbox
// goes by its owner's plan, so Compose is offered, the From field lets them pick it, the recipient fields take
// addresses and the summary shows none of the person's own limits. A forward from that mailbox works the same way.
// And a new email's Attach files waits until the mailbox it goes from is settled.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply, WORLD_NOW } from '@core';
import { MB_MAIN, MB_SHARED, usageItems, world } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());
const sendBtn = (d: HTMLElement) => within(d).getByRole('button', { name: strings['compose.send'] });
const isOn = (b: HTMLElement) => b.getAttribute('aria-disabled') !== 'true' && !b.matches(':disabled');
const chips = (d: HTMLElement, name: string): string[] => {
  const list = within(d).queryByRole('list', { name });
  return list ? within(list).getAllByRole('listitem').map((li) => li.querySelector('[data-literal]')?.textContent ?? '') : [];
};

// The person's own plan: no sending, no recipients, no mailbox counts of their own.
const noServerUsage = reply(routes.usage, () => ({
  status: 200,
  body: {
    statusCode: 200, message: 'OK',
    data: {
      tier: 'no_server', resets_at: Math.floor(WORLD_NOW / 1000) + 15 * 3600,
      items: usageItems({ mode: 'none', noDomains: true }).map((i) => (i.key === 'recipients_per_message' ? { ...i, max: 0 } : i.key === 'max_message_size_mb' ? { ...i, max: 0 } : i)),
      sending: { mode: 'none', state: 'ok', external_available: true },
      forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, ai_filter: { available: true },
      mailboxes: [],
    },
  },
}));

describe('a member with no sending in their own plan, on a mailbox shared with them', () => {
  it('Compose heads the rail, switched on', async () => {
    await renderPage(page, { rules: [noServerUsage, ...world({ editor: true, notEntitled: true })], path: '/mail' });
    const btn = await screen.findByRole('button', { name: strings['compose'] }, WAIT);
    await waitFor(() => expect(isOn(btn)).toBe(true), WAIT);
  });

  it('writes a new email from the shared mailbox: From can pick it, To takes addresses, the summary shows no own limits', async () => {
    const user = userEvent.setup();
    const paths: string[] = [];
    const sent = reply(routes.send, (r) => {
      paths.push(r.path);
      return { status: 202, body: { statusCode: 202, message: 'OK', data: { send_id: 'sendnew0000000000000001', state: 'queued', unconfirmed: false, recipients: [] } } };
    });
    await renderPage(page, { rules: [noServerUsage, sent, ...world({ editor: true, notEntitled: true })], path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    const from = () => within(d).getAllByRole('button', { name: (n) => n.includes(strings['compose.from']) })[0]!;
    await waitFor(() => expect(from().textContent).toContain('@'), WAIT);
    await waitFor(() => expect(isOn(from())).toBe(true), WAIT);
    await user.click(from());
    await user.click(await screen.findByRole('option', { name: (n) => n.startsWith('orders@') }, WAIT));
    await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'pat@example.test, ');
    await waitFor(() => expect(chips(d, strings['compose.to'])).toEqual(['pat@example.test']), WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hello');
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Hi Pat');
    // The person's own ceilings (0 recipients, 0 MB) are not shown beside the owner's mailbox.
    expect(d.textContent).not.toContain(strings['usage.of'].replace('{{used}}', '1').replace('{{max}}', '0'));
    expect(within(d).queryByText(strings['compose.sumSends'])).toBeNull();
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect(paths.length).toBe(1), WAIT);
    expect(paths[0]).toContain(MB_SHARED);
  });

  it('forwards from the shared mailbox: To takes addresses and Send goes on', async () => {
    const user = userEvent.setup();
    await renderPage(page, { rules: [noServerUsage, ...world({ editor: true, notEntitled: true, sharedMessage: true })], path: `/mail?fwd=${MB_SHARED}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.forwardTitle'] }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'pat@example.test, ');
    await waitFor(() => expect(chips(d, strings['compose.to'])).toEqual(['pat@example.test']), WAIT);
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
  });
});

describe('a new email\'s Attach files', () => {
  it('waits until the account read names the mailbox the email goes from', async () => {
    const slowAccount = reply(routes.account, {
      status: 200, delayMs: 2500,
      body: { statusCode: 200, message: 'OK', data: { state: 'active', subdomain: null, subdomain_catch_all: false, default_mailbox_id: MB_MAIN, sending_state: 'ok', holds: [], subdomain_changed_at: null, created_at: 1_700_000_000 } },
    });
    await renderPage(page, { rules: [slowAccount, ...world()], path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    const attach = () => within(d).getAllByRole('button', { name: (n) => n.includes(strings['attach.add']) })[0]!;
    await waitFor(() => expect(within(d).getAllByRole('button', { name: (n) => n.includes(strings['compose.from']) })[0]!.textContent).toContain('@'), WAIT);
    expect(isOn(attach())).toBe(false);
    await waitFor(() => expect(isOn(attach())).toBe(true), WAIT);
  });
});
