// Vitest: a two-step change whose answer was lost and that never reached the server. The status still answers, unchanged,
// so no Check again settles it. After one, the section offers the warned Stop tracking for each of them (the code switch,
// Turn off, the set-up's last step), and its confirm gives the actions back. Real hooks, over a fresh mount (a reload).
import { queryClient } from '@core';
import { reloadChangesForTests } from '@core/changes';
import { boot, onFetch, settle, signIn } from '@core/test/env';
// eslint-disable-next-line no-restricted-imports -- a test harness for the hook, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router for a part rendered without its page (a link in it reads the location), not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { useSetGate, useTurnOff, useVerifySetup } from './data';
import { TwoFactorSection } from './parts/TwoFactorSection';
import { locks } from './parts/locks';
import kitStates from '@kit/states/strings.en.json';
import strings from './strings.en.json';

const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory({ initialEntries: ['/account'] }) });
const wrap = ({ children }: { children: ReactNode }) => (
  <RouterContextProvider router={router}>
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  </RouterContextProvider>
);
const flush = async () => {
  for (let i = 0; i < 20; i++) await settle();
};
const click = async (name: string) => {
  await act(async () => {
    fireEvent.click(await screen.findByRole('button', { name }));
    await flush();
  });
};

type Send = { run: (v: never) => Promise<{ outcome: string }> };
/** The change's answer is lost, the status never changes, and the page is loaded again. */
async function lostThenReloaded(use: () => Send, vars: Record<string, unknown>, enabled: boolean) {
  boot();
  signIn();
  queryClient.clear();
  locks.clear();
  onFetch((c) =>
    c.method === 'GET'
      ? { status: 200, body: { data: { enabled, verified: enabled, backup_codes_remaining: 8, require_for_tokens: false } } }
      : { status: 502, body: {} },
  );
  const out: { h?: Send } = {};
  function P() {
    out.h = use();
    return null;
  }
  const first = render(<P />, { wrapper: wrap });
  await act(flush);
  await act(async () => {
    expect((await out.h!.run(vars as never)).outcome).toBe('pending');
    await flush();
  });
  first.unmount();
  // A reload: the page's locks and core's memory are gone, only what core stored is read back.
  locks.clear();
  reloadChangesForTests();
  render(<TwoFactorSection onOpen={() => undefined} />, { wrapper: wrap });
  await act(flush);
}
async function stopTracking() {
  await click(strings['check.again']);
  await click(strings['check.startOver']);
  await click(kitStates['outcome.pending.dismissConfirm']);
  await act(flush);
  expect(screen.queryByRole('button', { name: strings['check.again'] })).toBeNull();
}

describe('a lost two-step change that was never made has a way out', () => {
  it('the code switch: usable again after Stop tracking', async () => {
    await lostThenReloaded(useSetGate as never, { enabled: true }, true);
    expect(await screen.findByRole('switch', { name: strings['2fa.gate'] })).toBeDisabled();
    await stopTracking();
    expect(screen.getByRole('switch', { name: strings['2fa.gate'] })).toBeEnabled();
    expect(screen.getByRole('button', { name: new RegExp(strings['2fa.turnOff']) })).toBeInTheDocument();
  });

  it('Turn off: offered again after Stop tracking', async () => {
    await lostThenReloaded(useTurnOff as never, { password: 'pw', code: '123456' }, true);
    expect(screen.queryByRole('button', { name: new RegExp(strings['2fa.turnOff']) })).toBeNull();
    await stopTracking();
    expect(screen.getByRole('button', { name: new RegExp(strings['2fa.turnOff']) })).toBeInTheDocument();
  });

  it('the last set-up step: the set-up can be started again after Stop tracking', async () => {
    await lostThenReloaded(useVerifySetup as never, { code: '123456' }, false);
    expect(screen.queryByRole('button', { name: new RegExp(strings['2fa.restart']) })).toBeNull();
    await stopTracking();
    expect(screen.getByRole('button', { name: new RegExp(strings['2fa.restart']) })).toBeInTheDocument();
  });
});
