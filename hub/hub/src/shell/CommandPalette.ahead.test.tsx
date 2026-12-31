// The search window: a letter stands in the field at once and the list follows it; a computer named in the words is the one that
// opens; a waiting row without an address opens the AI panel.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAskForTests, setAskForFixtures } from '@kit/ask';
import type { PageManifest } from '@kit/page';
import { foundRows } from './bar/find/rows.testkit';
import type { Held } from './bar/find/Things';
import type { Thing } from './bar/find/find.pure';
import { CommandPalette } from './CommandPalette';
import { ShellDataProvider, type ShellData } from './context';
import type * as matcher from './search/match';

const now = vi.hoisted(() => ({ held: undefined as unknown, late: undefined as unknown as (group: string, found: readonly unknown[] | null) => void, searches: 0, asked: 0, opened: vi.fn() }));
vi.mock('./search/deep', () => ({ loadDeep: () => Promise.resolve([]) }));
// What a computer says of itself at the right is read live; no test here is about it.
vi.mock('./bar/ComputerPart', async (load) => ({ ...(await load<object>()), Now: () => null }));
vi.mock('./search/match', async (load) => {
  const real = await load<typeof matcher>();
  return { ...real, search: (...a: Parameters<typeof real.search>) => { if (a[2] !== undefined) now.searches++; return real.search(...a); } };
});
vi.mock('./bar/find/Things', async (load) => {
  const { useEffect } = await import('react');
  return {
    ...(await load<object>()),
    HeldProbe: ({ onHeld, allChats }: { onHeld: (h: Held) => void; allChats: number }) => { const held = now.held as Held; useEffect(() => { now.asked = allChats; onHeld(held); }, [onHeld, allChats, held]); return null; },
    PageProbes: ({ onFound }: { onFound: typeof now.late }) => { useEffect(() => { now.late = onFound; }, [onFound]); return null; },
  };
});
vi.mock('@kit/ask', async (load) => ({ ...(await load<object>()), openAskDock: now.opened }));

const page = (id: string, title: string) => ({ id, path: `/${id}`, title: 'title', strings: { title, nav: title }, status: 'ready', nav: { icon: 'home', group: 'main', label: 'nav' } });
const PAGES = [page('home', 'Home'), page('computers', 'Computers'), page('files', 'Files'), page('board', 'Board'), page('api', 'API')] as unknown as PageManifest[];
const row = (id: string, name: string, runs: boolean): { thing: Thing; places: Thing[] } => {
  const mark = { kind: 'computer' as const, name };
  return {
    thing: { id: `computer:${id}`, group: 'computers', name, to: `/computers?sel=${name}`, mark, computer: id },
    places: [...(runs ? [['terminal', 'Terminal', 'shell console', '/board/open/'], ['files', 'Files', 'folder document', '/files?a=']] : []), ['storage', 'Storage', 'disk space full', '/computers?tab=storage&sel=']]
      .map(([k, label, says, to]) => ({ id: `computer:${id}:${k}`, group: 'computers', name: label!, to: to! + name, mark, computer: id, line: name, says: says! })),
  };
};
const ROWS = [row('a1', 'atlas', true), row('b2', 'borealis', true), row('c3', 'cedar', false), row('w1', 'web-1', true)];
const HELD: Held = { things: ROWS.map((r) => r.thing), places: ROWS.flatMap((r) => r.places), visits: [], waiting: [] };

async function open(shell: Partial<ShellData> = {}, pages = PAGES) {
  const onOpenChange = vi.fn();
  const data: ShellData = { realms: [{ id: 'r1', name: 'Personal' }], realmId: 'all', computers: ROWS.map((r) => ({ id: r.thing.computer!, name: r.thing.name })), computerId: 'a1', ...shell } as ShellData;
  let set: (now: Partial<ShellData>) => void = () => {};
  const Shell = () => {
    const [read, setRead] = useState<Partial<ShellData>>({});
    set = setRead;
    return <ShellDataProvider value={{ ...data, ...read }}><CommandPalette pages={pages} isOpen onOpenChange={onOpenChange} /></ShellDataProvider>;
  };
  const router = createRouter({
    routeTree: createRootRoute({ component: Shell }),
    history: createMemoryHistory({ initialEntries: ['/home'] }),
  });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  const navigate = vi.spyOn(router, 'navigate');
  const field = screen.getByRole<HTMLInputElement>('searchbox');
  await userEvent.click(field);
  await act(async () => {});
  return { field, navigate, onOpenChange, shell: (now: Partial<ShellData>) => act(async () => set(now)), went: () => (navigate.mock.calls[0]?.[0] as { href?: string } | undefined)?.href ?? '' };
}

beforeEach(() => { now.held = HELD; now.searches = 0; now.opened.mockClear(); setAskForFixtures(true); });
afterEach(() => resetAskForTests());

it('the places of all computers are not made for an empty field, only from the first letter on', async () => {
  const made = vi.fn(() => HELD.places);
  now.held = { ...HELD, get places() { return made(); } };
  await open();
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(made).not.toHaveBeenCalled();
  await userEvent.keyboard('files on borealis');
  expect(made).toHaveBeenCalled();
  expect(foundRows().join()).toMatch(/Files/);
});

describe('the letter and the list', () => {
  it('Enter right after the last letter opens the match of the new text, not the row still shown', async () => {
    const { field, went, navigate } = await open();
    await userEvent.keyboard('home');
    expect(foundRows()[0]).toMatch(/^Home/);
    // Both keys come before the list has followed: nothing is drawn between them.
    await act(async () => {
      fireEvent.change(field, { target: { value: 'files' } });
      fireEvent.keyDown(field, { key: 'Enter' });
    });
    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
    expect(went()).toBe('/files');
  });

  it('a project called like a page: Enter still opens the page, the project stands below it', async () => {
    const { went, navigate } = await open({ computers: [{ id: 'c0a7150000000000000000a1', name: 'atlas', project: '6a0000000000000000000001', projectName: 'Files' }] } as Partial<ShellData>);
    await userEvent.keyboard('files');
    expect(foundRows()[0]).toMatch(/^Files/);
    expect(foundRows().some((x) => x.startsWith('Project Files'))).toBe(true);
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
    expect(went()).toBe('/files');
  });

  it('an arrow and Enter right after the last letter open the second match of the new text', async () => {
    const { field, went, navigate } = await open();
    await userEvent.keyboard('home');
    await act(async () => {
      fireEvent.change(field, { target: { value: 'files on borealis' } });
      fireEvent.keyDown(field, { key: 'ArrowDown' });
      fireEvent.keyDown(field, { key: 'Enter' });
    });
    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
    expect(went()).toBe('/computers?sel=borealis');
  });

  it('a letter taken back, then Enter: the match of the text as it stands', async () => {
    const { field, went, navigate } = await open();
    await userEvent.keyboard('files');
    await act(async () => {
      fireEvent.change(field, { target: { value: 'filesx' } });
      fireEvent.change(field, { target: { value: 'files' } });
      fireEvent.keyDown(field, { key: 'Enter' });
    });
    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
    expect(went()).toBe('/files');
  });

  it('Enter for a text nothing matches opens nothing of the text before', async () => {
    resetAskForTests();
    const { field, navigate } = await open();
    await userEvent.keyboard('home');
    await act(async () => {
      fireEvent.change(field, { target: { value: 'qqqqzzzz' } });
      fireEvent.keyDown(field, { key: 'Enter' });
    });
    expect(navigate).not.toHaveBeenCalled();
  });

  describe('while the computers are still being read', () => {
    const NONE: Held = { things: [], places: [], visits: [], waiting: [] };
    const COMPUTERS = ROWS.map((r) => ({ id: r.thing.computer!, name: r.thing.name })) as ShellData['computers'];
    const early = async () => { now.held = NONE; return open({ computers: [], computersRead: 'loading' }); };
    const come = async (shell: Awaited<ReturnType<typeof open>>['shell']) => { now.held = HELD; await shell({ computers: COMPUTERS, computersRead: undefined }); };

    it('Enter for a name nothing has yet waits for them and opens that computer, not the agent', async () => {
      const { shell, went, navigate } = await early();
      await userEvent.keyboard('atlas{Enter}');
      expect(now.opened).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
      await come(shell);
      await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
      expect(went()).toBe('/computers?sel=atlas');
      expect(now.opened).not.toHaveBeenCalled();
    });

    it('the shell has them before the rows do: Enter waits for the rows', async () => {
      const { shell, went, navigate } = await early();
      await userEvent.keyboard('atlas{Enter}');
      await shell({ computers: COMPUTERS, computersRead: undefined });
      await act(async () => { await new Promise((go) => { setTimeout(go, 50); }); });
      expect(now.opened).not.toHaveBeenCalled();
      await come(shell);
      await waitFor(() => expect(went()).toBe('/computers?sel=atlas'));
      expect(navigate).toHaveBeenCalledTimes(1);
    });

    it('a page opens at once, and a letter after the Enter takes a waiting one back', async () => {
      const { shell, went, navigate } = await early();
      await userEvent.keyboard('atla{Enter}s');
      await come(shell);
      await act(async () => { await new Promise((go) => { setTimeout(go, 50); }); });
      expect(navigate).not.toHaveBeenCalled();
      await userEvent.keyboard('{Backspace>5/}files{Enter}');
      await waitFor(() => expect(went()).toBe('/files'));
    });

    it('they do not come: after a while Enter asks the agent, as the row says', async () => {
      await early();
      await userEvent.keyboard('atlas{Enter}');
      await waitFor(() => expect(now.opened).toHaveBeenCalledTimes(1), { timeout: 6000 });
    }, 10_000);

    it('none will come, since the only one is being deleted: Enter asks the agent at once', async () => {
      now.held = NONE;
      await open({ computers: COMPUTERS.slice(0, 1).map((c) => ({ ...c, lifecycle: 'gone' })) as ShellData['computers'] });
      await userEvent.keyboard('zebra{Enter}');
      await waitFor(() => expect(now.opened).toHaveBeenCalledTimes(1), { timeout: 1000 });
    });
  });

  it('an input method that is composing keeps its Enter', async () => {
    const { field, navigate } = await open();
    await act(async () => {
      fireEvent.change(field, { target: { value: 'files' } });
      fireEvent.keyDown(field, { key: 'Enter', isComposing: true, keyCode: 229 });
    });
    expect(navigate).not.toHaveBeenCalled();
  });

  it('searches once for a letter, and again only when what Notes or Email found is something else', async () => {
    const { field } = await open();
    await userEvent.keyboard('hom');
    now.searches = 0;
    await act(async () => { fireEvent.change(field, { target: { value: 'home' } }); });
    expect(now.searches).toBe(1);
    await act(async () => now.late('notes', null));
    await act(async () => now.late('mail', []));
    expect(now.searches).toBe(1);
    const found = [{ id: 'n1', name: 'Home repairs', to: '/home?note=1' }];
    await act(async () => now.late('notes', found));
    expect(foundRows().join()).toContain('Home repairs');
    const after = now.searches;
    await act(async () => now.late('notes', [...found.map((x) => ({ ...x }))]));
    expect(now.searches).toBe(after);
  });
});

describe('a computer named in the words', () => {
  it.each([
    ['files on borealis', '/files?a=borealis'],
    ['borealis terminal', '/board/open/borealis'],
    ['show me the files of borealis please', '/files?a=borealis'],
    // It is off: it has no terminal now, and its page has the button that starts it.
    ['terminal on cedar', '/computers?sel=cedar'],
  ])('%s', async (words, to) => {
    const { went } = await open();
    await userEvent.keyboard(words);
    await userEvent.keyboard('{Enter}');
    expect(went()).toBe(to);
  });

  it.each([
    ['files on quokka', 'quokka'], ['the files of quokka', 'quokka'], ['show me the terminal on quokka please', 'quokka'], ['web-3 files', 'web-3'],
    // Close to a listed one, but not it; a word that is a page's name here.
    ['files on web-3', 'web-3'], ['terminal on borealsi', 'borealsi'], ['files on api', 'api'],
  ])('%s: it says that none is listed, and Enter opens the list of computers', async (words, name) => {
    const { went } = await open();
    await userEvent.keyboard(words);
    expect(screen.getByRole('group', { name: `No computer named “${name}” is listed` })).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    expect(went()).toBe('/computers');
  });

  it.each([['terminal on startup', /^Board/], ['files on quokka', /^Files/]])('%s: what the words find otherwise stands right below, one arrow key away', async (words, second) => {
    const pages = PAGES.map((p) => (p.id === 'board' ? { ...p, commands: [{ id: 'new', label: 'title', keywords: ['terminal'] }] } : p)) as unknown as PageManifest[];
    await open({ setRealm: vi.fn(), realmId: 'r1' }, pages);
    await userEvent.keyboard(words);
    expect(foundRows()[0]).toMatch(/^Computers/);
    expect(foundRows()[1]).toMatch(second);
  });

  it.each(['utf-8 files', 'gpt-5 terminal'])('%s: a word shaped like a name is none without "on"', async (words) => {
    await open();
    await userEvent.keyboard(words);
    expect(screen.queryByText(/No computer named/)).toBeNull();
    expect(foundRows()[0] ?? '').not.toMatch(/^Computers/);
  });

  it('names the realm that is shown, and nothing is claimed while the list is not read', async () => {
    const setRealm = vi.fn();
    await open({ realmId: 'r1', setRealm });
    await userEvent.keyboard('files on quokka');
    // It may be in another realm: the way to all of them stands with it.
    expect(foundRows().some((r) => r.startsWith('All realms'))).toBe(true);
    expect(screen.getByRole('group', { name: 'No computer named “quokka” is listed in Personal' })).toBeInTheDocument();
  });

  it('claims nothing while the list of computers is not known, and still opens no other one', async () => {
    const { went } = await open({ computersRead: 'unknown' });
    await userEvent.keyboard('files on quokka');
    expect(screen.queryByText(/No computer named/)).toBeNull();
    await userEvent.keyboard('{Enter}');
    expect(went()).toBe('/computers');
  });

  it.each(['files', 'open files', 'files on my computer', 'bore', 'files on bor', 'why is the terminal slow', 'csv files', 'terminal frozen', 'files on my laptop', 'files on both computers', 'files in files'])('%s: no name is made up', async (words) => {
    await open();
    await userEvent.keyboard(words);
    expect(screen.queryByText(/No computer named/)).toBeNull();
  });
});

describe('chats on computers that are not read by themselves', () => {
  it('the last row says so, and a press asks for them while the window stays open', async () => {
    now.held = { ...HELD, more: { left: 3, reading: false } } satisfies Held;
    const { onOpenChange } = await open();
    expect(screen.queryByText(/more computers/)).toBeNull();
    await userEvent.keyboard('home');
    expect(foundRows().at(-1)).toMatch(/^Chats on 3 more computers: search there too/);
    expect(foundRows()[0]).toMatch(/^Home/);
    expect(now.asked).toBe(0);
    await userEvent.click(screen.getByRole('menuitem', { name: /3 more computers/ }));
    expect(now.asked).toBe(1);
    expect(onOpenChange).not.toHaveBeenCalled();
  });
  it('says while it reads, and a press then asks for nothing more', async () => {
    now.held = { ...HELD, more: { left: 1, reading: true } } satisfies Held;
    await open();
    await userEvent.keyboard('home');
    await userEvent.click(screen.getByRole('menuitem', { name: /Reading the chats on 1 more computer$/ }));
    expect(now.asked).toBe(0);
  });
  it('stays the active row while Notes or Email answer; when it goes, the best match is active', async () => {
    now.held = { ...HELD, more: { left: 1, reading: false } } satisfies Held;
    const { went } = await open();
    await userEvent.keyboard('home');
    await userEvent.keyboard('{ArrowUp}');
    const active = () => document.querySelector('[role="menuitem"][data-focused="true"]')?.textContent ?? '';
    await waitFor(() => expect(active()).toMatch(/^Chats on 1 more/));
    await act(async () => now.late('notes', [{ id: 'n1', name: 'Home repairs', to: '/home?note=1' }]));
    expect(active()).toMatch(/^Chats on 1 more/);
    now.held = HELD;
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(active()).toMatch(/^Home/));
    await userEvent.keyboard('{Enter}');
    expect(went()).toBe('/home');
  });
  it('no such row where all are read', async () => {
    await open();
    await userEvent.keyboard('home');
    expect(foundRows().join()).not.toContain('more computer');
  });
});

it('a waiting row without an address opens the AI panel', async () => {
  now.held = { ...HELD, waiting: [{ id: 'wait:panel', name: 'AI panel', note: 'Waits for you', act: 'Answer', mark: { kind: 'agent', state: 'needs' } }] } satisfies Held;
  const { onOpenChange } = await open();
  await userEvent.click(screen.getByRole('menuitem', { name: /AI panel/ }));
  expect(onOpenChange).toHaveBeenCalledWith(false);
  await waitFor(() => expect(now.opened).toHaveBeenCalled());
});
