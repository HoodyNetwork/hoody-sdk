// Vitest: a poll of a pending reservation that core says ends the poll (pollStops: here 403 ACCOUNT_BANNED) arms no
// further cycle. The view is suspended by that refusal and stays so; it never reads the reservation again every
// interval for as long as it is open. A new walk (Refresh, another context) polls again.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, waitFor } from '@app/testing';
import { commerce } from '@core';
import type * as Core from '@core';
import page from '../page';
import strings from '../strings.en.json';
import { reservationsChanged } from './data';

const fx = vi.hoisted(() => ({ cycles: 0 }));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  const c = real.commerce;
  return {
    ...real,
    commerce: { ...c, pollReservations: (...a: Parameters<typeof c.pollReservations>) => (fx.cycles++, c.pollReservations(...a)) },
  };
});

describe('a reservation poll refused as suspended', () => {
  const { intervalMs } = commerce.RES;
  afterEach(() => {
    commerce.RES.intervalMs = intervalMs;
    fx.cycles = 0;
  });

  it('ends the poll: no cycle after the refusal, however long the view stays open', async () => {
    commerce.RES.intervalMs = 50;
    await renderPage(page, { path: '/billing?view=servers&sel=l01', state: 'servers-res-poll-banned' });
    expect(await screen.findByText(strings['band.suspendedTitle'], undefined, { timeout: 20000 })).toBeInTheDocument();
    await waitFor(() => expect(fx.cycles).toBeGreaterThan(0));
    const after = fx.cycles;
    // Ten intervals and more: a poll that re-arms would have run again several times.
    await new Promise((r) => setTimeout(r, 600));
    expect(fx.cycles).toBe(after);
    // A new walk (a reservation bought here, Refresh) polls again: one cycle, refused again, and stopped again.
    act(() => reservationsChanged());
    await waitFor(() => expect(fx.cycles).toBeGreaterThan(after));
    const again = fx.cycles;
    await new Promise((r) => setTimeout(r, 600));
    expect(fx.cycles).toBe(again);
  });
});
