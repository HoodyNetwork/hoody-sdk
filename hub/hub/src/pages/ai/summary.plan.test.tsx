// "Now using" with the person's own plan that cannot answer: what is missing is done right there. Before, the page said "Claude Code
// is selected but not ready." with a button that only scrolled down, also when one switch was all that was missing.
import { describe, expect, it, vi } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- a router harness for the card, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@app/testing';
import { CoreQueryProvider } from '@core';
import signIn from '@kit/pickers/PlanSignIn.strings.en.json';
import { AiProvider, type AiCtx } from './parts/ctx';
import { Summary } from './parts/Summary';

const row = (state: string) => ({ state, enabled: false, selected: true, startable: false, inUse: false, loginVerified: state === 'signed_in', setupUser: 'user', installHint: null, loginHint: null });
const draw = async (m: Record<string, unknown>) => {
  const goto = vi.fn();
  const ctx = {
    m: { firstLoad: false, defaults: null, models: [], claude: null, antigravity: null, target: { project: { id: 'p1' }, container: { id: 'c1', server_name: 's1' } }, realm: 'global', computer: { id: 'c1', name: 'atlas' }, ...m },
    connect: vi.fn(), goto, reload: vi.fn(), api: {}, env: {},
  } as unknown as AiCtx;
  const Host = () => <AiProvider value={ctx}><Summary /></AiProvider>;
  const router = createRouter({ routeTree: createRootRoute({ component: Host }), history: createMemoryHistory({ initialEntries: ['/ai/models'] }) });
  await act(async () => { render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>); });
  await screen.findByRole('button');
  return { goto };
};
const buttons = () => screen.getAllByRole('button').map((b) => b.textContent);

describe('Now using, on a plan that cannot answer', () => {
  it('signed in and only off: the one press that turns it on', async () => {
    await draw({ problem: { kind: 'claude' }, claude: row('signed_in') });
    expect(screen.getByText(signIn['off.claude'])).toBeTruthy();
    expect(buttons()).toEqual([signIn['ready.claude']]);
  });

  it('signed out: the sign-in itself', async () => {
    await draw({ problem: { kind: 'claude' }, claude: row('signed_out') });
    expect(screen.getByText(signIn['needs.claude'])).toBeTruthy();
    expect(buttons()).toEqual([signIn['sign.claude']]);
  });

  it('Google\'s plan is said in its own words', async () => {
    await draw({ problem: { kind: 'agy' }, antigravity: { ...row('signed_out'), info: null } });
    expect(screen.getByText(signIn['needs.antigravity'])).toBeTruthy();
    expect(buttons()).toEqual([signIn['sign.antigravity']]);
  });

  it('drawing it leads nowhere else', async () => {
    const { goto } = await draw({ problem: { kind: 'claude' }, claude: row('signed_in') });
    expect(goto).not.toHaveBeenCalled();
  });
});
