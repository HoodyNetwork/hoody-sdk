// drawn: whether the menu offers the entry, and which address is opened after the move, is decided in the drawn Detail
// Vitest at the script's Detail: after a rename the window leaves the address before the script is opened at its new place (it
// opened again there on the real computer), and a program without a whole move offers no entry and opens no window. Replaced: the
// window itself (a button that reports the move as done), the address, the page frame and the reads.
import { act, render, screen } from '@app/testing';
import { CoreQueryProvider } from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const log = vi.hoisted(() => [] as string[]);
const FILE = { revision: 'r1', content: 'export default 1;\n' };
vi.mock('./data', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useScriptsTarget: () => ({ container: { id: 'c1' }, project: { id: 'p1' } }),
  useFile: () => ({ data: FILE, isPending: false, isError: false, refetch: async () => ({ isError: false, data: {} }) }),
  useVersions: () => ({ data: undefined, refetch: async () => undefined }),
  useFailures: () => ({ data: undefined }),
}));
vi.mock('@kit', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useSearchParam: (name: string) => [name === 'win' ? 'rename' : undefined, (v?: string, o?: { replace?: boolean }) => { log.push(`${name}=${v ?? ''}${o?.replace ? '' : ' (new step)'}`); }],
  usePageShortcuts: () => undefined,
  DetailHeader: ({ menu }: { menu: Array<{ id: string; onAction: () => void }> }) => <p>{menu.map((m) => <button key={m.id} type="button" onClick={m.onAction}>{m.id}</button>)}</p>,
  DetailPage: ({ menu }: { menu: Array<{ id: string; onAction: () => void }> }) => <p>{menu.map((m) => <button key={m.id} type="button" onClick={m.onAction}>{m.id}</button>)}</p>,
}));
vi.mock('./parts/Bench', async (orig) => ({ ...(await orig<Record<string, unknown>>()), Bench: ({ head }: { head: unknown }) => head }));
vi.mock('./parts/MoveScript', () => ({ MoveScript: ({ onMoved }: { onMoved: (to: string) => void }) => <button type="button" onClick={() => onMoved('default/1/b.ts')}>moved</button> }));
vi.mock('./parts/SettingsTab', () => ({ SettingsTab: () => null }));
vi.mock('./parts/AiDrawer', () => ({ AiDrawer: () => null }));
vi.mock('./parts/runScript', () => ({ useRunScript: () => () => undefined }));

import { Detail } from './parts/Detail';

const item = { id: 'atlas.00a1~a.ts', compId: 'c1', compName: 'atlas', compHandle: 'atlas.00a1', path: 'default/1/a.ts', name: 'a', route: '/a', pattern: '/a', served: true, description: '', status: 'working', schedule: null, keyed: false, calls: 0, failed: 0, managed: null, ownershipUnknown: false, group: 'ok' } as never;
const comp = (moves: boolean) => ({ id: 'c1', name: 'atlas', handle: 'atlas.00a1', state: 'on', caps: { revisions: true, history: false, env: true, executions: false, tests: true, publishable: true, moves }, agent: { templates: true, writer: false, guardedDelete: true }, rows: [], summary: {}, instances: {}, aliases: [], realmIds: [] }) as never;
const show = (moves: boolean) => render(<Detail item={item} comp={comp(moves)} onChanged={() => undefined} onDeleted={() => undefined} onMoved={(to) => { log.push(`open ${to}`); }} />, { wrapper: CoreQueryProvider });

beforeEach(() => { log.length = 0; });

describe('the window of Rename or move', () => {
  it('leaves the address before the script opens at its new place', async () => {
    show(true);
    await act(async () => { screen.getByRole('button', { name: 'moved' }).click(); });
    expect(log).toEqual(['win=', 'open default/1/b.ts']);
  });
  it('opens on the script\'s own step: Back after the move leads to the list, never to the old place', async () => {
    show(true);
    await act(async () => { screen.getByRole('button', { name: 'rename' }).click(); });
    expect(log).toEqual(['win=rename']);
  });
  it('does not open for a program that would leave files behind', () => {
    show(false);
    expect(screen.queryByRole('button', { name: 'moved' })).toBeNull();
  });
});
