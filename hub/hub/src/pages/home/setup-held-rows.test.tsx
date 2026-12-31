// Vitest: Home's held setup band is never without an action. A lock holding two sends this page may free (which the
// account-wide lock does not make today) is stood in for by the retry hook answering a second hold token ahead of
// core's: the band shows one send with its own warned Stop tracking; once that one is freed the other takes the band
// with its own, and freeing it ends the hold.
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { heldChanges } from '@core';
import kitStates from '@kit/states/strings.en.json';
import { resetActionHolds } from './data';
import type * as Data from './data';
import { resetFixtureServer, sent } from './fixtures';
import page from './page';
import strings from './strings.en.json';
import './testWaits';

vi.mock('./door', () => ({ withoutServer: () => false })); // the setup itself, behind the closed door (door.ts)

const GHOST = 'h-second-row';
const ghostFreed: string[] = [];
vi.mock('./data', async (orig) => {
  const m = await orig<typeof Data>();
  return {
    ...m,
    useRetrySetup: (...a: Parameters<typeof m.useRetrySetup>) => {
      const r = m.useRetrySetup(...a);
      const [ghost, setGhost] = useState(true);
      if (!ghost || r.holds.length !== 1) return r;
      return {
        ...r,
        holds: [GHOST, ...r.holds],
        dismiss: async (h: string) => {
          if (h !== GHOST) return r.dismiss(h);
          ghostFreed.push(h);
          setGhost(false);
          return true;
        },
      };
    },
  };
});

afterEach(() => {
  resetActionHolds();
  resetFixtureServer();
  sent.retry = 0;
});

describe('home: every held setup send has its own Stop tracking', () => {
  it('two held sends of one lock: one band at a time, each with its warned Stop tracking, freeing each in turn', async () => {
    sent.retry = 0;
    await renderPage(page, { state: 'heldClaimLost', realm: 'all' });
    await userEvent.click(await screen.findByRole('button', { name: strings['setup.heldClaim.claim'] }));
    await waitFor(() => expect(heldChanges('setup.retry')).toHaveLength(1));
    expect(await screen.findByText(strings['setup.retryUnclear'])).toBeInTheDocument();
    // The first send shown is the stand-in: its own Stop tracking frees it, and core's send stays held.
    await userEvent.click(screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
    await userEvent.click(await screen.findByRole('button', { name: strings['setup.dismiss.confirm'] }));
    await waitFor(() => expect(ghostFreed).toEqual([GHOST]));
    expect(heldChanges('setup.retry')).toHaveLength(1);
    // Core's send takes the band, again with its own Stop tracking, which ends the hold.
    expect(await screen.findByText(strings['setup.retryUnclear'])).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: kitStates['err.stopTracking'] }));
    await userEvent.click(await screen.findByRole('button', { name: strings['setup.dismiss.confirm'] }));
    await waitFor(() => expect(heldChanges('setup.retry')).toHaveLength(0));
    expect(screen.queryByText(strings['setup.retryUnclear'])).toBeNull();
    expect(sent.retry).toBe(1);
  });
});
