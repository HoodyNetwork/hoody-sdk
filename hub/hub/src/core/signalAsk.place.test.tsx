// Where this browser is, for the signal's card (useMyAddress): only what the API says about the address that was measured.
// drawn: useMyAddress asks when the card opens and keeps its answer while it is shut: only a mounted part that is drawn again shows that
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const at = vi.hoisted(() => ({ ip: '', calls: 0, fails: false }));
vi.mock('./api', async (load) => ({ ...(await load<object>()), api: () => { at.calls += 1; return at.fails ? Promise.reject(new Error('no')) : Promise.resolve({ data: { ip: at.ip, ip_info: { city: 'Paris' } } }); } }));
import { queryClient } from './query';
import { useMyAddress } from './signalAsk';
import { boot } from './test/env';

const HERE = '203.0.113.7', DAY = 86_400_000;
const got = { now: undefined as unknown };
function Probe({ on, seen }: { on: boolean; seen: string }) { got.now = useMyAddress(on, seen); return null; }
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(20); });
beforeEach(() => { boot({}); vi.useFakeTimers(); Object.assign(at, { ip: HERE, calls: 0, fails: false }); queryClient.clear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('the place of this browser', () => {
  it('is asked once, and only when somebody looks', async () => {
    const view = render(<Probe on={false} seen={HERE} />);
    await settle();
    expect(at.calls).toBe(0);
    for (const on of [true, false, true]) { view.rerender(<Probe on={on} seen={HERE} />); await settle(); }
    expect(at.calls).toBe(1);
    expect(got.now).toMatchObject({ data: { ip: HERE } });
  });
  it('an answer about another address is not taken, and asked for again at the next look', async () => {
    at.ip = '198.51.100.9';
    const view = render(<Probe on seen={HERE} />);
    await settle();
    expect(got.now).toBeUndefined();
    view.rerender(<Probe on={false} seen={HERE} />);
    await settle();
    at.ip = HERE;
    view.rerender(<Probe on seen={HERE} />);
    await settle();
    expect(at.calls).toBe(2);
    expect(got.now).toMatchObject({ data: { ip: HERE } });
  });
  it('one of the other family may be this browser all the same', async () => {
    render(<Probe on seen="2001:db8::7" />);
    await settle();
    expect(got.now).toMatchObject({ data: { ip: HERE } });
  });
  it('after a day it is gone, also where it cannot be asked anew', async () => {
    const view = render(<Probe on seen={HERE} />);
    await settle();
    at.fails = true;
    await act(async () => { await vi.advanceTimersByTimeAsync(DAY); });
    view.rerender(<Probe on={false} seen={HERE} />);
    expect(got.now).toBeUndefined();
    view.rerender(<Probe on seen={HERE} />);
    await settle();
    expect(at.calls).toBe(2);
    expect(got.now).toBeUndefined();
  });
});
