// Vitest, mounted on core's real change source: a secret value whose save may have gone through (the answer was lost) is
// held under the env update's lock (script path and scope). Check again asks the computer about that op; a committed answer
// frees exactly that hold, so the banner ends and the editor can save again. Only the tab's file and env reads and the toast
// are replaced; the network answers by hand.
import { CoreQueryProvider, queryClient } from '@core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setTarget } from '@core/ctx';
import { boot, calls, onFetch, R1, settle, TARGET, type Call, type Reply } from '@core/test/env';

const world = vi.hoisted(() => ({ status: 200, settle: 'unknown' as string, toasts: [] as Array<{ title: string }> }));
vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), showToast: (c: { title: string }) => { world.toasts.push(c); return 'toast-1'; }, showErrorToast: () => 'toast-2' }));
vi.mock('./data', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useFile: () => ({ data: { revision: 'r1', content: 'export default 1;\n' }, refetch: async () => undefined }),
  useEnv: () => ({ data: { files: [{ scope: 'script', revision: 'e1' }], effective: [] }, refetch: async () => undefined }),
  useTests: () => ({ data: undefined, refetch: async () => undefined }),
}));

import { SettingsTab } from './parts/SettingsTab';
import strings from './strings.en.json';
import type { CompScripts } from './types';

const PATH = 'default/1/a.ts';
const item = { id: 'atlas.1111~a.ts', compId: 'c1', compName: 'atlas', compHandle: 'atlas.1111', path: PATH, name: 'a', route: '/a', description: '', status: 'working', schedule: null, keyed: false, calls: 0, failed: 0, managed: null, ownershipUnknown: false, group: 'ok' } as never;
const comp = { id: 'c1', name: 'atlas', handle: 'atlas.1111', state: 'on', serverName: 'sv1', realmIds: [R1], origin: 'https://x', err: null, caps: { revisions: true, history: true, env: true, executions: true, tests: true, publishable: true }, agent: { templates: true, writer: true, guardedDelete: true }, agentRealm: null, instances: {}, rows: [{ path: PATH }], summary: {}, aliases: [], deleted: [] } as unknown as CompScripts;
const flush = async () => { for (let i = 0; i < 20; i++) await settle(); };
const isSettle = (c: Call) => c.url.includes('/exec/ops/settle');
const reply = (c: Call): Reply => {
  if (isSettle(c)) return { status: 200, body: { opId: (c.body as { opId?: string } | null | undefined)?.opId, state: world.settle, at: '2026-11-23T00:00:00.000Z', ...(world.settle === 'committed' ? { revision: null } : {}) } };
  if (c.method === 'GET') return { status: 200, body: { data: {} } };
  return world.status === 200 ? { status: 200, body: { data: {} } } : { status: world.status, body: { error: { code: 'BAD_GATEWAY' } } };
};
const envSends = () => calls.filter((c) => c.method !== 'GET' && !isSettle(c) && JSON.stringify(c.body ?? '').includes('"scope":"script"'));

beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  calls.length = 0;
  world.status = 200;
  world.settle = 'unknown';
  world.toasts.length = 0;
  onFetch(reply);
  setTarget(TARGET);
});

/** The add editor open with a name and a value, then Save pressed. */
async function saveValue(name: string) {
  const g = await screen.findByRole('group', { name: strings['secrets.title'] });
  const add = within(g).queryByRole('button', { name: strings['secrets.add'] });
  if (add) await act(async () => { fireEvent.click(add); await flush(); });
  fireEvent.change(within(g).getByRole('textbox', { name: strings['secrets.name'] }), { target: { value: name } });
  fireEvent.change(within(g).getByLabelText(strings['secrets.value']), { target: { value: 's3cret' } });
  await act(async () => { fireEvent.click(within(g).getByRole('button', { name: strings['secrets.save'] })); await flush(); });
}

describe('Secret values: a save that may have gone through', () => {
  it('Check again on a committed answer frees the env update\'s own hold: the banner ends and a second save goes out', async () => {
    render(<SettingsTab item={item} comp={comp} onChanged={() => undefined} onDeleted={() => undefined} />, { wrapper: CoreQueryProvider });
    world.status = 502;
    await saveValue('API_TOKEN');
    expect(await screen.findByText(strings['outcome.pending.secrets'])).toBeTruthy();
    expect(envSends()).toHaveLength(1);
    const opId = String((envSends()[0]!.body as { opId: string }).opId);

    world.settle = 'committed';
    world.status = 200;
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: strings['outcome.check'] })); await flush(); });
    expect(calls.filter(isSettle).map((c) => (c.body as { opId?: string }).opId)).toContain(opId);
    await vi.waitFor(() => expect(screen.queryByText(strings['outcome.pending.secrets'])).toBeNull());

    // The lock is free: the next save is sent, not refused behind the old hold.
    await saveValue('OTHER_TOKEN');
    expect(envSends()).toHaveLength(2);
  });

  it('control: an answer that proves nothing (unknown) frees nothing; the banner stays', async () => {
    render(<SettingsTab item={item} comp={comp} onChanged={() => undefined} onDeleted={() => undefined} />, { wrapper: CoreQueryProvider });
    world.status = 502;
    await saveValue('API_TOKEN');
    expect(await screen.findByText(strings['outcome.pending.secrets'])).toBeTruthy();
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: strings['outcome.check'] })); await flush(); });
    expect(calls.filter(isSettle)).not.toHaveLength(0);
    expect(screen.getByText(strings['outcome.pending.secrets'])).toBeTruthy();
  });
});
