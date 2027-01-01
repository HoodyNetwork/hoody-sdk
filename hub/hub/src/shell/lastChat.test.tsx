// The latest chat, which bare /ai, the jump key and the search lead to: the one last open in this tab, else the one something happened in
// last, a Bot's or an agent's alike. New only where there is no chat. The sign AI & Bots opens the overview, never a chat.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { memo, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tellMissingChat } from '@kit/agent/missingChat';
import type { PageManifest } from '@kit/page';
import { ChatWait } from './ChatWait';
import { ShellDataProvider, type ShellData } from './context';
import { chatAt, forgetChats, LatestChat, toLatestChat, useBareChat } from './lastChat';
import { render } from './menu.testkit';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './Sidebar';
import words from './areas.strings.en.json';

const world = vi.hoisted(() => ({ bots: [] as Record<string, unknown>[], chats: [] as Record<string, unknown>[], gone: [] as string[] }));
vi.mock('./menuWork', async (load) => ({
  ...(await load<typeof import('./menuWork')>()),
  useMenuBots: () => [...world.bots],
  useAllMenuChats: () => [...world.chats],
  useBotGone: () => (key: string) => world.gone.includes(key),
  useChatGone: () => (_c: string, _r: string, sid: string) => world.gone.includes(sid),
}));

const ONE = 'aaaaaaaaaaaaaaaaaaaaaa01', TWO = 'aaaaaaaaaaaaaaaaaaaaaa02', R = 'f1f1f1f1f1f1f1f1f1f1f1f1', OTHER = 'e2e2e2e2e2e2e2e2e2e2e2e2';
const page = (id: string, title: string, group = 'main') =>
  ({ id, path: `/${id}`, title, strings: { [title]: title }, load: async () => ({ default: () => null }), status: 'ready', nav: { group, order: 0, icon: 'apps', label: title } }) as unknown as PageManifest;
const PAGES = [page('home', 'Home'), page('ai', 'AI'), page('bots', 'Bots'), page('computers', 'Computers'), page('account', 'Account', 'account')];
const bot = (id: string, at: number, realm = R) => ({ key: `${ONE}~${realm}~${id}`, name: id, realm, computer: ONE, waiting: false, running: false, ask: '', why: '', tasks: 0, role: '', at });
const chat = (sid: string, at: number, computer = 'atlas.aa01', id = ONE) => ({ tail: `/c/${sid}?computer=${computer}&realm=${R}&idend=${id.slice(-12)}`, title: sid, at, active: false, waiting: false, computer: { id, name: 'atlas' } });
const CHAT = (sid: string) => `/ai/c/${sid}?computer=atlas.aa01&realm=${R}&idend=${ONE.slice(-12)}`;
const BOT = (id: string, realm = R) => `/bots?sel=${encodeURIComponent(`${ONE}~${realm}~${id}`)}`;
const computer = (id: string, name: string, state = 'running') => ({ id, name, project: 'p', running: state === 'running', state, realms: [R] });

let set: (over: Partial<ShellData>) => void = () => undefined;
let again: () => void = () => undefined;
const toChat = toLatestChat;
/** How often the frame around the page was drawn since `show`. */
let drawn = 0;
async function show(at: string, over: Partial<ShellData> = {}, pages = PAGES) {
  const Frame = () => {
    const waits = useBareChat(true);
    drawn += 1;
    return waits ? <ChatWait /> : <main id="hub-main">page</main>;
  };
  drawn = 0;
  const Still = memo(Frame), Latest = memo(LatestChat);
  const Component = () => {
    const [data, setData] = useState<Partial<ShellData>>(over);
    const [, draw] = useState(0);
    set = (x) => setData((d) => ({ ...d, ...x }));
    again = () => draw((n) => n + 1);
    return (
      <PagesProvider pages={PAGES}>
        <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [computer(ONE, 'atlas')], computersRead: 'ok', ...data } as unknown as ShellData}>
          <Latest pages={pages} on lands />
          <Sidebar pages={pages} collapsed={false} onToggleCollapsed={() => {}} onNavigate={() => {}} />
          <Still />
        </ShellDataProvider>
      </PagesProvider>
    );
  };
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: [at] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  return { router, go: (href: string) => act(async () => { await router.navigate({ href } as never); }), at: () => decodeURIComponent(router.history.location.href) };
}
const sign = () => document.querySelector<HTMLAnchorElement>('[data-column="strip"] [data-area="work"]')!;
const leads = () => decodeURIComponent(toChat('/ai'));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  forgetChats();
  Element.prototype.scrollIntoView = () => undefined;
  world.bots = [bot('chief', 50), bot('scout', 10)];
  world.chats = [chat('c-new', 40), chat('c-old', 5)];
  world.gone = [];
});
afterEach(cleanup);

describe('the sign AI & Bots', () => {
  it('opens the overview from everywhere, from inside a chat too', async () => {
    const hub = await show('/computers');
    for (const at of ['/computers', CHAT('c-old'), BOT('scout'), '/bots?view=all', '/ai/new']) {
      await hub.go(at);
      expect(sign().getAttribute('href')).toBe('/home');
    }
    // Followed, not held back (fireEvent answers true).
    expect(fireEvent.click(sign())).toBe(true);
  });

  it('pressed again on the overview, no step is added', async () => {
    const hub = await show('/home');
    const steps = hub.router.history.length;
    expect(fireEvent.click(sign())).toBe(false);
    expect(fireEvent.click(sign(), { ctrlKey: true })).toBe(true);
    expect(hub.router.history.length).toBe(steps);
  });
});

describe('the latest chat', () => {
  it.each(['/home', '/computers', '/bots?view=all', '/ai/agents', '/ai/settings', '/ai/new', '/bots?drawer=new'])('from %s: the chat something happened in last, here a Bot\'s', async (from) => {
    await show(from);
    expect(leads()).toBe(decodeURIComponent(BOT('chief')));
  });

  it('an agent\'s chat counts the same as a Bot\'s', async () => {
    world.chats = [chat('c-new', 60)];
    await show('/bots?view=all');
    expect(leads()).toBe(CHAT('c-new'));
  });

  it('the one last open in this tab comes before the newest, also after a list of the same area', async () => {
    const hub = await show(CHAT('c-old'));
    await hub.go('/bots?view=all');
    expect(leads()).toBe(CHAT('c-old'));
    await hub.go('/home');
    expect(leads()).toBe(CHAT('c-old'));
    await hub.go(BOT('scout'));
    await hub.go('/ai/agents');
    expect(leads()).toBe(decodeURIComponent(BOT('scout')));
  });

  it('with a chat open it stays there, and a Bot\'s other places lead to its chat', async () => {
    const hub = await show(CHAT('c-old'));
    expect(leads()).toBe(CHAT('c-old'));
    await hub.go(BOT('scout') + '&tab=work');
    expect(leads()).toBe(decodeURIComponent(BOT('scout')));
  });

  it('New only where there is no chat at all', async () => {
    world.bots = [];
    world.chats = [];
    await show('/home');
    expect(leads()).toBe('/ai/new');
  });
});

describe('a chat that cannot be shown is passed over', () => {
  it('deleted: an agent\'s chat, then a Bot', async () => {
    const hub = await show(BOT('scout'));
    await hub.go(CHAT('c-old'));
    await hub.go('/home');
    // Each time all that is on its way is waited for: a redraw asked for right after another may still be in the router's queue.
    world.gone = ['c-old'];
    await act(async () => again());
    expect(leads()).toBe(decodeURIComponent(BOT('scout')));
    world.gone = ['c-old', `${ONE}~${R}~scout`];
    await act(async () => again());
    expect(leads()).toBe(decodeURIComponent(BOT('chief')));
  });

  it('its own page found that it is not there: the sign leads on, from that page too, until it is found again', async () => {
    const hub = await show(BOT('scout'));
    await hub.go(CHAT('c-old'));
    act(() => tellMissingChat('c-old', true));
    expect(leads()).toBe(decodeURIComponent(BOT('scout')));
    await hub.go('/home');
    expect(leads()).toBe(decodeURIComponent(BOT('scout')));
    act(() => tellMissingChat('c-old', false));
    expect(leads()).toBe(CHAT('c-old'));
  });

  it('its computer is off', async () => {
    world.chats = [];
    const hub = await show(`/ai/c/c-two?computer=borealis.aa02&realm=${R}&idend=${TWO.slice(-12)}`, { computers: [computer(ONE, 'atlas'), computer(TWO, 'borealis')] as unknown as ShellData['computers'] });
    await hub.go('/home');
    expect(leads()).toContain('/ai/c/c-two');
    act(() => set({ computers: [computer(ONE, 'atlas'), computer(TWO, 'borealis', 'stopped')] as unknown as ShellData['computers'] }));
    expect(leads()).toBe(decodeURIComponent(BOT('chief')));
  });

  it('it is of another realm than the one chosen', async () => {
    world.bots = [bot('chief', 50)];
    const hub = await show(BOT('elsewhere', OTHER));
    await hub.go('/home');
    act(() => set({ realmId: R }));
    expect(leads()).toBe(decodeURIComponent(BOT('chief')));
  });

  it('the newest Bot is of another realm than the one chosen, and nothing was open yet: the one of this realm, else New', async () => {
    world.bots = [bot('chief', 50), bot('elsewhere', 99, OTHER)];
    world.chats = [];
    await show('/home', { realmId: R });
    expect(leads()).toBe(decodeURIComponent(BOT('chief')));
    world.bots = [bot('elsewhere', 99, OTHER)];
    act(() => again());
    expect(leads()).toBe('/ai/new');
  });

  it('its own page sent the person away from it', async () => {
    const hub = await show(CHAT('c-old'));
    await hub.go('/ai');
    await waitFor(() => expect(hub.at()).toBe(decodeURIComponent(BOT('chief'))));
  });
});

describe('bare /ai', () => {
  it('leads on to the chat and leaves no step of its own', async () => {
    const hub = await show('/ai');
    await waitFor(() => expect(hub.at()).toBe(decodeURIComponent(BOT('chief'))));
    expect(hub.router.history.length).toBe(1);
  });

  it('while the chats are being read it says so, and opens nothing empty', async () => {
    const hub = await show('/ai', { counting: true } as Partial<ShellData>);
    // The menu's own list may say beside it that it is reading.
    expect(screen.getByText(words['chat.opening'])).toHaveAttribute('role', 'status');
    expect(hub.at()).toBe('/ai');
    expect(leads()).toBe('/ai');
    act(() => set({ counting: false } as Partial<ShellData>));
    await waitFor(() => expect(hub.at()).toBe(decodeURIComponent(BOT('chief'))));
    expect(screen.queryByText(words['chat.opening'])).toBeNull();
  });

  it('a window or another question of the page stays as it is', async () => {
    const hub = await show('/ai?win=search');
    expect(screen.queryByText(words['chat.opening'])).toBeNull();
    expect(hub.at()).toBe('/ai?win=search');
  });
});

it('the frame around the page is drawn only for bare /ai, not for each chat, visit or parameter the latest chat is found by', async () => {
  const hub = await show('/bots?view=all');
  const before = drawn;
  await hub.go(BOT('scout'));
  await hub.go(`${BOT('scout')}&tab=files`);
  world.chats = [chat('c-newest', 99)];
  act(() => set({ computers: [computer(ONE, 'atlas'), computer(TWO, 'comet')] } as unknown as Partial<ShellData>));
  await hub.go('/computers');
  expect(leads()).toBe(decodeURIComponent(BOT('scout')));
  expect(drawn).toBe(before);
});

it('it stays the chat last open while the lists change, and goes on to the next one once that chat is deleted', async () => {
  const hub = await show('/computers');
  await hub.go(CHAT('c-old'));
  await hub.go('/computers');
  world.chats = [chat('c-newest', 99), chat('c-new', 40), chat('c-old', 5)];
  world.bots = [bot('chief', 98), bot('scout', 97)];
  act(() => again());
  expect(leads()).toBe(CHAT('c-old'));
  world.chats = [chat('c-newest', 99), chat('c-new', 40)];
  world.gone = ['c-old'];
  act(() => again());
  expect(leads()).toBe(CHAT('c-newest'));
});

it('a second tab has its own last chat, and none is left behind when the frame goes', async () => {
  const first = await show('/computers');
  await first.go(CHAT('c-old'));
  await first.go('/computers');
  expect(leads()).toBe(CHAT('c-old'));
  cleanup();
  expect(toChat('/ai')).toBe('/ai');
  // A new tab: its own memory, its own session storage.
  forgetChats();
  sessionStorage.clear();
  await show('/computers');
  expect(leads()).toBe(decodeURIComponent(BOT('chief')));
});

it('in a load without the first page the sign leads to the latest chat, and follows it', async () => {
  const hub = await show('/computers', {}, PAGES.filter((p) => p.id !== 'home'));
  await waitFor(() => expect(decodeURIComponent(sign().getAttribute('href')!)).toContain('chief'));
  await hub.go(BOT('scout'));
  await hub.go('/computers');
  await waitFor(() => expect(decodeURIComponent(sign().getAttribute('href')!)).toContain('scout'));
});

it('the jump key and the search lead to the same chat', async () => {
  await show('/home');
  expect(decodeURIComponent(toChat('/ai'))).toBe(decodeURIComponent(BOT('chief')));
  expect(toChat('/bots?view=all')).toBe('/bots?view=all');
});

it('the sign pressed again on the overview puts the keyboard into its message box, and what is typed there stays', async () => {
  await show('/home');
  const main = document.querySelector('#hub-main')!;
  main.innerHTML = '<div data-composer-lane><textarea>half a sen</textarea></div>';
  await userEvent.click(sign());
  await waitFor(() => expect(document.activeElement).toBe(main.querySelector('textarea')));
  expect(main.querySelector('textarea')!.value).toBe('half a sen');
  fireEvent.blur(main.querySelector('textarea')!);
});

it('a chat by its address: windows and details of it are left out, a new Bot\'s form is none', () => {
  expect(chatAt(CHAT('c-old') + '&details=model&win=x')).toBe(CHAT('c-old'));
  expect(chatAt('/bots?sel=a~b~c&tab=work')).toBe('/bots?sel=a~b~c'.replaceAll('~', encodeURIComponent('~')));
  expect(chatAt('/bots?sel=a&drawer=new')).toBeNull();
  expect(chatAt('/bots?view=all')).toBeNull();
  expect(chatAt('/ai/new')).toBeNull();
});
