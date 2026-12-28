// A place is called gone only when the list that would hold it was read whole and does not have it. A computer that is
// stopped, a list that can't be read and shares that are still being read say what they are, with the way on.
// drawn: what a place's address opens is only known to the drawn page
import { answers, computerHandle, fixtureWorld, reply } from '@core';
import { renderPage, screen, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFiles } from '../fixtures';
import page from '../page';
import { cedarPhotos, megaOpen } from '../places.fixtures';
import { listAnswer, shareRules } from '../shares/fixtures';
import { shareRoutes } from '../shares/routes';
import { storageRules } from '../storage/fixtures';

const ATLAS = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const CEDAR = fixtureWorld.computers.find((c) => c.name === 'cedar')!;
const at = (handle: string, place: string) => `/files?a=${handle}&place=${encodeURIComponent(place)}`;
const OF_MEGA = `m:mount_${'9a'.repeat(16)}`;
const PHOTOS = 's:sh_0301';

beforeEach(() => resetFiles());
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const places = () => screen.findByRole('navigation', { name: 'Places' });
/** The page says neither that the place is gone nor that somebody closed or removed it. */
const notGone = () => {
  expect(screen.queryByText('This place is gone')).toBeNull();
  expect(screen.queryByText(/It was closed or removed/)).toBeNull();
};

describe('a place whose list is not here', () => {
  it('a stopped computer: its page offers Start and says nothing of gone', async () => {
    await renderPage(page, { state: 'megaOpen', path: at(computerHandle(CEDAR), OF_MEGA) });
    expect(within(await places()).getByText('Start cedar to see its storage')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /^Start/ })).toBeInTheDocument();
    notGone();
  }, 20_000);

  it('a list of storage that can’t be read: the way to try again', async () => {
    await renderPage(page, { state: 'megaOpen', path: at(computerHandle(ATLAS), OF_MEGA), rules: storageRules({ seed: megaOpen, seedOnly: ATLAS.id, lists: (which) => (which === 'held' ? 'ok' : 'fail') }) });
    expect(await within(await places()).findByText('The storage of atlas could not be read', {}, { timeout: 8_000 })).toBeInTheDocument();
    notGone();
    expect(screen.getAllByRole('button', { name: /again/i }).some((b) => !b.closest('nav'))).toBe(true);
  }, 20_000);

  it('a shared folder while the shares are being read, and then the folder itself', async () => {
    const slow = reply(shareRoutes.incoming, () => ({ ...answers.ok(listAnswer(cedarPhotos)), delayMs: 1_500 }));
    await renderPage(page, { state: 'placesFive', path: at(computerHandle(ATLAS), PHOTOS), rules: [slow] });
    expect(await within(await places()).findByRole('link', { name: 'MEGA' })).toBeInTheDocument();
    notGone();
    expect(await screen.findByRole('heading', { level: 1, name: 'photos' }, { timeout: 8_000 })).toBeInTheDocument();
  }, 20_000);

  it('a shared folder whose list can’t be read', async () => {
    await renderPage(page, { state: 'placesFive', path: at(computerHandle(ATLAS), PHOTOS), rules: shareRules({ listFails: true }) });
    expect(await within(await places()).findByRole('link', { name: 'MEGA' })).toBeInTheDocument();
    await waitFor(() => { notGone(); expect(screen.getAllByRole('button', { name: /again/i }).length).toBeGreaterThan(0); }, { timeout: 8_000 });
  }, 20_000);
});

describe('a place its list does not have', () => {
  it.each([['a storage', `m:mount_${'00'.repeat(16)}`], ['a shared folder', 's:sh_gone']])('%s: it is gone', async (_, key) => {
    await renderPage(page, { state: 'placesFive', path: at(computerHandle(ATLAS), key) });
    expect(await screen.findByText('This place is gone', {}, { timeout: 8_000 })).toBeInTheDocument();
  }, 20_000);
});
