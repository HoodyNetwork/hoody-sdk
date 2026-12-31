// A stopped computer in Ask: where its server ended (the row says stopped and server_expired) nothing can start it, so no Start is
// offered and none is sent; where a Start was refused, the dock says that it could not start, and Start stays to press again.
import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootFixtureCore, chooseComputer, fixtureWorld, queryClient } from '@core';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { ShellDataProvider, type ShellComputer, type ShellData } from '../shell/context';
import { AskPanel } from './AskPanel';
import type { AgentIO } from './data';
import { AskEngine, resetSignHoldsForTests, type Slot, type Snapshot } from './engine';
import { FakeAgent, manualClock } from './fake';
import { allEngines, resetRegistryForTests } from './registry';
import { computerOf, reachLine } from './source';
import strings from './strings.en.json';

const says = (k: 'ask.stopped' | 'ask.expired' | 'ask.startFailed' | 'ask.start') => strings[k].replace('{{computer}}', 'atlas');

describe('the engine', () => {
  const ACCOUNT = '64f0ada00000000000000001', REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
  const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
  beforeEach(() => { resetSignHoldsForTests(); });

  async function stopped(row: Record<string, unknown>, code = 'conflict') {
    const clock = manualClock();
    const agent = new FakeAgent({ account: ACCOUNT, pace: 10, realms: [REALM], computerStatus: 'stopped', health: 'lost' }, clock);
    const io: AgentIO = agent;
    io.computer = (id) => Promise.resolve({ data: { id, status: 'stopped', realm_ids: [REALM], ...row } });
    const start = vi.fn(() => Promise.reject({ status: 409, code }));
    io.start = start;
    const eng = new AskEngine(slot, io, { read: () => ({ v: 1, a: {} }), write: () => undefined }, clock);
    const flush = async (ms: number): Promise<void> => {
      for (let left = ms; left >= 0; left -= 10) { clock.run(10); for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } }
    };
    eng.open();
    await flush(5000);
    return { eng, start, flush };
  }

  it('its server ended: the band says expired, and a Start sends nothing', async () => {
    const t = await stopped({ server_expired: true });
    expect(t.eng.getSnapshot()).toMatchObject({ phase: 'ready', band: { k: 'stopped', expired: true } });
    t.eng.startComputer();
    await t.flush(100);
    expect(t.start).not.toHaveBeenCalled();
    const s = t.eng.getSnapshot();
    expect(s).toMatchObject({ starting: false, band: { k: 'stopped', expired: true } });
    expect(computerOf(s)).toEqual({ computer: { k: 'stopped', expired: true } });
    expect(reachLine(s, 'atlas')).toMatchObject({ text: says('ask.expired') });
    t.eng.end();
  });

  it('only stopped: a Start is sent, as before', async () => {
    const t = await stopped({ server_expired: false });
    expect(t.eng.getSnapshot().band).toEqual({ k: 'stopped' });
    t.eng.startComputer();
    await t.flush(100);
    expect(t.start).toHaveBeenCalledTimes(1);
    expect(t.eng.getSnapshot().band).toEqual({ k: 'stopped', refused: true });
    t.eng.end();
  });

  it('its server ended after Ask read the computer: the refused Start says so, and none is sent again', async () => {
    const t = await stopped({ server_expired: false }, 'COMPUTER_EXPIRED');
    t.eng.startComputer();
    await t.flush(100);
    expect(t.eng.getSnapshot()).toMatchObject({ starting: false, band: { k: 'stopped', expired: true } });
    t.eng.startComputer();
    await t.flush(100);
    expect(t.start).toHaveBeenCalledTimes(1);
    t.eng.end();
  });

  it.each([{ notSent: true }, { notApplied: true }])('a refusal of the Hub itself, without a status (%j): said at once, never "Starting"', async (proof) => {
    const t = await stopped({ server_expired: false });
    t.start.mockImplementationOnce(() => Promise.reject({ kind: 'not_sent', code: 'TOKEN_SESSION_REFUSED', ...proof }));
    t.eng.startComputer();
    await t.flush(100);
    expect(t.eng.getSnapshot()).toMatchObject({ starting: false, band: { k: 'stopped', refused: true } });
    t.eng.end();
  });

  it('a Start whose answer got lost is waited for, as before', async () => {
    const t = await stopped({ server_expired: false });
    t.start.mockImplementationOnce(() => Promise.reject({ status: 0 }));
    t.eng.startComputer();
    await t.flush(100);
    expect(t.eng.getSnapshot()).toMatchObject({ starting: true, band: { k: 'starting' } });
    t.eng.end();
  });

  it('its server ends while the Start is waited for: the next read ends the wait and says expired', async () => {
    const row = { server_expired: false };
    const t = await stopped(row);
    t.start.mockImplementationOnce(() => Promise.resolve({}) as Promise<never>);
    t.eng.startComputer();
    await t.flush(100);
    expect(t.eng.getSnapshot().band).toEqual({ k: 'starting' });
    row.server_expired = true;
    await t.flush(5100);
    expect(t.eng.getSnapshot()).toMatchObject({ starting: false, band: { k: 'stopped', expired: true } });
    t.eng.end();
  });
});

describe('the dock', () => {
  const atlas = fixtureWorld.computers[0]!;
  beforeEach(() => { resetApproversForTests(); });
  afterEach(() => { cleanup(); resetRegistryForTests(); resetApproversForTests(); });

  it.each([
    [{ k: 'stopped' }, 'stopped', 'ask.stopped', true],
    [{ k: 'stopped', refused: true }, 'stopped', 'ask.startFailed', true],
    [{ k: 'stopped', expired: true }, 'stopped', 'ask.expired', false],
    // The computer list may know that the server ended before Ask reads the computer again.
    [{ k: 'stopped' }, 'expired', 'ask.expired', false],
    [{ k: 'stopped', refused: true }, 'expired', 'ask.expired', false],
  ] as [Snapshot['band'], ShellComputer['lifecycle'], 'ask.stopped' | 'ask.expired' | 'ask.startFailed', boolean][])('%j, in the list %s: its own words, and Start only where it can help', async (band, lifecycle, key, start) => {
    const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true, lifecycle }] as ShellData['computers'] };
    bootFixtureCore({});
    act(() => { chooseComputer(atlas); });
    const router = createRouter({ routeTree: createRootRoute({ component: AskPanel }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
    await act(async () => {
      render(<ShellDataProvider value={shell}><QueryClientProvider client={queryClient}><main id="hub-main"><RouterProvider router={router} /></main></QueryClientProvider></ShellDataProvider>);
      await router.load();
    });
    const eng = allEngines().find((e) => e.slot.computer === atlas.id)!;
    act(() => { (eng as unknown as { set: (p: Snapshot['phase'], o: Partial<Snapshot>) => void }).set('ready', { band, blocked: null }); });
    expect(screen.getByText(says(key))).toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: says('ask.start') })).toHaveLength(start ? 1 : 0);
    // The box under it promises to send only where the computer can come back.
    expect(screen.queryAllByText(strings['ask.sendsWhenReady'].replace('{{computer}}', 'atlas')).length > 0).toBe(start);
  });
});
