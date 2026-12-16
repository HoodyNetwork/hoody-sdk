// Forwarding: resuming forwarding that is forward-only asks first (each email forwarded then goes to Trash here), naming
// where it forwards; pausing, and resuming a keep-a-copy rule, act at once.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const DEST = '6e0000000000000000000001';
const RULE = '6f0000000000000000000001';

function world(mode: 'forward_only' | 'keep_copy', ruleState: 'active' | 'paused', destState: 'confirmed' | 'paused_bounce', sets: unknown[]) {
  return [
    reply(routes.destinations, () => answers.ok({ items: [{ id: DEST, address: 'ada@example.com', state: destState, pause_reason: destState === 'confirmed' ? null : 'bounce', confirm_sends: 1, last_confirm_at: NOW - 3600, created_at: NOW - 7200, updated_at: NOW - 3600 }] })),
    reply(routes.fwdRules, () => answers.ok({ items: [{ id: RULE, source_kind: 'mailbox', source_id: MB_MAIN, tag: null, destination_ids: [DEST], mode, filter: 'passed_checks', state: ruleState, effective_state: ruleState, created_at: NOW - 7200, updated_at: NOW - 3600 }] })),
    reply(routes.fwdRuleSet, (r) => { sets.push(['rule', r.body]); return answers.ok({ id: RULE, state: 'active' }); }),
    reply(routes.destinationResume, (r) => { sets.push(['dest', r.body]); return answers.ok({ id: DEST, state: 'confirmed' }); }),
  ];
}

async function rowAction(rowText: string, action: string): Promise<void> {
  await waitFor(() => expect(screen.getAllByRole('row').some((r) => (r.textContent ?? '').includes(rowText))).toBe(true), WAIT);
  const row = screen.getAllByRole('row').find((r) => (r.textContent ?? '').includes(rowText));
  expect(row).toBeTruthy();
  const inline = within(row!).queryByRole('button', { name: action });
  if (inline) { await userEvent.click(inline); return; }
  await userEvent.click(within(row!).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(action) }, WAIT));
}

describe('resuming forward-only forwarding asks first', () => {
  it('a paused forward-only rule: Resume opens the confirm naming the destination; nothing is sent until Resume there', async () => {
    const sets: unknown[] = [];
    await renderPage(page, { path: '/mail/forwarding', rules: world('forward_only', 'paused', 'confirmed', sets) });
    await rowAction('ada@hoody.email', strings['fwd.resumeRule']);
    const dialog = await screen.findByRole('alertdialog', undefined, WAIT).catch(() => screen.findByRole('dialog', undefined, WAIT));
    expect(within(dialog).getByText(strings['fwd.resumeOnlyTitle'].replace('{{name}}', 'ada@example.com'))).toBeTruthy();
    expect(within(dialog).getByText(strings['fwd.resumeOnlyBody'])).toBeTruthy();
    expect(sets).toEqual([]);
    await userEvent.click(within(dialog).getByRole('button', { name: strings['fwd.resume'] }));
    await waitFor(() => expect(sets).toEqual([['rule', { state: 'active' }]]), WAIT);
    cleanup();
  });

  it('a paused keep-a-copy rule resumes at once, with no confirm', async () => {
    const sets: unknown[] = [];
    await renderPage(page, { path: '/mail/forwarding', rules: world('keep_copy', 'paused', 'confirmed', sets) });
    await rowAction('ada@hoody.email', strings['fwd.resumeRule']);
    await waitFor(() => expect(sets).toEqual([['rule', { state: 'active' }]]), WAIT);
    expect(screen.queryByText(strings['fwd.resumeOnlyBody'])).toBeNull();
    cleanup();
  });

  it('a paused destination an active forward-only rule uses: Resume asks first', async () => {
    const sets: unknown[] = [];
    await renderPage(page, { path: '/mail/forwarding?tab=destinations', rules: world('forward_only', 'active', 'paused_bounce', sets) });
    await rowAction('ada@example.com', strings['fwd.resume']);
    await screen.findByText(strings['fwd.resumeOnlyBody'], undefined, WAIT);
    expect(sets).toEqual([]);
    cleanup();
  });

  it('a paused destination cannot be resumed while the rules are still being read, and says so', async () => {
    const sets: unknown[] = [];
    const [dest] = world('forward_only', 'active', 'paused_bounce', sets);
    const never = reply(routes.fwdRules, () => new Promise<never>(() => undefined));
    await renderPage(page, { path: '/mail/forwarding?tab=destinations', rules: [dest!, never] });
    await waitFor(() => expect(screen.getAllByRole('row').some((r) => (r.textContent ?? '').includes('ada@example.com'))).toBe(true), WAIT);
    const row = screen.getAllByRole('row').find((r) => (r.textContent ?? '').includes('ada@example.com'))!;
    const inline = within(row).queryByRole('button', { name: strings['fwd.resume'] });
    const target = inline ?? (await (async () => {
      await userEvent.click(within(row).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
      return screen.findByRole('menuitem', { name: new RegExp(strings['fwd.resume']) }, WAIT);
    })());
    expect(target.getAttribute('aria-disabled')).toBe('true');
    expect(document.body.textContent ?? '').toContain(strings['fwd.rulesReading']);
    expect(sets).toEqual([]);
    cleanup();
  });

  it('if the rules could not be read, Resume on a destination asks first, saying so', async () => {
    const sets: unknown[] = [];
    const [dest, , , resume] = world('forward_only', 'active', 'paused_bounce', sets);
    const failed = reply(routes.fwdRules, () => answers.refused(500, 'SERVER_ERROR'));
    await renderPage(page, { path: '/mail/forwarding?tab=destinations', rules: [dest!, failed, resume!] });
    await rowAction('ada@example.com', strings['fwd.resume']);
    const dialog = await screen.findByRole('alertdialog', undefined, WAIT).catch(() => screen.findByRole('dialog', undefined, WAIT));
    expect(within(dialog).getByText(strings['fwd.resumeUnreadBody'])).toBeTruthy();
    expect(sets).toEqual([]);
    await userEvent.click(within(dialog).getByRole('button', { name: strings['fwd.resume'] }));
    await waitFor(() => expect(sets.length).toBe(1), WAIT);
    cleanup();
  });
});
