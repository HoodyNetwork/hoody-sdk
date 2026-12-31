// The search over a folder beside the chat is the kit's list search: offered from eight entries on, by any word of the name, and
// another folder starts without the words of the one before.
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import type { Target } from '@core';
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from '../agents/routed';

const NAMES: Record<string, string[]> = {
  '/srv': ['Übersicht.md', 'app.ts', 'build.ts', 'cache.ts', 'deploy notes.md', 'env.ts', 'flags.ts', 'graph.ts'],
  '/srv/lib': ['one.ts', 'two.ts', 'three.ts', 'four.ts', 'five.ts', 'six.ts', 'seven.ts', 'eight.ts'],
  '/few': ['a.ts', 'b.ts'],
};
vi.mock('../../files/links', () => ({
  readFileBytes: vi.fn(),
  useFolder: (_c: unknown, dir: string) => ({ data: { entries: (NAMES[dir] ?? []).map((name) => ({ name, dir: false, size: 1, lossy: false })) }, isError: false, refetch: vi.fn() }),
}));
const { Files } = await import('./Files');

const target = { project: { id: 'p1' }, container: { id: 'c1', name: 'atlas', server_name: 's1' } } as unknown as Target;
const at = (path: string) => <Files target={target} folder="/srv" at={path} onAt={vi.fn()} onRemark={undefined} changed={new Map()} onChange={vi.fn()} outside={null} />;
const box = () => screen.queryByRole('searchbox');
// The path above the list is an ordered list of its own: only the folder's rows count.
const names = () => screen.getAllByRole('listitem').filter((x) => !x.closest('ol')).map((x) => x.textContent ?? '');
afterEach(cleanup);

it('finds by every word of a name, whatever its case or accents, and never writes the words into the address', async () => {
  const { router } = await mount(at('/srv/'), '/ai');
  expect(names()).toHaveLength(8);
  await act(async () => { fireEvent.change(box()!, { target: { value: 'NOTES dep' } }); });
  expect(names()).toHaveLength(1);
  expect(names()[0]).toContain('deploy notes.md');
  await act(async () => { fireEvent.change(box()!, { target: { value: 'uber' } }); });
  expect(names()[0]).toContain('Übersicht.md');
  expect(JSON.stringify(router.state.location.search)).not.toContain('uber');
});

it('another folder starts without the words; a short one has no search', async () => {
  const { rerender } = await mount(at('/srv/'), '/ai');
  await act(async () => { fireEvent.change(box()!, { target: { value: 'graph' } }); });
  expect(names()).toHaveLength(1);
  await rerender(at('/srv/lib/'));
  expect(box()).toHaveValue('');
  expect(names()).toHaveLength(8);
  await rerender(at('/few/'));
  expect(box()).toBeNull();
  expect(names()).toHaveLength(2);
});
