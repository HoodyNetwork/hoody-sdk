// A folder or file named outside the list has the list's own menu: in a column, at a column's head, in the path line and in the folder panel.
// drawn: which entries a menu has, and which window they open, is only known to the drawn page
import { computerHandle, fixtureWorld, localSetting } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import pathWords from '@kit/path/path.strings.en.json';
import { fireEvent } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFiles } from '../fixtures';
import page from '../page';
import { MEGA_FIRST } from '../places.fixtures';
import filesWords from '../strings.en.json';
import treeWords from './folderTree.strings.en.json';
import frameWords from './frame.strings.en.json';
import { TREE_KEY } from './treeRows';

const HANDLE = computerHandle(fixtureWorld.computers.find((c) => c.name === 'atlas')!);
const at = (path: string) => `/files?a=${HANDLE}&ap=${encodeURIComponent(path)}`;
const FIRST = { timeout: 60_000 } as const;
const plain = (s: string | null | undefined) => (s ?? '').replace(/[\u2066-\u2069]/g, '');

const wide = () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1100);
  vi.stubGlobal('ResizeObserver', class {
    constructor(readonly hear: (x: { target: Element; contentRect: { width: number; height: number } }[]) => void) {}
    observe(target: Element) { this.hear([{ target, contentRect: { width: 1100, height: 600 } }]); }
    unobserve() {}
    disconnect() {}
  });
};
const column = () => waitFor(() => {
  const all = document.querySelectorAll<HTMLElement>('[data-way-column]');
  const last = all[all.length - 1];
  if (!last?.querySelector('li a')) throw new Error('no column yet');
  return last;
}, FIRST);
const openColumns = async (path = '/home/ada') => {
  wide();
  await renderPage(page, { path: at(path) });
  await userEvent.click(await screen.findByRole('radio', { name: frameWords['show.columns'] }, FIRST));
  return column();
};
const entries = async () => within(await screen.findByRole('menu')).getAllByRole('menuitem').map((x) => plain(x.textContent));
const rowIn = (name: string) => screen.findByText(name, { selector: 'span' }, { timeout: 15_000 });
const has = (all: readonly string[], word: string) => all.some((x) => x.startsWith(word));

beforeAll(async () => { await import('./PlacesPage'); await import('../PathMenu'); }, 600_000);
beforeEach(() => resetFiles());
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('the menu of a folder in a column', () => {
  it('its dots open the entries of the list, and Rename asks about that folder', async () => {
    const col = await openColumns('/srv/app');
    const row = within(col).getByText('app').closest('li')!;
    await userEvent.click(within(row).getByRole('button', { name: /app/ }));
    await waitFor(async () => expect(has(await entries(), filesWords['action.rename'])).toBe(true));
    await userEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: new RegExp(`^${filesWords['action.rename']}`) }));
    expect(plain((await screen.findByRole('dialog')).textContent)).toContain('app');
  }, 90_000);

  it('a window closed without doing anything gives focus back to the dots of its row', async () => {
    const col = await openColumns('/srv/app');
    const dots = within(within(col).getByText('app').closest('li')!).getByRole('button', { name: /app/ });
    await userEvent.click(dots);
    await waitFor(async () => expect(has(await entries(), filesWords['action.rename'])).toBe(true));
    await userEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: new RegExp(`^${filesWords['action.rename']}`) }));
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(dots), { timeout: 5_000 });
  }, 90_000);

  it('the open folder renamed from its column: the page goes on in it under the new name', async () => {
    const col = await openColumns('/srv/app');
    await userEvent.click(within(within(col).getByText('app').closest('li')!).getByRole('button', { name: /app/ }));
    await waitFor(async () => expect(has(await entries(), filesWords['action.rename'])).toBe(true));
    await userEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: new RegExp(`^${filesWords['action.rename']}`) }));
    const box = within(await screen.findByRole('dialog'));
    const field = box.getByRole('textbox', { name: /name/i });
    await userEvent.clear(field);
    await userEvent.type(field, 'app-two');
    const send = box.getByRole('button', { name: filesWords['action.rename'] });
    await waitFor(() => expect(send).toBeEnabled(), { timeout: 10_000 });
    await userEvent.click(send);
    await waitFor(() => expect(plain(document.querySelector('[data-hub-title]')?.textContent)).toContain('app-two'), { timeout: 15_000 });
    expect(await rowIn('server.js')).toBeInTheDocument();
  }, 90_000);

  it('a right click on the name opens the same menu, not the one of the browser', async () => {
    const col = await openColumns();
    expect(fireEvent.contextMenu(within(col).getByText('ada'))).toBe(false);
    expect(has(await entries(), filesWords['action.open'])).toBe(true);
  }, 90_000);
});

describe('the home folder keeps its name and its place', () => {
  const HOME = { state: 'home' } as const;
  const CHANGES = [filesWords['action.rename'], filesWords['action.delete'], frameWords['to.move']];
  const holds = async () => {
    // Which folder it is, is known once the computer's agent has answered.
    await waitFor(async () => {
      const all = await entries();
      expect(has(all, frameWords['to.copy'])).toBe(true);
      for (const word of CHANGES) expect(has(all, word), word).toBe(false);
    }, { timeout: 15_000 });
  };

  it('in a column its menu copies it and offers no Rename, Move or Delete', async () => {
    wide();
    await renderPage(page, { path: at('/home/ada'), ...HOME });
    await userEvent.click(await screen.findByRole('radio', { name: frameWords['show.columns'] }, FIRST));
    const col = await column();
    await userEvent.click(within(within(col).getByText('ada').closest('li')!).getByRole('button', { name: /ada/ }));
    await holds();
  }, 90_000);

  it('in the folder panel too', async () => {
    wide();
    try {
      await renderPage(page, { path: at('/home/ada'), ...HOME });
      act(() => { localSetting(TREE_KEY).set('shown'); });
      const tree = await screen.findByRole('tree', { name: treeWords.title }, FIRST);
      fireEvent.contextMenu(await within(tree).findByRole('treeitem', { name: 'ada' }, FIRST));
      await holds();
    } finally { localSetting(TREE_KEY).set(null); }
  }, 90_000);

  it('in the list F2 and Delete open nothing on it', async () => {
    wide();
    await renderPage(page, { path: at('/home'), ...HOME });
    const row = await screen.findByRole('row', { name: /\bada\b/ }, FIRST);
    await userEvent.click(within(row).getByRole('button', { name: /actions/i }));
    await holds();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    row.focus();
    expect(document.activeElement).toBe(row);
    await userEvent.keyboard('{F2}');
    await userEvent.keyboard('{Delete}');
    expect(screen.queryByRole('dialog')).toBeNull();
  }, 90_000);
});

describe('the menu of a folder in the folder panel', () => {
  const openTree = async (path: string, state?: string) => {
    wide();
    await renderPage(page, { path: at(path), ...(state ? { state } : {}) });
    // After the page is there: its start forgets what this device remembers.
    act(() => { localSetting(TREE_KEY).set('shown'); });
    return screen.findByRole('tree', { name: treeWords.title }, FIRST);
  };
  afterEach(() => { localSetting(TREE_KEY).set(null); });

  it('a right click on a folder opens the entries of the list, and Rename asks about that folder', async () => {
    const tree = await openTree('/home/ada');
    expect(fireEvent.contextMenu(await within(tree).findByRole('treeitem', { name: 'projects' }, FIRST))).toBe(false);
    await waitFor(async () => expect(has(await entries(), filesWords['action.rename'])).toBe(true));
    await userEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: new RegExp(`^${filesWords['action.rename']}`) }));
    expect(plain((await screen.findByRole('dialog')).textContent)).toContain('projects');
  }, 90_000);

  it('"." on the row with the focus opens it too, and Escape gives the focus back to the row', async () => {
    const tree = await openTree('/home/ada');
    const row = await within(tree).findByRole('treeitem', { name: 'projects' }, FIRST);
    row.focus();
    await userEvent.keyboard('.');
    expect(has(await entries(), filesWords['action.open'])).toBe(true);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(row), { timeout: 5_000 });
  }, 90_000);

  it('the first folder of a storage is a place: nothing there renames, moves or deletes it', async () => {
    await openTree(MEGA_FIRST, 'placesFive');
    // Until the computer's storage is known, the tree begins at its disk.
    const top = await waitFor(() => {
      const first = document.querySelector<HTMLElement>('[role="treeitem"]');
      expect(first).toHaveAttribute('data-row-id', MEGA_FIRST);
      return first!;
    }, FIRST);
    // A folder in it can be renamed; the storage's own first folder can't.
    fireEvent.contextMenu(await screen.findByRole('treeitem', { name: 'Documents' }, FIRST));
    await waitFor(async () => expect(has(await entries(), filesWords['action.rename'])).toBe(true));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    fireEvent.contextMenu(top);
    // The menu is there with what every folder offers, and without what changes the folder itself.
    await waitFor(async () => expect(has(await entries(), pathWords.path)).toBe(true));
    for (const word of [filesWords['action.rename'], filesWords['action.delete'], frameWords['to.move']]) expect(has(await entries(), word)).toBe(false);
  }, 90_000);
});
