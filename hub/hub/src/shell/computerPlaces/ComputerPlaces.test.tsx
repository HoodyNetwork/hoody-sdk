// The rows under an opened computer: the ways into it, what lives on it, and its settings. Each leads to this computer's things only, one row
// is marked, and a computer that does not run offers nothing that needs it running.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEffect } from 'react';
import { bootFixtureCore, computerSel } from '@core';
import { MenuProvider } from '../AreasRow';
import { ShellDataProvider, type ShellBot, type ShellComputer } from '../context';
import { ComputerPlaces } from './ComputerPlaces';
import { useHeldPage } from './heldPage';

vi.mock('../../pages/vms/menu', () => ({ VmsOf: ({ draw }: { draw: (vms: readonly { name: string; href: string; state: string }[] | null) => unknown }) => draw(vms) }));
vi.mock('../../pages/computers/menuNumbers', () => ({ NumbersOf: ({ target, onNumbers }: { target: { container: { id: string } }; onNumbers: (n: object) => void }) => { useEffect(() => { asked.push(target.container.id); onNumbers(numbers); }, [target, onNumbers]); return null; } }));
vi.mock('../../pages/browsers/menuNumber', () => ({ BrowsersOf: ({ onNumber }: { onNumber: (n: number | undefined) => void }) => { useEffect(() => onNumber(browsers), [onNumber]); return null; } }));
let numbers: object = {};
let browsers: number | undefined;
const asked: string[] = [];
let vms: { name: string; href: string; state: string }[] | null = null;

const ATLAS: ShellComputer = { id: 'c0a7150000000000000000a1', name: 'atlas', state: 'running', project: 'aaaaaaaaaaaaaaaaaaaaaaaa',
  target: { project: { id: 'aaaaaaaaaaaaaaaaaaaaaaaa' }, container: { id: 'c0a7150000000000000000a1' }, server: { name: 'n1' } } as unknown as NonNullable<ShellComputer['target']> };
const BOTS = [{ id: 'one', name: 'Chief', computer: ATLAS.id, waiting: true }] as unknown as ShellBot[];

const show = (computer: ShellComputer = ATLAS, path = '/computers', search: Record<string, string> = {}, bots: readonly ShellBot[] = []) => render(
  <QueryClientProvider client={new QueryClient()}><ShellDataProvider value={{ realms: [], realmId: 'all', computers: [computer], computerId: computer.id, botsWaiting: 0, menuBots: bots }}>
    <MenuProvider value={{ area: 'computers', follow: () => {}, go: () => {}, path, search, pins: { has: () => false, toggle: () => {}, full: false }, touch: false }}>
      <ul aria-label="rows"><ComputerPlaces computer={computer} /></ul><Held />
    </MenuProvider>
  </ShellDataProvider></QueryClientProvider>,
);
/** What the general rows of the menu read: the page whose mark stands under a computer. */
function Held() { return <output>{useHeldPage() ?? 'none'}</output>; }
const links = () => within(screen.getByRole('list', { name: 'rows' })).getAllByRole('link');
const hrefOf = (name: RegExp) => links().find((a) => name.test(a.textContent ?? ''))?.getAttribute('href') ?? '';
const marked = () => [...document.querySelectorAll('[aria-current="page"]')].map((x) => x.textContent);

beforeEach(() => { localStorage.clear(); vms = null; numbers = {}; browsers = undefined; asked.length = 0; bootFixtureCore({ rules: [] }); });
afterEach(cleanup);

describe('the rows under a computer', () => {
  it('stand in one order, and each leads to the things of this computer only', () => {
    show();
    expect(links().map((a) => a.textContent)).toEqual(['Terminal', 'Desktop', 'Files', 'AI & Bots', 'Schedules', 'Browsers', 'Programs', 'Scripts', 'Settings & access']);
    expect(hrefOf(/^AI/)).toContain(`computer=${ATLAS.id}`);
    expect(hrefOf(/^Schedules/)).toContain(`computer-name=${ATLAS.id}`);
    expect(hrefOf(/^Browsers/)).toContain(`/browsers?computer=${ATLAS.id}`);
    expect(hrefOf(/^Scripts/)).toMatch(/computer=atlas/);
    expect(hrefOf(/^Programs/)).toMatch(/sel=atlas.*tab=programs/);
    expect(hrefOf(/^Settings & access/)).toMatch(/sel=atlas.*tab=settings/);
  });

  it('VMs stand only where there are some', async () => {
    vms = [{ name: 'win', href: '/vms/win', state: 'running' }];
    show();
    expect((await screen.findByRole('link', { name: /^VMs/ })).getAttribute('href')).toMatch(/computer=atlas/);
    cleanup();
    vms = [];
    show();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('link', { name: /^VMs/ })).toBeNull();
  });

  it('a number stands beside what there is, and nothing beside what is none or not known', async () => {
    numbers = { programs: 4, schedules: 3, terminals: 0 };
    browsers = 2;
    show();
    expect(await screen.findByRole('link', { name: 'Programs 4' })).toBeInTheDocument();
    expect(links().map((a) => a.textContent)).toEqual(['Terminal', 'Desktop', 'Files', 'AI & Bots', 'Schedules 3', 'Browsers 2', 'Programs 4', 'Scripts', 'Settings & access']);
    cleanup();
    numbers = { schedules: 3, schedulesAtLeast: true };
    show();
    expect(await screen.findByRole('link', { name: 'Schedules 3+' })).toBeInTheDocument();
    // A mere count is no lamp.
    expect(screen.getByRole('list', { name: 'rows' }).querySelector('[data-state]')).toBeNull();
  });

  it('a number that is only a lower bound says why when its row is reached, a whole one says nothing', async () => {
    numbers = { schedules: 3, schedulesAtLeast: true, programs: 4 };
    show();
    const row = await screen.findByRole('link', { name: 'Schedules 3+' });
    const user = userEvent.setup();
    while (document.activeElement !== row) await user.tab();
    const why = 'There may be more. Some schedules could not be read.';
    // The card is for the eyes and hidden from a screen reader, which hears the same words with the row.
    const card = () => document.querySelector('[data-hover-card]');
    await waitFor(() => expect(card()).toHaveTextContent(why));
    expect(row).toHaveAccessibleDescription(why);
    const whole = screen.getByRole('link', { name: 'Programs 4' });
    while (document.activeElement !== whole) await user.tab();
    await waitFor(() => expect(card()).toBeNull());
    expect(whole).toHaveAccessibleDescription('');
  });

  it('a program that failed has the lamp and its word, beside the number of those that run', async () => {
    numbers = { programs: 1, failed: true };
    show();
    const row = await screen.findByRole('link', { name: /^Programs.*failed.*1$/i });
    expect(row.querySelector('[data-state]')).not.toBeNull();
  });

  it('a computer that does not run is not asked and has no numbers', async () => {
    numbers = { programs: 4 };
    show({ ...ATLAS, state: 'stopped' });
    await new Promise((r) => setTimeout(r, 50));
    expect(asked).toEqual([]);
    expect(links().map((a) => a.textContent)).toEqual(['Files', 'Programs', 'Settings & access']);
  });

  it('what waits for the person is said on its row by a mark, beside the number', () => {
    show(ATLAS, '/computers', {}, BOTS);
    const row = links().find((a) => /^AI/.test(a.textContent ?? ''))!;
    expect(row.textContent).toMatch(/ 1$/);
    expect(row.querySelector('[data-state], [role=img], svg + *, .mark')).not.toBeNull();
  });

  it('one row is marked: Settings & access for every place it leads to, Programs for its own', () => {
    for (const tab of ['settings', 'storage', 'connect', 'permissions', 'network']) {
      show(ATLAS, '/computers', { sel: computerSel(ATLAS), tab });
      expect(marked()).toEqual(['Settings & access']);
      cleanup();
    }
    show(ATLAS, '/computers', { sel: computerSel(ATLAS), tab: 'programs' });
    expect(marked()).toEqual(['Programs']);
  });

  it('Scripts and VMs of this computer take the mark from the general rows, and give it back', async () => {
    show();
    expect(screen.getByRole('status')).toHaveTextContent('none');
    cleanup();
    show(ATLAS, '/scripts', { computer: computerSel(ATLAS) });
    expect(marked()).toEqual(['Scripts']);
    expect(screen.getByRole('status')).toHaveTextContent('scripts');
    cleanup();
    show(ATLAS, '/scripts');
    expect(marked()).toEqual([]);
    expect(screen.getByRole('status')).toHaveTextContent('none');
    cleanup();
    vms = [{ name: 'win', href: '/vms/win', state: 'running' }];
    show(ATLAS, '/vms');
    await screen.findByRole('link', { name: /^VMs/ });
    expect(screen.getByRole('status')).toHaveTextContent('vms');
  });

  it('a stopped computer keeps the ways that work: Files, Programs, Settings & access', () => {
    show({ ...ATLAS, state: 'stopped' });
    expect(links().map((a) => a.textContent)).toEqual(['Files', 'Programs', 'Settings & access']);
    expect(screen.getByRole('button', { name: /Terminal/ })).toHaveAttribute('aria-disabled', 'true');
  });
});
