// A key pinned to one realm: the page never asks for the account-wide settings (core refuses them unsent on such a
// key), offers no account-wide screens, and shows limits without used counts.
import { describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { fixtureWorld } from '@core';
import type * as Core from '@core';
import { served } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const REALM = fixtureWorld.realms[0]!.id;

vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, useRealms: () => ({ selected: REALM, pinned: REALM, rows: null }) };
});

describe('a key pinned to one realm', () => {
  it('never reads the account settings, hides Webhooks and Forwarding, and shows no used counts', async () => {
    served.account = 0;
    await renderPage(page, { state: 'realmKeyAnswers', path: '/mail/usage' });
    await waitFor(() => expect(screen.getAllByText(strings['usage.card.addresses']).length).toBeGreaterThan(0), { timeout: 5000 });
    expect(screen.queryByRole('link', { name: strings['tab.hooks'] })).toBeNull();
    expect(screen.queryByRole('link', { name: strings['tab.forwarding'] })).toBeNull();
    expect(screen.queryByText(/\d+ of \d+/)).toBeNull();
    expect(served.account).toBe(0);
    cleanup();
  });
});
