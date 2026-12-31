// A file of a Bot that is being read when the Hub locks: it opens in no tab and its link never reaches the clipboard, also when the card it
// was pressed on is gone by then. Without a lock both arrive.
import { act, renderHook, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import type * as Core from '@core';
import type { PlainAction } from '@kit';
import { menuSections } from '@kit/overlays/Menu.model';

const lock = vi.hoisted(() => ({ count: 0, leaving: false, listeners: new Set<() => void>() }));
vi.mock('@core', async (orig) => ({
  ...(await orig<typeof Core>()),
  lockCount: () => lock.count,
  locksByLeaving: () => lock.leaving,
  onLockChange: (l: () => void) => { lock.listeners.add(l); return () => { lock.listeners.delete(l); }; },
}));
const file = vi.hoisted(() => ({ give: (_: Uint8Array) => undefined as void, fail: (_: unknown) => undefined as void, signal: undefined as AbortSignal | undefined }));
vi.mock('./data', () => ({
  readBotFile: (_key: string, _id: string, _max: number | undefined, signal: AbortSignal) => new Promise<Uint8Array>((ok, no) => { file.give = ok; file.fail = no; file.signal = signal; }),
}));
const keepFile = vi.hoisted(() => vi.fn(async () => '/srv/bot/from-the-bot/notes.txt'));
vi.mock('./parts/keepFile', () => ({ keepFile, keptPath: () => '/srv/bot/from-the-bot/notes.txt' }));
vi.mock('@kit/agent/pathActions', () => ({
  usePathPlace: () => ({ computer: { id: 'c'.repeat(24), project: 'd'.repeat(24), server: 'sg1', name: 'atlas' }, target: { project: { id: 'd'.repeat(24) }, container: { id: 'c'.repeat(24), server_name: 'sg1' } }, realm: '', who: 'rules', pre: null }),
}));

import { useFileWays } from './parts/fileWays';

const locks = () => act(() => { lock.count += 1; for (const l of [...lock.listeners]) l(); });
/** "Lock when I leave the app", as another tab comes to the front. */
const leaves = () => { lock.leaving = true; locks(); lock.leaving = false; };
const comesBack = () => act(() => { document.dispatchEvent(new Event('visibilitychange')); });
const bytes = new TextEncoder().encode('hello');
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
const clip = () => navigator.clipboard.readText();
const onError = vi.fn();

function ways() {
  const hook = renderHook(() => useFileWays({ id: 'f1', ref: 'r1', name: 'notes.txt' }, { key: 'bot', folder: '/srv/bot' }, { download: () => undefined, onError }));
  const press = (id: string) => {
    const item = menuSections(hook.result.current.menu(undefined)).flatMap((s) => s.items.map((i) => i.action as PlainAction)).find((i) => i.id === id)!;
    act(() => { item.onAction(); });
  };
  return { ...hook, press };
}

const tab = { opener: null, location: { replace: vi.fn() }, close: vi.fn() };
beforeEach(() => {
  vi.restoreAllMocks();
  keepFile.mockImplementation(async () => '/srv/bot/from-the-bot/notes.txt');
  boot();
  userEvent.setup();
  // Its stand-in for the clipboard keeps an item whose words never came; without that kind the words are written once they are there.
  vi.stubGlobal('ClipboardItem', undefined);
  vi.clearAllMocks();
  vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});

describe('a file that is being read when the Hub locks', () => {
  it('without a lock: opens in the tab, and the link is copied', async () => {
    const w = ways(), own = lock.listeners.size;
    w.press('tab');
    file.give(bytes);
    await waitFor(() => expect(tab.location.replace).toHaveBeenCalledExactlyOnceWith('blob:x'));
    expect(tab.close).not.toHaveBeenCalled();
    w.press('link');
    file.give(bytes);
    await waitFor(async () => expect(await clip()).toContain('/srv/bot/from-the-bot/notes.txt'));
    // Nothing is left listening of the two reads.
    await waitFor(() => expect(lock.listeners.size).toBe(own));
  });

  it.each([['the card stands', false], ['the card is gone', true]])('opens in no tab: %s', async (_name, gone) => {
    const w = ways();
    w.press('tab');
    if (gone) w.unmount();
    locks();
    expect(tab.close).toHaveBeenCalledTimes(1);
    expect(file.signal?.aborted).toBe(true);
    // Even an answer that had arrived already goes nowhere.
    file.give(bytes);
    await settle();
    expect(tab.location.replace).not.toHaveBeenCalled();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it.each([['the card stands', false], ['the card is gone', true]])('copies no link: %s', async (_name, gone) => {
    const w = ways();
    w.press('link');
    if (gone) w.unmount();
    locks();
    file.give(bytes);
    await settle();
    expect(keepFile).not.toHaveBeenCalled();
    expect(await clip()).toBe('');
  });

  it('a lock while the copy is being saved: the link does not reach the clipboard', async () => {
    let saved = (_: string) => undefined as void;
    keepFile.mockImplementationOnce(() => new Promise<string>((ok) => { saved = ok; }));
    const w = ways();
    w.press('link');
    file.give(bytes);
    await waitFor(() => expect(keepFile).toHaveBeenCalledTimes(1));
    locks();
    saved('/srv/bot/from-the-bot/notes.txt');
    await settle();
    expect(await clip()).toBe('');
  });

  it('the lock of leaving for the tab the press opened: that file finishes there, also when the browser tells of it twice', async () => {
    const w = ways();
    w.press('tab');
    leaves();
    leaves();
    expect(tab.close).not.toHaveBeenCalled();
    file.give(bytes);
    await waitFor(() => expect(tab.location.replace).toHaveBeenCalledExactlyOnceWith('blob:x'));
  });

  it.each([
    ['a lock by time, by hand or by another tab, once there', () => { leaves(); locks(); }],
    ['leaving again after coming back', () => { leaves(); comesBack(); leaves(); }],
    ['leaving later, for something else', () => { vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 5000); leaves(); }],
  ])('%s still ends it', async (_name, happens) => {
    const w = ways();
    w.press('tab');
    happens();
    expect(tab.close).toHaveBeenCalledTimes(1);
    file.give(bytes);
    await settle();
    expect(tab.location.replace).not.toHaveBeenCalled();
  });

  it('leaving ends what goes to the clipboard, whatever tab is opened', async () => {
    const w = ways();
    w.press('link');
    leaves();
    file.give(bytes);
    await settle();
    expect(keepFile).not.toHaveBeenCalled();
    expect(await clip()).toBe('');
  });

  it('says no error after a lock, and the next press starts anew', async () => {
    const w = ways();
    w.press('link');
    locks();
    file.fail({ code: 'aborted' });
    await settle();
    expect(onError.mock.calls.filter(([c]) => c !== null)).toEqual([]);
    w.press('link');
    file.give(bytes);
    await waitFor(async () => expect(await clip()).toContain('/srv/bot/from-the-bot/notes.txt'));
  });
});
