// A thing on another computer is opened while a chat stands in the panel: the chat stays in view, on its own computer, with the words not sent yet. A computer
// chosen by hand and a press on Ask AI go to the other computer instead. Under all realms the sample has one agent for the chat, however it is opened.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, configure, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootFixtureCore, capture, chooseComputer, CoreQueryProvider, fixtureWorld } from '@core';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { askAbout, tellAbout, type AskAbout } from '@kit/askAbout';
import { resetAskForTests } from '@kit/ask';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { PagesProvider } from '../shell/pageLinks';
import { AskPanel } from './AskPanel';
import { purgeDrafts } from './drafts';
import { resetPageForTests } from './journal/pageReset';
import { setPanelView, usePanelView, type PanelView } from './panelView';
import { allEngines, resetRegistryForTests } from './registry';

// What the panel shows is read from its view; the AI page's own chat is not drawn here.
vi.mock('./PanelParts', async (real) => ({ ...(await real<typeof import('./PanelParts')>()), PanelFace: () => <p>The AI page&apos;s chat</p> }));
configure({ asyncUtilTimeout: 8000 });
vi.setConfig({ testTimeout: 30_000 });

const [atlas, borealis] = fixtureWorld.computers as unknown as [AskAbout['computer'], AskAbout['computer']];
const shell: ShellData = { realms: [], realmId: 'all', computers: [atlas, borealis].map((c) => ({ id: c.id, name: c.name, running: true })) as ShellData['computers'] };
const pg = (id: string) => ({ id, path: `/${id}`, title: id, nav: { section: 'main', order: 1 } }) as unknown as PageManifest;
const far: AskAbout = { id: 'n9~far', kind: 'note', title: 'Far note', sign: 'book', computer: borealis };

let view: PanelView, off = () => {};
function Probe(): ReactElement { view = usePanelView(); return <AskPanel />; }
beforeEach(() => { localStorage.clear(); resetApproversForTests(); resetAskForTests(); act(() => { setPanelView({ k: 'new' }); }); });
afterEach(() => { off(); off = () => {}; cleanup(); purgeDrafts(null); resetRegistryForTests(); resetApproversForTests(); resetPageForTests(); });

/** A chat on atlas with its first message sent, and half a thought in the box. */
async function chatOnAtlas(): Promise<string> {
  bootFixtureCore({ realm: 'all' });
  act(() => { chooseComputer(atlas); });
  const Page = () => <PagesProvider pages={[pg('ai'), pg('notes')]}><ShellDataProvider value={shell}><CoreQueryProvider><Probe /></CoreQueryProvider></ShellDataProvider></PagesProvider>;
  const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createMemoryHistory({ initialEntries: ['/notes'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  await userEvent.type(await screen.findByRole('textbox'), 'What is missing?');
  await userEvent.keyboard('{Enter}');
  const eng = () => allEngines().find((e) => e.slot.computer === atlas.id)!;
  await waitFor(() => expect(eng().session()).toBeTruthy());
  await userEvent.type(await screen.findByRole('textbox'), 'half a thought');
  return eng().session()!;
}

describe('a chat in the panel when the current computer changes', () => {
  it('stays with its words when a thing on another computer was opened', async () => {
    const sid = await chatOnAtlas();
    act(() => { off = tellAbout(far); chooseComputer(borealis); });
    await waitFor(() => expect(view.k).toBe('chat'));
    expect(view).toMatchObject({ chat: { sid, id: atlas.id }, from: { words: 'half a thought' } });
    expect(capture().target?.container.id).toBe(borealis.id);
  });

  it('gives way when the person chose the computer by hand', async () => {
    await chatOnAtlas();
    act(() => { chooseComputer(borealis); });
    await waitFor(() => expect(allEngines().some((e) => e.slot.computer === borealis.id)).toBe(true));
    expect(view.k).toBe('new');
  });

  it('gives way to a new chat on a press on Ask AI', async () => {
    await chatOnAtlas();
    act(() => { off = tellAbout(far); askAbout(); });
    await waitFor(() => expect(allEngines().some((e) => e.slot.computer === borealis.id)).toBe(true));
    expect(view.k).toBe('new');
  });
});
