import { answers, bootFixtureCore, fixtureWorld, reply } from '@core';
import { expect, it, vi } from 'vitest';
import * as core from '@core';
import { coreApi } from './coreApi';
import { routes } from './routes';

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const computer = { id: atlas.id, projectId: atlas.project_id, name: atlas.name, serverName: atlas.server_name, state: 'running' } as const;
const notebookId = 'b'.repeat(24);
const parentId = 'c'.repeat(24);
function setup(fields: { hasNotebook?: boolean; features?: unknown }) {
  const calls: string[] = [];
  bootFixtureCore({ rules: [
    reply(routes.caps, () => { calls.push('caps'); return answers.ok({ service: 'hoody-notes', features: ['recent'], ...fields }); }),
    reply(routes.me, () => { calls.push('me'); return answers.ok({ notebookId, userId: 'a'.repeat(24), role: 'owner' }); }),
    reply(routes.recent, () => { calls.push('recent'); return answers.ok({ notebookId, items: [], partial: false, create: { parentId } }); }),
  ] });
  return { api: coreApi(), calls };
}

it.each([{ hasNotebook: true }, {}])('keeps the normal list read for %j', async (fields) => {
  const { api, calls } = setup(fields);
  expect(await api.load(computer)).toMatchObject({ state: 'ok', me: { notebookId } });
  expect(calls).toEqual(['caps', 'me', 'recent']);
});

it.each([
  { features: ['recent', 'trash'], trash: true },
  { features: ['recent'], trash: false },
  { features: ['recent', 'Trash'], trash: false },
  { features: ['recent', 'trash', null], trash: false },
])('reads Trash from the list capabilities %j', async ({ features, trash }) => {
  const { api, calls } = setup({ features });
  expect(await api.load(computer)).toMatchObject({ state: 'ok', trash });
  expect(calls).toEqual(['caps', 'me', 'recent']);
});

it.each([{ features: ['recent', 'views', 'writers'], writers: true }, { features: ['recent', 'views'], writers: false }])('tells an older Notes, with a bar of its own, by %j', async ({ features, writers }) => {
  const { api } = setup({ features });
  expect(await api.load(computer)).toMatchObject({ state: 'ok', views: true, writers });
});

it('reads identity and destination only for the first create, without repeating capabilities', async () => {
  const { api, calls } = setup({ hasNotebook: false });
  expect(await api.load(computer)).toEqual({ state: 'ok', me: null, recent: { items: [], partial: false, create: null } });
  expect(calls).toEqual(['caps']);
  expect(await api.load(computer, 'create')).toMatchObject({ me: { notebookId }, recent: { create: { parentId } } });
  expect(calls).toEqual(['caps', 'me', 'recent']);
});

it('keeps the view capability for the first frame without asking for a notebook', async () => {
  const { api, calls } = setup({ hasNotebook: false, features: ['recent', 'views'] });
  expect(await api.load(computer)).toMatchObject({ state: 'ok', me: null, views: true });
  expect(calls).toEqual(['caps']);
});

it.each(['aborted', 'denied', 'failed', 'refused'] as const)('a stream closed as %s during a switch', (reason) => {
  const stream = vi.spyOn(core, 'resumableStream').mockImplementationOnce((_route, input) => {
    input.onState?.({ state: 'closed', reason });
    return { close: vi.fn(), cursor: vi.fn() };
  });
  const on = vi.fn();
  coreApi().views!(computer, notebookId, 'hub-1', on)();
  stream.mockRestore();
  expect(on.mock.calls).toEqual(reason === 'aborted' ? [] : [[{ k: 'refused' }]]);
});
