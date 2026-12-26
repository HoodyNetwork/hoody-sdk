// Vitest: the end of a connection made in a running chat's rows. What connects a row (RowSetup) has its own tests; here it is two buttons.
import { render, screen, userEvent } from '@app/testing';
import { bootFixtureCore, fixtureWorld, providers, type Target } from '@core';
import { beforeEach, expect, it, vi } from 'vitest';
import { evidence7k } from '../pickers/fixtures/evidence7k';
import type { RowSetupProps } from '../pickers/RowSetup';
import type { ModelCatalogue } from '../pickers/useModelCatalogue';
import { ChatModels } from './ChatModels';

const MINE = 'openai/gpt-connected-here';
const sample = evidence7k('freeOnly');
const W = vi.hoisted(() => ({ evidence: null as unknown }));
vi.mock('../pickers/useModelCatalogue', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useModelCatalogue: (): ModelCatalogue => ({
    evidence: W.evidence as ModelCatalogue['evidence'], scope: sample.scope, reading: false, failedAt: null, retrying: false, retry: () => undefined, pressRetry: () => undefined, setup: null,
    attempt: () => ({ id: 1, minSeq: 1, alive: () => true, end: () => undefined }),
  }),
}));
vi.mock('../pickers/RowSetup', () => ({
  RowSetup: ({ onConnected, onLock, onReady }: RowSetupProps) => (
    <>
      <button type="button" onClick={() => onLock?.(true)}>Saving</button>
      <button type="button" onClick={() => onConnected?.()}>Connected</button>
      <button type="button" onClick={() => onReady('openai/gpt-connected-here')}>Ready</button>
    </>
  ),
}));

const atlas = fixtureWorld.computer('atlas');
const target: Target = { project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } };
const onPick = vi.fn<(spec: string) => void>();
const onConnected = vi.fn<(spec: string | null) => void>();
const rows = (o: { value?: string; listPicks?: number } = {}) => (
  <ChatModels target={target} computer="atlas" realm="global" label="Model" value={o.value ?? providers.FREE} listPicks={o.listPicks ?? 0} onPick={onPick} onConnected={onConnected} all={null} />
);
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  bootFixtureCore({ rules: [] });
  W.evidence = sample;
  onPick.mockClear();
  onConnected.mockClear();
});

it('connected and ready: the caller is told once, with the model, so it reads its list once', async () => {
  render(rows());
  await userEvent.click(screen.getByRole('radio', { name: /^Claude/ }));
  await press('Connected');
  await press('Ready');
  expect(onConnected.mock.calls).toEqual([[MINE]]);
  expect(onPick).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Ready' })).toBeNull();
});

it('a row pressed before the computer was read gives way to a model chosen in the whole list meanwhile', async () => {
  W.evidence = null;
  const view = render(rows());
  await userEvent.click(screen.getByRole('radio', { name: /^Claude/ }));
  view.rerender(rows({ listPicks: 1 }));
  W.evidence = sample;
  view.rerender(rows({ listPicks: 1, value: 'hoody-ai/hoody-free' }));
  expect(onPick).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Ready' })).toBeNull();
});

it('a model chosen in the whole list while the key was being saved stays the pick', async () => {
  const view = render(rows());
  await userEvent.click(screen.getByRole('radio', { name: /^Claude/ }));
  await press('Saving');
  view.rerender(rows({ listPicks: 1 }));
  await press('Ready');
  expect(onConnected.mock.calls).toEqual([[null]]);
  expect(onPick).not.toHaveBeenCalled();
});

it('the chat\'s own model connected again: what says so stays while the models are read, also once its row needs nothing', async () => {
  if (sample.catalogue.state !== 'ok') throw new Error('the sample catalogue is read');
  const spec = sample.catalogue.value.cat.models.find((m) => m.spec.startsWith('openai/'))!.spec;
  const view = render(rows({ value: spec }));
  await press('Connected');
  W.evidence = { ...sample, catalogue: { state: 'loading' } };
  view.rerender(rows({ value: spec }));
  expect(screen.getByRole('button', { name: 'Ready' })).toBeInTheDocument();
  await press('Ready');
  // The account has another model than the chat's own: the settings are read again, and that other one is not picked by itself.
  expect(spec).not.toBe(MINE);
  expect(onConnected.mock.calls).toEqual([[null]]);
  expect(onPick).not.toHaveBeenCalled();
});
