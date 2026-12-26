// Vitest: the line about an older Scripts program names its computer where no group header does: above an empty list, and beside the
// scripts of the only computer.
import { renderPage, screen, waitFor } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import { resetRestarts } from '@core';
import type { ShellData } from '@kit';
import { afterEach, expect, it, vi } from 'vitest';
import page from './page';

interface Comp { id: string; name: string; handle: string; rows: unknown[] }
const T = vi.hoisted(() => ({ count: 2, rows: false, said: null as unknown }));
vi.mock('@app/fixtures', async (original) => {
  const real = await original<typeof Fixtures>();
  return { ...real, fixtureSource: (id: string) => {
    const src = real.fixtureSource(id);
    return { ...src, useQuery: <R,>(key: string) => {
      const q = src.useQuery<R>(key);
      if (key !== 'overview' || q.data === undefined) return q;
      const one = (q.data as { computers: Comp[] }).computers[0]!;
      const two = { ...one, id: 'c0a7150000000000000000c3', name: 'cedar', handle: 'cedar.00c3' };
      T.said ??= { computers: [one, two].slice(0, T.count).map((c) => (T.rows ? c : { ...c, rows: [], summary: {}, deleted: null })) };
      return { ...q, data: T.said as R };
    } };
  } };
});
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: 'c0a7150000000000000000b2', name: 'borealis', running: true }, { id: 'c0a7150000000000000000c3', name: 'cedar', running: true }] };
afterEach(() => resetRestarts());

it.each([['two computers without a script', 2, false], ['one computer with scripts', 1, true]] as const)('%s', async (_what, count, rows) => {
  Object.assign(T, { count, rows, said: null });
  await renderPage(page, { state: 'oldKit', path: '/scripts', shell });
  for (const name of ['borealis', 'cedar'].slice(0, count)) {
    await waitFor(() => expect(screen.getAllByText((text) => text.includes(`${name}: Runs an older Scripts program`))).toHaveLength(1), { timeout: 20_000 });
  }
}, 60_000);
