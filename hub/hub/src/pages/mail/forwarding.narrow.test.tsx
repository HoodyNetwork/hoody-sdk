// Forwarding: a rule edit that only narrows what is forwarded (a destination taken off, the filter tightened) needs the
// manage right only, as the server decides it (ruleEditWidens); adding a destination or loosening the filter also needs
// the send right, and the editor says so instead of sending.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Core from '@core';
import { answers, reply } from '@core';
import { MB_MAIN } from './fixtures';
import { ruleEditWidens } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const h = vi.hoisted(() => ({ send: false }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, useCan: (name: string) => (name === 'mail.send' ? h.send : core.useCan(name)) };
});

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const D1 = '6e0000000000000000000001';
const D2 = '6e0000000000000000000002';
const RULE = '6f0000000000000000000001';

function world(ruleDests: string[], filter: 'passed_checks' | 'allowlist_only', sets: unknown[]) {
  const dest = (id: string, address: string) => ({ id, address, state: 'confirmed', pause_reason: null, confirm_sends: 1, last_confirm_at: NOW - 3600, created_at: NOW - 7200, updated_at: NOW - 3600 });
  return [
    reply(routes.destinations, () => answers.ok({ items: [dest(D1, 'ada@example.com'), dest(D2, 'bob@example.com')] })),
    reply(routes.fwdRules, () => answers.ok({ items: [{ id: RULE, source_kind: 'mailbox', source_id: MB_MAIN, tag: null, destination_ids: ruleDests, mode: 'keep_copy', filter, state: 'active', effective_state: 'active', created_at: NOW - 7200, updated_at: NOW - 3600 }] })),
    reply(routes.fwdRuleSet, (r) => { sets.push(r.body); return answers.ok({ id: RULE, state: 'active' }); }),
  ];
}

async function openEditor(): Promise<HTMLElement> {
  await waitFor(() => expect(screen.getAllByRole('row').some((r) => (r.textContent ?? '').includes('ada@hoody.email'))).toBe(true), WAIT);
  const row = screen.getAllByRole('row').find((r) => (r.textContent ?? '').includes('ada@hoody.email'))!;
  const inline = within(row).queryByRole('button', { name: strings['fwd.editRule'] });
  if (inline) await userEvent.click(inline);
  else {
    await userEvent.click(within(row).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
    const item = await screen.findByRole('menuitem', { name: new RegExp(strings['fwd.editRule']) }, WAIT);
    expect(item.getAttribute('aria-disabled')).not.toBe('true');
    await userEvent.click(item);
  }
  return screen.findByRole('dialog', undefined, WAIT);
}
const off = (el: HTMLElement): boolean => el.getAttribute('aria-disabled') === 'true' || (el as HTMLButtonElement).disabled === true;

afterEach(() => cleanup());

describe('ruleEditWidens mirrors the server', () => {
  const stored = { state: 'active', filter: 'passed_checks', destination_ids: [D1, D2] };
  it('taking a destination off, tightening the filter or changing the mode does not widen', () => {
    expect(ruleEditWidens(stored, { destination_ids: [D1] })).toBe(false);
    expect(ruleEditWidens(stored, { filter: 'allowlist_only' })).toBe(false);
    expect(ruleEditWidens(stored, { mode: 'forward_only' })).toBe(false);
    expect(ruleEditWidens(stored, {})).toBe(false);
  });
  it('a destination added, or the filter loosened, widens', () => {
    expect(ruleEditWidens({ ...stored, destination_ids: [D1] }, { destination_ids: [D1, D2] })).toBe(true);
    expect(ruleEditWidens({ ...stored, filter: 'allowlist_only' }, { filter: 'passed_checks' })).toBe(true);
  });
});

describe('editing a forwarding rule without the send right', () => {
  it('opens, and removing a destination saves', async () => {
    h.send = false;
    const sets: unknown[] = [];
    await renderPage(page, { path: '/mail/forwarding', rules: world([D1, D2], 'passed_checks', sets) });
    const dialog = await openEditor();
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'bob@example.com' }));
    const save = within(dialog).getByRole('button', { name: strings['hook.save'] });
    expect(off(save)).toBe(false);
    await userEvent.click(save);
    await waitFor(() => expect(sets).toEqual([{ destination_ids: [D1] }]), WAIT);
  });

  it('adding a destination is refused with the reason shown, and nothing is sent', async () => {
    h.send = false;
    const sets: unknown[] = [];
    await renderPage(page, { path: '/mail/forwarding', rules: world([D1], 'passed_checks', sets) });
    const dialog = await openEditor();
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'bob@example.com' }));
    const save = within(dialog).getByRole('button', { name: strings['hook.save'] });
    expect(off(save)).toBe(true);
    expect((save.getAttribute('title') ?? '') + (dialog.textContent ?? '')).toContain(strings['tok.send']);
    await userEvent.click(save);
    expect(sets).toEqual([]);
  });

  it('loosening the filter is refused', async () => {
    h.send = false;
    const sets: unknown[] = [];
    await renderPage(page, { path: '/mail/forwarding', rules: world([D1], 'allowlist_only', sets) });
    const dialog = await openEditor();
    await userEvent.click(within(dialog).getByRole('switch', { name: strings['fwd.filterAllow'] }));
    const save = within(dialog).getByRole('button', { name: strings['hook.save'] });
    expect(off(save)).toBe(true);
    expect((save.getAttribute('title') ?? '') + (dialog.textContent ?? '')).toContain(strings['tok.send']);
    expect(sets).toEqual([]);
  });

  it('tightening the filter saves', async () => {
    h.send = false;
    const sets: unknown[] = [];
    await renderPage(page, { path: '/mail/forwarding', rules: world([D1], 'passed_checks', sets) });
    const dialog = await openEditor();
    await userEvent.click(within(dialog).getByRole('switch', { name: strings['fwd.filterAllow'] }));
    const save = within(dialog).getByRole('button', { name: strings['hook.save'] });
    expect(off(save)).toBe(false);
    await userEvent.click(save);
    await waitFor(() => expect(sets).toEqual([{ filter: 'allowlist_only' }]), WAIT);
  });
});
