// drawn: the same sign stands in the menu, in the bell's window and in the number for the tab's title, and only the drawn frame shows that they agree.
// The sign "new message": which chats are new, the dot at AI & Bots and its words, the bell's group, and the number for the tab's title.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import type * as Core from '@core';
import type { UnseenReport } from '@core';
import type * as KitAsk from '@kit/ask';
import { holdDockChat } from '../ask/dockState';
import { AreasBar } from './AreasStrip';
import { ShellDataProvider, type ShellData } from './context';
import { render } from './menu.testkit';
import { PagesProvider } from './pageLinks';
import { chatEnd, LOOK_MS, useEndHeld } from '@kit/endShown';
import { nextNew, NewsWatch, newsLine, useNewsCount, type Watched, type WatchedChat } from './news';
import { NewFromBots } from './bar/now/NewFromBots';
import { NowBody } from './bar/now/NowBody';
import type { Need } from './bar/now/useNow';
import { NEWS_ORDER } from '@kit/newsOrder';

const world = vi.hoisted(() => ({
  chats: [] as { id: string; tail: string; active: boolean; old: boolean; unseen: boolean; turn?: string; sid?: string; realm?: string; computer: { id: string; name: string } }[],
  dock: false, told: [] as unknown[],
  /** The end of the chat is on the screen, in whichever place draws it. */
  end: true, gone: [] as string[],
}));
vi.mock('@core', async (load) => {
  const real = await load<typeof Core>();
  return { ...real, api: (...a: Parameters<typeof real.api>) => ((a[0] as unknown) === real.chatSeenRoute ? (world.told.push(a[1]), Promise.resolve({ unseen: false })) : real.api(...a)) };
});
vi.mock('@kit/ask', async (load) => {
  const real = await load<typeof KitAsk>();
  return { ...real, useAskDock: () => ({ ...real.useAskDock(), isOpen: world.dock }) };
});
vi.mock('./menuWork', async (load) => ({ ...(await load<object>()), useAllMenuChats: () => world.chats, useChatGone: () => (computer: string, realm: string, sid: string) => world.gone.includes(`${computer}|${realm}/${sid}`) }));

const chat = (over: Partial<WatchedChat> = {}): WatchedChat => ({ id: 'c1|global/s1', computer: { id: 'c1' }, active: false, old: false, unseen: false, ...over });
const fresh = (): Watched => ({ worked: new Set(), looked: new Map() });
const nobody = () => false;
const KEY = 'c1~global~helper';
const report = (over: Partial<UnseenReport['report']> = {}): UnseenReport => ({ key: KEY, name: 'Helper', report: { seq: 5, at: Date.now() - 60_000, title: 'Check', firstLine: 'The app answers again.', failed: false, ...over } });

describe('which chats are new, with an agent that does not keep it', () => {
  it('one that this tab saw at work and that now rests; not one that was at rest all the time', () => {
    const seen = fresh();
    expect([...nextNew(new Set(), seen, [chat()], nobody)]).toEqual([]);
    expect([...nextNew(new Set(), seen, [chat({ active: true })], nobody)]).toEqual([]);
    const now = nextNew(new Set(), seen, [chat()], nobody);
    expect([...now]).toEqual(['c1|global/s1']);
    expect(nextNew(now, seen, [chat()], nobody)).toBe(now);
  });

  it('not the one in front, and not afterwards where its end was looked at; left before that, it is new; a list too old says nothing', () => {
    const seen = fresh();
    nextNew(new Set(), seen, [chat({ active: true })], nobody);
    expect([...nextNew(new Set(), seen, [chat({ old: true })], nobody)]).toEqual([]);
    expect([...nextNew(new Set(), seen, [chat()], () => true)]).toEqual([]);
    const left = { worked: new Set(seen.worked), looked: new Map<string, string>() };
    expect([...nextNew(new Set(), left, [chat()], nobody)]).toEqual(['c1|global/s1']);
    seen.worked.delete('c1|global/s1');
    expect([...nextNew(new Set(), seen, [chat()], nobody)]).toEqual([]);
  });
});

describe('which chats are new, by the agent\'s word', () => {
  it('what it calls unseen, and nothing else of that computer', () => {
    const seen = fresh();
    const rows = [chat({ turn: 't1', unseen: true }), chat({ id: 'c1|global/s2', active: true })];
    const now = nextNew(new Set(), seen, rows, nobody);
    expect([...now]).toEqual(['c1|global/s1']);
    expect([...nextNew(now, seen, [chat({ turn: 't1' }), chat({ id: 'c1|global/s2' })], nobody)]).toEqual([]);
  });

  it('a turn that was on this screen stays gone while an older list still names it; the next one is new', () => {
    const seen = fresh();
    seen.looked.set('c1|global/s1', 't1');
    expect([...nextNew(new Set(), seen, [chat({ turn: 't1', unseen: true })], nobody)]).toEqual([]);
    expect([...nextNew(new Set(), seen, [chat({ turn: 't2', unseen: true })], nobody)]).toEqual(['c1|global/s1']);
  });
});

it('the words are the first line, or the title where there is none', () => {
  expect(newsLine(report())).toBe('The app answers again.');
  expect(newsLine(report({ firstLine: '' }))).toBe('Check');
});

const page = (id: string, title: string) =>
  ({ id, path: `/${id}`, title, strings: { [title]: title }, load: async () => ({ default: () => null }), status: 'ready', nav: { group: 'main', order: 0, icon: 'apps', label: title } }) as unknown as PageManifest;
const PAGES = [page('home', 'Home'), page('ai', 'AI'), page('bots', 'Bots'), page('computers', 'Computers')];
const Count = () => <output>{useNewsCount()}</output>;
const Talk = () => { useEndHeld(chatEnd({ computer: 'atlas', realm: 'global', sid: 's1' }), () => world.end); return null; };

async function show(at: string, data: Partial<ShellData> = {}) {
  let set: (next: Partial<ShellData>) => void = () => {};
  const Component = () => {
    const [now, setNow] = useState(data);
    set = (next) => setNow((was) => ({ ...was, ...next }));
    return <PagesProvider pages={PAGES}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], ...now }}>
        <NewsWatch /><Count /><Talk />
        <AreasBar pages={PAGES} open={false} onOpen={() => {}} />
        <NewFromBots close={() => {}} />
      </ShellDataProvider>
    </PagesProvider>;
  };
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: [at] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  return { go: (to: string) => act(async () => { router.history.push(to); await router.load(); }), set: (next: Partial<ShellData>) => act(() => set(next)) };
}
const work = () => document.querySelector<HTMLElement>('[data-area="work"]')!;
const number = () => screen.getByText((_, el) => el?.tagName === 'OUTPUT').textContent;

beforeEach(() => { world.chats = []; world.dock = false; world.told = []; world.end = true; world.gone = []; localStorage.clear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const reports = { rows: [report()], atLeast: false };

it('a Bot has written: the area says so without a number, and the bell names it with its first words', async () => {
  await show('/computers', { reports });
  expect(work()).toHaveAccessibleName(/something new$/);
  expect(number()).toBe('1');
  const row = screen.getByRole('link', { name: /Helper/ });
  expect(row).toHaveTextContent('The app answers again.');
  expect(row).toHaveAttribute('href', expect.stringContaining(encodeURIComponent(KEY)));
});

it('the bell names the newest first, a failed run in its place by time; three, then the rest on a press', async () => {
  const of = (name: string, at: number, failed = false): UnseenReport => { const r = report({ at, failed }); return { ...r, key: `c1~global~${name}`, name }; };
  await show('/computers', { reports: { rows: [of('Bad', 20, true), of('Old', 10), of('New', 50)], wrote: [of('Talk', 40), of('Mid', 30)], atLeast: false } });
  const names = () => screen.getAllByRole('link').map((a) => a.querySelector('bdi')?.textContent).filter(Boolean);
  expect(names()).toEqual(['New', 'Talk', 'Mid']);
  act(() => screen.getByRole('button', { name: 'Show 2 more' }).click());
  expect(names()).toEqual(['New', 'Talk', 'Mid', 'Bad', 'Old']);
  expect(screen.getByRole('link', { name: /Bad/ })).toHaveTextContent('Run failed · The app answers again.');
  expect(screen.getByRole('link', { name: /Old/ })).not.toHaveTextContent('Run failed');
});

it('the bell stands in the one order: what needs the person, what the Bots wrote, the rest', async () => {
  const need = { kind: 'bot', key: 'b1', name: 'Ada' } as unknown as Need;
  const Component = () => <PagesProvider pages={PAGES}><ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], reports }}>
    <NewsWatch /><NowBody bots={{ rows: 1, body: <NewFromBots close={() => {}} /> }} needs={[need]} close={() => {}}><h3>New</h3></NowBody>
  </ShellDataProvider></PagesProvider>;
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/computers'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  await screen.findByText('Needs you');
  expect(NEWS_ORDER).toEqual(['needs', 'reports', 'rest']);
  expect(screen.getAllByRole('heading').map((h) => h.textContent?.replace(/\d+$/, ''))).toEqual(['Needs you', 'New from your Bots', 'New']);
});

it('something waits as well: both are said', async () => {
  await show('/computers', { reports, botsWaiting: 2 });
  expect(work()).toHaveAccessibleName(/something new.*2 things wait/);
});

it('nothing new: no dot, no word, no group', async () => {
  await show('/computers', { reports: { rows: [], atLeast: false } });
  expect(work()).not.toHaveAccessibleName(/new/);
  expect(screen.queryByText('New from your Bots')).toBeNull();
  expect(number()).toBe('0');
});

it('the Bot in front gets no dot, on another tab of its page it does; the bell names it as long as it counts it', async () => {
  const at = '/bots?sel=' + encodeURIComponent(KEY);
  const { go } = await show(at, { reports });
  expect(number()).toBe('0');
  expect(screen.getByRole('link', { name: /Helper/ })).toBeInTheDocument();
  await go(at + '&tab=files');
  expect(number()).toBe('1');
});

it('an agent\'s chat went on elsewhere: new until it was looked at, not by passing it', async () => {
  const row = { id: 'c1|global/s1', sid: 's1', realm: 'global', tail: '/c/s1?computer=atlas&realm=global', active: true, old: false, unseen: false, computer: { id: 'c1', name: 'Atlas' } };
  world.chats = [row];
  const { go } = await show('/computers');
  world.chats = [{ ...row, active: false }];
  await go('/home');
  expect(number()).toBe('1');
  vi.useFakeTimers();
  await go('/ai' + row.tail);
  await go('/computers');
  expect(number()).toBe('1');
  await go('/ai' + row.tail);
  act(() => { vi.advanceTimersByTime(LOOK_MS + 50); });
  expect(number()).toBe('0');
});

it('an agent that counts a Bot\'s messages but keeps nothing of plain chats: the Bot is new, a chat at rest is not, and no chat is ever told', async () => {
  const row = { id: 'c1|global/s1', sid: 's1', realm: 'global', tail: '/c/s1?computer=atlas&realm=global', active: false, old: false, unseen: false, computer: { id: 'c1', name: 'Atlas' } };
  world.chats = [row];
  const wrote = [{ ...report(), report: { ...report().report, title: '', message: true as const } }];
  const { go } = await show('/computers', { reports: { rows: [], wrote, atLeast: false }, chatHosts: [{ id: 'c1', project: 'p1', name: 'Atlas', node: 'n1' }] });
  expect(number()).toBe('1');
  expect(screen.getByRole('link', { name: /Helper/ })).toHaveTextContent('The app answers again.');
  vi.useFakeTimers();
  await go('/ai' + row.tail);
  act(() => { vi.advanceTimersByTime(3 * LOOK_MS); });
  world.dock = true;
  const undo = holdDockChat(row.id);
  await go('/home');
  act(() => { vi.advanceTimersByTime(3 * LOOK_MS); });
  act(() => undo());
  expect(world.told).toEqual([]);
  expect(number()).toBe('1');
});

describe('a chat the agent calls unseen is told as seen where it is read', () => {
  const row = { id: 'c1|global/s1', sid: 's1', realm: 'global', turn: 't9', tail: '/c/s1?computer=atlas&realm=global', active: false, old: false, unseen: true, computer: { id: 'c1', name: 'Atlas' } };
  const hosts = { chatHosts: [{ id: 'c1', project: 'p1', name: 'Atlas', node: 'n1' }] };
  const told = [expect.objectContaining({ params: { id: 's1' }, realm: 'global', body: { turn_id: 't9' } })];

  it('on its own page, after a second, once', async () => {
    world.chats = [row];
    const { go } = await show('/computers', hosts);
    expect(number()).toBe('1');
    vi.useFakeTimers();
    await go('/ai' + row.tail);
    act(() => { vi.advanceTimersByTime(LOOK_MS - 100); });
    expect(world.told).toEqual([]);
    act(() => { vi.advanceTimersByTime(200); });
    expect(number()).toBe('0');
    await go('/computers');
    act(() => { vi.advanceTimersByTime(5 * LOOK_MS); });
    expect(world.told).toEqual(told);
  });

  it('not while it is still read, or the person is further up in it; then once, also when it is opened again before the next list', async () => {
    world.chats = [row];
    world.end = false;
    const { go } = await show('/computers', hosts);
    vi.useFakeTimers();
    await go('/ai' + row.tail);
    act(() => { vi.advanceTimersByTime(5 * LOOK_MS); });
    expect(world.told).toEqual([]);
    expect(number()).toBe('1');
    world.end = true;
    // Up to one look later than where the chat opens at its end.
    act(() => { vi.advanceTimersByTime(1.25 * LOOK_MS + 50); });
    expect(number()).toBe('0');
    await go('/computers');
    await go('/ai' + row.tail);
    act(() => { vi.advanceTimersByTime(3 * LOOK_MS); });
    expect(world.told).toEqual(told);
  });

  it('an address that two computers could mean tells neither of them', async () => {
    world.chats = [row, { ...row, id: 'c2|global/s1', computer: { id: 'c2', name: 'Atlas' } }];
    const { go } = await show('/computers', { chatHosts: [...hosts.chatHosts, { id: 'c2', project: 'p1', name: 'Atlas', node: 'n1' }] });
    vi.useFakeTimers();
    await go('/ai' + row.tail);
    act(() => { vi.advanceTimersByTime(3 * LOOK_MS); });
    expect(world.told).toEqual([]);
    expect(number()).toBe('2');
  });

  it('deleted elsewhere: its dot and its number go with it', async () => {
    world.chats = [row];
    const { go } = await show('/computers', hosts);
    expect(number()).toBe('1');
    world.chats = [];
    await go('/home');
    expect(number()).toBe('1');
    world.gone = [row.id];
    await go('/computers');
    expect(number()).toBe('0');
  });

  it('fallen past the first page of its list: still counted, and read where it is opened', async () => {
    world.chats = [row];
    const { go } = await show('/computers', hosts);
    world.chats = [];
    await go('/home');
    expect(number()).toBe('1');
    vi.useFakeTimers();
    await go('/ai' + row.tail);
    act(() => { vi.advanceTimersByTime(LOOK_MS + 50); });
    expect(number()).toBe('0');
    await go('/computers');
    expect(number()).toBe('0');
    expect(world.told).toEqual(told);
  });

  it('its computer stops or its realm is left: no list has a row for it, so it is not told; both back, it is', async () => {
    world.chats = [row];
    const { set } = await show('/computers', hosts);
    expect(number()).toBe('1');
    world.chats = [];
    set({ chatHosts: [] });
    expect(number()).toBe('0');
    expect(work()).not.toHaveAccessibleName(/something new/);
    set(hosts);
    expect(number()).toBe('1');
    set({ realmId: 'f1f1' });
    expect(number()).toBe('0');
    set({ realmId: 'global' });
    expect(number()).toBe('1');
  });

  it('in the window at the side too; not while that window is closed or has another chat', async () => {
    world.chats = [row];
    const undo = holdDockChat('c1|global/s2');
    const { go } = await show('/computers', hosts);
    vi.useFakeTimers();
    world.dock = true;
    await go('/home');
    act(() => { vi.advanceTimersByTime(2 * LOOK_MS); });
    expect(number()).toBe('1');
    world.dock = false;
    let end = () => {};
    act(() => { undo(); end = holdDockChat(row.id); });
    act(() => { vi.advanceTimersByTime(2 * LOOK_MS); });
    expect(world.told).toEqual([]);
    world.dock = true;
    await go('/computers');
    act(() => { vi.advanceTimersByTime(LOOK_MS + 50); });
    expect(number()).toBe('0');
    expect(world.told).toEqual(told);
    act(() => end());
  });
});
