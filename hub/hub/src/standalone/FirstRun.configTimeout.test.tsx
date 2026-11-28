// FirstRun.tsx with core/origin.ts's real config read: a Hoody whose answer headers come but whose body never does.
// The read's own timeout aborts the request; the card says "Can't reach Hoody" with the connection words and one
// "Try again", never Hoody's-side words. fetch is stood in by a body that stalls until the request's signal aborts.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Origin from '@core/origin';
import { installShared, shared } from '@core/session';

const ORIGIN = 'https://api.cloud.test';
// readHubConfig is the real one; only storing the chosen Hoody is stood in.
vi.mock('@core/origin', async (orig) => ({ ...(await orig<typeof Origin>()), setStandaloneApi: () => 'set' }));
vi.mock('./device', () => ({ startDeviceSignIn: () => ({ stop: () => {} }) }));

const { FirstRun } = await import('./FirstRun');

const real = globalThis.fetch;
let signals: AbortSignal[] = [];
beforeEach(() => {
  signals = [];
  (globalThis as { isSecureContext?: boolean }).isSecureContext = true;
  // shared.js's origin check, stood in by an identity (the real one has its own tests).
  installShared({ ...shared(), checkApiOrigin: (v: unknown) => (typeof v === 'string' ? v : '') });
  globalThis.fetch = (async (_u: unknown, init?: RequestInit) => {
    const signal = init?.signal;
    if (signal) signals.push(signal);
    return new Response(new ReadableStream({
      start(c) { signal?.addEventListener('abort', () => { c.error(new DOMException('The operation was aborted.', 'AbortError')); }); },
    }), { status: 200 });
  }) as typeof fetch;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  globalThis.fetch = real;
});

describe('a config body that never arrives', () => {
  it('connecting until the timeout, then "Can\'t reach Hoody", the connection words and Try again', async () => {
    render(<FirstRun start={{ kind: 'first-run', step: 'sign-in', choice: { origin: ORIGIN, asked: 'default' } }} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(7_999); });
    expect(screen.getByText('Connecting to Hoody…')).toBeInTheDocument();
    expect(signals).toHaveLength(1);
    expect(signals[0]!.aborted).toBe(false);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(signals[0]!.aborted).toBe(true);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent("Can't reach Hoody");
    expect(screen.getByText('Check your connection, then try again.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Try again$/ })).toBeInTheDocument();
    expect(screen.queryByText('Try again in a moment.')).toBeNull();
    expect(screen.queryByLabelText(/^Password/)).toBeNull();
  });
});
