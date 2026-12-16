// Today's sending limits in Compose. A send refused for the mailbox's own daily count says so for that mailbox (never
// the account's day used up, never a bigger plan) and stays off while the fresh counts still show that mailbox full;
// another mailbox still sends. With some sends left but fewer than the draft's recipients, Send says how many are left
// (the way on is fewer recipients) and no used-up band shows.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply, WORLD_NOW } from '@core';
import { MB_MAIN, MB_SHARED, MB_WORK, usageItems, world } from './fixtures';
import { capScope, sendRoom } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());
const sendBtn = (d: HTMLElement) => within(d).getByRole('button', { name: strings['compose.send'] });
const isOn = (b: HTMLElement) => b.getAttribute('aria-disabled') !== 'true';
const NOW_S = Math.floor(WORLD_NOW / 1000);
const shortText = (n: number) => strings[n === 1 ? 'compose.capShort_one' : 'compose.capShort_other'].replace('{{count}}', String(n));

/** The usage read, with the main mailbox's own count full once `state.hit` is set. */
function usageWith(state: { hit: boolean }) {
  return reply(routes.usage, () => ({
    status: 200,
    body: {
      statusCode: 200, message: 'OK',
      data: {
        tier: 'paid', resets_at: NOW_S + 15 * 3600, items: usageItems({}),
        sending: { mode: 'full', state: 'ok', external_available: true },
        forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, ai_filter: { available: true },
        mailboxes: [MB_MAIN, MB_WORK, MB_SHARED].map((id) => ({ id, address: null, storage_used_bytes: 1000, storage_max_bytes: 2048 * 1024 * 1024, sends_today: id === MB_MAIN && state.hit ? 250 : 4, sends_max: 250 })),
      },
    },
  }));
}

async function fill(d: HTMLElement, to: string): Promise<void> {
  const user = userEvent.setup();
  await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), to);
  await user.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hello');
  await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Hi');
}

describe('a send refused for the mailbox\'s own daily count', () => {
  it('says the mailbox\'s limit, offers no bigger plan, stays off after the fresh read, and another mailbox still sends', async () => {
    const user = userEvent.setup();
    const state = { hit: false };
    const sent = reply(routes.send, () => {
      state.hit = true;
      return { status: 429, body: { statusCode: 429, error: 'MAIL_SEND_LIMIT_REACHED', message: 'refused', data: { limit: 'sends_per_mailbox_per_day', max: 250, used: 250, resets_at: NOW_S + 15 * 3600, ramp: null } } };
    });
    await renderPage(page, { rules: [usageWith(state), sent, ...world()], path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    const from = () => within(d).getAllByRole('button', { name: (n) => n.includes(strings['compose.from']) })[0]!;
    await waitFor(() => expect(from().textContent).toContain('ada@'), WAIT);
    await fill(d, 'pat@example.test, ');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect(sendBtn(d)).toHaveAccessibleDescription(strings['compose.capMailbox']), WAIT);
    // No account-wide band and no bigger plan: the account still has room.
    expect(within(d).queryByText(strings['compose.capFull'], { exact: false })).toBeNull();
    // The fresh read is in and still shows the mailbox full: Send stays off.
    await new Promise((r) => setTimeout(r, 1200));
    expect(isOn(sendBtn(d))).toBe(false);
    expect(sendBtn(d)).toHaveAccessibleDescription(strings['compose.capMailbox']);
    await user.click(from());
    await user.click(await screen.findByRole('option', { name: (n) => n.startsWith('work@') }, WAIT));
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
  });
});

describe('some sends left, fewer than the draft\'s recipients', () => {
  it('Send says how many are left, no used-up band shows, and fewer recipients send', async () => {
    const user = userEvent.setup();
    // 98 of 100 used today: 2 left.
    await renderPage(page, { rules: world({ sendsUsed: 98 }), path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    await waitFor(() => expect(within(d).getAllByRole('button', { name: (n) => n.includes(strings['compose.from']) })[0]!.textContent).toContain('ada@'), WAIT);
    await fill(d, 'pat@example.test, lee@example.test, sam@example.test, ');
    await waitFor(() => expect(sendBtn(d)).toHaveAccessibleDescription(shortText(2)), WAIT);
    expect(within(d).queryByText(strings['compose.capFull'], { exact: false })).toBeNull();
    await user.click(within(d).getByRole('button', { name: (n) => n.includes('sam@example.test') }));
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
  });
});

describe('the rules under these screens', () => {
  it('the count a refusal names', () => {
    expect(capScope(['sends_per_mailbox_per_day'])).toBe('mailbox');
    expect(capScope(['sends_per_account_per_day'])).toBe('account');
    expect(capScope(undefined)).toBe('account');
  });
  it('the room left today, by the tighter count', () => {
    const acct = { key: 'sends_per_account_per_day' as const, kind: 'daily' as const, max: 500, effectiveMax: 100, used: 98 };
    expect(sendRoom(acct, { sendsToday: 4, sendsMax: 250 }, 3)).toEqual({ left: 2, scope: 'account', full: false, short: true });
    expect(sendRoom(acct, { sendsToday: 4, sendsMax: 250 }, 2)).toEqual({ left: 2, scope: 'account', full: false, short: false });
    expect(sendRoom({ ...acct, used: 100 }, undefined, 1)).toEqual({ left: 0, scope: 'account', full: true, short: false });
    expect(sendRoom({ ...acct, used: 10 }, { sendsToday: 250, sendsMax: 250 }, 1)).toEqual({ left: 0, scope: 'mailbox', full: true, short: false });
    expect(sendRoom(undefined, { sendsToday: 3, sendsMax: 0 }, 1)).toEqual({ left: null, scope: null, full: false, short: false });
  });
});
