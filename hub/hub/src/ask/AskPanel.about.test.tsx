// A page hands the panel the one thing open on it (kit askAbout): opening sends nothing, the first message names the thing by its id, the
// chat keeps it when another one is opened, and a new chat takes that one.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, configure, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootFixtureCore, capture, chooseComputer, CoreQueryProvider, fixtureWorld } from '@core';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { askAbout, useAskAbout, type AskAbout } from '@kit/askAbout';
import { parseAskMessage, resetAskForTests, useAskDock } from '@kit/ask';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { AskPanel } from './AskPanel';
import { purgeDrafts } from './drafts';
import { resetPageForTests } from './journal/pageReset';
import { setPanelView } from './panelView';
import { allEngines, resetRegistryForTests } from './registry';

// The sample agent answers at its own pace, slower than a query's usual second.
configure({ asyncUtilTimeout: 8000 });
vi.setConfig({ testTimeout: 30_000 });

const [atlas, borealis] = fixtureWorld.computers as unknown as [AskAbout['computer'], AskAbout['computer']];
const shell: ShellData = { realms: [], realmId: 'r1', computers: [atlas, borealis].map((c) => ({ id: c.id, name: c.name, running: true })) as ShellData['computers'] };
const toBot = vi.fn();
const note = (id: string, title: string, computer = atlas): AskAbout => ({
  id, kind: 'note', title, sign: 'book', computer, context: `Read it: hoody notes get ${id}`,
  asks: [{ id: 'sum', label: 'Sum it up', words: 'Sum up this note.' }, { id: 'bot', label: 'Hand to a Bot', onPress: toBot }],
});
const plan = note('n1~plan', 'Release plan'), ideas = note('n2~ideas', 'Ideas for the parser');

let show: (a: AskAbout | null) => void = () => {};
beforeEach(() => { localStorage.clear(); resetApproversForTests(); resetAskForTests(); toBot.mockClear(); act(() => { setPanelView({ k: 'new' }); }); });
afterEach(() => { cleanup(); purgeDrafts(null); resetRegistryForTests(); resetApproversForTests(); resetPageForTests(); });

async function page(first: AskAbout | null) {
  // All realms, as the Hub starts: borealis is not in the sample's own realm.
  bootFixtureCore({ realm: 'all' });
  act(() => { chooseComputer(atlas); });
  function Page() {
    const [a, set] = useState<AskAbout | null>(first);
    show = set;
    useAskAbout(a);
    return <>{useAskDock().isOpen && <AskPanel />}</>;
  }
  const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createMemoryHistory({ initialEntries: ['/notes'] }) });
  await act(async () => {
    render(<ShellDataProvider value={shell}><main id="hub-main"><CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider></main></ShellDataProvider>);
    await router.load();
  });
}
const box = () => screen.findByRole('textbox');
const engine = (c = atlas) => allEngines().find((e) => e.slot.computer === c.id)!;
const sent = (c = atlas) => Object.values(engine(c).getSnapshot().conv.users).map((u) => parseAskMessage(u.text));
const say = async (words: string) => { await userEvent.type(await box(), words); await userEvent.keyboard('{Enter}'); };

describe('the panel opened on the one thing open on the page', () => {
  it('opens and sends nothing; the first message carries kind, title, id, computer and how to read it', async () => {
    await page(plan);
    act(() => { askAbout(); });
    await box();
    expect(await screen.findByText('Release plan')).toBeInTheDocument();
    expect(screen.getByText(/I work on atlas with “Release plan”/)).toBeInTheDocument();
    expect(sent()).toEqual([]);
    await say('What is missing?');
    await waitFor(() => expect(sent()).toHaveLength(1));
    const m = sent()[0]!;
    expect(m.text).toBe('What is missing?');
    expect(m.contextLabel).toBe('Release plan');
    expect(m.context?.split('\n')[0]).toBe('Open item ID: n1~plan');
    expect(m.context).toContain('note “Release plan”');
    expect(m.context).toContain(`atlas (${atlas.id})`);
    expect(m.context).toContain('hoody notes get n1~plan');
  });

  it('the page\'s requests: words go into the box, its own function runs and sends nothing', async () => {
    await page(plan);
    act(() => { askAbout(); });
    await userEvent.click(await screen.findByRole('button', { name: 'Sum it up' }));
    expect(await box()).toHaveValue('Sum up this note.');
    await userEvent.click(screen.getByRole('button', { name: 'Hand to a Bot' }));
    expect(toBot).toHaveBeenCalledTimes(1);
    expect(sent()).toEqual([]);
  });

  it('follows another note until something is sent, and leaves it out on a press', async () => {
    await page(plan);
    act(() => { askAbout(); });
    await screen.findByText('Release plan');
    act(() => show(ideas));
    expect(await screen.findByText('Ideas for the parser')).toBeInTheDocument();
    expect(screen.queryByText('Release plan')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Don\'t send “Ideas for the parser”' }));
    expect(screen.getByText('“Ideas for the parser” is not sent')).toBeInTheDocument();
    await say('Hello');
    await waitFor(() => expect(sent()).toHaveLength(1));
    expect(sent()[0]!.context).toBeNull();
    // Left out for this thing alone, and for later tests of it put back.
    act(() => show(plan));
    expect(await screen.findByText('Release plan')).toBeInTheDocument();
  });

  it('a chat keeps its note when another is opened, says so, and a new chat takes the other one', async () => {
    await page(plan);
    act(() => { askAbout(); });
    await say('What is missing?');
    expect(await screen.findByText('This chat is about “Release plan”')).toBeInTheDocument();
    const third = note('n3~third', 'Third note');
    act(() => show(third));
    expect(screen.getByText('This chat is about “Release plan”')).toBeInTheDocument();
    // "Ask AI" on the chat's own note leaves the chat; on the other one it starts a new chat.
    act(() => show(plan));
    act(() => { askAbout(); });
    expect(sent()).toHaveLength(1);
    act(() => show(third));
    await userEvent.click(await screen.findByRole('button', { name: 'New chat about “Third note”' }));
    await waitFor(() => expect(sent()).toEqual([]));
    expect(await screen.findByText('Third note')).toBeInTheDocument();
    expect(screen.queryByText(/This chat is about/)).toBeNull();
  });

  it('works on the thing\'s own computer', async () => {
    await page(note('n9~far', 'Far note', borealis));
    act(() => { askAbout(); });
    expect(await screen.findByText(new RegExp(`I work on ${borealis.name} with “Far note”`))).toBeInTheDocument();
    expect(capture().target?.container.id).toBe(borealis.id);
    await say('Read it');
    await waitFor(() => expect(sent(borealis)).toHaveLength(1));
    expect(sent(borealis)[0]!.context).toContain(borealis.id);
  });
});
