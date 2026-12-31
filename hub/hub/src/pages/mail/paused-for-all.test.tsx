// Outgoing email paused: whose pause it is. A stop of everybody says so and that the account is fine, on every Email page
// and in Compose, with no way to support (nobody there lifts it for one person); only the account's own pause says
// "on your account" with the review. The usage read answers `kill_switch` for both: the account's own read tells.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor, within } from '@app/testing';
import { world } from './fixtures';
import { pauseOf, type MailAccount, type Usage } from './logic';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(cleanup);

const usage = (reason?: string, held = true) => ({ sending: { held, reasonCode: reason } }) as unknown as Usage;
const account = (held: boolean, active = true) => ({ active, held }) as unknown as MailAccount;
const isOff = (b: HTMLElement) => b.getAttribute('aria-disabled') === 'true' || b.hasAttribute('disabled');
/** The pause's band on the page, by its first words. */
const band = async (text: string) => (await screen.findByText((_, el) => (el?.textContent ?? '').startsWith(text) && !Array.from(el?.children ?? []).some((c) => (c.textContent ?? '').startsWith(text)), undefined, WAIT)).closest<HTMLElement>('[role="status"], [role="alert"]')!;

describe('pauseOf', () => {
  it.each([
    ['not paused', usage(undefined, false), account(false), undefined],
    ['usage not read', undefined, account(false), undefined],
    ['the stop of everybody: the account itself has none', usage('kill_switch'), account(false), 'everyone'],
    ['an API that names the stop of everybody', usage('sending_paused_for_all'), account(false), 'everyone'],
    ['the same, the account not read', usage('sending_paused_for_all'), undefined, 'everyone'],
    ['support stopped this account', usage('kill_switch'), account(true), 'account'],
    ['the account not read (a key limited to one realm)', usage('kill_switch'), undefined, 'unsure'],
    ['no Email account of one\'s own (only a shared mailbox)', usage('kill_switch'), account(false, false), 'unsure'],
    ['the send pool', usage('pool_low'), account(false), 'pool'],
    ['the account\'s bounces', usage('auto_bounce'), account(true), 'account'],
    ['its bounces, the account not read', usage('auto_bounce'), undefined, 'account'],
    ['a reason this page does not know', usage('something_new'), account(true), 'account'],
  ] as const)('%s', (_, u, a, want) => {
    expect(pauseOf(u, a)).toBe(want);
  });
});

describe('outgoing email stopped for everybody', () => {
  it.each(['/mail', '/mail/addresses', '/mail/forwarding', '/mail/usage', '/mail/senders'])('%s says it is for everyone, and never that it is this account', { timeout: 40_000 }, async (path) => {
    await renderPage(page, { rules: world({ pausedForAll: true }), path });
    const b = await band(strings['sus.everyone']);
    expect(b).toHaveTextContent(strings['sus.everyone']);
    expect(within(b).queryByRole('link', { name: strings['sus.ask'] })).toBeNull();
    const all = document.body.textContent ?? '';
    expect(all).not.toContain(strings['sus.other']);
    expect(all).not.toContain(strings['sus.next']);
    // The band holds the forwarding too: no second band that sends the person to Forwarding, where nothing is wrong.
    expect(all).not.toContain(strings['band.fwdPaused']);
  });

  it('Compose: the same words, no way to support, and Send off with a reason that names nobody', { timeout: 40_000 }, async () => {
    await renderPage(page, { rules: world({ pausedForAll: true }), path: '/mail?new=1' });
    const d = await screen.findByRole('region', { name: strings['compose.title'] }, WAIT);
    expect(await within(d).findByText(strings['sus.everyone'], undefined, WAIT)).toBeInTheDocument();
    expect(within(d).queryByRole('link', { name: strings['sus.ask'] })).toBeNull();
    const send = within(d).getByRole('button', { name: strings['compose.send'] });
    await waitFor(() => expect(isOff(send)).toBe(true), WAIT);
    expect(send).toHaveAccessibleDescription(strings['compose.offHeld']);
    expect(strings['compose.offHeld']).not.toMatch(/your/i);
  });

  it('a refusal says the same without blaming the account', () => {
    for (const k of ['refusal.MAIL_SENDING_SUSPENDED', 'refusal.MAIL_FORWARDING_SUSPENDED', 'refusal.MAIL_HOOKS_SUSPENDED'] as const) expect(strings[k], k).not.toMatch(/your account/i);
  });
});

describe('a pause of the account itself', () => {
  it('support stopped it: "on your account", what happens next, and the way to support', { timeout: 40_000 }, async () => {
    await renderPage(page, { rules: world({ suspended: true, holdReason: 'kill_switch' }), path: '/mail' });
    const b = await band(strings['sus.other']);
    expect(b).toHaveTextContent(`${strings['sus.other']} ${strings['sus.next']}`);
    expect(within(b).getByRole('link', { name: strings['sus.ask'] })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(strings['sus.everyone']);
  });

  it('a hold says its reason on the settings pages too', { timeout: 40_000 }, async () => {
    await renderPage(page, { state: 'suspended', path: '/mail/addresses' });
    const b = await band(strings['sus.auto_bounce']);
    expect(within(b).getByRole('link', { name: strings['sus.ask'] })).toBeInTheDocument();
  });

  it('the send pool: newer accounts, nothing wrong with this one, no way to support', { timeout: 40_000 }, async () => {
    await renderPage(page, { rules: world({ suspended: true, holdReason: 'pool_low' }), path: '/mail' });
    const b = await band(strings['sus.pool']);
    expect(within(b).queryByRole('link', { name: strings['sus.ask'] })).toBeNull();
    expect(document.body.textContent).not.toContain(strings['sus.next']);
  });
});
