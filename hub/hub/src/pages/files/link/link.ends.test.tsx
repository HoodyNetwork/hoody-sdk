// Vitest: how a link download's line ends. A refusal the dialog has said asks for attention no second time; a followed
// download the computer has no record of any more is over and can be cleared; Clear on one a 429 left unsent takes one
// press; and a sign-out leaves nothing of it for the next account in the same process, sends still waiting included.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
/* eslint-disable no-restricted-globals -- a reload keeps the hold in browser storage: the test copies it across and starts each case empty */
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { bump, setIdentity } from '@core/ctx';
import { runAuthPurge } from '@core/realm';
import { resetFiles } from '../fixtures';
import page from '../page';
import ps from '../places/strings.en.json';
import strings from '../strings.en.json';
import xs from '../transfers/transfers.strings.en.json';
import us from '../Upload.strings.en.json';
import { endBusyWaitsForTest, heldLinks, resetLinksForTest, setBusyWaitsForTest } from './data';
import { linkSends, resetLinks } from './fixtures';
import ls from './link.strings.en.json';

const LINK = 'https://downloads.example/big.iso';
const p = { name: 'big.iso', folder: 'tmp', computer: 'atlas' };
const fill = (s: string, v: Record<string, string>): string => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
const at = (tab = ''): string => `/files?a=atlas.00a1&ap=%2Ftmp${tab ? `&tab=${tab}` : ''}`;
/** A 429 wait no real clock ends inside a test. */
const HELD_WAIT = 3_600_000;

async function openDialog(): Promise<HTMLElement> {
  await waitFor(() => expect(screen.getByRole('button', { name: us['action.upload'] })).toBeEnabled(), { timeout: 8000 });
  await userEvent.click((await screen.findAllByRole('button', { name: strings['action.more'] }))[0]!);
  await userEvent.click(await screen.findByRole('menuitem', { name: `${ls.action}…` }));
  const d = await screen.findByRole('dialog');
  await userEvent.click(within(d).getByLabelText(ls['field.link']));
  await userEvent.paste(LINK);
  return d;
}
async function press(d: HTMLElement): Promise<void> {
  const go = within(d).getByRole('button', { name: ls.send });
  await waitFor(() => expect(go).toBeEnabled());
  await userEvent.click(go);
}
const rowNow = (): HTMLElement | null => screen.queryByText('big.iso → tmp')?.closest<HTMLElement>('[role="row"], tr') ?? null;
async function rowOf(timeout = 8000): Promise<HTMLElement> {
  await screen.findByText('big.iso → tmp', {}, { timeout });
  const row = rowNow();
  if (!row) throw new Error('no row');
  return row;
}
const rowSays = (state: string): Promise<void> => waitFor(async () => { expect(within(await rowOf(1000)).getByText(state)).toBeInTheDocument(); }, { timeout: 12_000 });
const toTransfers = async (): Promise<void> => userEvent.click(within(await screen.findByRole('navigation', { name: ps.list })).getByRole('link', { name: new RegExp(`^${xs['tab.transfers']}`) }));
async function clearRow(): Promise<void> {
  await userEvent.click(within(await rowOf()).getByRole('button', { name: /More actions|Row actions/ }));
  await userEvent.click(await screen.findByRole('menuitem', { name: fill(xs['act.clear'], p) }));
}

beforeAll(async () => { await import('../view'); }, 120_000);
beforeEach(() => { cleanup(); resetFiles(); resetLinksForTest(); localStorage.clear(); setBusyWaitsForTest([20, 20]); });

describe('a refusal the dialog has said', () => {
  it('three presses into a busy folder, dialog closed: the folder asks for no attention', async () => {
    await renderPage(page, { path: at(), state: 'linkPathBusy' });
    const d = await openDialog();
    for (let i = 1; i <= 3; i++) {
      await press(d);
      await waitFor(() => expect(linkSends).toHaveLength(i));
      expect(await within(d).findByText(ls['result.FILE_PATH_BUSY'])).toBeInTheDocument();
    }
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await screen.findByRole('button', { name: 'Discard' }, { timeout: 8000 }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(heldLinks()).toEqual([]);
    expect(screen.queryByRole('button', { name: ls['notice.open'] })).toBeNull();
    await toTransfers();
    expect(await screen.findByText(xs['empty.title'], {}, { timeout: 8000 })).toBeInTheDocument();
  }, 40_000);
});

describe('a followed download the computer has no record of any more', () => {
  it('is over, says where to look, and goes with Clear', async () => {
    await renderPage(page, { path: at(), state: 'linkRunning' });
    await press(await openDialog());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await toTransfers();
    await rowSays(xs['state.running']);
    resetLinks(); // the computer answers 404 for this id from here on
    await rowSays(xs['state.unknown']);
    expect(within(await rowOf()).getByText(fill(xs['detail.gone'], p))).toBeInTheDocument();
    expect(within(await rowOf()).queryByRole('button', { name: new RegExp(`^${ls.cancel}`) })).toBeNull();
    await clearRow();
    await waitFor(() => expect(rowNow()).toBeNull());
  }, 40_000);
});

describe('a download a 429 left unsent', () => {
  it('one Clear takes it off the list', async () => {
    setBusyWaitsForTest([HELD_WAIT]);
    await renderPage(page, { path: at(), state: 'linkBusyAlways' });
    await press(await openDialog());
    await toTransfers();
    await rowSays(xs['state.waiting']);
    await waitFor(() => expect(heldLinks()[0]?.hold.inFlight).toBeFalsy());
    const stored = Object.keys(localStorage).map((k): [string, string] => [k, localStorage.getItem(k) ?? '']);
    cleanup();
    // A reload: the link and its wait are gone. The next send it promised is further ahead than any wait of this tab
    // ([20] ms), so nothing says another tab still means to send it (link.tabs.test.tsx).
    resetLinksForTest();
    setBusyWaitsForTest([20]);
    await renderPage(page, { path: at('transfers'), state: 'linkBusyAlways' });
    for (const [k, v] of stored) localStorage.setItem(k, v);
    window.dispatchEvent(new StorageEvent('storage', { key: 'hub.v3.changes' }));
    await rowSays(xs['state.notSent']);
    await clearRow();
    await waitFor(() => expect(heldLinks()).toEqual([]));
    await waitFor(() => expect(rowNow()).toBeNull());
    expect(await screen.findByText(xs['empty.title'], {}, { timeout: 8000 })).toBeInTheDocument();
  }, 40_000);
});

describe('after a sign-out in the same process (the terminal keeps one)', () => {
  const signOutAndIn = (): void => {
    cleanup();
    runAuthPurge(undefined, 'signout');
    setIdentity({ id: 'f'.repeat(24), banned: false });
    bump('account');
  };
  it('the next account does not see the last one\'s downloads', async () => {
    await renderPage(page, { path: at(), state: 'linkRunning' });
    await press(await openDialog());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(linkSends).toHaveLength(1);
    signOutAndIn();
    resetLinks(); // nor is one running on the computer: the row could only come from this process's memory
    await renderPage(page, { path: at('transfers'), state: 'linkRunning' });
    expect(await screen.findByText(xs['empty.title'], {}, { timeout: 8000 })).toBeInTheDocument();
    expect(rowNow()).toBeNull();
  }, 40_000);

  it('a send that was waiting for its turn is never sent', async () => {
    setBusyWaitsForTest([HELD_WAIT]);
    await renderPage(page, { path: at(), state: 'linkBusy' });
    await press(await openDialog());
    await toTransfers();
    await rowSays(xs['state.waiting']);
    expect(linkSends).toHaveLength(1);
    signOutAndIn();
    endBusyWaitsForTest();
    await renderPage(page, { path: at('transfers'), state: 'linkBusy' });
    expect(await screen.findByText(xs['empty.title'], {}, { timeout: 8000 })).toBeInTheDocument();
    expect(linkSends).toHaveLength(1);
  }, 40_000);
});
