// The one model list: the four providers always on top, each model once, the short list and "All models", the level beside the model, and
// no dead end (a sign-in, or a new chat, one press away).
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { ModelPick, type ModelPickProps, type PickModel } from './ModelPick';
import { foldModels, orderAll, shortList } from './modelList.pure';

beforeEach(() => {
  boot();
});

const claude = (id: string, label: string): PickModel => ({ spec: `claude-code/${id}`, label, providerId: 'claude', providerLabel: 'Claude', ready: 'ready', source: 'claude_code', levels: ['low', 'high'] });
const keyed = (spec: string, label: string, more: Partial<PickModel> = {}): PickModel => ({ spec, label, providerId: spec.split('/')[0]!, providerLabel: '', ready: 'ready', source: 'provider', ...more });
const FREE = keyed('hoody-ai/hoody-free', 'Hoody Free', { levels: [], recommended: true });
const MODELS: PickModel[] = [
  claude('opus', 'Opus'), claude('claude-opus-5-5', 'Claude Opus 5.5'), claude('claude-opus-5-6', 'Claude Opus 5.6'), claude('claude-haiku-5-5', 'Claude Haiku 5.5'),
  FREE, keyed('openai/gpt-5', 'GPT-5', { levels: ['low', 'medium'] }), keyed('google/gemini-3-pro', 'Gemini 3 Pro', { ready: 'needs_key' }),
];

const mount = async (p: Partial<ModelPickProps> = {}) => {
  const onChange = vi.fn();
  render(<ModelPick label="Model" models={MODELS} value="claude-code/claude-opus-5-6" onChange={onChange} {...p} />);
  await userEvent.click(screen.getByRole('button', { name: /Model$|^Model/ }));
  const dialog = await screen.findByRole('dialog');
  return { onChange, dialog, names: () => within(dialog).getAllByRole('option').map((o) => o.textContent ?? '') };
};

describe('the rows', () => {
  it('a family\'s bare name is no row of its own: it stands for the newest version', () => {
    const { models, newest, rowOf } = foldModels(MODELS);
    expect(models.map((m) => m.spec)).not.toContain('claude-code/opus');
    expect(newest.get('claude-code/claude-opus-5-6')).toBe('claude-code/opus');
    expect(rowOf('claude-code/opus')).toBe('claude-code/claude-opus-5-6');
  });

  it('a model listed twice stands there once', () => {
    expect(foldModels([FREE, FREE]).models).toHaveLength(1);
  });

  it('all models: Hoody, Claude, OpenAI, Google, newest version first', () => {
    const labels = orderAll(foldModels(MODELS).models).map((m) => m.label);
    expect(labels[0]).toBe('Hoody Free');
    expect(labels.indexOf('Claude Opus 5.6')).toBeLessThan(labels.indexOf('Claude Opus 5.5'));
    expect(labels.slice(-2)).toEqual(['GPT-5', 'Gemini 3 Pro']);
  });

  it('the short list leads with the chosen model and leaves out what does not answer', () => {
    const { models } = foldModels(MODELS);
    const { used, newest } = shortList(models, { value: 'openai/gpt-5', recent: ['claude-code/claude-haiku-5-5'], favorites: [], answers: (m) => m.ready === 'ready' });
    expect(used).toEqual(['openai/gpt-5', 'claude-code/claude-haiku-5-5']);
    expect(newest).toContain('claude-code/claude-opus-5-6');
    expect(newest).not.toContain('google/gemini-3-pro');
  });
});

describe('the window', () => {
  it('Hoody, Claude, OpenAI and Google always stand on top, also with no models at all', async () => {
    const { dialog } = await mount({ models: [], value: '' });
    const makers = within(dialog).getByRole('group', { name: 'Show the models of one provider' });
    expect(within(makers).getAllByRole('button').map((b) => b.querySelector('b')?.textContent)).toEqual(['Hoody', 'Claude', 'OpenAI', 'Google']);
  });

  it('a provider that was asked and gave no clear answer says so, as the others say theirs', async () => {
    const { dialog } = await mount({ plans: [{ id: 'claude', connected: true }, { id: 'openai', connected: false }, { id: 'google' }] });
    const makers = within(dialog).getByRole('group', { name: 'Show the models of one provider' });
    expect(within(makers).getAllByRole('button').map((b) => b.textContent)).toEqual(['Hoody Included', 'Claude Connected', 'OpenAI Sign in', 'Google Not known']);
  });

  it('"All models" shows every one of them and leads back', async () => {
    const { dialog, names } = await mount();
    expect(names().some((n) => /Opus 5\.5/.test(n))).toBe(false);
    await userEvent.click(within(dialog).getByRole('button', { name: /^All models/ }));
    expect(names()).toHaveLength(6);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Back to the short list' }));
    expect(names().some((n) => /Opus 5\.5/.test(n))).toBe(false);
  });

  it('the search goes over all models, also those not in the short list', async () => {
    const { names } = await mount();
    await userEvent.keyboard('opus 5.5');
    await waitFor(() => expect(names()).toHaveLength(1));
    expect(names()[0]).toMatch(/Opus 5\.5/);
  });

  it('the search finds a provider under the name people know, whatever it is called now', async () => {
    const { dialog, names } = await mount({ models: [...MODELS, { ...keyed('xai/grok-5', 'Five'), providerLabel: 'SpaceXSI' }] });
    for (const word of ['xai', 'grok', 'spacexsi']) {
      const box = dialog.querySelector('input')!;
      await userEvent.clear(box);
      await userEvent.type(box, word);
      await waitFor(() => expect(names()).toEqual([expect.stringMatching(/^Five/)]));
      expect(names()[0]).toContain('SpaceXSI');
    }
  });

  it('a press on a level sets it for the chosen model and the window stays', async () => {
    const { onChange, dialog } = await mount({ level: 'low' });
    expect(within(dialog).getByRole('button', { name: 'Low' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(within(dialog).getByRole('button', { name: 'High' }));
    expect(onChange).toHaveBeenCalledWith('claude-code/claude-opus-5-6', 'high');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('Hoody Free has no thinking level', async () => {
    const { dialog } = await mount({ value: FREE.spec });
    expect(within(dialog).getByText('This model has no thinking levels.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'High' })).toBeNull();
  });

  it('a model whose provider is not connected leads to that provider\'s sign-in', async () => {
    const onConnect = vi.fn(), tile = vi.fn();
    const { onChange, names } = await mount({ onConnect, plans: [{ id: 'google', connected: false, onConnect: tile }] });
    await userEvent.keyboard('gemini');
    await waitFor(() => expect(names()).toHaveLength(1));
    await userEvent.keyboard('{Enter}');
    // With the model that was pressed, so that it is the one taken once the provider is connected.
    await waitFor(() => expect(onConnect).toHaveBeenCalledWith('google', 'google/gemini-3-pro'));
    expect(tile).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('with the mouse the whole row leads there, not only its "Sign in"', async () => {
    const onConnect = vi.fn();
    const { dialog } = await mount({ onConnect });
    await userEvent.keyboard('gemini');
    await userEvent.click(within(await within(dialog).findByRole('option', { name: /Gemini 3 Pro/ })).getByText('Gemini 3 Pro'));
    await waitFor(() => expect(onConnect).toHaveBeenCalledWith('google', 'google/gemini-3-pro'));
  });

  it('the models that do not answer are asked for by a search, a provider or "All models", never by opening the list', async () => {
    const onWhole = vi.fn();
    const { dialog } = await mount({ partial: true, onWhole });
    expect(onWhole).not.toHaveBeenCalledWith(true);
    // How many there are is not known yet.
    await userEvent.click(within(dialog).getByRole('button', { name: 'All models' }));
    expect(onWhole).toHaveBeenLastCalledWith(true);
    onWhole.mockClear();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Back to the short list' }));
    await userEvent.keyboard('g');
    await waitFor(() => expect(onWhole).toHaveBeenLastCalledWith(true));
  });

  it('while they are being read, a search that finds nothing says so instead of "Nothing matches"', async () => {
    const { dialog } = await mount({ partial: true, filling: true });
    await userEvent.keyboard('zebra');
    await waitFor(() => expect(within(dialog).getAllByText('Reading the other models…').length).toBeGreaterThan(0));
    expect(within(dialog).queryByText(/Nothing matches/)).toBeNull();
  });

  it('while the models are being read, "Automatic" can be taken already', async () => {
    const { onChange, dialog } = await mount({ loading: true, inherit: { label: 'Automatic' } });
    await userEvent.click(within(dialog).getByRole('option', { name: /Automatic/ }));
    expect(onChange).toHaveBeenCalledWith('', '');
  });

  it('a model of another place is chosen all the same, says why, and goes on with one press', async () => {
    const onGo = vi.fn();
    const models = MODELS.map((m) => (m.source === 'claude_code' ? m : { ...m, elsewhere: true }));
    const { onChange, dialog } = await mount({ models, elsewhere: { why: 'This chat runs on Claude.', go: (n) => `Continue in a new chat on ${n}`, onGo } });
    await userEvent.click(within(dialog).getByRole('option', { name: /GPT-5/ }));
    expect(onChange).not.toHaveBeenCalled();
    expect(within(dialog).getByText('This chat runs on Claude.')).toBeInTheDocument();
    const go = within(dialog).getByRole('button', { name: 'Continue in a new chat on GPT-5' });
    await waitFor(() => expect(go).toHaveFocus());
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(onGo).toHaveBeenCalledWith('openai/gpt-5', ''));
  });

  it('"Always the newest" is a choice in the newest version\'s own row', async () => {
    const { onChange, dialog } = await mount();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Always the newest Opus' }));
    expect(onChange).toHaveBeenCalledWith('claude-code/opus', '');
  });

  it('a key\'s model without its key says so and leads there, although the same provider\'s plan is connected', async () => {
    const onConnect = vi.fn();
    const models = [...MODELS, keyed('anthropic/claude-opus-4', 'Claude Opus 4', { ready: 'needs_key', pay: 'own_key', levels: ['low'] })];
    const { onChange, dialog } = await mount({ models, plans: [{ id: 'claude', connected: true }], onConnect });
    await userEvent.click(within(dialog).getByRole('button', { name: /^All models/ }));
    const row = within(dialog).getByRole('option', { name: /Opus 4\b/ });
    expect(row).toHaveTextContent('Works here with a Claude API key');
    await userEvent.click(row);
    await waitFor(() => expect(onConnect).toHaveBeenCalledWith('anthropic', 'anthropic/claude-opus-4'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('a plan that is used up stops its own models, not the ones the person\'s key pays for', async () => {
    const models = [...MODELS, keyed('anthropic/claude-opus-4', 'Claude Opus 4', { pay: 'own_key' })];
    const { onChange, dialog } = await mount({ models, value: FREE.spec, plans: [{ id: 'claude', connected: true, left: 0 }] });
    await userEvent.click(within(dialog).getByRole('button', { name: /^All models/ }));
    expect(within(dialog).getByRole('option', { name: /Haiku 5\.5/ })).toHaveTextContent('Limit reached');
    await userEvent.click(within(dialog).getByRole('option', { name: /Opus 4\b/ }));
    expect(onChange).toHaveBeenCalledWith('anthropic/claude-opus-4', '');
  });

  it('with one provider pressed the search still goes over all models', async () => {
    const { dialog, names } = await mount();
    await userEvent.click(within(dialog).getByRole('button', { name: /^Claude/ }));
    expect(names().some((n) => /GPT-5/.test(n))).toBe(false);
    await userEvent.type(within(dialog).getByRole('combobox'), 'gpt');
    await waitFor(() => expect(names().some((n) => /GPT-5/.test(n))).toBe(true));
  });

  it('opens and closes as the place says', async () => {
    const { rerender } = render(<ModelPick label="Model" models={MODELS} value={FREE.spec} onChange={vi.fn()} isOpen />);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    rerender(<ModelPick label="Model" models={MODELS} value={FREE.spec} onChange={vi.fn()} isOpen={false} />);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
