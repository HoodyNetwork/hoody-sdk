// Mailbox settings follow the plan and the key's send right before a press, as the API does:
//   - the AI filter's Test is off when the plan has no AI filter (the API refuses the test then);
//   - a save that changes what the outgoing filter does needs a key that may send; one of the incoming settings does not;
//   - the plus-addressing switch stays off when the plan leaves plus addressing out (turning it off stays possible).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Core from '@core';
import { answers, reply } from '@core';
import { MB_MAIN, usageItems } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const gate = vi.hoisted(() => ({ send: true }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  const can = core.useCan as (cap: string) => boolean;
  return { ...core, useCan: (cap: string) => (cap === 'mail.send' ? gate.send : can(cap)) };
});
beforeEach(() => { gate.send = true; });

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);

/** A usage answer with these features turned off by the plan. */
const usageOff = (...off: string[]) => reply(routes.usage, () => answers.ok({
  tier: 'paid', resets_at: NOW + 3600,
  items: usageItems().map((i) => (off.includes(String(i.key)) ? { ...i, allowed: false } : i)),
  sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
}));
const filter = (o: Record<string, unknown>) => reply(routes.aiFilter, () => answers.ok({ mailbox_id: MB_MAIN, enabled_in: false, enabled_out: false, model: 'hoody-ai/hoody-free', rules_in: '', rules_out: '', strict_mode: false, updated_at: null, ...o }));
const PATH = `/mail/addresses/${MB_MAIN}?section=filter`;

describe('the AI filter section follows the plan and the send right', () => {
  it('Test is off with the plan sentence when the plan has no AI filter', async () => {
    await renderPage(page, { path: PATH, rules: [usageOff('ai_filter_allowed'), filter({})] });
    await screen.findByRole('button', { name: strings['aifilter.test'] }, WAIT);
    const test = () => screen.getByRole('button', { name: strings['aifilter.test'] });
    await waitFor(() => expect(test()).toHaveAccessibleDescription(strings['ent.ai_filter_allowed.off']), WAIT);
    expect(test().getAttribute('aria-disabled')).toBe('true');
    cleanup();
  });

  it('Test stays available on a plan with the AI filter', async () => {
    await renderPage(page, { path: PATH, rules: [filter({})] });
    await screen.findByRole('button', { name: strings['aifilter.test'] }, WAIT);
    await waitFor(() => expect(screen.getByRole('button', { name: strings['aifilter.test'] }).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    expect(screen.getByRole('button', { name: strings['aifilter.test'] })).not.toHaveAccessibleDescription(strings['ent.ai_filter_allowed.off']);
    cleanup();
  });

  it('with the outgoing filter already on, a key that cannot send gets Save off with the send reason', async () => {
    gate.send = false;
    await renderPage(page, { path: PATH, rules: [filter({ enabled_out: true })] });
    const section = (await screen.findByRole('heading', { name: strings['aifilter.title'] }, WAIT)).closest('section') as HTMLElement;
    const rulesBox = await within(section).findByRole('textbox', { name: new RegExp(strings['aifilter.rulesOut']) }, WAIT);
    await userEvent.type(rulesBox, 'No ads');
    const save = await within(section).findByRole('button', { name: strings['box.save'] }, WAIT);
    await waitFor(() => expect(save).toHaveAccessibleDescription(strings['tok.send']), WAIT);
    expect(save.getAttribute('aria-disabled')).toBe('true');
    cleanup();
  });

  it('turning the outgoing filter off needs the send right too: Save is off with the reason, nothing is sent, and Discard turns it back on', async () => {
    gate.send = false;
    const bodies: unknown[] = [];
    const set = reply(routes.aiFilterSet, (r) => { bodies.push(r.body); return answers.refused(403, 'FORBIDDEN'); });
    await renderPage(page, { path: PATH, rules: [set, filter({ enabled_out: true })] });
    const section = (await screen.findByRole('heading', { name: strings['aifilter.title'] }, WAIT)).closest('section') as HTMLElement;
    const out = () => within(section).getByRole('switch', { name: strings['aifilter.out'] });
    await waitFor(() => expect(out()).toBeChecked(), WAIT);
    await userEvent.click(out());
    await waitFor(() => expect(out()).not.toBeChecked(), WAIT);
    const save = await within(section).findByRole('button', { name: strings['box.save'] }, WAIT);
    await waitFor(() => expect(save).toHaveAccessibleDescription(strings['tok.send']), WAIT);
    expect(save.getAttribute('aria-disabled')).toBe('true');
    await userEvent.click(save);
    expect(bodies).toEqual([]);
    await userEvent.click(within(section).getByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(out()).toBeChecked(), WAIT);
    expect(bodies).toEqual([]);
    cleanup();
  });

  it('the incoming rules never need the send right, also with the outgoing filter on', async () => {
    gate.send = false;
    const bodies: unknown[] = [];
    const set = reply(routes.aiFilterSet, (r) => {
      bodies.push(r.body);
      return answers.ok({ mailbox_id: MB_MAIN, enabled_in: false, enabled_out: true, model: 'hoody-ai/hoody-free', rules_in: 'Keep receipts', rules_out: '', strict_mode: false, updated_at: NOW });
    });
    await renderPage(page, { path: PATH, rules: [set, filter({ enabled_out: true })] });
    const section = (await screen.findByRole('heading', { name: strings['aifilter.title'] }, WAIT)).closest('section') as HTMLElement;
    await userEvent.type(await within(section).findByRole('textbox', { name: new RegExp(strings['aifilter.rulesIn']) }, WAIT), 'Keep receipts');
    await userEvent.click(await within(section).findByRole('button', { name: strings['box.save'] }, WAIT));
    await waitFor(() => expect(bodies).toEqual([{ rules_in: 'Keep receipts' }]), WAIT);
    cleanup();
  });
});

describe('the plus-addressing switch follows the plan', () => {
  const box = (plus: boolean) => reply(routes.mailbox, () => answers.ok({
    id: MB_MAIN, address: 'ada@hoody.email', display_name: 'Ada', signature_text: null, state: 'active', role: 'owner', unread: { inbox: 0, held: 0, spam: 0 },
    storage: { used_bytes: 1_000, max_bytes: 1024 * 1024 * 1024, as_of: null }, plus_addressing: plus, created_at: 1_700_000_000, retention_days: 'none', trash_days: 30, realm_ids: [], project_id: null, pgp_encrypt_fingerprint: null, revision: 1,
  }));
  const plusSwitch = async () => screen.findByRole('switch', { name: strings['box.plus'] }, WAIT);

  it('off on a plan without it: the switch is off with the plan sentence', async () => {
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=identity`, rules: [usageOff('plus_addressing_allowed'), box(false)] });
    const sw = await plusSwitch();
    await waitFor(() => expect(sw).toBeDisabled(), WAIT);
    expect(sw).toHaveAccessibleDescription(strings['ent.plus_addressing_allowed.off']);
    expect(within(sw.closest('[data-sg-row]') ?? document.body).getAllByText(strings['ent.plus_addressing_allowed.off']).length).toBeGreaterThan(0);
    cleanup();
  });

  it('on, on a plan without it: it can still be turned off', async () => {
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=identity`, rules: [usageOff('plus_addressing_allowed'), box(true)] });
    const sw = await plusSwitch();
    await waitFor(() => expect(sw).toBeChecked(), WAIT);
    expect(sw).not.toBeDisabled();
    cleanup();
  });
});
