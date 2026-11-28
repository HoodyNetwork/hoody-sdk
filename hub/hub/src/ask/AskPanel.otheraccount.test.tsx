// The blocked view when the agent is signed in to another account: what it says in each state, which one action it offers, and
// that it never shows the other account's name or address.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { Blocked, type HeaderProps } from './AskPanel';
import { AskEngine, resetSignHoldsForTests, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock, type FakeOptions } from './fake';
import type { AskStore } from './logic';
import strings from './strings.en.json';

afterEach(() => { cleanup(); resetSignHoldsForTests(); });

const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: '64f0ada00000000000000001', project: 'p1', computer: 'c1', realm: REALM, name: 'atlas' };
const S = strings as Record<string, string>;
const t = ((k: string, v?: Record<string, string>) => (S[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_m, n: string) => v?.[n] ?? '')) as unknown as HeaderProps['t'];
const CAPS = ['turn_idempotency', 'session_state', 'gate_envelope', 'computer_binding', 'approval_policy', 'replace_dead_login'];

async function mount(el: ReactElement) {
  const data: ShellData = { realms: [], realmId: 'r1', computers: [] };
  const Component = () => <ShellDataProvider value={data}>{el}</ShellDataProvider>;
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
}
async function open(o: Partial<FakeOptions>) {
  const clock = manualClock();
  const agent = new FakeAgent({ account: slot.account, pace: 10, realms: [REALM], ...o }, clock);
  let st: AskStore = { v: 1, a: {} };
  const store: StoreIO = { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
  const eng = new AskEngine(slot, agent, store, clock);
  const flush = async (ms = 0) => {
    const drain = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } };
    await drain();
    for (let left = ms; left > 0; left -= 10) { clock.run(Math.min(10, left)); await drain(); }
  };
  eng.open();
  await flush(100);
  return { eng, agent, flush };
}
const REPLACE = S['ask.other.replace']!;
const text = () => document.body.textContent ?? '';
const noLeak = () => { expect(text()).not.toContain('other-person'); expect(text()).not.toContain('someoneelse'); };

describe('the agent is signed in to another account', () => {
  it('an agent that cannot replace it: says how to sign it out, offers no action', async () => {
    const { eng } = await open({ auth: 'otherDead' });
    await mount(<Blocked b={eng.getSnapshot().blocked!} eng={eng} computer="atlas" t={t} />);
    expect(text()).toContain(t('ask.other.old.title', { computer: 'atlas' }));
    expect(screen.queryByRole('button', { name: REPLACE })).toBeNull();
    noLeak();
  });
  it('the owner and a sign-in that no longer works: whose computer, the one action; the press sends one replace', async () => {
    const { eng, agent, flush } = await open({ auth: 'otherDead', caps: CAPS, replace: { kind: 'refused', reason: 'liveLogin' } });
    await mount(<Blocked b={eng.getSnapshot().blocked!} eng={eng} computer="atlas" t={t} />);
    expect(text()).toContain(t('ask.other.dead.title', { computer: 'atlas' }));
    expect(text()).toContain(t('ask.other.yours', { computer: 'atlas' }));
    noLeak();
    await act(async () => { screen.getByRole('button', { name: REPLACE }).click(); await flush(100); });
    expect(agent.log.filter((c) => c[0] === 'replaceLogin')).toHaveLength(1);
    cleanup();
    await mount(<Blocked b={eng.getSnapshot().blocked!} eng={eng} computer="atlas" t={t} />);
    expect(text()).toContain(t('ask.other.live.title', { computer: 'atlas' }));
    expect(screen.queryByRole('button', { name: REPLACE })).toBeNull();
    noLeak();
  });
  it('a computer shared with this account: no action', async () => {
    const { eng } = await open({ auth: 'otherDead', caps: CAPS, projectOwner: 'other' });
    await mount(<Blocked b={eng.getSnapshot().blocked!} eng={eng} computer="atlas" t={t} />);
    expect(text()).toContain(t('ask.other.shared.title', { computer: 'atlas' }));
    expect(text()).not.toContain(t('ask.other.yours', { computer: 'atlas' }));
    expect(screen.queryByRole('button', { name: REPLACE })).toBeNull();
  });
  it('the platform did not say whose computer it is: no action, only Check again', async () => {
    const { eng, agent } = await open({ auth: 'otherDead', caps: CAPS, projectOwner: 'unread' });
    await mount(<Blocked b={eng.getSnapshot().blocked!} eng={eng} computer="atlas" t={t} />);
    expect(text()).toContain(t('ask.other.ownerUnread.title', { computer: 'atlas' }));
    expect(screen.queryByRole('button', { name: REPLACE })).toBeNull();
    expect(screen.getByRole('button', { name: S['ask.other.check']! })).toBeTruthy();
    expect(agent.log.filter((c) => c[0] === 'replaceLogin')).toHaveLength(0);
  });
  it('chats of the other account still open: says to restart, and offers Try again', async () => {
    const { eng, agent, flush } = await open({ auth: 'otherDead', caps: CAPS, replace: [{ kind: 'refused', reason: 'workRunning' }, { kind: 'signedIn' }] });
    eng.replaceLogin();
    await flush(100);
    expect(eng.getSnapshot().blocked?.other?.view).toBe('workRunning');
    await mount(<Blocked b={eng.getSnapshot().blocked!} eng={eng} computer="atlas" t={t} />);
    expect(text()).toContain(t('ask.other.workRunning.title', { computer: 'atlas' }));
    expect(text()).toContain('Restart atlas');
    expect(screen.getByRole('button', { name: S['ask.other.again']! })).toBeTruthy();
    expect(agent.log.filter((c) => c[0] === 'replaceLogin')).toHaveLength(1);
  });
  it('an unknown outcome: only Check again', async () => {
    const { eng, agent } = await open({ auth: 'otherDead', caps: CAPS, signUnsure: true });
    await mount(<Blocked b={eng.getSnapshot().blocked!} eng={eng} computer="atlas" t={t} />);
    expect(screen.queryByRole('button', { name: REPLACE })).toBeNull();
    expect(screen.getByRole('button', { name: S['ask.other.check']! })).toBeTruthy();
    expect(agent.log.filter((c) => c[0] === 'replaceLogin')).toHaveLength(0);
  });
});
