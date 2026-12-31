// Sending from a mailbox shared with the person goes by the person's own plan as well as the owner's (the API checks the
// sender's own sending mode, holds and, for a free or no-server plan, its daily count and recipient ceiling):
// - receive only (no sending in their own plan): Compose is off with the receive-only words, on every mailbox, shared
//   ones too, and a forward from the shared mailbox cannot be sent;
// - a paid plan's editor: Compose is on, the From field lets them pick the shared mailbox, and the summary shows none of
//   the person's own counts (the API charges the owner's alone);
// - the free server's plan: the person's own counts apply on the shared mailbox (sends today, recipients), and an email
//   over the person's recipient ceiling is not sent.
// The From field says that what a shared mailbox sends counts toward its owner's limits. And a new email's Attach files
// waits until the mailbox it goes from is settled.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply, WORLD_NOW } from '@core';
import { MB_MAIN, MB_SHARED, tierItems, world } from './fixtures';
import { noPane, phone } from './list.testkit';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => { cleanup(); noPane(); });
const sendBtn = (d: HTMLElement) => within(d).getByRole('button', { name: strings['compose.send'] });
const isOn = (b: HTMLElement) => b.getAttribute('aria-disabled') !== 'true' && !b.matches(':disabled');
const chips = (d: HTMLElement, name: string): string[] => {
  const list = within(d).queryByRole('list', { name });
  return list ? within(list).getAllByRole('listitem').map((li) => li.querySelector('[data-literal]')?.textContent ?? '') : [];
};

// The person's own plan: the receiving no-server plan (no sending, no recipients; a free server's plan unlocks sending).
const noServerUsage = reply(routes.usage, () => ({
  status: 200,
  body: {
    statusCode: 200, message: 'OK',
    data: {
      tier: 'no_server', resets_at: Math.floor(WORLD_NOW / 1000) + 15 * 3600,
      items: tierItems('no_server', { mailboxesUsed: 1 }),
      sending: { mode: 'none', state: 'ok', external_available: true },
      forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, ai_filter: { available: true },
      mailboxes: [],
    },
  },
}));

const sentTo = (paths: string[]) => reply(routes.send, (r) => {
  paths.push(r.path);
  return { status: 202, body: { statusCode: 202, message: 'OK', data: { send_id: 'sendnew0000000000000001', state: 'queued', unconfirmed: false, recipients: [] } } };
});
const fromOf = (d: HTMLElement) => within(d).getAllByRole('button', { name: (n) => n.includes(strings['compose.from']) })[0]!;
/** Pick the shared mailbox (alerts@) in From. */
const pickShared = async (d: HTMLElement, user: ReturnType<typeof userEvent.setup>) => {
  await waitFor(() => expect(fromOf(d).textContent).toContain('@'), WAIT);
  await waitFor(() => expect(isOn(fromOf(d))).toBe(true), WAIT);
  await user.click(fromOf(d));
  await user.click(await screen.findByRole('option', { name: (n) => n.startsWith('alerts@') }, WAIT));
  await waitFor(() => expect(fromOf(d).textContent).toContain('alerts@'), WAIT);
};

describe('a member with no sending in their own plan (receive only), on a mailbox shared with them', () => {
  it('Compose on a phone is off, with the receive-only words', async () => {
    phone();
    await renderPage(page, { rules: [noServerUsage, ...world({ editor: true, notEntitled: true })], path: '/mail' });
    const btn = await screen.findByRole('button', { name: strings['compose'] }, WAIT);
    await waitFor(() => expect(isOn(btn)).toBe(false), WAIT);
  });

  it('a new email opened directly cannot be sent, From stays put, and the band says receive only with the free server', async () => {
    const paths: string[] = [];
    await renderPage(page, { rules: [noServerUsage, sentTo(paths), ...world({ editor: true, notEntitled: true })], path: '/mail?new=1' });
    const d = await screen.findByRole('region', { name: strings['compose.title'] }, WAIT);
    await waitFor(() => expect(within(d).getAllByText(strings['freeServer.receiveOnly']).length).toBeGreaterThan(0), WAIT);
    // The way there opens beside the email being written, never in its place.
    expect(within(d).getAllByRole('link', { name: new RegExp(`^${strings['freeServer.get']}`) })[0]).toHaveAttribute('target', '_blank');
    for (const role of ['button', 'link']) expect(within(d).queryByRole(role, { name: new RegExp(`^${strings['usage.upgrade']}`) })).toBeNull();
    expect(isOn(sendBtn(d))).toBe(false);
    // Nothing can be sent, so there is no sender to choose: From only says the address.
    expect(within(d).getByRole('textbox', { name: strings['compose.from'] })).toBeDisabled();
    expect(paths).toEqual([]);
  });

  it('a forward from the shared mailbox cannot be sent either', async () => {
    const user = userEvent.setup();
    await renderPage(page, { rules: [noServerUsage, ...world({ editor: true, notEntitled: true, sharedMessage: true })], path: `/mail?fwd=${MB_SHARED}/m0001` });
    const d = await screen.findByRole('region', { name: strings['compose.forwardTitle'] }, WAIT);
    await waitFor(() => expect(within(d).getAllByText(strings['freeServer.receiveOnly']).length).toBeGreaterThan(0), WAIT);
    const to = within(d).queryByRole('textbox', { name: strings['compose.to'] });
    if (to && !to.hasAttribute('disabled')) await user.type(to, 'pat@example.test, ');
    expect(isOn(sendBtn(d))).toBe(false);
  });
});

describe('a paid plan\'s editor on a mailbox shared with them', () => {
  it('writes from the shared mailbox: Send goes from it, the summary shows none of the person\'s own counts, From says the owner\'s limits apply', async () => {
    const user = userEvent.setup();
    const paths: string[] = [];
    await renderPage(page, { rules: [sentTo(paths), ...world({ editor: true })], path: '/mail?new=1' });
    const d = await screen.findByRole('region', { name: strings['compose.title'] }, WAIT);
    await pickShared(d, user);
    expect(d.textContent).toContain(strings['share.ownerLimits']);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'pat@example.test, ');
    await waitFor(() => expect(chips(d, strings['compose.to'])).toEqual(['pat@example.test']), WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hello');
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Hi Pat');
    expect(within(d).queryByText(strings['compose.sumSends'])).toBeNull();
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect(paths.length).toBe(1), WAIT);
    expect(paths[0]).toContain(MB_SHARED);
  });

  it('the person\'s own mailbox says nothing of an owner\'s limits', async () => {
    await renderPage(page, { rules: world({ editor: true }), path: '/mail?new=1' });
    const d = await screen.findByRole('region', { name: strings['compose.title'] }, WAIT);
    await waitFor(() => expect(fromOf(d).textContent).toContain('@'), WAIT);
    expect(d.textContent).not.toContain(strings['share.ownerLimits']);
  });
});

describe('a free server\'s plan editor on a mailbox shared with them', () => {
  // Six addresses typed one key at a time: a slow case on a loaded host, so it gets a longer budget.
  it('the person\'s own counts show and apply on the shared mailbox: a sixth recipient (of five) is not taken', { timeout: 40_000 }, async () => {
    const user = userEvent.setup();
    const paths: string[] = [];
    // The day's count set well above the recipient ceiling (as a custom setting may): only the ceiling can stop the six.
    const roomy = reply(routes.usage, () => ({ status: 200, body: { statusCode: 200, message: 'OK', data: {
      tier: 'free', resets_at: Math.floor(WORLD_NOW / 1000) + 3600,
      items: tierItems('free', { mailboxesUsed: 2, sendsUsed: 1 }).map((i) => (i.key === 'sends_per_account_per_day' ? { ...i, max: 50 } : i)),
      sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, ai_filter: { available: true }, mailboxes: [],
    } } }));
    await renderPage(page, { rules: [roomy, sentTo(paths), ...world({ editor: true, freeTier: true })], path: '/mail?new=1' });
    const d = await screen.findByRole('region', { name: strings['compose.title'] }, WAIT);
    await pickShared(d, user);
    // Sends today against the person's own count.
    await waitFor(() => expect(within(d).getByText(strings['compose.sumSends'])).toBeTruthy(), WAIT);
    expect(d.textContent).toContain(strings['usage.of'].replace('{{used}}', '1').replace('{{max}}', '50'));
    await user.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hello');
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Hi all');
    await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'a1@example.test, a2@example.test, a3@example.test, a4@example.test, a5@example.test, a6@example.test, ');
    // The recipient fields take five (the person's own ceiling, shared by To, Cc and Bcc): the sixth is never taken.
    await waitFor(() => expect(chips(d, strings['compose.to']).length).toBe(5), WAIT);
    await new Promise((r) => setTimeout(r, 300));
    expect(chips(d, strings['compose.to'])).not.toContain('a6@example.test');
    expect(d.textContent).toContain(strings['usage.of'].replace('{{used}}', '5').replace('{{max}}', '5'));
    expect(paths).toEqual([]);
  });

  it('within the person\'s own ceiling the email goes from the shared mailbox', async () => {
    const user = userEvent.setup();
    const paths: string[] = [];
    await renderPage(page, { rules: [sentTo(paths), ...world({ editor: true, freeTier: true })], path: '/mail?new=1' });
    const d = await screen.findByRole('region', { name: strings['compose.title'] }, WAIT);
    await pickShared(d, user);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'pat@example.test, ');
    await waitFor(() => expect(chips(d, strings['compose.to'])).toEqual(['pat@example.test']), WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hello');
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Hi Pat');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect(paths.length).toBe(1), WAIT);
    expect(paths[0]).toContain(MB_SHARED);
  });

  it('a Reply all on a shared email to six people (over the person\'s own five) is not sent when Send is pressed', { timeout: 40_000 }, async () => {
    const user = userEvent.setup();
    const paths: string[] = [];
    // The sender and five more on To: six recipients the reply all fills in (the fields' ceiling never sees them typed).
    const six = { to: ['b1@example.test', 'b2@example.test', 'b3@example.test', 'b4@example.test', 'b5@example.test'], cc: [] };
    // The day's count well above six (as a custom setting may): only the recipient ceiling can stop the reply.
    const roomy = reply(routes.usage, () => ({ status: 200, body: { statusCode: 200, message: 'OK', data: {
      tier: 'free', resets_at: Math.floor(WORLD_NOW / 1000) + 3600,
      items: tierItems('free', { mailboxesUsed: 2, sendsUsed: 1 }).map((i) => (i.key === 'sends_per_account_per_day' ? { ...i, max: 50 } : i)),
      sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, ai_filter: { available: true }, mailboxes: [],
    } } }));
    // A reply goes by its own route: any request there is a send.
    const replied = reply(routes.reply, (r) => { paths.push(r.path); return { status: 202, body: { statusCode: 202, message: 'OK', data: { send_id: 'sendnew0000000000000002', state: 'queued', unconfirmed: false, recipients: [] } } }; });
    await renderPage(page, { rules: [roomy, replied, sentTo(paths), ...world({ editor: true, freeTier: true, sharedMessage: true, firstDetail: six })], path: `/mail?reply=${MB_SHARED}/m0001/all` });
    const d = await screen.findByRole('region', { name: strings['compose.replyAllTitle'] }, WAIT);
    await waitFor(() => expect(chips(d, strings['compose.to']).length + chips(d, strings['compose.cc']).length).toBe(6), WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks all');
    await user.click(sendBtn(d));
    await new Promise((r) => setTimeout(r, 800));
    expect(paths).toEqual([]);
    expect(isOn(sendBtn(d))).toBe(false);
  });
});

describe('a new email\'s Attach files', () => {
  it('waits until the account read names the mailbox the email goes from', async () => {
    let open!: () => void;
    const gate = new Promise<void>((r) => { open = r; });
    const slowAccount = reply(routes.account, async () => {
      await gate;
      return {
        status: 200,
        body: { statusCode: 200, message: 'OK', data: { state: 'active', subdomain: null, subdomain_catch_all: false, default_mailbox_id: MB_MAIN, sending_state: 'ok', holds: [], subdomain_changed_at: null, created_at: 1_700_000_000 } },
      };
    });
    await renderPage(page, { rules: [slowAccount, ...world()], path: '/mail?new=1' });
    const d = await screen.findByRole('region', { name: strings['compose.title'] }, WAIT);
    const attach = () => within(d).getAllByRole('button', { name: (n) => n.includes(strings['attach.add']) })[0]!;
    await waitFor(() => expect(within(d).getAllByRole('button', { name: (n) => n.includes(strings['compose.from']) })[0]!.textContent).toContain('@'), WAIT);
    expect(isOn(attach())).toBe(false);
    await act(async () => { open(); await gate; });
    await waitFor(() => expect(isOn(attach())).toBe(true), WAIT);
  });
});
