// Vitest at the script's Detail: a script deleted from its Settings tab takes its unsaved draft with it, so a script opened
// later at the same path (restored, or made again) starts from its own read, never from the deleted one's text. Replaced: the
// reads and writes of the editor, the kit's page frame (it draws the Settings tab only) and the Settings tab (a button that
// reports the delete as done); Detail and the editor run.
import { act, render, renderHook, screen } from '@app/testing';
import { CoreQueryProvider } from '@core';
import { describe, expect, it, vi } from 'vitest';

const A = { container: { id: 'c1' }, project: { id: 'p1' } };
const FILE = { revision: 'r1', content: 'export default 1;\n' };
const mut = () => ({ pending: false, isPending: false, mutateAsync: async () => ({ outcome: 'done' }), held: () => [], readBack: async () => false, settle: async () => true, dismissHeld: async () => true, complete: async () => true, discard: async () => true });

vi.mock('./data', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useScriptsTarget: () => A,
  useFile: () => ({ data: FILE, isPending: false, isError: false, refetch: async () => ({ isError: false, data: {} }) }),
  useVersions: () => ({ data: undefined, refetch: async () => undefined }),
  useValidate: () => ({ mutateAsync: async () => ({ data: { verdict: 'ready' } }) }),
  useWrite: () => mut(),
  useRestore: () => mut(),
  useSettle: () => ({ mutateAsync: async () => ({ data: null }), holdOf: async () => undefined, readBack: async () => false }),
  useFailures: () => ({ data: undefined }),
}));
vi.mock('@kit', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  return {
    ...real,
    useSearchParam: (name: string) => [name === 'tab' ? 'settings' : undefined, () => undefined],
    usePageShortcuts: () => undefined,
    DetailPage: ({ tabs }: { tabs: Array<{ id: string; content: unknown }> }) => tabs.find((x) => x.id === 'settings')?.content ?? null,
  };
});
vi.mock('./parts/SettingsTab', () => ({ SettingsTab: ({ onDeleted }: { onDeleted: () => void }) => <button type="button" onClick={onDeleted}>deleted</button> }));
vi.mock('./parts/AiDrawer', () => ({ AiDrawer: () => null }));
vi.mock('./parts/runScript', () => ({ useRunScript: () => () => undefined }));

import { Detail } from './parts/Detail';
import { draftKey, useEditor, type DraftStore } from './parts/useEditor';

const item = { id: 'atlas.00a1~a.ts', compId: 'c1', compName: 'atlas', compHandle: 'atlas.00a1', path: 'default/1/a.ts', name: 'a', route: '/a', description: '', status: 'working', schedule: null, keyed: false, calls: 0, failed: 0, managed: null, ownershipUnknown: false, group: 'ok' } as never;
const comp = { id: 'c1', name: 'atlas', handle: 'atlas.00a1', state: 'on', caps: { revisions: true, history: false, env: true, executions: false, tests: true, publishable: true }, agent: { templates: true, writer: false, guardedDelete: true }, agentRealm: null, instances: {}, rows: [], summary: {}, aliases: [], deleted: [] } as never;
const t = ((k: string) => k) as never;
const unsaved = (): DraftStore => new Map([[draftKey(A as never, item), { text: 'unsaved\n', base: { body: 'export default 1;\n', key: null, keys: [], revision: 'r1' } as never }]]);

describe('a deleted script\'s unsaved draft goes with it', () => {
  it('deleted from Settings: the page keeps no draft, and a script opened later at the same path starts from its own read', async () => {
    const drafts = unsaved();
    const deleted = vi.fn();
    const view = render(<Detail item={item} comp={comp} onChanged={() => undefined} onDeleted={deleted} drafts={drafts} />, { wrapper: CoreQueryProvider });
    await act(async () => { screen.getByRole('button', { name: 'deleted' }).click(); });
    expect(deleted).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(drafts.size).toBe(0);
    const again = renderHook(() => useEditor(item, comp, () => undefined, t, drafts), { wrapper: CoreQueryProvider });
    await act(async () => { await Promise.resolve(); });
    expect(again.result.current.text).toBe('export default 1;\n');
    expect(again.result.current.dirty).toBe(false);
  });

  it('control: closed without a delete, the unsaved draft is kept for the next opening', async () => {
    const drafts = unsaved();
    const view = render(<Detail item={item} comp={comp} onChanged={() => undefined} onDeleted={() => undefined} drafts={drafts} />, { wrapper: CoreQueryProvider });
    await act(async () => { await Promise.resolve(); });
    view.unmount();
    expect(drafts.get(draftKey(A as never, item))?.text).toBe('unsaved\n');
  });
});
