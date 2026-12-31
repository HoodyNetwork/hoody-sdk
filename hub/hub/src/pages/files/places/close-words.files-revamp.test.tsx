// What Stop showing and Remove say of files that have not reached the service: never nothing while some are on their way, or while
// the list of them could not be read.
// drawn: the question and its words only show on the drawn page
import { computerHandle, fixtureWorld } from '@core';
import { isOff, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFiles } from '../fixtures';
import page from '../page';
import { megaClosed, megaOpen } from '../places.fixtures';
import { storageRules, type StorageFixture } from '../storage/fixtures';

const ATLAS = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const at = (place: string) => `/files?a=${computerHandle(ATLAS)}&place=${encodeURIComponent(place)}`;
const OPEN = at(`m:mount_${'9a'.repeat(16)}`);
const CLOSED = at(`b:${'5e'.repeat(8)}`);
const STAY = /not uploaded yet stay on atlas/;

beforeEach(() => resetFiles());
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const asked = async (name: string): Promise<string> => {
  const button = await screen.findByRole('button', { name }, { timeout: 8_000 });
  await waitFor(() => expect(isOff(button)).toBe(false), { timeout: 8_000 });
  await userEvent.click(button);
  return ((await screen.findByRole('alertdialog')).textContent ?? '').replace(/[\u2066-\u2069]/g, '');
};
const rules = (seed: Partial<StorageFixture>, held: 'ok' | 'fail') => storageRules({ seed, seedOnly: ATLAS.id, lists: (which) => (which === 'held' ? held : 'ok') });
const failed = () => screen.findAllByRole('button', { name: /again/i }, { timeout: 8_000 });

describe('files that have not reached the service', () => {
  it('Stop showing, while the folder still uploads', async () => {
    const seed: Partial<StorageFixture> = { ...megaOpen, mounts: megaOpen.mounts!.map((m) => ({ ...m, uploads: { state: 'busy', dirty: 2, open_handles: 0 } })) };
    await renderPage(page, { state: 'megaOpen', path: OPEN, rules: rules(seed, 'ok') });
    await screen.findAllByText('2 files uploading', {}, { timeout: 8_000 });
    expect(await asked('Stop showing…')).toMatch(STAY);
  }, 20_000);

  it('Stop showing, when the list of what waits can’t be read', async () => {
    await renderPage(page, { state: 'megaOpen', path: OPEN, rules: rules(megaOpen, 'fail') });
    await failed();
    expect(await asked('Stop showing…')).toMatch(STAY);
  }, 20_000);

  it('Remove, when the list of what waits can’t be read', async () => {
    await renderPage(page, { state: 'megaClosed', path: CLOSED, rules: rules(megaClosed, 'fail') });
    await failed();
    const body = await asked('Remove…');
    expect(body).toContain('atlas forgets the keys for');
    expect(body).toMatch(STAY);
  }, 20_000);
});
