// The computer switcher never says "No computers yet" for a list it does not know. A list
// still loading reads as loading; a read that failed (or an empty page of a longer list) reads as not loaded, with
// Try again; "No computers yet" only for a whole list that answered zero.
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { RouterProvider } from 'react-aria-components';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { ComputerPart } from './bar/ComputerPart';
import { ShellDataProvider, type ShellData } from './context';
import { PagesProvider } from './pageLinks';
import { ComputerSwitcher, PhoneContext } from './Switchers';
import { render } from './testing/inHub';

// A token session has no account capability: no Get a computer (the classic Hub's link included).
const cap = vi.hoisted(() => ({ account: true }));
vi.mock('@core', async (importOriginal) => ({ ...(await importOriginal<object>()), useCan: () => cap.account, computerColor: () => null }));
// The readings beside the bar's open list are the Computers page's own.
vi.mock('./bar/glance', () => ({ Glance: () => null }));

const pg = (id: string) => ({ id, path: `/${id}`, title: id, strings: {}, status: 'ready' }) as unknown as PageManifest;
const R1 = '6a00000000000000000000c1';
const R2 = '6a00000000000000000000c2';
const navigate = vi.fn();

function mount(node: ReactNode, data: Partial<ShellData> = {}, pages: PageManifest[] = [pg('computers')]) {
  render(
    <RouterProvider navigate={navigate}>
      <PagesProvider pages={pages}>
        <ShellDataProvider value={{ realms: [{ id: R1, name: 'Personal' }], realmId: R1, computers: [], clearComputer: vi.fn(), ...data } as ShellData}>
          {node}
        </ShellDataProvider>
      </PagesProvider>
    </RouterProvider>,
  );
}
// The provider moves to loading when Try again is pressed, as live.tsx does (refetch: fetching).
function Retrying({ children, data = {}, onRetry, initial = 'unknown' }: { children: ReactNode; data?: Partial<ShellData>; onRetry?: () => void; initial?: 'loading' | 'unknown' }) {
  const [read, setRead] = useState<'loading' | 'unknown'>(initial);
  const value = { realms: [{ id: R1, name: 'Personal' }], realmId: R1, computers: [], computersRead: read, retryComputers: () => { onRetry?.(); setRead('loading'); }, ...data } as ShellData;
  return (
    <RouterProvider navigate={navigate}>
      <PagesProvider pages={[pg('computers')]}>
        <ShellDataProvider value={value}>{children}</ShellDataProvider>
      </PagesProvider>
    </RouterProvider>
  );
}
const press = async (el: Element) => act(async () => { fireEvent.click(el); });
const trigger = () => screen.getByRole('button', { name: / Computer$/ });
const menuItems = () => Array.from(document.querySelectorAll('[role="menu"] [role^="menuitem"]')).map((m) => m.textContent);
/** Opens the list of the Hub's own bar: its window, the words of each computer's row, and the buttons at its foot. */
async function openList() {
  await press(trigger());
  const box = screen.getByRole('dialog', { name: 'Computer' });
  return {
    box,
    rows: within(box).queryAllByRole('option').map((o) => Array.from(o.querySelectorAll('bdi')).map((b) => b.textContent)),
    foot: Array.from(box.querySelectorAll('footer button, footer a')).map((b) => b.textContent),
  };
}
const openSheet = async () => press(screen.getByRole('button', { name: / Realm and computer$/ }));
const computerList = () => screen.getByRole('heading', { name: 'Computer' }).nextElementSibling as HTMLElement;
const computerRows = () => Array.from(computerList().querySelectorAll('li')).map((li) => li.textContent);

afterEach(() => {
  navigate.mockReset();
  cap.account = true;
});

describe('computer switcher: a list it does not know is never "none"', () => {
  it('loading: the trigger reads as loading (busy mark, named as loading), never "No computers yet"', async () => {
    // The Hub's own bar: its words say it, and the open list is the busy one.
    mount(<ComputerPart />, { computersRead: 'loading' });
    expect(trigger()).toHaveTextContent('Loading computers…');
    expect(trigger()).not.toHaveTextContent('No computers yet');
    expect(trigger()).toHaveAccessibleName('Loading computers… Computer');
    const { box, rows, foot } = await openList();
    expect(box.querySelector('[aria-busy="true"] [role="status"]')).toHaveTextContent('Loading…');
    expect(box).not.toHaveTextContent('No computers yet');
    expect(rows).toEqual([]);
    expect(foot).toEqual(['New computer']);
    cleanup();
    // The switcher in a design's own bar.
    mount(<ComputerSwitcher />, { computersRead: 'loading' });
    expect(trigger()).toHaveTextContent('Loading computers…');
    expect(trigger()).not.toHaveTextContent('No computers yet');
    expect(trigger()).toHaveAccessibleName('Loading computers… Computer');
    expect(trigger().querySelector('[data-hub-list-busy]')).not.toBeNull();
    await press(trigger());
    expect(menuItems()).toEqual(['Loading computers…', 'New computer']);
  });

  it('not loaded: the trigger says so, and the menu starts with Try again, which asks for the list once', async () => {
    const retryComputers = vi.fn();
    // The Hub's own bar.
    mount(<ComputerPart />, { computersRead: 'unknown', retryComputers });
    expect(trigger()).toHaveTextContent("Didn't load");
    expect(trigger()).not.toHaveTextContent('No computers yet');
    expect(trigger()).toHaveAccessibleName("Didn't load Computer");
    const { box, rows, foot } = await openList();
    expect(box).toHaveTextContent("The list didn't load.");
    expect(box).not.toHaveTextContent('No computers yet');
    expect(box.querySelector('[aria-busy="true"]')).toBeNull();
    expect(rows).toEqual([]);
    expect(foot).toEqual(['New computer']);
    const again = within(box).getByRole('button', { name: 'Try again' });
    expect(again.compareDocumentPosition(within(box).getByRole('button', { name: 'New computer' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await press(again);
    expect(retryComputers).toHaveBeenCalledTimes(1);
    cleanup();
    retryComputers.mockClear();
    // The switcher in a design's own bar.
    mount(<ComputerSwitcher />, { computersRead: 'unknown', retryComputers });
    expect(trigger()).toHaveTextContent('Computers not loaded');
    expect(trigger()).toHaveAccessibleName('Computers not loaded Computer');
    expect(trigger().querySelector('[data-hub-list-busy]')).toBeNull();
    await press(trigger());
    expect(menuItems()).toEqual(['Try again', 'New computer']);
    await press(screen.getByRole('menuitem', { name: 'Try again' }));
    expect(retryComputers).toHaveBeenCalledTimes(1);
  });

  it('not loaded without Get a computer (a token session): the switcher still shows, so Try again stays reachable', async () => {
    const retryComputers = vi.fn();
    cap.account = false;
    mount(<ComputerSwitcher />, { computersRead: 'unknown', retryComputers });
    await press(trigger());
    expect(menuItems()).toEqual(['Try again']);
  });

  it('a known empty list still says "No computers yet"', async () => {
    mount(<ComputerSwitcher />);
    expect(trigger()).toHaveTextContent('No computers yet');
    expect(trigger()).toHaveAccessibleName('No computers yet Computer');
  });

  it('listed computers win over a read state: no Try again, no busy mark (a refetch of a known list)', async () => {
    const known: Partial<ShellData> = { computersRead: 'unknown', retryComputers: vi.fn(), computers: [{ id: 'a1', name: 'alpha', running: true }], computerId: 'a1' };
    // The Hub's own bar.
    mount(<ComputerPart />, known);
    expect(trigger()).toHaveAccessibleName('alpha Running Computer');
    const { box, rows, foot } = await openList();
    expect(rows).toEqual([['alpha', 'Running']]);
    expect(foot).toEqual(['New computer', 'All computers']);
    expect(box).not.toHaveTextContent("The list didn't load.");
    expect(within(box).queryByRole('button', { name: /Try again/ })).toBeNull();
    expect(box.querySelector('[aria-busy="true"]')).toBeNull();
    cleanup();
    // The switcher in a design's own bar.
    mount(<ComputerSwitcher />, known);
    expect(trigger()).toHaveTextContent('alpha');
    expect(trigger()).not.toHaveTextContent('Computers not loaded');
    await press(trigger());
    // A: the letter mark of a computer without a colour (hidden from a screen reader).
    expect(menuItems()).toEqual(['All computers', 'alphaRunning', 'New computer']);
  });

  it('listed computers win over loading: the caret stays, no busy mark', () => {
    mount(<ComputerSwitcher />, { computersRead: 'loading', computers: [{ id: 'a1', name: 'alpha', running: true }], computerId: 'a1' });
    expect(trigger().querySelector('[data-hub-list-busy]')).toBeNull();
  });
});

describe('Try again keeps the switcher while the list reads again', () => {
  it('desktop, without Get a computer (a token session): the trigger stays and reads as loading', async () => {
    cap.account = false;
    render(<Retrying><ComputerSwitcher /></Retrying>);
    await press(trigger());
    await press(screen.getByRole('menuitem', { name: 'Try again' }));
    expect(trigger()).toHaveTextContent('Loading computers…');
    await press(trigger());
    expect(menuItems()).toEqual(['Loading computers…']);
  });

  it('phone, no realm and no Get a computer: Enter on Try again keeps the sheet open, reads as loading, focus stays on it', async () => {
    const user = userEvent.setup();
    const asked = vi.fn();
    cap.account = false;
    render(<Retrying data={{ realms: [], realmId: 'all' }} onRetry={asked}><PhoneContext /></Retrying>);
    await openSheet();
    const again = screen.getByRole('button', { name: 'Try again' });
    await act(async () => again.focus());
    await user.keyboard('{Enter}');
    const sheet = screen.getByRole('dialog', { name: 'Realm and computer' });
    expect(computerRows()).toEqual(['Loading computers…', 'Try again']);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Try again' }));
    expect(sheet.contains(document.activeElement)).toBe(true);
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveAttribute('aria-disabled', 'true');
    // Pending: a second press while the list reads asks for nothing.
    await user.keyboard('{Enter}');
    expect(asked).toHaveBeenCalledTimes(1);
    expect(computerRows()).toEqual(['Loading computers…', 'Try again']);
  });

  it('phone: a first read nobody asked for has no Try again, even with a retry on hand', async () => {
    render(<Retrying initial="loading"><PhoneContext /></Retrying>);
    await openSheet();
    expect(computerRows()).toEqual(['Loading computers…', 'New computer']);
  });

  it('phone, no realm and no Get a computer: a first read keeps the chip, and the sheet reads as loading', async () => {
    cap.account = false;
    render(<Retrying data={{ realms: [], realmId: 'all' }} initial="loading"><PhoneContext /></Retrying>);
    await openSheet();
    expect(computerRows()).toEqual(['Loading computers…']);
  });

  it('phone: after Try again in one realm, another realm\'s load has no Try again', async () => {
    const two = { realms: [{ id: R1, name: 'Personal' }, { id: R2, name: 'Work' }] } as Partial<ShellData>;
    const { rerender } = render(<Retrying data={two}><PhoneContext /></Retrying>);
    await openSheet();
    await press(screen.getByRole('button', { name: 'Try again' }));
    expect(computerRows()).toEqual(['Loading computers…', 'Try again', 'New computer']);
    rerender(<Retrying data={{ ...two, realmId: R2 }}><PhoneContext /></Retrying>);
    expect(computerRows()).toEqual(['Loading computers…', 'New computer']);
  });

  it('phone with a realm: focus stays on Try again inside the sheet while the list reads again', async () => {
    const user = userEvent.setup();
    render(<Retrying><PhoneContext /></Retrying>);
    await openSheet();
    await act(async () => screen.getByRole('button', { name: 'Try again' }).focus());
    await user.keyboard('{Enter}');
    expect(computerRows()).toEqual(['Loading computers…', 'Try again', 'New computer']);
    expect(screen.getByRole('dialog', { name: 'Realm and computer' }).contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Try again' }));
  });
});

describe('phone sheet: the computer list it does not know', () => {
  it('loading: a plain "Loading computers…" row before Get a computer', async () => {
    mount(<PhoneContext />, { computersRead: 'loading' });
    await openSheet();
    expect(computerRows()).toEqual(['Loading computers…', 'New computer']);
    expect(computerList().querySelectorAll('button')).toHaveLength(0);
  });

  it('not loaded: says so, with a Try again button that asks for the list once', async () => {
    const retryComputers = vi.fn();
    mount(<PhoneContext />, { computersRead: 'unknown', retryComputers });
    await openSheet();
    expect(computerRows()).toEqual(['Computers not loaded', 'Try again', 'New computer']);
    await press(screen.getByRole('button', { name: 'Try again' }));
    expect(retryComputers).toHaveBeenCalledTimes(1);
  });

  it('listed computers win: no loading or not-loaded line, no Try again', async () => {
    mount(<PhoneContext />, { computersRead: 'unknown', retryComputers: vi.fn(), computers: [{ id: 'a1', name: 'alpha', running: true }], computerId: 'a1' });
    await openSheet();
    expect(computerRows().map((r) => r?.trim())).toEqual(['All computers', 'alpha Running', 'New computer']);
  });

  it('not loaded with no realm and no Get a computer (a token session): the chip still shows, so Try again is reachable', async () => {
    const retryComputers = vi.fn();
    cap.account = false;
    mount(<PhoneContext />, { realms: [], realmId: 'all', computersRead: 'unknown', retryComputers });
    await openSheet();
    expect(computerRows()).toEqual(['Computers not loaded', 'Try again']);
  });
});
