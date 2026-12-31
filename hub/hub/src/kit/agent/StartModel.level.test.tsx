// The level pressed with a model goes with the start, also for a model that only a search or "All models" brought.
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { answers, bootFixtureCore, fixtureWorld, plan, providers, reply } from '@core';
import { useStartModel } from './StartModel';

const atlas = fixtureWorld.computers[0]!;
const at = { computer: { id: atlas.id, name: 'atlas', project: atlas.project_id, server: atlas.server_name }, realm: fixtureWorld.realms[0]!.id };

const FREE = { spec: providers.FREE, display_name: 'Hoody Free' };
const routes = providers.providerRoutes;
/** What the read of the one model answers. */
let single: () => ReturnType<typeof answers.ok>;
beforeEach(() => {
  providers.clearModelLists();
  single = () => answers.refused(500, 'INTERNAL_ERROR') as never;
  bootFixtureCore({ rules: [
    reply(routes.version, () => answers.ok({ version: '99.0.0', capabilities: [{ name: providers.CAPS.sessionEffort }] })),
    reply(routes.providers, () => answers.ok({ providers: ['hoody-ai', 'openai'].map((id) => ({ id, display_name: id, model_count: 1, status: { state: 'ready', methods: ['api_key'] } })) })),
    reply(routes.models, () => answers.ok({ models: [FREE] })),
    reply(routes.modelOfTwo, () => single()),
    reply(plan.planRoutes.acp, () => answers.ok({ status: 'ok', report: { agents: [] } })),
  ] });
});
afterEach(() => { cleanup(); });

it('a model the read list does not have keeps the level that was pressed with it', async () => {
  const { result } = renderHook(() => useStartModel(at, { place: 'hooks' }));
  await waitFor(() => expect(result.current.controls.field.catalogue?.evidence?.catalogue.state).toBe('ok'), { timeout: 5000 });
  await waitFor(() => expect(result.current.version).toBeTruthy(), { timeout: 5000 });
  act(() => result.current.controls.field.onPick('openai/not-in-the-list', 'high'));
  await waitFor(() => expect(result.current.opts).toMatchObject({ model: 'openai/not-in-the-list' }));
  expect(result.current.opts).toEqual({ model: 'openai/not-in-the-list', effort: 'high' });
  expect(result.current.controls.why).toBe('');
});

it('a level that the model turns out not to have is not sent', async () => {
  single = () => answers.ok({ model: { spec: 'openai/not-in-the-list', display_name: 'Plain', efforts: [] } });
  const { result } = renderHook(() => useStartModel(at, { place: 'hooks' }));
  await waitFor(() => expect(result.current.controls.field.catalogue?.evidence?.catalogue.state).toBe('ok'), { timeout: 5000 });
  act(() => result.current.controls.field.onPick('openai/not-in-the-list', 'high'));
  await waitFor(() => expect(result.current.opts).toEqual({ model: 'openai/not-in-the-list' }));
  expect(result.current.controls.why).not.toBe('');
});
