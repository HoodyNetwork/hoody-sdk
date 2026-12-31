// Small things that follow the plan and the reads:
//   - Empty trash reads the conversation list, the open conversation and the open email again (the deleted mail goes);
//   - a key told no counts sees a limit of 0 as "Not included", never "Unknown";
//   - the Home widget offers no Write an email on a plan whose daily sending limit is 0;
//   - Jump to leaves out what a key limited to one realm can never use even when the plan could not be read.
import { describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import type * as Core from '@core';
import { mailSummaryRoute, mailTable } from './data';
import { usageItems } from './fixtures';
import page from './page';
import { routes } from './routes';
import useMailSearchHide from './searchHide';
import strings from './strings.en.json';

const m = vi.hoisted(() => ({ pinned: null as string | null }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, useRealms: () => (m.pinned === null ? core.useRealms() : { selected: m.pinned, pinned: m.pinned, rows: null }) };
});

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);

describe('Empty trash', () => {
  it('reads the conversations, the open conversation and the open email again', () => {
    const reads = (mailTable.changes as Record<string, { reads?: readonly string[] }>).trashEmpty?.reads ?? [];
    expect(reads).toEqual(expect.arrayContaining(['messages', 'threads', 'thread', 'message']));
  });
});

describe('a limit of 0 without a count', () => {
  it('reads "Not included", never "Unknown"', async () => {
    const items = usageItems({ noUsed: true }).map((i) => ((i as { key: string }).key === 'max_throwaways' ? { key: 'max_throwaways', kind: 'count', max: 0 } : i));
    await renderPage(page, {
      path: '/mail/usage?all=1',
      rules: [reply(routes.usage, () => answers.ok({
        resets_at: NOW + 3600, items,
        sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
      }))],
    });
    const label = (await screen.findAllByText(strings['usage.label.max_throwaways'], undefined, WAIT))[0]!;
    const row = () => label.closest('[role="row"], dt, li, div')?.parentElement?.textContent ?? '';
    await waitFor(() => expect(row()).toContain(strings['usage.notIncluded']), WAIT);
    expect(row()).not.toContain(strings['usage.unknown']);
    cleanup();
  });
});

describe('the Home widget', () => {
  const widget = { ...page, load: () => import('./widget') };
  it('a daily sending limit of 0: no Write an email (New throwaway address stays)', async () => {
    await renderPage(widget, { rules: [reply(mailSummaryRoute, () => answers.ok({ data: {
      mailboxes: [{ id: '7b0000000000000000000001', address: 'ada@hoody.email', unread: { inbox: 3, held: 0, spam: 0 } }],
      unread_total: 3, sending_state: 'ok', forwarding_paused: false, domains_failing: 0, poll_seconds: 60, sends_today: 0, sends_max: 0,
    } }))] });
    await screen.findByRole('link', { name: strings['widget.throwaway'] }, WAIT);
    expect(screen.queryByRole('link', { name: strings['widget.compose'] })).toBeNull();
    cleanup();
  });
});

describe('Jump to without the plan', () => {
  const Probe = () => <output>{JSON.stringify(useMailSearchHide() ?? null)}</output>;
  const probe = { ...page, load: async () => ({ default: Probe }) };
  const now = (): { hide?: string[]; commands?: string[] } | null => JSON.parse(document.querySelector('output')?.textContent ?? 'null') as { hide?: string[]; commands?: string[] } | null;

  it('a key pinned to one realm whose plan read failed: Forwarding and Email webhooks are still left out', async () => {
    m.pinned = fixtureWorld.realms[0]!.id;
    await renderPage(probe, { state: 'realmKeyAnswers', rules: [reply(routes.usage, () => answers.refused(500, 'SERVER_ERROR'))] });
    await screen.findByText(/^(null|\{)/, undefined, WAIT);
    await waitFor(() => expect(now()?.commands ?? []).toEqual(expect.arrayContaining(['forwarding', 'hooks'])), WAIT);
    expect(now()?.hide).toEqual(expect.arrayContaining(['/forwarding', '/hooks']));
    m.pinned = null;
    cleanup();
  });
});
