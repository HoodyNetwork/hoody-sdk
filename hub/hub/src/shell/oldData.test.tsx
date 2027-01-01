// The shell keeps rows and lists that say the same (sameRows.ts, core realms.ts) and draws nobody again for a page alone (core ctx.ts
// shownCore). So each change that reaches the Hub must still be seen in the left menu, here through the real shell data and the real
// menu of Files: a computer stopped, a realm renamed here or elsewhere, a computer changed in another tab, somebody else signed in.
// drawn: a lost update shows only in the mounted menu, which is no longer drawn again for every change.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '@core';
import { setView, shownCore } from '@core/ctx';
import { endAccount, load, setAlias } from '@core/realm';
import { boot, onFetch, OTHER, R1, R2, sessionToken, settle } from '@core/test/env';
import type { FilePlacesProps, MenuPlace } from '../pages/files/menu';
import { FilesArea } from './AreasFiles';
import { MenuProvider } from './AreasRow';
import { useShellData } from './context';
import { LiveShellData } from './live';

const ids = ['a', 'b', 'c'].map((x) => x.repeat(24)) as [string, string, string];
// The page's own list needs a computer that answers: here the first one is open, each has its home folder.
vi.mock('../pages/files/menu', async () => {
  const { useShellData: shell } = await import('./context');
  return {
    FilePlaces: ({ other, draw }: FilePlacesProps) => {
      const { computers } = shell();
      const on = computers.find((c) => c.id === other) ?? computers[0];
      if (!on) return null;
      const mine: MenuPlace[] = [{ key: 'home', kind: 'home', name: 'Home folder', href: `/files?cid=${on.id}`, current: false }];
      return draw(other ? mine : [...mine, ...computers.filter((c) => c !== on).map((c): MenuPlace => ({ key: 'c:' + c.id, kind: 'computer', name: c.name, href: `/files?cid=${c.id}`, current: false }))], on.name, on.id);
    },
  };
});

interface Row { id: string; name: string; status: string }
/** What the API says now. */
let rows: Row[], names: Record<string, string>, version: number;
let read: () => void;
const wire = () => onFetch(async (c) => {
  await Promise.resolve();
  const pathname = c.url.replace(/\?.*$/, '');
  if (pathname.includes('/vault/keys/')) {
    if (c.method === 'PUT') { names = JSON.parse(String((c.body as { value: string }).value)) as Record<string, string>; version++; return { status: 200, body: { data: {} } }; }
    return { status: 200, body: { data: { value: JSON.stringify(names) } }, headers: { etag: `"v${version}"` } };
  }
  if (pathname.endsWith('/realms')) return { status: 200, body: { data: { realm_ids: [R1, R2], usage: { [R1]: { computers: rows.length } } } } };
  if (pathname.endsWith('/computers')) return { status: 200, body: { data: { computers: rows.map((r) => ({ ...r, project_id: 'p1', server_name: 'sv1', realm_ids: [R1] })), pagination: { total: rows.length, page: 1, limit: 100, totalPages: 1 } } } };
  return { status: 200, body: { data: {} } };
});
function Realms() {
  const d = useShellData();
  read = () => d.retryComputers?.();
  return <p data-testid="realms">{d.realms.map((r) => r.name).join(' | ')}</p>;
}
const show = async (name = 'borealis') => {
  render(
    <QueryClientProvider client={queryClient}>
      <LiveShellData>
        <Realms />
        <MenuProvider value={{ area: 'files', follow: () => {}, go: () => {}, path: '/files', search: {}, pins: { has: () => false, toggle: () => {}, full: false }, touch: false }}>
          <FilesArea />
        </MenuProvider>
      </LiveShellData>
    </QueryClientProvider>,
  );
  await act(async () => { await load(); await settle(); });
  await screen.findByRole('region', { name });
};
const again = () => act(async () => { read(); await settle(); });
const realms = () => screen.getByTestId('realms').textContent;
/** The computers that stand as parents (they run), and all that are named in the menu. */
const running = () => screen.getAllByRole('region').filter((r) => r.matches('[data-headed]')).map((r) => r.getAttribute('aria-label'));

beforeEach(() => {
  boot({ realm: 'all', target: null });
  queryClient.clear();
  names = { [R1]: 'Work', [R2]: 'Home' };
  version = 1;
  rows = [{ id: ids[0], name: 'atlas', status: 'running' }, { id: ids[1], name: 'borealis', status: 'running' }, { id: ids[2], name: 'cedar', status: 'running' }];
  wire();
});
afterEach(cleanup);

it('a computer that was stopped has nothing to open any more, and says so', async () => {
  await show();
  expect(running()).toEqual(['atlas', 'borealis', 'cedar']);
  rows = rows.map((r) => (r.name === 'borealis' ? { ...r, status: 'stopped' } : r));
  await again();
  expect(running()).toEqual(['atlas', 'cedar']);
  expect(screen.getByRole('link', { name: /borealis/ }).closest('li')).toHaveTextContent(/stopped/i);
  // Started again: a parent as before.
  rows = rows.map((r) => ({ ...r, status: 'running' }));
  await again();
  expect(running()).toEqual(['atlas', 'borealis', 'cedar']);
});

it('a realm renamed here shows its new name, and one renamed elsewhere with the next answer', async () => {
  await show();
  expect(realms()).toBe('Work | Home');
  await act(async () => { await setAlias(R1, 'Studio'); await settle(); });
  expect(realms()).toBe('Studio | Home');
  names = { ...names, [R2]: 'Lab' };
  await act(async () => { await load(); await settle(); });
  expect(realms()).toBe('Studio | Lab');
});

it('what another tab changed shows with the next answer: a new name, one that went, one that came', async () => {
  await show();
  rows = [rows[0]!, { ...rows[1]!, name: 'boreal-two' }, { id: 'd'.repeat(24), name: 'delta', status: 'running' }];
  // Pages opened in between draw nobody again and must not swallow it.
  act(() => { setView('/bots'); setView('/files'); });
  await again();
  expect(running()).toEqual(['atlas', 'boreal-two', 'delta']);
  expect(within(screen.getByRole('region', { name: 'boreal-two' })).getByRole('link', { name: /boreal-two/ })).toBeInTheDocument();
  expect(screen.queryByText('cedar')).toBeNull();
});

it('signed out and in as somebody else: nothing of the one before is left', async () => {
  await show();
  await act(async () => { endAccount('signout'); await settle(); });
  // The next one shares one computer, under a name of their own, and has their own names for the realms.
  names = { [R1]: 'Theirs', [R2]: 'Yard' };
  rows = [{ id: ids[0], name: 'zenith', status: 'running' }, { id: ids[1], name: 'borealis', status: 'stopped' }];
  cleanup();
  boot({ realm: 'all', target: null, storage: { access_token: sessionToken(OTHER, { sid: 'sid0000000000002', exp: Math.floor(Date.now() / 1000) + 3600 }) } });
  wire();
  await show('zenith');
  expect(shownCore().account).toBe(OTHER);
  expect(running()).toEqual(['zenith']);
  expect(realms()).toBe('Theirs | Yard');
  expect(screen.queryByText('atlas')).toBeNull();
  expect(screen.queryByText('cedar')).toBeNull();
});
