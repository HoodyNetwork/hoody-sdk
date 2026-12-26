// Compose: Check again on a send still submitting, the outgoing filter switch, a reply's fixed To.
//   - a send Check again finds still submitting is read again by its key (never said as accepted
//     with no key); a send found failed unconfirmed (the relay may have delivered it) is unknown: its hold and its key
//     stay, and the draft is never given back as unsent. With its form closed, the page's band says the state a found
//     send is in, never "sent" for one that waits or bounced.
//   - Turn off outgoing filter sends that switch alone, also when the filter cannot be read; one that may have gone through
//     can be checked from an email written later too.
//   - a reply's read-only To says its recipients are fixed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, type FixtureRule } from '@core';
import { MB_MAIN, world } from './fixtures';
import { parseSendFound, sendUnknown } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ toasts: [] as { id?: string; title?: string; tone?: string }[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return { ...m, showToast: (c: { id?: string; title?: string; tone?: string }) => { log.toasts.push(c); return 'toast-1'; } };
});

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const SID = '5e0000000000000000000777';
beforeEach(() => { log.toasts.length = 0; });
afterEach(() => cleanup());

const pause = (ms: number) => new Promise((res) => setTimeout(res, ms));
const sendBtn = (d: HTMLElement) => within(d).getByRole('button', { name: strings['compose.send'] });
const isOn = (b: HTMLElement) => b.getAttribute('aria-disabled') !== 'true' && !b.hasAttribute('disabled');
const sentToast = () => log.toasts.some((x) => x.id === 'mail-sent');
async function openNew(state?: string, rules?: readonly FixtureRule[]): Promise<HTMLElement> {
  await renderPage(page, { path: '/mail?new=1', ...(state ? { state } : {}), ...(rules ? { rules } : {}) });
  return screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
}
async function fillAndSend(user: ReturnType<typeof userEvent.setup>, d: HTMLElement): Promise<void> {
  await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'bob@example.test{Enter}');
  await user.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hi');
  await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Hello');
  await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
  await user.click(sendBtn(d));
}
/** The send-by-key lookup answering `state()` for any key, each key it was asked with recorded. */
function byKey(keys: string[], state: () => { state: string; unconfirmed?: boolean }): FixtureRule {
  return reply(routes.sendByKey, (r) => {
    keys.push(r.query.key ?? '');
    return answers.ok({ send_id: SID, unconfirmed: false, recipients: [], ...state() });
  });
}

describe('parseSendFound', () => {
  it('reads unconfirmed; failed + unconfirmed is unknown, failed alone is not', () => {
    const f = parseSendFound({ send_id: SID, state: 'failed', unconfirmed: true, recipients: [] });
    expect(f).toEqual({ sendId: SID, state: 'failed', unconfirmed: true });
    expect(sendUnknown(f!)).toBe(true);
    expect(sendUnknown(parseSendFound({ send_id: SID, state: 'failed', unconfirmed: false, recipients: [] })!)).toBe(false);
    expect(sendUnknown(parseSendFound({ send_id: SID, state: 'failed', recipients: [] })!)).toBe(false);
    expect(sendUnknown(parseSendFound({ send_id: SID, state: 'sent', unconfirmed: true, recipients: [] })!)).toBe(false);
    expect(parseSendFound({ send_id: SID, state: 'failed', unconfirmed: 'yes', recipients: [] })).toBeNull();
  });
});

describe('Check again finds the held send', () => {
  it('still submitting: read again by its key, never said as accepted; once it reads queued, it is', async () => {
    const user = userEvent.setup();
    const keys: string[] = [];
    let state = 'submitting';
    const d = await openNew(undefined, [byKey(keys, () => ({ state })), ...world({ send: 'lostApplied' })]);
    await fillAndSend(user, d);
    await waitFor(() => expect(within(d).getAllByText(strings['held.send']).length).toBeGreaterThan(0), WAIT);
    await user.click(within(d).getByRole('button', { name: strings['held.check'] }));
    // Check again's own read, then the read by the same key.
    await waitFor(() => expect(keys.length).toBeGreaterThanOrEqual(2), WAIT);
    expect(new Set(keys).size).toBe(1);
    expect(keys[0]).not.toBe('');
    await pause(300);
    expect(sentToast()).toBe(false);
    expect(screen.getByRole('dialog', { name: strings['compose.title'] })).toBeInTheDocument();
    expect(within(d).getByText(strings['compose.unsure'])).toBeInTheDocument();
    expect(isOn(sendBtn(d))).toBe(false);
    // It went on: the read by its key says so, and the drawer closes as after any accepted send.
    state = 'queued';
    const checks = within(d).getAllByRole('button', { name: /check again/i });
    await user.click(checks[checks.length - 1]!);
    await waitFor(() => expect(sentToast()).toBe(true), WAIT);
  });

  it('failed unconfirmed: unknown, the hold and its key stay and the draft is not given back', async () => {
    const user = userEvent.setup();
    const keys: string[] = [];
    const d = await openNew(undefined, [byKey(keys, () => ({ state: 'failed', unconfirmed: true })), ...world({ send: 'lostApplied' })]);
    await fillAndSend(user, d);
    await waitFor(() => expect(within(d).getAllByText(strings['held.send']).length).toBeGreaterThan(0), WAIT);
    await user.click(within(d).getByRole('button', { name: strings['held.check'] }));
    await waitFor(() => expect(keys.length).toBe(1), WAIT);
    await pause(400);
    // Still held: the band and its Check again, Send off, nothing said as sent or failed.
    expect(within(d).getAllByText(strings['held.send']).length).toBeGreaterThan(0);
    expect(isOn(sendBtn(d))).toBe(false);
    expect(sentToast()).toBe(false);
    // The same key is read again on the next check (the key was never freed).
    await user.click(within(d).getByRole('button', { name: strings['held.check'] }));
    await waitFor(() => expect(keys.length).toBe(2), WAIT);
    expect(keys[1]).toBe(keys[0]);
  });

  it('an accepted send read back by its key as failed unconfirmed stays unknown (the draft stays locked)', async () => {
    const user = userEvent.setup();
    const keys: string[] = [];
    const accepted = reply(routes.send, () => answers.ok({ send_id: SID, state: 'submitting', unconfirmed: false, recipients: [] }));
    const d = await openNew(undefined, [accepted, byKey(keys, () => ({ state: 'failed', unconfirmed: true }))]);
    await fillAndSend(user, d);
    await waitFor(() => expect(keys.length).toBeGreaterThanOrEqual(1), WAIT);
    await pause(400);
    expect(within(d).getByText(strings['compose.unsure'])).toBeInTheDocument();
    expect(isOn(sendBtn(d))).toBe(false);
    expect(sentToast()).toBe(false);
  });

  it('the send\'s own answer is failed unconfirmed (its key sent again later): read by its key, the draft stays locked', async () => {
    const user = userEvent.setup();
    const keys: string[] = [];
    const again = reply(routes.send, () => answers.ok({ send_id: SID, state: 'failed', unconfirmed: true, recipients: [] }));
    const d = await openNew(undefined, [again, byKey(keys, () => ({ state: 'failed', unconfirmed: true }))]);
    await fillAndSend(user, d);
    await waitFor(() => expect(keys.length).toBeGreaterThanOrEqual(1), WAIT);
    await pause(400);
    expect(within(d).getByText(strings['compose.unsure'])).toBeInTheDocument();
    expect(isOn(sendBtn(d))).toBe(false);
    expect(sentToast()).toBe(false);
  });

  // Accepted is not sent: the page's band says the state the send is in, as the open drawer does.
  it.each([
    ['sent', 'held.sentProved', 'ok'],
    ['queued', 'compose.sentQueued', 'ok'],
    ['held', 'compose.sentHeld', 'warn'],
    ['bounced', 'compose.sentUnread', 'warn'],
  ] as const)('with its form closed, one that is %s is said as that', async (state, words, tone) => {
    const user = userEvent.setup();
    const d = await openNew(undefined, [byKey([], () => ({ state })), ...world({ send: 'lostApplied' })]);
    await fillAndSend(user, d);
    await waitFor(() => expect(within(d).getAllByText(strings['held.send']).length).toBeGreaterThan(0), WAIT);
    await user.click(within(d).getByRole('textbox', { name: strings['compose.subject'] }));
    await user.keyboard('{Escape}');
    await user.click(await within(d).findByRole('button', { name: 'Discard' }, WAIT));
    await waitFor(() => expect(d).not.toBeInTheDocument(), WAIT);
    await user.click((await screen.findAllByRole('button', { name: strings['held.check'] }, WAIT))[0]!);
    await waitFor(() => expect(log.toasts.filter((x) => x.id === 'mail-send-proved')).toMatchObject([{ title: strings[words], tone }]), WAIT);
  });
});

describe('Turn off outgoing filter changes that switch alone', () => {
  it('an incoming switch changed elsewhere since the band appeared is never written back', async () => {
    const user = userEvent.setup();
    const bodies: unknown[] = [];
    let reads = 0;
    let inOn = true;
    const read = reply(routes.aiFilter, () => {
      reads++;
      return answers.ok({ mailbox_id: MB_MAIN, enabled_in: inOn, enabled_out: true, model: 'hoody-ai/hoody-free', rules_in: '', rules_out: '', strict_mode: false, updated_at: NOW });
    });
    const set = reply(routes.aiFilterSet, (r) => {
      bodies.push(r.body);
      return answers.ok({ mailbox_id: MB_MAIN, enabled_in: inOn, enabled_out: false, model: 'hoody-ai/hoody-free', rules_in: '', rules_out: '', strict_mode: false, updated_at: NOW });
    });
    const d = await openNew('sendAiQuota', [set, read]);
    await fillAndSend(user, d);
    const off = await within(d).findByRole('button', { name: strings['compose.filterOff'] }, WAIT);
    await waitFor(() => expect(reads).toBeGreaterThanOrEqual(1), WAIT);
    await waitFor(() => expect(isOn(off)).toBe(true), WAIT);
    // Changed in Settings (another tab) after the band's read.
    inOn = false;
    await user.click(off);
    await waitFor(() => expect(bodies.length).toBe(1), WAIT);
    expect(bodies[0]).toEqual({ enabled_out: false });
  });

  it('a read of the filter that fails does not keep it from being turned off', async () => {
    const user = userEvent.setup();
    const bodies: unknown[] = [];
    let reads = 0;
    const read = reply(routes.aiFilter, () => { reads++; return answers.refused(500, 'SERVER_ERROR'); });
    const set = reply(routes.aiFilterSet, (r) => {
      bodies.push(r.body);
      return answers.ok({ mailbox_id: MB_MAIN, enabled_in: true, enabled_out: false, model: 'hoody-ai/hoody-free', rules_in: '', rules_out: '', strict_mode: false, updated_at: NOW });
    });
    const d = await openNew('sendAiQuota', [set, read]);
    await fillAndSend(user, d);
    const off = await within(d).findByRole('button', { name: strings['compose.filterOff'] }, WAIT);
    // The band's own read is refused, as every read is: nothing is known of the filter, and the button still works.
    await waitFor(() => expect(reads).toBeGreaterThanOrEqual(1), WAIT);
    await waitFor(() => expect(isOn(off)).toBe(true), WAIT);
    await user.click(off);
    await waitFor(() => expect(bodies).toEqual([{ enabled_out: false }]), WAIT);
    await waitFor(() => expect(within(d).queryByText(strings['send.blocked.ai_filter_quota'])).toBeNull(), WAIT);
  });

  it('one that may have gone through is settled by Check again in an email written later, where nothing was stopped', async () => {
    const user = userEvent.setup();
    const asked: string[] = [];
    const s = { on: true, fail: false, puts: 0 };
    const row = () => ({ mailbox_id: MB_MAIN, enabled_in: true, enabled_out: s.on, model: 'hoody-ai/hoody-free', rules_in: '', rules_out: '', strict_mode: false, updated_at: NOW });
    const read = reply(routes.aiFilter, (r) => { asked.push(r.path); return s.fail ? answers.refused(500, 'SERVER_ERROR') : answers.ok(row()); });
    // Stored, its answer lost, and the reads that would prove it fail too.
    const set = reply(routes.aiFilterSet, () => { s.puts++; s.on = false; s.fail = true; return answers.lost(); });
    const { router } = await renderPage(page, { path: '/mail?new=1', state: 'sendAiQuota', rules: [set, read] });
    const compose = () => screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    const first = await compose();
    await fillAndSend(user, first);
    const off = await within(first).findByRole('button', { name: strings['compose.filterOff'] }, WAIT);
    await waitFor(() => expect(isOn(off)).toBe(true), WAIT);
    await user.click(off);
    expect(await within(first).findByText(strings['held.setting'], undefined, WAIT)).toBeInTheDocument();
    // The draft is dropped (from a field: Escape on the button would only close its reason).
    await user.click(within(first).getByRole('textbox', { name: strings['compose.subject'] }));
    await user.keyboard('{Escape}');
    await user.click(await within(first).findByRole('button', { name: 'Discard' }, WAIT));
    await waitFor(() => expect(first).not.toBeInTheDocument(), WAIT);
    s.fail = false;
    asked.length = 0;
    await act(async () => { await router.navigate({ href: '/mail?new=1' } as never); });
    const later = await compose();
    expect(within(later).getByText(strings['held.setting'])).toBeInTheDocument();
    expect(within(later).queryByRole('button', { name: strings['compose.filterOff'] })).toBeNull();
    await user.click(within(later).getByRole('button', { name: strings['held.check'] }));
    await waitFor(() => expect(within(later).queryByText(strings['held.setting'])).toBeNull(), WAIT);
    // It was the read of that mailbox that said so; nothing was sent again.
    expect(asked.length).toBeGreaterThanOrEqual(1);
    expect(asked.every((p) => p.includes(MB_MAIN))).toBe(true);
    expect(s.puts).toBe(1);
  });
});

describe('a reply\'s fixed recipients', () => {
  it('the read-only To says the recipients are fixed', async () => {
    await renderPage(page, { path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    const to = await within(d).findByRole('group', { name: strings['compose.to'] }, WAIT);
    expect(strings['compose.replyFixed']).toBe('Recipients are fixed on a reply.');
    expect(to).toHaveAccessibleDescription(strings['compose.replyFixed']);
  });
});
