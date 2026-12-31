// New realm and the account's Realm limit. The window saves the realm's name before any computer is added, so while
// the API says the limit is reached nothing may start: Create is off with the reason, a band says why and
// links Billing, and no name is ever written. With no word about the limit from the API the window is as before.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import type { RealmCapView } from '@core';
import { act } from '@testing-library/react';
import { renderPage, within } from '@app/testing';

let cap: RealmCapView = { k: 'none' };
let read: Promise<unknown> = Promise.resolve();
vi.mock('@core', async (orig) => ({ ...(await orig<typeof Core>()), useRealmCap: () => cap, loadRealms: () => read }));

const { default: page } = await import('./page');
const { default: strings } = await import('./strings.en.json');
const { realmSends, resetRealmsWorld } = await import('./fixtures');
const { createButton, formWindow, liveCreate } = await import('./new-realm.testkit');

beforeEach(() => { resetRealmsWorld(); cap = { k: 'none' }; read = Promise.resolve(); });
afterEach(() => { cap = { k: 'none' }; });
const opened = async () => { await renderPage(page, { path: '/realms/new' }); return within(await formWindow()); };
const puts = () => realmSends.filter((x) => x.method === 'PUT');

describe('New realm: the Realm limit', () => {
  it('no cap from the API: no band, Create is not held by the limit', async () => {
    const win = await opened();
    await liveCreate();
    expect(win.queryByText(strings['limit.band'])).toBeNull();
    expect(win.queryByRole('button', { name: strings['limit.upgrade'] })).toBeNull();
  });
  it('under the limit: the same', async () => {
    cap = { k: 'use', used: 3, max: 5, reached: false, upgrade: false };
    const win = await opened();
    await liveCreate();
    expect(win.queryByText(strings['limit.band'])).toBeNull();
  });
  it('at the limit: the band with Upgrade, and Create is off with the reason; nothing is sent', async () => {
    cap = { k: 'use', used: 5, max: 5, reached: true, upgrade: true };
    const win = await opened();
    expect(await win.findByText(strings['limit.band'])).toBeInTheDocument();
    expect(win.getByRole('button', { name: strings['limit.upgrade'] })).toBeInTheDocument();
    expect(createButton()).toHaveAttribute('aria-disabled', 'true');
    expect(puts()).toEqual([]);
  });
  it('while this opening\'s read of the limit is out Create is off with a plain reason; its answer opens it', async () => {
    let end = () => {};
    read = new Promise<void>((r) => { end = r; });
    cap = { k: 'use', used: 3, max: 5, reached: false, upgrade: false };
    const win = await opened();
    expect(createButton()).toHaveAttribute('aria-disabled', 'true');
    expect(document.body.textContent).toContain(strings['limit.checking']);
    expect(win.queryByText(strings['limit.band'])).toBeNull();
    await act(async () => { end(); await read; });
    await liveCreate();
    expect(puts()).toEqual([]);
  });
  it('a read that fails closes nothing', async () => {
    read = Promise.reject(new Error('x'));
    read.catch(() => undefined);
    await opened();
    await liveCreate();
  });
  it('the top plan at its limit: the band, no Upgrade', async () => {
    cap = { k: 'use', used: 1000, max: 1000, reached: true, upgrade: false };
    const win = await opened();
    expect(await win.findByText(strings['limit.band'])).toBeInTheDocument();
    expect(win.queryByRole('button', { name: strings['limit.upgrade'] })).toBeNull();
  });
});
