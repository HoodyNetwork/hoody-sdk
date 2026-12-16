// Forwarding: resuming a paused forwarding address reads the rules again (a rule it paused reads active
// at once, never "Address paused" until a refresh), and Confirm again on a complaint-paused address says a confirmation
// was requested, naming the address (as Resend does).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ toasts: [] as { title?: string; tone?: string }[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return { ...m, showToast: (c: { title?: string; tone?: string }) => { log.toasts.push(c); return 'toast-1'; } };
});

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const DEST = '6e0000000000000000000001';
const RULE = '6f0000000000000000000001';
const ADDR = 'ada@example.com';

/** One paused address (a bounce or a complaint) and a keep-a-copy rule it paused; the reads are counted. */
function world(state: 'paused_bounce' | 'paused_complaint', reads: { rules: number }) {
  let dest: string = state;
  return [
    reply(routes.destinations, () => answers.ok({ items: [{ id: DEST, address: ADDR, state: dest, pause_reason: dest === 'paused_bounce' ? 'bounce' : null, confirm_sends: 1, last_confirm_at: NOW - 3600, created_at: NOW - 7200, updated_at: NOW - 3600 }] })),
    reply(routes.fwdRules, () => {
      reads.rules++;
      const eff = dest === 'confirmed' ? 'active' : 'paused';
      return answers.ok({ items: [{ id: RULE, source_kind: 'mailbox', source_id: MB_MAIN, tag: null, destination_ids: [DEST], mode: 'keep_copy', filter: 'passed_checks', state: 'active', effective_state: eff, created_at: NOW - 7200, updated_at: NOW - 3600 }] });
    }),
    reply(routes.destinationResume, () => {
      dest = state === 'paused_bounce' ? 'confirmed' : 'pending';
      return answers.ok({ id: DEST, state: dest });
    }),
  ];
}

async function rowAction(rowText: string, action: string): Promise<void> {
  await waitFor(() => expect(screen.getAllByRole('row').some((r) => (r.textContent ?? '').includes(rowText))).toBe(true), WAIT);
  const row = screen.getAllByRole('row').find((r) => (r.textContent ?? '').includes(rowText))!;
  const inline = within(row).queryByRole('button', { name: action });
  if (inline) { await userEvent.click(inline); return; }
  await userEvent.click(within(row).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(action) }, WAIT));
}

beforeEach(() => { log.toasts.length = 0; });

describe('resuming a paused forwarding address', () => {
  it('Resume reads the rules again: the rule it paused no longer waits on the address', async () => {
    const reads = { rules: 0 };
    await renderPage(page, { path: '/mail/forwarding?tab=destinations', rules: world('paused_bounce', reads) });
    await rowAction(ADDR, strings['fwd.resume']);
    const before = reads.rules;
    await waitFor(() => expect(reads.rules).toBeGreaterThan(before), WAIT);
    // On the Rules tab the rule reads active at once.
    await userEvent.click(screen.getByRole('tab', { name: strings['fwd.tab.rules'] }));
    await waitFor(() => expect(screen.queryAllByText(strings['fwd.rule.waiting'])).toHaveLength(0), WAIT);
    cleanup();
  });

  it('Confirm again on a complaint-paused address says the confirmation was requested, naming the address', async () => {
    const reads = { rules: 0 };
    await renderPage(page, { path: '/mail/forwarding?tab=destinations', rules: world('paused_complaint', reads) });
    await rowAction(ADDR, strings['fwd.confirmAgain']);
    const want = strings['fwd.resent'].replace('{{address}}', ADDR);
    await waitFor(() => expect(log.toasts.map((x) => x.title)).toContain(want), WAIT);
    expect(log.toasts.find((x) => x.title === want)?.tone).toBe('ok');
    cleanup();
  });

  it('Resume on a bounce-paused address shows in its row and asks for no confirmation: no toast', async () => {
    const reads = { rules: 0 };
    await renderPage(page, { path: '/mail/forwarding?tab=destinations', rules: world('paused_bounce', reads) });
    await rowAction(ADDR, strings['fwd.resume']);
    await waitFor(() => expect(screen.getAllByText(strings['fwd.state.confirmed']).length).toBeGreaterThan(0), WAIT);
    expect(log.toasts).toEqual([]);
    cleanup();
  });
});
