// All realms at the top: a new chat of the side panel goes to the computer's own realm. In several the panel asks which, above a message box
// that takes text all the same, and nothing is made before one is chosen. Realms that could not be read are said there, with Try again.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootFixtureCore, chooseComputer, CoreQueryProvider, fixtureWorld } from '@core';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { resetAskForTests } from '@kit/ask';
import type { PageManifest } from '@kit/page';
import { makeT } from '@kit/strings';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { PagesProvider } from '../shell/pageLinks';
import { AskPanel, Recent, RecentUnread } from './AskPanel';
import { purgeDrafts } from './drafts';
import { resetPageForTests } from './journal/pageReset';
import { setPanelView } from './panelView';
import { allEngines, resetRegistryForTests } from './registry';
import strings from './strings.en.json';

configure({ asyncUtilTimeout: 8000 });
vi.setConfig({ testTimeout: 30_000 });

const t = makeT(strings);
const atlas = fixtureWorld.computers[0] as unknown as { id: string; name: string; realm_ids: string[] };
const [FIRST, SECOND] = ['f1f1f1f1f1f1f1f1f1f1f1f1', 'f2f2f2f2f2f2f2f2f2f2f2f2'];
const shell: ShellData = { realms: [], realmId: 'all', computers: [{ id: atlas.id, name: atlas.name, running: true }] as ShellData['computers'] };
const pg = (id: string) => ({ id, path: `/${id}`, title: id, nav: { section: 'main', order: 1 } }) as unknown as PageManifest;
const eng = () => allEngines().find((e) => e.slot.computer === atlas.id)!;

beforeEach(() => { localStorage.clear(); resetApproversForTests(); resetAskForTests(); act(() => { setPanelView({ k: 'new' }); }); });
afterEach(() => { cleanup(); purgeDrafts(null); resetRegistryForTests(); resetApproversForTests(); resetPageForTests(); window.history.replaceState(null, '', '/'); });

async function open(askfx = '') {
  window.history.replaceState(null, '', askfx ? `/?askfx=${askfx}` : '/');
  bootFixtureCore({ realm: 'all' });
  act(() => { chooseComputer(atlas as never); });
  const Page = () => <PagesProvider pages={[pg('ai')]}><ShellDataProvider value={shell}><CoreQueryProvider><AskPanel /></CoreQueryProvider></ShellDataProvider></PagesProvider>;
  const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createMemoryHistory({ initialEntries: ['/ai'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  return screen.findByRole('textbox');
}

describe('a new chat of the panel under All realms', () => {
  it('a computer in one realm: nothing is asked, and the chat is made there', async () => {
    await userEvent.type(await open(), 'What is new?');
    await waitFor(() => expect(eng().getSnapshot().phase).toBe('ready'));
    expect(screen.queryByText('Which realm is this for?')).toBeNull();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(eng().session()).toBeTruthy());
    expect(eng().record?.r).toBe(atlas.realm_ids[0]);
  });

  it('in several: Send opens the choice and keeps the text; chosen, it goes there', async () => {
    const box = await open('severalRealms');
    // The words on the screen, and the same for the field's name.
    await screen.findAllByText('Which realm is this for?');
    expect(screen.queryByText(strings['ask.pickRealmTop'])).toBeNull();
    await userEvent.type(box, 'What is new?');
    await userEvent.keyboard('{Enter}');
    const rows = await screen.findAllByRole('option');
    expect(rows).toHaveLength(2);
    expect(eng().hasConversation()).toBe(false);
    expect(screen.getByRole('textbox', { hidden: true })).toHaveValue('What is new?');
    await userEvent.click(rows[1]!);
    await waitFor(() => expect(eng().getSnapshot().phase).toBe('ready'));
    await userEvent.click(await screen.findByRole('textbox'));
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(eng().session()).toBeTruthy());
    expect(eng().record?.r).toBe(SECOND);
    expect(screen.queryByText('Which realm is this for?')).toBeNull();
  });

  it('realms that could not be read: said above the box, with Try again, and nothing goes', async () => {
    const box = await open('realmsUnread');
    await screen.findByText(`Couldn't read which realms ${atlas.name} is in.`);
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
    await userEvent.type(box, 'What is new?');
    await userEvent.keyboard('{Enter}');
    expect(eng().hasConversation()).toBe(false);
    expect(box).toHaveValue('What is new?');
  });
});

describe('Recent under All realms', () => {
  const row = (k1: string, realm?: string) => ({ k1, title: `Chat ${k1}`, at: 0, ph: 'completed', current: false, ...(realm ? { realm } : {}) });
  it('a row names its realm where the list holds several', () => {
    render(<Recent rows={[row('a', 'global'), row('b')]} act={null} ph={null} onPick={() => {}} t={t} />);
    expect(screen.getAllByText('Global')).toHaveLength(1);
  });
  it('a realm that was not read is named, and read again', async () => {
    const again = vi.fn();
    const { container } = render(<RecentUnread realms={['global', FIRST]} onRetry={again} t={t} />);
    expect(screen.getByText("Couldn't read the chats in Global.")).toBeInTheDocument();
    await userEvent.click(within(container).getAllByRole('button', { name: 'Try again' })[1]!);
    expect(again).toHaveBeenCalledTimes(1);
  });
});
