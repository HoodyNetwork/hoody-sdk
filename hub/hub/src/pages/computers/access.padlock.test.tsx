// The padlock in All computers after a save: it says what was saved, whichever way the rules were changed, without a reload.
import { beforeEach, describe, expect, it } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- a test harness for the hook, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { act, renderHook, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computersPage, containersRoute } from '@core';
import { interpolate } from '@kit';
import { forgetRulesChanged, useAccessLock } from './data';
import { accessOnWay, accessReadFailLeft, accessSends, computers, resetAccess } from './fixtures';
import { access } from './logic';
import page from './page';
import { permissionsTesting, SLOW } from './permissions.testing';
import acc from './parts/AccessDrawer.strings.en.json';
import strings from './strings.en.json';

const { openPermissions } = permissionsTesting({ renderPage, screen, userEvent, waitFor });
const COLD = { timeout: 30000 };
const LONG = 120000;
const closed = computers.find((c) => access(c).state === 'set')!;
const open = computers.find((c) => access(c).state === 'open')!;
const lock = (c: { name: string }, state: 'access.set' | 'access.open') => interpolate(strings['access.aria'], { name: c.name, state: strings[state] });

async function saveThenList(c: (typeof computers)[number], choice: 'acc.anyone' | 'acc.private', atSave?: () => void) {
  // The page reads its list on the way in: the row the padlock draws is from before the save.
  const d = await openPermissions(c);
  const radio = await within(d).findByRole('radio', { name: new RegExp(acc[choice]) }, COLD);
  await userEvent.click(radio);
  await userEvent.click(within(d).getByRole('button', { name: acc['acc.save'] }));
  // A later page of the list, as an account with more than 100 computers holds one.
  const cache = d.rendered.queryClient;
  const later = [...cache.getQueryCache().getAll().find((q) => q.queryKey[4] === containersRoute.id)!.queryKey, 'a later page'];
  cache.setQueryData(later, {});
  const ask = await screen.findByRole('alertdialog', undefined, SLOW);
  atSave?.();
  await userEvent.click(within(ask).getByRole('button', { name: acc['acc.confirm.go'] }));
  await waitFor(() => expect(accessSends.filter((x) => x.id === c.id)).toHaveLength(1), COLD);
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), COLD);
  d.rendered.router.history.push('/computers');
  return () => cache.getQueryState(later);
}

describe('computers: the padlock after a save', () => {
  beforeEach(() => { resetAccess(); forgetRulesChanged(); });

  it('a computer past the first page: its own page says how old its row is, not the first one', async () => {
    const d = await openPermissions(closed);
    await within(d).findByRole('radio', { name: new RegExp(acc['acc.private']) }, COLD);
    const cache = d.rendered.queryClient;
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cache}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useAccessLock(closed), { wrapper });
    // It asks for the rules again as it starts: that answer would replace the ones laid below.
    await waitFor(() => expect(cache.isFetching()).toBe(0), COLD);
    const now = Date.now();
    const later = [...computersPage.key(undefined).slice(0, 5), 'a later page'];
    const row = { data: { computers: [closed] } };
    act(() => {
      cache.setQueryData(later, row, { updatedAt: now + 100_000 });
      for (const q of cache.getQueryCache().getAll()) {
        const held = q.state.data as Record<string, object> | undefined;
        // Opened a moment ago; since then the first page, which it is not on, was read again for another computer.
        if (q.queryKey.includes('accessRules') && held?.[closed.id]) cache.setQueryData(q.queryKey, { ...held, [closed.id]: { ...held[closed.id], groups: [], grants: [], hooks: 0, inherits: false, allowByDefault: true } }, { updatedAt: now + 200_000 });
        if (q.queryKey.includes('accessScope') && held?.[closed.id]) cache.setQueryData(q.queryKey, { ...held, [closed.id]: 'no' }, { updatedAt: now + 200_000 });
        if (q.queryKey.includes('computers') && Array.isArray(held)) cache.setQueryData(q.queryKey, (held as unknown as typeof computers).filter((c) => c.id !== closed.id), { updatedAt: now + 300_000 });
      }
    });
    await waitFor(() => expect(result.current.computer.proxy_permissions_scope).toBe('none'));
    // Its own page was read after that and says that it has rules: changed elsewhere since, and not known to be in force.
    act(() => {
      cache.setQueryData(later, { ...row }, { updatedAt: now + 400_000 });
      // The list joins its pages anew by itself: once more without it on the first one.
      for (const q of cache.getQueryCache().getAll()) if (q.queryKey.includes('computers') && Array.isArray(q.state.data)) cache.setQueryData(q.queryKey, (q.state.data as typeof computers).filter((c) => c.id !== closed.id), { updatedAt: now + 300_000 });
    });
    const again = renderHook(() => useAccessLock({ ...closed, proxy_permissions_scope: 'computer' }), { wrapper });
    expect(again.result.current.way).toBe('soon');
  }, LONG);

  it('opened to anyone: the closed lock is gone', async () => {
    await saveThenList(closed, 'acc.anyone');
    expect(await screen.findByRole('button', { name: lock(closed, 'access.open') }, COLD)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: lock(closed, 'access.set') })).toBeNull();
  }, LONG);

  it('closed: it no longer says that there are no rules', async () => {
    await saveThenList(open, 'acc.private');
    expect(await screen.findByRole('button', { name: lock(open, 'access.set') }, COLD)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: lock(open, 'access.open') })).toBeNull();
  }, LONG);

  it('closed and not in force yet: no closed lock, also once the list is read again, until the rules hold', async () => {
    accessOnWay.reads = 1000;
    const later = await saveThenList(open, 'acc.private');
    const onWay = interpolate(strings['access.aria'], { name: open.name, state: acc['acc.way.short'] });
    expect(await screen.findByRole('button', { name: onWay }, COLD)).toBeInTheDocument();
    // Every page of the list is read again, not only the first.
    await waitFor(() => expect(later()?.isInvalidated).toBe(true), SLOW);
    await new Promise((done) => { setTimeout(done, 1500); });
    expect(screen.getByRole('button', { name: onWay })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: lock(open, 'access.set') })).toBeNull();
    accessOnWay.reads = 0;
    expect(await screen.findByRole('button', { name: lock(open, 'access.set') }, COLD)).toBeInTheDocument();
  }, LONG);

  it('closed, and the rules cannot be read after it: it says that it could not check, never closed, and asks again', async () => {
    await saveThenList(open, 'acc.private', () => { accessReadFailLeft.n = 100_000; });
    const unchecked = interpolate(strings['access.aria'], { name: open.name, state: strings['access.unchecked'] });
    expect(await screen.findByRole('button', { name: unchecked }, COLD)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: lock(open, 'access.set') })).toBeNull();
    accessReadFailLeft.n = 0;
    expect(await screen.findByRole('button', { name: lock(open, 'access.set') }, COLD)).toBeInTheDocument();
  }, LONG);
});
