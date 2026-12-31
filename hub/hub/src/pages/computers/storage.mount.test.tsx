// Storage & snapshots of a computer holds the storage feature (pages/files/storage) on the page's fixture answers, opened
// from the address like every place. A session that can change the computer gets "Add storage"; a limited session sees the
// read-only note, and Add storage stays in place, off with that reason.
import { afterEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent } from '@app/testing';
import { computers } from './fixtures';
import { handleOf } from './logic';
import page from './page';
import own from './parts/inside/storage/strings.en.json';
import { storageStrings as storage } from '../files/links';

// The Files page's words for the section (its links file hands over the section, not its strings).
const shares = { scope: 'Show shares of', share: 'Share a folder', stop: 'Stop sharing' };
const LONG = { timeout: 20000 };
const running = computers.find((x) => x.status === 'running')!;
const PLACE = `/computers?sel=${encodeURIComponent(handleOf(running))}&tab=storage`;

describe('computers: the storage of a computer', () => {
  it('opens from the address: the snapshots, the disk and the connected storage in one place', async () => {
    await renderPage(page, { path: PLACE, state: 'many' });
    for (const name of [own.snapshots, own.disk]) expect(await screen.findByRole('heading', { name }, LONG)).toBeInTheDocument();
    expect(await screen.findByText(storage['backends.empty'], undefined, LONG)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: storage.add })).toBeInTheDocument();
    expect(screen.queryByText(storage.noWrite)).toBeNull();
  }, 60000);

  it('a session that cannot change the computer gets the read-only note and Add storage off', async () => {
    await renderPage(page, { path: PLACE, state: 'limited' });
    // The note shows in the place, and Add storage, off, carries the same words as its reason (its own description).
    const notes = await screen.findAllByText(storage.noWrite, undefined, LONG);
    const add = screen.getByRole('button', { name: storage.add });
    expect(add).toHaveAttribute('aria-disabled', 'true');
    const described = new Set((add.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean));
    expect(notes.filter((n) => !described.has(n.id))).toHaveLength(1);
  }, 60000);

  it('the preview state with rows lists the connected storage and its folder', async () => {
    await renderPage(page, { path: PLACE, state: 'storageRows' });
    // The name and the account, as on the Files page; where the folder lies is only in Copy path.
    expect(await screen.findByText('Backups box', undefined, LONG)).toBeInTheDocument();
    expect(screen.getByText(/^deploy/)).toBeInTheDocument();
    expect(screen.queryByText(/\/mnt\/hoody\/box/)).toBeNull();
    expect(screen.queryByText(storage['backends.empty'])).toBeNull();
  }, 60000);
});

// The computer's shared folders sit under its storage, read only (the Shared folders switch is on).
describe('computers: shared folders in the storage of a computer', () => {
  afterEach(() => window.history.replaceState({}, '', '/'));

  it('without any share it says once where they come from; no every-computer switch, no sharing from here', async () => {
    await renderPage(page, { path: PLACE, state: 'many' });
    expect(await screen.findByText(own['shares.none'], undefined, LONG)).toBeInTheDocument();
    expect(screen.queryByText(shares.scope)).toBeNull();
    expect(screen.queryByRole('button', { name: shares.share })).toBeNull();
  }, 60000);

  it('a shared folder has the same menu as on the Files page: it can be stopped from here too', async () => {
    await renderPage(page, { path: PLACE, state: 'storageAtlas' });
    await userEvent.click(await screen.findByRole('button', { name: 'More for projects' }, LONG));
    const items = (await screen.findAllByRole('menuitem')).map((x) => x.textContent ?? '');
    expect(items.some((x) => x.startsWith(shares.stop))).toBe(true);
    expect(items.length).toBeGreaterThanOrEqual(4);
  }, 60000);
});
