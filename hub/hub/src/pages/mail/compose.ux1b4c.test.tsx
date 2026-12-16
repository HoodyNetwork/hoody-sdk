// Compose: a typed outside address, the outgoing filter switch, and a recovered send's block band.
//   - under Hoody-only sending, an outside address still being typed (it counts and goes) is said
//     under its field, as a chip is.
//   - Turn off outgoing filter sends only the two switches (never the cached model and rules), and its
//     proof checks only that the outgoing filter reads off.
//   - Check again's send-by-key proof keeps the send's id, so a recovered send blocked by the AI
//     filter allowance gets the Turn off outgoing filter band, not the generic one.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, api, newKey, reply, type FixtureRule } from '@core';
import { mailTable, proofOf } from './data';
import { MB_MAIN, MB_WORK, usageItems, world } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());

const NOW = Math.floor(Date.now() / 1000);
const sendBtn = (d: HTMLElement) => within(d).getByRole('button', { name: strings['compose.send'] });
const isOn = (b: HTMLElement) => b.getAttribute('aria-disabled') !== 'true' && !b.hasAttribute('disabled');
const internalOnly = reply(routes.usage, () => answers.ok({
  tier: 'paid', resets_at: NOW + 3600, items: usageItems({ mode: 'internal_only' }), sending: { mode: 'internal_only', state: 'ok', external_available: true },
  forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
}));
async function openNew(state?: string, rules?: readonly FixtureRule[]): Promise<HTMLElement> {
  await renderPage(page, { path: '/mail?new=1', ...(state ? { state } : {}), ...(rules ? { rules } : {}) });
  return screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
}
async function fillNew(user: ReturnType<typeof userEvent.setup>, d: HTMLElement): Promise<void> {
  await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'bob@example.test{Enter}');
  await user.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hi');
  await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Hello');
}

describe('a typed outside address under Hoody-only sending', () => {
  it.each([
    ['To', 'compose.to', null],
    ['Cc', 'compose.cc', 'compose.addCc'],
    ['Bcc', 'compose.bcc', 'compose.addBcc'],
  ] as const)('%s: an outside address still being typed is said under the field, as a chip is', async (_f, field, open) => {
    const user = userEvent.setup();
    const d = await openNew(undefined, [internalOnly]);
    if (open) await user.click(within(d).getByRole('button', { name: strings[open] }));
    await user.type(await within(d).findByRole('textbox', { name: strings[field] }, WAIT), 'bob@example.test');
    expect(await within(d).findByText(strings['compose.outsideMark'], undefined, WAIT)).toBeInTheDocument();
  });

  it('a typed Hoody address is not marked', async () => {
    const user = userEvent.setup();
    const d = await openNew(undefined, [internalOnly]);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'friend@hoody.email');
    // It counts (the summary has it), and it is no outside address.
    await waitFor(() => expect(within(d).getByText(/^1 of /)).toBeInTheDocument(), WAIT);
    await new Promise((r) => setTimeout(r, 200));
    expect(within(d).queryByText(strings['compose.outsideMark'])).toBeNull();
  });
});

describe('Turn off outgoing filter', () => {
  it('sends only enabled_in and enabled_out:false (the model and rules set elsewhere are kept)', async () => {
    const user = userEvent.setup();
    const bodies: unknown[] = [];
    const set = reply(routes.aiFilterSet, (r) => {
      bodies.push(r.body);
      return answers.ok({ mailbox_id: MB_MAIN, enabled_in: true, enabled_out: false, model: 'hoody-ai/other', rules_in: 'Changed elsewhere', rules_out: 'x', strict_mode: true, updated_at: NOW });
    });
    const read = reply(routes.aiFilter, () => answers.ok({ mailbox_id: MB_MAIN, enabled_in: true, enabled_out: true, model: 'hoody-ai/hoody-free', rules_in: 'Keep receipts', rules_out: 'No ads', strict_mode: false, updated_at: NOW }));
    const d = await openNew('sendAiQuota', [set, read]);
    await fillNew(user, d);
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    const off = await within(d).findByRole('button', { name: strings['compose.filterOff'] }, WAIT);
    await waitFor(() => expect(isOn(off)).toBe(true), WAIT);
    await user.click(off);
    await waitFor(() => expect(bodies.length).toBe(1), WAIT);
    expect(bodies[0]).toEqual({ enabled_in: true, enabled_out: false });
    await waitFor(() => expect(within(d).queryByText(strings['send.blocked.ai_filter_quota'])).toBeNull(), WAIT);
  });

  it('its proof reads only the outgoing switch of that mailbox', () => {
    const ch = mailTable.changes?.aiFilterOutOff as { identity?: (v: unknown) => unknown; proves?: (i: unknown, a: readonly (readonly unknown[])[]) => unknown } | undefined;
    expect(ch?.identity).toBeTypeOf('function');
    expect(ch?.proves).toBeTypeOf('function');
    const id = ch!.identity!({ mb: MB_MAIN, enabledIn: true });
    const row = (of: string, enabledOut: boolean) => ({ of, enabledIn: false, enabledOut, model: 'any/other', rulesIn: 'changed', rulesOut: 'changed', strict: true });
    expect(ch!.proves!(id, [[row(MB_MAIN, false)]])).toBe('applied');
    expect(ch!.proves!(id, [[row(MB_MAIN, true)]])).toBeUndefined();
    expect(ch!.proves!(id, [[row(MB_WORK, false)]])).toBeUndefined();
  });
});

describe('Check again by the key keeps the send id', () => {
  it('the send-by-key proof records the id it found', async () => {
    const key = newKey();
    await renderPage(page, { state: 'sendLanded' });
    try {
      await api(routes.send, { params: { id: MB_MAIN }, body: { to: ['bob@example.test'], cc: [], bcc: [], subject: 'Hello', text: 'Hi' } as never, idem: key, recovers: true });
    } catch {
      // the answer never came: what Check again is for
    }
    const seen: { state?: string; id?: string } = {};
    expect(await proofOf('send', { key, identity: { mb: MB_MAIN, draft: 'd1' } }, seen as never)!()).toBe('applied');
    expect(seen.state).toBe('queued');
    expect(seen.id).toMatch(/^[0-9a-f]{24}$/);
  });

  it('a lost answer, recovered as blocked by the AI filter allowance: the owner gets Turn off outgoing filter', async () => {
    const user = userEvent.setup();
    const d = await openNew(undefined, world({ send: 'lostApplied', aiQuota: true }));
    await fillNew(user, d);
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect(within(d).getAllByText(strings['held.send']).length).toBeGreaterThan(0), WAIT);
    await user.click(within(d).getByRole('button', { name: strings['held.check'] }));
    expect(await within(d).findByText(strings['send.blocked.ai_filter_quota'], undefined, WAIT)).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: strings['compose.filterOff'] })).toBeInTheDocument();
    expect(within(d).queryByText(strings['compose.blocked.other'])).toBeNull();
  });
});
