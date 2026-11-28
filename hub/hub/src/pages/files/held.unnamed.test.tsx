// Vitest: a Files change held with no computer (an older build's record, converted on load: no sender, no identity).
// Files has one lock for every computer, so such a hold makes every Files change wait, and no computer's line shows it.
// The page shows it once, with the warned Stop tracking: confirmed, it frees exactly that hold; cancelled, nothing.
import { describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { CHANGE_STORE_KEY, SENDING_STALE_MS, readChanges, writeChanges, type StoredChange } from '@core/change-store';
import * as C from '@core/changes';
import page from './page';
import strings from './strings.en.json';

const FILES = 'files-path';
const enc = encodeURIComponent;
const FIRST = { timeout: 30_000 } as const;

// The shape core converts on load: a record with no metadata and no format marks, its stamp past the sending window,
// filed under the Files lock. Made by a real send whose outcome stayed unknown, then stripped.
async function seedConverted(): Promise<void> {
  await C.guarded(C.realmScoped('s'), 'd', () => Promise.resolve({ outcome: 'pending' as const, idem: 'K-old' }));
  const r = readChanges()!.find((x) => x.id.includes(C.realmScoped('s')))!;
  const { fmt: _f, oc: _o, meta: _m, ...older } = r as StoredChange & { meta?: unknown };
  void _f; void _o; void _m;
  const old = Date.now() - SENDING_STALE_MS - 1000;
  const converted = { ...older, t: old, at: old, id: r.id.replace(C.realmScoped('s'), `lock:${FILES}`) } as StoredChange;
  C.reloadChangesForTests();
  writeChanges([converted]);
  act(() => { window.dispatchEvent(new StorageEvent('storage', { key: CHANGE_STORE_KEY })); });
  await vi.waitFor(() => expect(C.heldChanges(FILES)).toMatchObject([{ by: undefined, identity: undefined }]), { timeout: 5000 });
}

const stopButton = () => screen.findByRole('button', { name: strings['held.stop'] }, FIRST);

describe('Files: a held change that names no computer', () => {
  it('is shown once with Stop tracking; confirmed, it frees exactly that hold and the line goes', async () => {
    await renderPage(page, { path: `/files?a=atlas.00a1&ap=${enc('/home/ada')}` });
    await act(async () => { await seedConverted(); });
    expect(await screen.findByText(strings['held.unnamed'], {}, FIRST)).toBeInTheDocument();
    expect(screen.getAllByText(strings['held.unnamed'])).toHaveLength(1);
    await userEvent.click(await stopButton());
    const ask = await screen.findByRole('alertdialog');
    expect(within(ask).getByText(strings['held.unnamedStopBody'])).toBeInTheDocument();
    await userEvent.click(within(ask).getByRole('button', { name: strings['held.stop'] }));
    await vi.waitFor(() => expect(C.heldChanges(FILES)).toEqual([]), { timeout: 5000 });
    await vi.waitFor(() => expect(screen.queryByText(strings['held.unnamed'])).toBeNull());
  }, 60_000);

  it('cancelled, nothing is freed and the line stays', async () => {
    await renderPage(page, { path: `/files?a=atlas.00a1&ap=${enc('/home/ada')}` });
    await act(async () => { await seedConverted(); });
    await userEvent.click(await stopButton());
    const ask = await screen.findByRole('alertdialog');
    await userEvent.click(within(ask).getByRole('button', { name: /cancel/i }));
    expect(C.heldChanges(FILES)).toHaveLength(1);
    expect(screen.getByText(strings['held.unnamed'])).toBeInTheDocument();
  }, 60_000);
});
