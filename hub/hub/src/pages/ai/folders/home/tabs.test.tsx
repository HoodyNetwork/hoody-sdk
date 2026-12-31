// Memory and Automations of a folder: what belongs to this folder on this computer, nothing of another one, and the pointer where the
// read fails. The rows and their links are the Memory and Automations pages' own.
// drawn: which rows stand here is decided by three reads together with the page's computer, only visible on the drawn tab.
// eslint-disable-next-line no-restricted-imports -- a router harness, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import strings from './home.strings.en.json';

const HERE = 'c'.repeat(24), OTHER = 'd'.repeat(24), REALM = 'f1'.repeat(12), CWD = '/home/ada/app';
const now = vi.hoisted(() => ({
  status: { data: { available: true, enabled: true } } as Record<string, unknown>,
  projects: [] as Array<Record<string, unknown>>,
  runs: [] as Array<Record<string, unknown>>,
  loops: [] as Array<Record<string, unknown>>,
  chats: { rows: [] as Array<Record<string, unknown>>, loadMore: undefined as undefined | (() => void) },
  realm: '',
  repo: {} as Record<string, unknown>,
}));
vi.mock('../data', async (real) => ({ ...(await real<object>()), useRepoStatus: () => now.repo }));
vi.mock('../../aiRealm', () => ({ useAiRealm: () => ({ realm: now.realm, deciding: false }) }));
vi.mock('../../knowledge/memory/data', async (real) => ({
  ...(await real<object>()),
  useMemoryStatus: () => now.status,
  useProjects: () => ({ data: now.projects, isPending: false, error: null }),
  useItemPages: (qs: Array<{ project: string; kind: string }>) => qs.map((q) => ({ data: { items: [{ id: `${q.project}-1`, kind: q.kind, type: 'decision', text: `kept in ${q.project}`, name: '', strength: null, confidence: null, when: '2026-12-01T08:00:00Z', version: 1 }], total: 1 }, isPending: false, error: null })),
}));
vi.mock('../../auto/workflows/runsData', () => ({ useRuns: () => ({ list: { runs: now.runs, skipped: 0 }, error: null, isPending: false, refetch: () => {} }) }));
vi.mock('../../auto/loops/data', () => ({ useLoops: () => ({ rows: now.loops, error: null, titles: new Map(), isPending: false, refetch: () => {} }) }));
vi.mock('../../parts/data', async (real) => ({ ...(await real<object>()), useChats: () => now.chats }));

const { Remembered } = await import('./Remembered');
const { Automated } = await import('./Automated');
const { WhileOff } = await import('./WhileOff');
const at = { target: { project: { id: 'a'.repeat(24) }, container: { id: HERE } }, realm: REALM, cwd: CWD } as never;
const computer = { id: HERE, name: 'atlas', target: { project: { id: 'a'.repeat(24) }, container: { id: HERE } } } as never;
const project = (key: string, root: string, more: object = {}) => ({ key, root, name: key, memories: 1, lessons: 0, observations: 0, slots: 0, updatedAt: '', ...more });
const run = (id: string, folder: string) => ({ id, workflow: id, sid: 's', realm: REALM, state: 'running', step: null, lastStep: null, startedAt: Date.now(), folder });
const loop = (id: string, sid: string) => ({ key: `${REALM}/${sid}/${id}`, id, sid, realm: REALM, prompt: `loop ${id}`, intervalMs: 60_000, nextInMs: 0, state: 'running', group: 'active' });

async function show(el: ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => el }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await router.load();
  render(<RouterProvider router={router as never} />);
}

beforeEach(() => { now.status = { data: { available: true, enabled: true } }; now.projects = []; now.runs = []; now.loops = []; now.chats = { rows: [], loadMore: undefined }; now.realm = REALM; });
afterEach(cleanup);

describe('Memory of a folder', () => {
  it('shows what is kept for this folder, not the same path on another computer nor another folder', async () => {
    now.realm = REALM;
    now.projects = [project('mine', CWD), project('far', CWD, { computer: OTHER }), project('else', '/home/ada/other')];
    await show(<Remembered at={at} pointer={<p>pointer</p>} />);
    expect(await screen.findByText('kept in mine')).toBeTruthy();
    expect(screen.queryByText('kept in far')).toBeNull();
    expect(screen.queryByText('kept in else')).toBeNull();
  });
  it('says so while nothing is kept, and points on where the memory is off', async () => {
    await show(<Remembered at={at} pointer={<p>pointer</p>} />);
    expect(await screen.findByText(strings['memory.none'])).toBeTruthy();
    cleanup();
    now.status = { data: { available: false, degraded: false, enabled: false } };
    await show(<Remembered at={at} pointer={<p>pointer</p>} />);
    expect(await screen.findByText('pointer')).toBeTruthy();
    expect(screen.queryByText(strings['memory.none'])).toBeNull();
  });
});

describe('the tabs while the computer does not run', () => {
  const tab = <WhileOff at={at} computer={computer}><p>the tab</p></WhileOff>;
  it('show the shared line of a stopped computer in their place', async () => {
    now.repo = { data: undefined, error: { code: 'COMPUTER_STOPPED' }, isPending: false, refetch: () => {} };
    await show(tab);
    expect(await screen.findByText('atlas is stopped.')).toBeTruthy();
    expect(screen.queryByText('the tab')).toBeNull();
  });
  it('stay as they are for any other failed read', async () => {
    now.repo = { data: undefined, error: { code: 'github_account_required' }, isPending: false, refetch: () => {} };
    await show(tab);
    expect(await screen.findByText('the tab')).toBeTruthy();
  });
});

describe('Automations of a folder', () => {
  it('shows the runs that name this folder and the loops of its chats', async () => {
    now.runs = [run('here-run', CWD), run('else-run', '/home/ada/other')];
    now.loops = [loop('one', 's1'), loop('two', 's2')];
    now.chats = { rows: [{ sid: 's1', realm: REALM, cwd: CWD }, { sid: 's2', realm: REALM, cwd: '/home/ada/other' }], loadMore: undefined };
    await show(<Automated at={at} computer={computer} pointer={<p>pointer</p>} />);
    expect(await screen.findByText('here-run')).toBeTruthy();
    expect(screen.queryByText('else-run')).toBeNull();
    expect(screen.getByText('loop one')).toBeTruthy();
    expect(screen.queryByText('loop two')).toBeNull();
    expect(screen.queryByText(strings['auto.part'])).toBeNull();
  });
  it('says that loops can be missing while older chats are not read', async () => {
    now.chats = { rows: [], loadMore: () => {} };
    await show(<Automated at={at} computer={computer} pointer={<p>pointer</p>} />);
    expect(await screen.findByText(strings['auto.part'])).toBeTruthy();
    expect(screen.queryByText(strings['auto.none'])).toBeNull();
  });
});
