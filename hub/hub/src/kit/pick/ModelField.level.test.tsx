// A level pressed with a model that still needs its connection goes with that model once it is connected; the model in use keeps its own.
import { providers, type agent } from '@core';
import { boot } from '@core/test/env';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import type { ModelChooserProps } from '../pickers/ModelChooser';
import type { ModelCatalogue } from '../pickers/useModelCatalogue';
import { ModelField } from './ModelField';

// The connect window, connected at once by its only button.
vi.mock('../pickers/ModelChooser', () => ({
  ModelChooser: (p: ModelChooserProps) => (
    <button type="button" onClick={() => p.onChoose({ kind: 'model', spec: p.connect?.spec ?? '', readiness: 'ready', consent: false, scope: {} as providers.Scope, seq: 1 })}>Connected now</button>
  ),
}));

const OPUS = 'claude-code/claude-opus-5-6', HAIKU = 'claude-code/claude-haiku-5-5';
const claude = (login: 'in' | 'out'): agent.ClaudeSet => ({ state: 'setup', login, models: [{ id: 'claude-opus-5-6', label: 'Claude Opus 5.6' }, { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' }], efforts: ['low', 'high'] });
const catalogueOf = (login: 'in' | 'out') => {
  const cat = providers.catalogue({
    providers: { providers: [{ id: 'hoody-ai', prefix: 'hoody-ai/', status: { state: 'ready', via: 'included', methods: [] } }] },
    models: { models: [{ spec: providers.FREE, display_name: 'Hoody Free' }] },
    ready: { models: [{ spec: providers.FREE }] },
  });
  const evidence = { seq: 1, scope: {}, at: 0, claude: { state: 'ok', value: claude(login) }, catalogue: { state: 'ok', value: { cat, ready: 'ok' } } };
  return { evidence, scope: evidence.scope, reading: false, failedAt: null, retrying: false, setup: null, retry: () => undefined, pressRetry: () => undefined } as unknown as ModelCatalogue;
};

const mount = async (login: 'in' | 'out', value: string, level: 'high' | '') => {
  const onPick = vi.fn();
  render(<ModelField label="Model" catalogue={catalogueOf(login)} computer={null} rules={providers.rulesFor('default', { plans: true })} purpose="default" levels="own" planSignIn={{ realm: 'global' }} value={value} level={level} onPick={onPick} />);
  await userEvent.click(screen.getByRole('button', { name: /Model$/ }));
  return { onPick, list: await screen.findByRole('dialog', { name: 'Model' }) };
};

beforeEach(() => { boot(); });

it('a field that goes away with its list open says that the list is closed; one with its list closed says nothing', async () => {
  const onOpenChange = vi.fn();
  const field = () => <ModelField label="Model" catalogue={catalogueOf('in')} computer={null} rules={providers.rulesFor('default', { plans: true })} purpose="default" value={OPUS} onPick={() => undefined} onOpenChange={onOpenChange} />;
  const open = render(field());
  await userEvent.click(screen.getByRole('button', { name: /Model$/ }));
  await screen.findByRole('dialog', { name: 'Model' });
  expect(onOpenChange.mock.calls).toEqual([[true]]);
  open.unmount();
  expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
  onOpenChange.mockClear();
  render(field()).unmount();
  expect(onOpenChange).not.toHaveBeenCalled();
});

it.each([['closed by its place', false], ['still open', true]])('a field whose place holds whether its list is open says nothing when it goes away: %s', async (_n, last) => {
  const onOpenChange = vi.fn();
  const field = (isOpen: boolean) => <ModelField label="Model" catalogue={catalogueOf('in')} computer={null} rules={providers.rulesFor('default', { plans: true })} purpose="default" value={OPUS} onPick={() => undefined} isOpen={isOpen} onOpenChange={onOpenChange} />;
  const shown = render(field(false));
  await userEvent.click(screen.getByRole('button', { name: /Model$/ }));
  expect(onOpenChange.mock.calls).toEqual([[true]]);
  shown.rerender(field(true));
  await screen.findByRole('dialog', { name: 'Model' });
  shown.rerender(field(last));
  onOpenChange.mockClear();
  shown.unmount();
  expect(onOpenChange).not.toHaveBeenCalled();
});

it('signed in and not switched on here: "High" pressed on the chosen model arrives with it', async () => {
  const { onPick, list } = await mount('in', OPUS, '');
  await userEvent.click(within(list).getAllByRole('button', { name: 'High' })[0]!);
  await userEvent.click(await screen.findByRole('button', { name: 'Connected now' }));
  await waitFor(() => expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ spec: OPUS }), 'high'));
});

it('signed out: signing in from the model in use leaves its level as it is', async () => {
  const { onPick, list } = await mount('out', OPUS, 'high');
  await userEvent.click(within(list).getByRole('option', { name: /^Opus 5\.6/ }));
  await userEvent.click(await screen.findByRole('button', { name: 'Connected now' }));
  await waitFor(() => expect(onPick).toHaveBeenLastCalledWith(expect.objectContaining({ spec: OPUS }), 'high'));
});

it('opened by the form for a model whose save was refused: the level asked for with it is saved after the update', async () => {
  const onPick = vi.fn();
  render(<ModelField label="Model" catalogue={catalogueOf('in')} computer={null} rules={providers.rulesFor('default', { plans: true })} purpose="default" levels="own" planSignIn={{ realm: 'global' }} value={providers.FREE} level="" begin={{ spec: HAIKU, ask: true, level: 'high' }} onPick={onPick} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Connected now' }));
  await waitFor(() => expect(onPick).toHaveBeenLastCalledWith(expect.objectContaining({ spec: HAIKU }), 'high'));
});
