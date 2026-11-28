// Vitest: a preview answers only the file it was read for. When the file asked for changes (the chooser selects B after
// A's preview loaded), no render gives A's content as B's preview: B is loading until its own read answers.
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@app/testing';
import { fixtureWorld } from '@core';
import type * as Core from '@core';
import type { FilesComputer } from './data';
import { usePreview, type PreviewState } from './ro.data';

const h = vi.hoisted(() => ({ gates: new Map<string, (text: string) => void>() }));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  return {
    ...real,
    // Each read waits until the test answers it, by the file's last path part.
    download: (_route: unknown, opts: { params: Record<string, string> }) => new Promise((res) => {
      const parts = Object.values(opts.params);
      h.gates.set(parts[parts.length - 1]!, (text) => res({ parts: [new TextEncoder().encode(text)] }));
    }),
  };
});

const W = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const C = { id: W.id, project_id: W.project_id, server_name: W.server?.name ?? W.server_name ?? '' } as unknown as FilesComputer;

describe('usePreview: bound to the file it read', () => {
  it('never gives the last file\'s text under the next file', async () => {
    const seen: { path: string; state: PreviewState }[] = [];
    const { rerender } = renderHook(({ path }: { path: string }) => {
      const r = usePreview(C, path, path.slice(path.lastIndexOf('/') + 1), true);
      seen.push({ path, state: r.state });
      return r;
    }, { initialProps: { path: '/home/ada/a.txt' } });
    await waitFor(() => expect(h.gates.has('a.txt')).toBe(true));
    act(() => h.gates.get('a.txt')!('from a\n'));
    await waitFor(() => expect(seen.at(-1)!.state).toMatchObject({ kind: 'text', text: 'from a' }));

    rerender({ path: '/home/ada/b.txt' });
    const forB = seen.filter((x) => x.path === '/home/ada/b.txt');
    expect(forB.length).toBeGreaterThan(0);
    for (const x of forB) expect(x.state.kind).toBe('loading');

    await waitFor(() => expect(h.gates.has('b.txt')).toBe(true));
    act(() => h.gates.get('b.txt')!('from b\n'));
    await waitFor(() => expect(seen.at(-1)!.state).toMatchObject({ kind: 'text', text: 'from b' }));
  });
});
