// The owner read and the setup read in steady states: no timer reads them again (only a state that ends by itself, or a
// plan being set up, is polled), and a failed background read keeps the last answer, so a screen that has one never
// flips to "We couldn't check".
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { queryClient } from './query';
import { resetSetup, useFreePlanStatus, useSetupState } from './setup';
import { boot, calls, onFetch, type Call, type Reply } from './test/env';

afterEach(() => { resetSetup(); queryClient.clear(); });

const denied = { free_eligible: false, free_ineligibility_reason: 'not_available', gate_enabled: false, unlocked: false,
  has_free_server: false, can_claim: false, claim_blocked_reason: 'not_available', signup_code_failed: false, hold: null,
  free_server_waiting: false, claim_check: null };
const isGate = (c: Call) => c.url.endsWith('/users/me/free-tier-status?eligibility=full');
const isList = (c: Call) => c.url.includes('/computers?');
const others = (c: Call): Reply => (isList(c) ? { status: 200, body: { data: { computers: [] } } }
  : c.url.includes('/subserver-subscriptions') ? { status: 200, body: { data: [], total: 0, limit: 200, offset: 0 } }
  : c.url.endsWith('/rentals') || c.url.endsWith('/pools') || c.url.endsWith('/servers') ? { status: 200, body: { data: [] } }
  : c.url.includes('/reservations') ? { status: 200, body: { data: [], total: 0, limit: 200, offset: 0 } }
  : { status: 404, body: {} });
let gateFails = false;
function answer() {
  onFetch((c) => (isGate(c) ? (gateFails ? { status: 503, body: {} } : { status: 200, body: { statusCode: 200, message: 'Free-tier status retrieved', data: denied } }) : others(c)));
}

function StatusProbe() {
  const { status, failed, pending } = useFreePlanStatus();
  return <output>{pending ? 'pending' : failed ? 'failed' : status ? status.policy : 'none'}</output>;
}
function SetupProbe() {
  const q = useSetupState();
  return <output>{q.data?.kind ?? (q.isError ? 'error' : 'none')}</output>;
}
const ui = (el: React.ReactElement) => render(<QueryClientProvider client={queryClient}>{el}</QueryClientProvider>);
const queryWith = (part: unknown) => queryClient.getQueryCache().getAll().find((q) => q.queryKey.some((k) => JSON.stringify(k) === JSON.stringify(part)));

describe('steady owner and setup reads', () => {
  it('a failed background read keeps the last owner answer (no flip to unknown)', async () => {
    boot({ realm: 'all' });
    gateFails = false;
    answer();
    const v = ui(<StatusProbe />);
    await waitFor(() => expect(v.container.textContent).toBe('unavailable'));
    gateFails = true;
    const before = calls.filter(isGate).length;
    await act(async () => { await queryClient.refetchQueries(); });
    expect(calls.filter(isGate).length).toBeGreaterThan(before);
    expect(v.container.textContent).toBe('unavailable');
  });

  it('a failed first read with no answer says so', async () => {
    boot({ realm: 'all' });
    gateFails = true;
    answer();
    const v = ui(<StatusProbe />);
    await waitFor(() => expect(v.container.textContent).toBe('failed'));
  });

  it('a failed background read keeps the last setup answer', async () => {
    boot({ realm: 'all' });
    gateFails = false;
    answer();
    const v = ui(<SetupProbe />);
    await waitFor(() => expect(v.container.textContent).toBe('unavailable'));
    gateFails = true;
    await act(async () => { await queryClient.refetchQueries(); });
    expect(v.container.textContent).toBe('unavailable');
  });

  it('neither read sets a timer in a settled state', async () => {
    boot({ realm: 'all' });
    gateFails = false;
    answer();
    const v = ui(<><StatusProbe /><SetupProbe /></>);
    await waitFor(() => expect(v.container.textContent).toBe('unavailableunavailable'));
    const status = queryWith({ eligibility: 'full' });
    const setup = queryWith('setup-state');
    expect(status).toBeTruthy();
    expect(setup).toBeTruthy();
    const every = (q: NonNullable<typeof status>) => {
      const o = q.observers[0]?.options.refetchInterval;
      return typeof o === 'function' ? o(q as never) : o;
    };
    expect(every(status!) ?? false).toBe(false);
    expect(every(setup!)).toBe(false);
  });
});
