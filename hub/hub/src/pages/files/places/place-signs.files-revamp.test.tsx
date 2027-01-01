// A place looks the same wherever places are listed: a connected storage has its service's own mark, as in the Hub's menu.
// drawn: which sign a row gets is only known to the drawn page
import { computerHandle, fixtureWorld } from '@core';
import { renderPage, screen, userEvent, within } from '@app/testing';
import barWords from '@kit/pick/pathbar.strings.en.json';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetFiles } from '../fixtures';
import page from '../page';
import { MEGA_FIRST } from '../places.fixtures';
import { placeFace } from './FolderPath';

const HANDLE = computerHandle(fixtureWorld.computers.find((c) => c.name === 'atlas')!);
const FIRST = { timeout: 60_000 } as const;
/** The service whose mark a row shows; null: a pixel sign. */
const markIn = (row: HTMLElement) => row.querySelector('[data-storage-mark]')?.getAttribute('data-storage-mark') ?? null;

beforeAll(async () => { await import('./PlacesPage'); }, 600_000);
beforeEach(() => resetFiles());

describe('the sign of a place', () => {
  it('is its service\'s mark in the page\'s list and in the path\'s list alike', async () => {
    await renderPage(page, { state: 'placesFive', path: `/files?a=${HANDLE}&ap=${encodeURIComponent(MEGA_FIRST)}` });
    const list = within(await screen.findByRole('navigation', { name: 'Places' }, FIRST));
    expect(markIn(await list.findByRole('link', { name: 'MEGA' }, FIRST))).toBe('mega');
    expect(markIn(list.getByRole('link', { name: 'Google Drive' }))).toBe('drive');
    expect(markIn(list.getByRole('link', { name: 'Home folder' }))).toBeNull();
    // A folder shared from another computer: a sign, not its initials.
    expect(list.getByRole('link', { name: 'photos' }).querySelector('svg')).not.toBeNull();

    await userEvent.click(await screen.findByRole('button', { name: new RegExp(`^(${barWords.recent}|${barWords.more})$`) }, FIRST));
    const places = within(await screen.findByRole('group', { name: /^Places on / }));
    expect(markIn(places.getByRole('option', { name: /^MEGA/ }))).toBe('mega');
    expect(markIn(places.getByRole('option', { name: /^Google Drive/ }))).toBe('drive');
    expect(markIn(places.getByRole('option', { name: /^Home folder/ }))).toBeNull();
  }, 120_000);

  it('is the drive where the service is not known, and the kind\'s own sign for the rest', () => {
    const root = { computer: 'x', name: 'x' };
    expect(placeFace({ ...root, path: '/hoody/mounts/x' })).toEqual({ sign: 'drive' });
    expect(placeFace({ ...root, path: '/' })).toEqual({ sign: 'disk' });
    expect(placeFace({ ...root, path: '/home/ada' })).toEqual({ sign: 'homefolder' });
    expect(placeFace({ ...root, path: '/hoody/mounts/x', service: 'mega' }).mark).toBeDefined();
  });
});
