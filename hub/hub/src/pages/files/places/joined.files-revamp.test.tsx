// What a look at the joined page asked for: on a phone files that did not get through are said wherever one is, once and
// with one number, the lists of Add a place keep their distance from their frame, and the path has its sign after the computer's name.
// drawn: that the page keeps its folder and dialogs beside the list of places only shows on the drawn page
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { computerHandle, fixtureWorld } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { resetFiles } from '../fixtures';
import page from '../page';
import { MEGA_FIRST } from '../places.fixtures';
import { NO_UPLOADS, standingOf, unsent, type Asked, type Place, type Uploads } from './places.pure';

const HANDLE = computerHandle(fixtureWorld.computers.find((c) => c.name === 'atlas')!);
const at = (rest: string) => `/files?a=${HANDLE}${rest}`;
const phone = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: /width|coarse|hover: none/.test(q), media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }));
const LINE = /files? (could not be uploaded|not uploaded yet)/;
const BAND = /files? written here ha(s|ve) not reached/;
/** Every number said of files that wait, whatever the sentence. */
const numbers = () => (document.body.textContent ?? '').match(/\d+ files? (?:could not be uploaded|not uploaded yet|written here ha(?:s|ve) not reached)/g) ?? [];

// The page's own code comes with the first address that asks for it: on a busy machine that alone outlasts a test's wait.
beforeAll(async () => { await import('./PlacesPage'); }, 600_000);
beforeEach(() => resetFiles());
afterEach(() => { vi.unstubAllGlobals(); });

it.each(['&ap=%2Fhome%2Fada', '&ap=%2Fsrv%2Fapp', '&place=add'])('on a phone a failed upload is said over %s, and a press leads to it', async (where) => {
  phone();
  const r = await renderPage(page, { state: 'placesWaiting', path: at(where) });
  await userEvent.click(await screen.findByRole('link', { name: LINE }, { timeout: 30_000 }));
  await waitFor(() => expect((r.router.state.location.search as Record<string, string>).place).toMatch(/^m:mount_|^waiting$/));
  // On the page it leads to it is not said once more.
  await waitFor(() => expect(screen.queryByRole('link', { name: LINE })).toBeNull());
}, 90_000);

// Transfers has a row for each computer whose files wait (PlacesPage `waitingRows`), so the line over the page is not drawn there too.
it('on a phone Transfers says it in its own row, once, and the row leads to it', async () => {
  phone();
  const r = await renderPage(page, { state: 'placesWaiting', path: at('&tab=transfers') });
  await waitFor(() => expect(numbers()).toHaveLength(1), { timeout: 30_000 });
  expect(document.querySelector('[data-uploads]')).toBeNull();
  await userEvent.click(screen.getByRole('link', { name: 'Show files on atlas' }));
  await waitFor(() => expect((r.router.state.location.search as Record<string, string>).place).toMatch(/^m:mount_|^waiting$/));
}, 90_000);

it('in the folder it is about the folder says it, and nothing beside it; on a wide window the list says it, once', async () => {
  phone();
  const r = await renderPage(page, { state: 'placesWaiting', path: at(`&ap=${encodeURIComponent(MEGA_FIRST)}`) });
  await screen.findByText(BAND, {}, { timeout: 30_000 });
  expect(numbers()).toEqual(['3 files written here have not reached']);
  r.unmount();
  vi.unstubAllGlobals();
  await renderPage(page, { state: 'placesWaiting', path: at('&ap=%2Fhome%2Fada') });
  expect(await screen.findAllByRole('link', { name: LINE }, { timeout: 30_000 })).toHaveLength(1);
}, 90_000);

// One file MEGA would not take and one whose upload was stopped: two files that are not there, said as two everywhere.
it('the number is the same in the home folder, in the folder and in the list', async () => {
  phone();
  const home = await renderPage(page, { state: 'placesUploads', path: at('&ap=%2Fhome%2Fada') });
  expect(await screen.findByRole('link', { name: '2 files not uploaded yet' }, { timeout: 30_000 })).toBeInTheDocument();
  expect(numbers()).toHaveLength(1);
  home.unmount();
  const folder = await renderPage(page, { state: 'placesUploads', path: at(`&ap=${encodeURIComponent(MEGA_FIRST)}`) });
  expect(await screen.findByText(/^2 files written here have not reached MEGA yet/, {}, { timeout: 30_000 })).toBeInTheDocument();
  expect(numbers()).toHaveLength(1);
  folder.unmount();
  vi.unstubAllGlobals();
  await renderPage(page, { state: 'placesUploads', path: at('&ap=%2Fhome%2Fada') });
  const list = await screen.findByRole('navigation', { name: 'Places' }, { timeout: 30_000 });
  await waitFor(() => expect(within(list).getByRole('link', { name: /^MEGA/ })).toHaveAccessibleDescription('2 files not uploaded yet'));
  expect(within(list).getByRole('link', { name: '2 files not uploaded yet' })).toBeInTheDocument();
}, 120_000);

it('failed and stopped files count together, every place of them is named, and the first failed one is led to', () => {
  const place = (name: string, up: Partial<Uploads>) => ({ key: name, name, up: { ...NO_UPLOADS, ...up } }) as Place;
  const atlas = (...places: Place[]): Asked => ({ id: 'c', name: 'atlas', state: 'ready', places, stray: NO_UPLOADS });
  const both = standingOf([atlas(place('Drive', { held: 1 }), place('MEGA', { failed: 2 }), place('Box', { moving: 4 }))]);
  expect(unsent(both)).toBe(3);
  expect(both.where).toEqual([{ computer: 'atlas', place: 'Drive' }, { computer: 'atlas', place: 'MEGA' }]);
  expect(both.about?.place?.name).toBe('MEGA');
});

it('the lists of Add a place stand inside their frames', async () => {
  await renderPage(page, { state: 'placesNone', path: at('&place=add') });
  expect((await screen.findByRole('button', { name: /Bring files from your PC/ }, { timeout: 30_000 })).closest('[data-flush]')).toBeNull();
}, 90_000);

// The list of places names the computer, so the path starts at "/" and has no computer in it; the open folder leads to those beside it.
it('the path starts at "/", names every folder on the way, and no rule hides a sign of a named start', async () => {
  const r = await renderPage(page, { state: 'placesFive', path: at('&ap=%2Fsrv%2Fapp') });
  await screen.findByText('server.js', {}, { timeout: 30_000 });
  const way = await within(screen.getByRole('region', { name: 'Left pane' })).findByRole('list', { name: 'Path' }, { timeout: 30_000 });
  expect(way.textContent).toMatch(/^\/.*srv.*app/);
  expect(way.textContent).not.toContain('atlas');
  expect(within(way).getByRole('link', { name: 'srv' })).toHaveAttribute('href', expect.stringContaining('srv'));
  expect(within(way).getByRole('button', { name: /Folders beside app/ })).toBeInTheDocument();
  // Where a path does start with a computer's name (.crumbs with data-named-root), its first sign stays.
  const hides = readFileSync(join(import.meta.dirname, '../files.module.css'), 'utf8').match(/^.*li:first-child > svg \{/gm) ?? [];
  if (hides.length > 0) expect(hides).toEqual(['.crumbs:not([data-named-root]) li:first-child > svg {']);
  r.unmount();
}, 90_000);
