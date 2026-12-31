// A key test belongs to the computer and realm it was pressed on: an answer that comes stale (the page moved
// on) leaves no "Testing" row behind, and the section drawn for another computer shows neither the old result nor its
// busy state. Drawn by the page itself (view.tsx, through the router), so the key it gives the section is the
// production one; only the test's answer is held here.
import { capture, chooseComputer, fixtureWorld } from '@core';
import { act, renderPage, screen, waitFor, within } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from '../data';
import page from '../page';
import strings from '../strings.en.json';
import type { Settled } from '../types';

const SLOW = { timeout: 5000 };
const held = vi.hoisted(() => ({ answer: null as ((r: Settled<unknown>) => void) | null }));

vi.mock('../data', async (orig) => {
  const real = await orig<typeof Data>();
  const { useMemo } = await import('react');
  const { useCurrentComputer } = await import('@core');
  return {
    ...real,
    // The fixture computer read names one computer whatever is chosen: here it follows core's choice, as the live read
    // does, so the page's own key (view.tsx: computer and realm) moves with a switch.
    useComputer: () => {
      const q = real.useComputer();
      const id = useCurrentComputer()?.container.id;
      return useMemo(() => (q.data && id ? { ...q, data: { ...q.data, id } } : q), [q, id]);
    },
    // The page's own api, with the key test's answer held until the test gives it.
    useAiApi: () => {
      const api = real.useAiApi();
      return useMemo(() => ({ ...api, authTest: () => new Promise<Settled<unknown>>((r) => { held.answer = r; }) }), [api]);
    },
  };
});

/** OpenAI's tile in the Accounts block. */
const openAi = async (): Promise<HTMLElement> => (await screen.findByText('OpenAI', { selector: 'strong' }, SLOW)).closest('li')!;

async function pressTest() {
  // The tile stands before the accounts are read; its menu comes with the key.
  await userEvent.click(await within(await openAi()).findByRole('button', { name: 'More actions' }, SLOW));
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['acc.act.test'] }));
}

beforeAll(async () => {
  await import('../tab');
}, 120_000);
beforeEach(() => { held.answer = null; });

describe('Accounts: a key test is bound to its computer', () => {
  it('a stale answer leaves no Testing state', async () => {
    await renderPage(page, { path: '/ai/models' });
    act(() => chooseComputer(fixtureWorld.computers.find((c) => c.name === 'atlas')!));
    await pressTest();
    expect(await screen.findByText(strings['acc.testing'], undefined, SLOW)).toBeInTheDocument();
    await act(async () => { held.answer!({ ok: false, err: { kind: 'stale', code: '', status: 0, retryAfter: null, details: {} } } as never); });
    await waitFor(() => expect(screen.queryByText(strings['acc.testing'])).toBeNull(), SLOW);
  });

  it('another computer shows neither the busy state nor the late result of the first', async () => {
    const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
    // Another computer of the same realm (the page's realm stays the one shown).
    const other = fixtureWorld.computers.find((c) => c.name !== 'atlas' && c.realm_ids[0] === atlas.realm_ids[0])!;
    await renderPage(page, { path: '/ai/models' });
    act(() => chooseComputer(atlas));
    await pressTest();
    expect(await screen.findByText(strings['acc.testing'], undefined, SLOW)).toBeInTheDocument();
    await act(async () => { chooseComputer(other); });
    // Core shows the other computer, and the page its accounts.
    expect(capture().target?.container.id).toBe(other.id);
    await openAi();
    await waitFor(() => expect(screen.queryByText(strings['acc.testing'])).toBeNull(), SLOW);
    await act(async () => { held.answer!({ ok: true, body: { check: 'valid' } }); });
    expect(screen.queryByText(strings['acc.testValid'])).toBeNull();
    expect(screen.queryByText(strings['acc.testing'])).toBeNull();
  });
});
