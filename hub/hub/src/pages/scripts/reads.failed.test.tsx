// Vitest (Scripts, core's real reads, the network faked at fetch): a read that fails is never shown as "nothing there". The deleted
// scripts an earlier read gave stay, and the drawer says that it could not read them; a script's calls and secret names say so with
// Try again. A delete in another Exec folder is checked in that folder's own list, and its line names the folder.
import { queryClient, type Target } from '@core';
import { setTarget } from '@core/ctx';
import { boot, calls, onFetch, R1, settle, TARGET, type Call, type Reply } from '@core/test/env';
import { act, render, renderHook, screen, userEvent } from '@app/testing';
import { CoreQueryProvider } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness for the component, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness for Detail's URL state (tab), not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const world = vi.hoisted(() => ({ shown: null as unknown }));
vi.mock('@core', async (orig) => ({ ...(await orig<Record<string, unknown>>()), fixtureModeActive: () => false, useCurrentComputer: () => world.shown }));

// eslint-disable-next-line hub/page-boundaries -- the harness reads the URL the way the app does, not page code
import { parseSearch, stringifySearch } from '../../app/router';
import { useHeldDeletes, useOverview, useRemove } from './data';
import { toItems } from './logic';
import { DeletedDrawer } from './parts/DeletedDrawer';
import { Detail } from './parts/Detail';
import { HeldDeletes } from './parts/HeldDeletes';
import strings from './strings.en.json';
import type { CompScripts } from './types';

const SLOW = { timeout: 10000 };
const flush = async (): Promise<void> => { for (let i = 0; i < 20; i++) await settle(); };
let deletedFails = false;
const isList = (c: Call): boolean => c.method === 'GET' && c.url.includes('/exec/scripts/list');
const folderOfUrl = (u: string): string => /-exec-(\d+)\./.exec(u)?.[1] ?? '?';
/** What folder 3 lists. */
let three: string[] = [];

beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  world.shown = TARGET;
  setTarget(TARGET as Target);
  deletedFails = false;
  three = [];
});

describe('the overview', () => {
  beforeEach(() => {
    onFetch((c: Call): Reply => {
      if (c.method === 'DELETE') return { status: 0, network: true };
      if (/\/(containers|computers)(\?|$)/.test(c.url)) return { status: 200, body: { data: { computers: [{ id: 'c1', project_id: 'p1', name: 'atlas', status: 'running', server_name: 'sv1', realm_ids: [R1] }], pagination: { page: 1, totalPages: 1 } } } };
      if (isList(c)) return { status: 200, body: { scripts: (folderOfUrl(c.url) === '3' ? three : ['default/1/kept.ts']).map((path) => ({ path, isDirectory: false })) } };
      if (c.url.includes('/history/deleted')) return deletedFails ? { status: 502, body: '' } : { status: 200, body: { entries: [{ path: 'default/1/old.ts', version: 1, retainedUntil: '2027-01-01T00:00:00Z' }] } };
      return { status: 200, body: { data: {} } };
    });
  });
  const mount = async () => {
    const v = renderHook(() => { const o = useOverview(1); return { o, held: useHeldDeletes(o.items), remove: useRemove() }; }, { wrapper: CoreQueryProvider });
    await act(async () => { await flush(); });
    await vi.waitFor(() => expect(v.result.current.o.items?.length).toBe(1));
    return v;
  };
  type View = Awaited<ReturnType<typeof mount>>;
  const loseDelete = async (v: View, path: string) => {
    await act(async () => {
      await v.result.current.remove.mutateAsync({ compId: 'c1', path, ifRevision: 'r1', opId: 'c5cf451ba45101234a771daef45b4813', keepCopy: true }).catch(() => undefined);
      await flush();
    });
    v.rerender();
    expect(v.result.current.held.rows.map((r) => r.path)).toEqual([path]);
    calls.length = 0;
  };
  const check = async (v: View) => { let proved = false; await act(async () => { proved = await v.result.current.held.check(v.result.current.held.rows[0]!); await flush(); }); return proved; };

  it('keeps the deleted scripts read before when the next read of them fails, and says that it failed', async () => {
    const v = await mount();
    await vi.waitFor(() => expect(v.result.current.o.data?.computers[0]?.deleted?.length).toBe(1));
    expect(v.result.current.o.data?.computers[0]?.deletedError).toBeUndefined();
    deletedFails = true;
    await act(async () => { await v.result.current.o.refetch(); await flush(); });
    expect(v.result.current.o.data?.computers[0]?.deleted?.length).toBe(1);
    expect(v.result.current.o.data?.computers[0]?.deletedError).toBeTruthy();
  });

  it('confirms a delete in folder 3 from folder 3\'s own list while folder 1 is shown', async () => {
    const v = await mount();
    await loseDelete(v, 'default/3/report.ts');
    expect(await check(v)).toBe(true);
    expect(calls.filter(isList).map((c) => folderOfUrl(c.url))).toContain('3');
    v.rerender();
    expect(v.result.current.held.rows).toEqual([]);
  });

  it('keeps the delete when folder 3 still lists the script', async () => {
    three = ['default/3/report.ts'];
    const v = await mount();
    await loseDelete(v, 'default/3/report.ts');
    expect(await check(v)).toBe(false);
    v.rerender();
    expect(v.result.current.held.rows).toHaveLength(1);
  });

  it('names the folder of a delete outside folder 1', () => {
    const line = (path: string) => { const { unmount, container } = render(<HeldDeletes held={{ rows: [{ row: { hold: 'h', at: 1, identity: { path }, target: TARGET, account: 'a' } as never, path, computer: 'c1', managed: false }], check: async () => false, dismiss: async () => false }} computers={[{ id: 'c1', name: 'atlas' }]} />); const said = container.textContent ?? ''; unmount(); return said; };
    expect(line('default/3/report.ts')).toContain('report.ts (Folder 3)');
    expect(line('default/1/report.ts')).not.toContain('Folder');
  });
});

const comp = (o: Partial<CompScripts> = {}): CompScripts => ({
  id: 'c1', name: 'atlas', handle: 'atlas.0000', state: 'on', serverName: 'sv1', realmIds: [R1], origin: '', err: null,
  caps: { now: null, revisions: true, history: true, env: true, executions: true, tests: true, publishable: true },
  agent: { templates: true, writer: true, writerOwner: 'fp1', guardedDelete: true }, agentRealm: 'global', aliasesRead: true,
  rows: [{ path: 'default/1/probe.ts', isDirectory: false }],
  // The list's own numbers are there: 412 calls today.
  summary: { 'default/1/probe.ts': { scriptPath: 'default/1/probe.ts', calls: 412, failed: 3, lastOutcome: 'ok' } }, instances: {}, aliases: [], deleted: [], ...o,
} as unknown as CompScripts);

describe('the Recently deleted drawer', () => {
  const drawer = (c: CompScripts, onRestored = () => undefined as unknown) => render(<DeletedDrawer isOpen comps={[c]} onClose={() => undefined} onRestored={onRestored} />, { wrapper: CoreQueryProvider });

  it('says that the read failed, with Try again, and not "Nothing deleted lately"', async () => {
    const again = vi.fn();
    drawer(comp({ deleted: null, deletedError: { kind: 'server', status: 502 } }), again);
    await userEvent.click(await screen.findByRole('button', { name: /try again/i }, SLOW));
    expect(again).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(strings['deleted.empty'])).toBeNull();
  });

  it('a computer that keeps no deleted scripts has nothing to say about a failed read', async () => {
    const c = comp({ deleted: null, deletedError: { kind: 'missing', status: 404 } });
    drawer({ ...c, caps: { ...c.caps!, history: false } });
    expect(await screen.findByText(strings['deleted.empty'], undefined, SLOW)).toBeTruthy();
  });
});

describe('a script whose own reads fail', () => {
  /** Opens the script on `tab` while every read whose address matches `down` answers 502. */
  const open = async (tab: 'overview' | 'settings', down: RegExp) => {
    onFetch((c) => (down.test(c.url) ? { status: 502, body: '' }
      : c.url.includes('/exec/scripts/read') ? { status: 200, body: { path: 'default/1/probe.ts', revision: 'r1', content: 'export default 1;\n' } }
      : { status: 200, body: { data: {} } }));
    const c = comp();
    const item = toItems([c])[0]!;
    const router = createRouter({
      routeTree: createRootRoute({ component: () => <Detail item={item} comp={c} onChanged={() => undefined} onDeleted={() => undefined} /> }),
      history: createMemoryHistory({ initialEntries: [`/?tab=${tab}`] }), parseSearch, stringifySearch,
    });
    await act(async () => { render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>); await router.load(); await flush(); });
  };

  it('Settings does not say that there are no secret values, and offers to read them again', async () => {
    await open('settings', /\/api\/v1\/exec\/env\/keys/);
    await screen.findByRole('heading', { name: strings['secrets.title'] }, SLOW);
    const again = await screen.findByRole('button', { name: /try again/i }, SLOW);
    expect(screen.queryByText(strings['secrets.none'])).toBeNull();
    const before = calls.filter((c) => c.url.includes('/exec/env/keys')).length;
    await act(async () => { await userEvent.click(again); await flush(); });
    expect(calls.filter((c) => c.url.includes('/exec/env/keys')).length).toBeGreaterThan(before);
  });

  it('Overview does not say that nobody has called it, and offers to read it again', async () => {
    await open('overview', /\/api\/v1\/exec\/monitor\//);
    await screen.findByText(strings['overview.last24'], undefined, SLOW);
    expect(await screen.findByRole('button', { name: /try again/i }, SLOW)).toBeTruthy();
    expect(screen.queryByText(strings['overview.noCalls'])).toBeNull();
  });
});
