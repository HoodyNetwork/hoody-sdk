// The head's New chat waits while the first message is on its way, and the engine makes none then either; it is there once the message is sent.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { SlimHead } from '../kit/agent/slim/SlimHead';
import slim from '../kit/agent/slim/slim.strings.en.json';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { Header, type HeaderProps } from './AskPanel';
import { AskEngine, resetSignHoldsForTests, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock } from './fake';
import type { AskStore } from './logic';
import { setPanelView } from './panelView';
import strings from './strings.en.json';
import panel from './panel.strings.en.json';

afterEach(() => { cleanup(); resetSignHoldsForTests(); setPanelView({ k: 'new' }); });

const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: '64f0ada00000000000000001', project: 'p1', computer: 'c1', realm: REALM, name: 'atlas' };
const t = ((k: string) => (strings as Record<string, string>)[k] ?? k) as unknown as HeaderProps['t'];

async function mount(el: ReactElement) {
  const data: ShellData = { realms: [], realmId: 'r1', computers: [] };
  const Component = () => <ShellDataProvider value={data}>{el}</ShellDataProvider>;
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
}
async function engine() {
  const clock = manualClock();
  const agent = new FakeAgent({ account: slot.account, pace: 10, realms: [REALM] }, clock);
  let st: AskStore = { v: 1, a: {} };
  const store: StoreIO = { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
  const eng = new AskEngine(slot, agent, store, clock);
  const flush = async (ms = 0) => {
    const drain = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } };
    await drain();
    for (let left = ms; left > 0; left -= 10) { clock.run(Math.min(10, left)); await drain(); }
  };
  eng.open();
  await flush();
  return { eng, agent, flush };
}
const header = (eng: AskEngine) => <Header t={t} phone={false} onClose={() => {}} realmName="Realm" computer="" computerHref="" eng={eng} snap={eng.getSnapshot()} />;

describe('the head\'s New chat while a message is on its way', () => {
  it('waits and says why, and a new chat asked for elsewhere (the panel\'s list) leaves the sending row', async () => {
    const { eng, agent } = await engine();
    const host = agent as unknown as Record<string, unknown>;
    host.create = () => new Promise(() => {});   // the create never answers: the first message stays on its way
    eng.send('hi');
    await mount(header(eng));
    expect(eng.newWaits()).toBe(true);
    expect(screen.getByRole('button', { name: panel['head.newChat'] })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText(strings['ask.newWait'])).toBeTruthy();
    act(() => { eng.newConversation(); });
    expect(Object.values(eng.getSnapshot().conv.users).map((u) => u.state)).toEqual(['sending']);
  });

  it('a first message that could not be sent: New chat is there, the way out of it', async () => {
    const { eng, agent, flush } = await engine();
    (agent as unknown as Record<string, unknown>).create = () => Promise.reject(Object.assign(new Error('refused'), { kind: 'refused', status: 400 }));
    eng.send('hi');
    await flush(200);
    expect(eng.getSnapshot().conv.turns).toHaveLength(0);
    expect(eng.newWaits()).toBe(false);
    await mount(header(eng));
    expect(screen.getByRole('button', { name: panel['head.newChat'] })).toBeTruthy();
  });

  for (const from of ['the head', 'the list'] as const) it(`words that stand only here: New chat from ${from} asks first, Cancel keeps them, New starts over`, async () => {
    const { eng, agent, flush } = await engine();
    (agent as unknown as Record<string, unknown>).create = () => Promise.reject(Object.assign(new Error('refused'), { kind: 'refused', status: 400 }));
    eng.send('my only words');
    await flush(200);
    const words = () => Object.values(eng.getSnapshot().conv.users).map((u) => u.text);
    await mount(header(eng));
    let n = 0;
    const press = () => act(async () => { if (from === 'the head') screen.getByRole('button', { name: panel['head.newChat'] }).click(); else setPanelView({ k: 'new', fresh: (n += 1) }); });
    await press();
    expect(words()).toEqual(['my only words']);
    await act(async () => { screen.getByRole('button', { name: strings['ask.cancel'] }).click(); });
    expect(words()).toEqual(['my only words']);
    await press();
    await act(async () => { screen.getByRole('button', { name: strings['ask.newYes'] }).click(); });
    expect(words()).toEqual([]);
  });

  it('an empty chat has no New: it is one', async () => {
    const { eng } = await engine();
    await mount(header(eng));
    expect(screen.queryByRole('button', { name: panel['head.newChat'] })).toBeNull();
  });

  it('once the message is sent, New is enabled and has no reason', async () => {
    const { eng, flush } = await engine();
    eng.send('hi');
    await flush(3000);
    expect(eng.newWaits()).toBe(false);
    await mount(header(eng));
    const btn = screen.getByRole('button', { name: panel['head.newChat'] });
    expect(btn.getAttribute('aria-disabled')).toBeNull();
    expect(btn.hasAttribute('disabled')).toBe(false);
    expect(screen.queryByText(strings['ask.newWait'])).toBeNull();
  });
});

// Layout is faked: the line under the title has `room`, and each drawn word takes a fixed width.
describe('the computer under the title, in a narrow panel', () => {
  const NAME = 'build-server-frankfurt-2', RUNS = slim['state.running'], WIDE = 70;
  let room = 0;
  const watched: { cb: () => void; els: Set<Element> }[] = [];
  const line = () => document.querySelector<HTMLElement>('[data-slim-where]')?.parentElement as HTMLElement;
  const resize = (to: number) => { room = to; act(() => { for (const o of watched) if (o.els.size) o.cb(); }); };
  afterEach(() => {
    vi.unstubAllGlobals();
    delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
    delete (HTMLElement.prototype as { scrollWidth?: number }).scrollWidth;
  });
  it('the name stays whole: the state gives up its word first and keeps its lamp; the realm is named in the card, not in the line', async () => {
    watched.length = 0;
    vi.stubGlobal('ResizeObserver', class {
      private o = { cb: () => {}, els: new Set<Element>() };
      constructor(cb: () => void) { this.o.cb = cb; watched.push(this.o); }
      observe(el: Element) { this.o.els.add(el); }
      unobserve(el: Element) { this.o.els.delete(el); }
      disconnect() { this.o.els.clear(); }
    });
    const word = () => (line().textContent?.includes(RUNS) ? WIDE : 0);
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get(this: HTMLElement) { return this.matches('[data-slim-where]') ? Math.min(2 * WIDE, room - word()) : this.querySelector('[data-slim-where]') ? room : 0; } });
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get(this: HTMLElement) { return this.matches('[data-slim-where]') ? 2 * WIDE : this.querySelector('[data-slim-where]') ? room : 0; } });
    room = 3 * WIDE;
    await mount(<SlimHead title="Nightly build" meta={{ computer: NAME, realm: 'Personal', status: 'running' }} />);
    expect(line()).toHaveTextContent(`${RUNS}${NAME}`);
    expect(line()).not.toHaveTextContent('Personal');
    resize(3 * WIDE - 10);
    expect(line()).not.toHaveTextContent(RUNS);
    expect(line()).toHaveTextContent(NAME);
    expect(line().querySelector('[data-state="running"]')).toHaveAttribute('title', slim['tip.agent.running']);
    resize(3 * WIDE);
    expect(line()).toHaveTextContent(RUNS);
  });
});
