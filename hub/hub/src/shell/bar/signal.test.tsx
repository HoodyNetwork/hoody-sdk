// The chosen computer's signal as the bar reads it: whose server is asked, and when it is asked where this browser is.
import { act, cleanup, render } from '@testing-library/react';
import { render as inHub } from '../testing/inHub';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellComputer, type ShellData } from '../context';

const at = vi.hoisted(() => ({ servers: [] as string[], places: [] as [boolean, string][], place: undefined as unknown, answers: true, ip: '203.0.113.7', going: undefined as string | undefined, late: undefined as Promise<unknown> | undefined }));
vi.mock('@core', async (load) => ({ ...(await load<object>()),
  signalAddress: (server: string) => (server ? `https://ping.${server}.example.test/` : ''),
  askAnew: () => undefined,
  askSignal: (address: string) => { at.servers.push(address); if (at.late) { const late = at.late; at.late = undefined; return late; } return Promise.resolve(at.answers ? { sample: 190, ip: at.ip } : { sample: null, ip: '' }); },
  useMyAddress: (enabled: boolean, seen: string) => { at.places.push([enabled, seen]); return enabled ? at.place : undefined; },
}));
vi.mock('@kit/pick/useComputerPower', async (load) => { const real = await load<{ useComputerPower: () => object }>(); return { ...real, useComputerPower: () => { const power = real.useComputerPower(); return at.going ? { ...power, going: () => at.going } : power; } }; });
import { useSignal } from './SignalBars';
import { useServerSignal, type ServerSignal } from './signal';

const computer = (id: string, server: string, state = 'running') => ({ id, name: id, state, running: state === 'running', place: 'Paris, France', flag: 'FR', serverFacts: { kind: 'free' }, target: { project: { id: 'p' }, container: { id, server_name: server } } }) as unknown as ShellComputer;
const seen = { now: undefined as ServerSignal | undefined };
function Probe({ c, near }: { c: ShellComputer; near: boolean }) { seen.now = useServerSignal(c, near); return null; }
const page = (c: ShellComputer, near = false, chosen = c.id) => <ShellDataProvider value={{ realms: [], computers: [c], computerId: chosen } as unknown as ShellData}><Probe c={c} near={near} /></ShellDataProvider>;
const settle = () => act(async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); });
beforeEach(() => { at.ip = '203.0.113.7'; at.going = undefined; at.servers.length = 0; at.places.length = 0; at.place = { data: { ip: '203.0.113.7', ip_info: { city: 'Singapore', country: 'SG' } } }; });
afterEach(cleanup);

describe('the signal of the chosen computer', () => {
  it('asks its server, and where this browser is only while the pointer or the focus is there', async () => {
    const view = render(page(computer('a', 'otter')));
    await settle();
    expect(new Set(at.servers)).toEqual(new Set(['https://ping.otter.example.test/']));
    expect(seen.now).toMatchObject({ bars: 1, ms: 190, known: false, far: false, same: false, you: { place: '' } });
    expect(at.places.some(([enabled]) => enabled)).toBe(false);
    view.rerender(page(computer('a', 'otter'), true));
    expect(at.places.at(-1)).toEqual([true, '203.0.113.7']);
    expect(seen.now).toMatchObject({ known: true, far: true, you: { place: 'Singapore', country: 'SG' } });
    view.rerender(page(computer('a', 'otter'), false));
    expect(at.places.at(-1)![0]).toBe(false);
  });
  it('an answer without a country leaves it unknown', async () => {
    at.place = { data: { ip: '203.0.113.7' } };
    render(page(computer('a', 'otter'), true));
    await settle();
    expect(seen.now).toMatchObject({ known: false, same: false, far: false });
  });
  it('a code that names no country leaves it unknown', async () => {
    at.place = { data: { ip: '203.0.113.7', ip_info: { country: 'ZZ' } } };
    render(page(computer('a', 'otter'), true));
    await settle();
    expect(seen.now).toMatchObject({ known: false, same: false, far: false });
  });
  it('seen from another address it starts anew, and asks again where this browser is', async () => {
    vi.useFakeTimers();
    try {
      render(page(computer('a', 'otter'), true));
      await settle();
      at.ip = '198.51.100.9';
      at.servers.length = 0;
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      await settle();
      // One that saw the new address, then a whole round from there.
      expect(at.servers).toHaveLength(5);
      expect(at.places.at(-1)).toEqual([true, '198.51.100.9']);
      expect(seen.now?.ms).toBe(190);
    } finally { vi.useRealTimers(); }
  });
  it('an answer still out when the connection changed takes nothing from the new one', async () => {
    let tell: (got: unknown) => void = () => undefined;
    at.late = new Promise((done) => { tell = done; });
    render(page(computer('a', 'otter'), true));
    await settle();
    act(() => { window.dispatchEvent(new Event('online')); });
    await settle();
    expect(seen.now?.ms).toBe(190);
    tell({ sample: 20, ip: '198.51.100.9' });
    await settle();
    expect(seen.now?.ms).toBe(190);
    expect(at.places.at(-1)).toEqual([true, '203.0.113.7']);
  });
  it('a computer on another server starts with nothing', async () => {
    const view = render(page(computer('a', 'otter')));
    await settle();
    view.rerender(page(computer('b', 'lynx')));
    expect(seen.now).toBeUndefined();
    await settle();
    expect(at.servers.at(-1)).toBe('https://ping.lynx.example.test/');
    expect(seen.now?.ms).toBe(190);
  });
  it('the figure goes with the connection, and comes back with a new answer', async () => {
    render(page(computer('a', 'otter')));
    await settle();
    at.answers = false;
    act(() => { window.dispatchEvent(new Event('offline')); });
    await settle();
    expect(seen.now).toBeUndefined();
    at.answers = true;
    act(() => { window.dispatchEvent(new Event('online')); });
    await settle();
    expect(seen.now?.ms).toBe(190);
  });
  it('after the last place that shows it is gone nothing listens any more', async () => {
    render(page(computer('a', 'otter')));
    await settle();
    cleanup();
    at.servers.length = 0;
    window.dispatchEvent(new Event('online'));
    await settle();
    expect(at.servers).toEqual([]);
  });
  it('a stopped computer, and one that is not chosen, ask nothing', async () => {
    render(page(computer('a', 'otter', 'stopped')));
    render(page(computer('a', 'otter'), false, 'b'));
    await settle();
    expect(at.servers).toEqual([]);
  });
});

describe('a computer that is listed as running but gives no answer, or is being restarted', () => {
  const Said = ({ c }: { c: ShellComputer }) => <>{useSignal(c, true)?.figure}</>;
  const draw = async (silent: readonly string[]) => {
    const c = computer('a', 'otter');
    inHub(<ShellDataProvider value={{ realms: [], computers: [c], computerId: 'a' } as unknown as ShellData} silent={silent}><Said c={c} /></ShellDataProvider>);
    await settle();
  };
  it('is asked while it runs', async () => {
    await draw([]);
    expect(at.servers.length).toBeGreaterThan(0);
    expect(at.places.some(([enabled]) => enabled)).toBe(true);
  });
  it('asks neither its server nor where this browser is', async () => {
    await draw(['a']);
    cleanup();
    at.going = 'restart';
    await draw([]);
    expect(at.servers).toEqual([]);
    expect(at.places.some(([enabled]) => enabled)).toBe(false);
  });
});
