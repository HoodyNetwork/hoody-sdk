// The review model chooser on real core (fixture transport): the kit's one model picker with the agent's rules, never a Model
// Fusion composite or Hoody Decide, "Automatic" as its own row; a pick reaches the caller only once judged on the
// evidence the chooser showed.
import { answers, bootFixtureCore, providers, queryClient, reply, useCurrentComputer } from '@core';
// eslint-disable-next-line no-restricted-imports -- a router harness for the chooser's navigation, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the chooser, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShellDataProvider } from '../../../shell/context';
import { ReviewModel, type ReviewModelProps } from './ReviewModel';
import strings from './FileSettings.strings.en.json';

const FREE = 'hoody-ai/hoody-free';
const GPT = 'openai/gpt-5';
const st = (state: string) => ({ state, via: 'stored_key', methods: ['api_key'], alternatives: {}, output_cap: true, shares_with: [] });

/** `gate`: the computer says which providers it has only once it opens, so until then the chooser has read no models. */
function boot(gate: Promise<void> = Promise.resolve(), openai = 'ready') {
  bootFixtureCore({
    rules: [
      reply(providers.providerRoutes.version, answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null })),
      reply(providers.providerRoutes.providers, () => gate.then(() => answers.ok({ providers: [
        { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', status: st('ready') },
        { id: 'openai', prefix: 'openai/', display_name: 'OpenAI', status: st(openai) },
        { id: 'fusion', prefix: 'fusion/', display_name: 'Model Fusion', status: st('ready') },
      ] }))),
      // All four are ready: the ready list and the whole list are the same rows.
      reply(providers.providerRoutes.models, () => answers.ok({
        models: [{ spec: FREE, display_name: 'Hoody Free' }, { spec: GPT, display_name: 'GPT-5' }, { spec: 'hoody-ai/hoody-decide', display_name: 'Hoody Decide' }, { spec: 'fusion/team', display_name: 'Team blend' }],
      })),
      // Asked for by its name: what is not in the list is not there at all.
      reply(providers.providerRoutes.modelOfTwo, () => answers.refused(404, 'not_found')),
    ],
  });
}

async function show(p: Partial<ReviewModelProps> = {}, gate?: Promise<void>, openai?: string) {
  boot(gate, openai);
  const onPick = vi.fn();
  const onRefused = vi.fn();
  const onClose = vi.fn();
  const Page = () => {
    const target = useCurrentComputer();
    const [open, setOpen] = useState(true);
    return <ShellDataProvider value={{ realms: [], realmId: 'r1', computers: target ? [{ id: target.container.id, name: 'atlas', running: true }] : [] }}><ReviewModel member="reviewer_model" name="helper" value="" target={target} realm="global" isOpen={open} isDisabled={false} onOpenChange={(to) => { setOpen(to); if (!to) onClose(); }} onPick={onPick} onRefused={onRefused} {...p} /></ShellDataProvider>;
  };
  const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createMemoryHistory({ initialEntries: ['/ai/agents/helper'] }) });
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  return { onPick, onRefused, onClose };
}

// The picker's list is virtualized: give elements a size so its rows are drawn (as the kit's own ModelPick tests do).
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(800);
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.restoreAllMocks();
});

describe('the review model chooser', () => {
  it('opens for the member it was asked for, with Automatic first', async () => {
    await show();
    const drawer = await screen.findByRole('dialog', { name: strings['review.reviewer_model.pick'].replace('{{name}}', 'helper') });
    expect(await within(drawer).findByRole('option', { name: new RegExp(strings['review.auto']) })).toBeTruthy();
  });
  it('offers ready models but never a Model Fusion composite or Hoody Decide', async () => {
    await show();
    const drawer = await screen.findByRole('dialog');
    expect(await within(drawer).findByRole('option', { name: /GPT-5/ })).toBeTruthy();
    expect(within(drawer).queryByRole('option', { name: /Team blend/ })).toBeNull();
    expect(within(drawer).queryByRole('option', { name: /Hoody Decide/ })).toBeNull();
  });
  it('a ready pick reaches the caller once, judged ready', async () => {
    const { onPick, onRefused, onClose } = await show();
    const drawer = await screen.findByRole('dialog');
    await userEvent.click(await within(drawer).findByRole('option', { name: /GPT-5/ }));
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith('reviewer_model', GPT, false);
    expect(onRefused).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });
  it('Automatic reaches the caller as the empty model', async () => {
    const { onPick } = await show({ member: 'verifier_model', value: GPT });
    const drawer = await screen.findByRole('dialog', { name: strings['review.verifier_model.pick'].replace('{{name}}', 'helper') });
    await userEvent.click(await within(drawer).findByRole('option', { name: new RegExp(strings['review.auto']) }));
    expect(onPick).toHaveBeenCalledWith('verifier_model', '', false);
  });
  it('Automatic needs no model list: a click before the computer\'s models are read is taken, not refused', async () => {
    const { onPick, onRefused, onClose } = await show({ member: 'verifier_model', value: 'openai/other' }, new Promise<void>(() => {}));
    const drawer = await screen.findByRole('dialog');
    const automatic = await within(drawer).findByRole('option', { name: new RegExp(strings['review.auto']) });
    // The list is not there yet: none of its models is drawn.
    expect(within(drawer).queryByRole('option', { name: /GPT-5/ })).toBeNull();
    await userEvent.click(automatic);
    expect(onRefused).not.toHaveBeenCalled();
    expect(onPick.mock.calls).toEqual([['verifier_model', '', false]]);
    expect(onClose).toHaveBeenCalled();
  });
  // mutant: the rows built again when the models arrive: a press begun before that reached nobody.
  it('Automatic pressed while the models arrive reaches the caller', async () => {
    let answer = () => {};
    const gate = new Promise<void>((done) => { answer = done; });
    const { onPick, onRefused } = await show({ member: 'verifier_model', value: GPT }, gate);
    const drawer = await screen.findByRole('dialog');
    const row = await within(drawer).findByRole('option', { name: new RegExp(strings['review.auto']) });
    expect(within(drawer).queryByRole('option', { name: /Hoody Free/ })).toBeNull();
    const user = userEvent.setup();
    await user.pointer({ keys: '[MouseLeft>]', target: row });
    answer();
    await within(drawer).findByRole('option', { name: /Hoody Free/ });
    await user.pointer({ keys: '[/MouseLeft]', target: row });
    expect(onRefused).not.toHaveBeenCalled();
    expect(onPick).toHaveBeenCalledExactlyOnceWith('verifier_model', '', false);
  });
  it('closed, it reads nothing and draws nothing', async () => {
    await show({ isOpen: false });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('a chosen model that cannot be used on the computer (`warns`)', () => {
  const ALONE = { warns: true, isOpen: false, value: GPT } as const;
  const said = (key: 'review.model.off' | 'review.model.gone') => screen.queryByText(new RegExp(strings[key].split('{{computer}}').pop()!.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  it('says that its provider is not connected before anything is saved', async () => {
    await show(ALONE, undefined, 'needs_key');
    await vi.waitFor(() => expect(said('review.model.off')).toBeInTheDocument());
  });
  it('says that the computer does not list it any more', async () => {
    await show({ ...ALONE, value: 'elsewhere/old-model' });
    await vi.waitFor(() => expect(said('review.model.gone')).toBeInTheDocument());
    expect(said('review.model.off')).toBeNull();
  });
  it.each([['reviewer_model', 'review.auto.first.reviewer'], ['verifier_model', 'review.auto.first.checker']] as const)('beside the list stands how Automatic chooses: %s', async (member, first) => {
    await show({ member });
    const drawer = await screen.findByRole('dialog');
    await userEvent.hover(await within(drawer).findByRole('option', { name: new RegExp(strings['review.auto']) }));
    expect(await within(drawer).findByText(strings[first])).toBeInTheDocument();
    expect(within(drawer).getByText(strings['review.auto.plan'])).toBeInTheDocument();
  });
  it('says nothing of a model that is ready, nor of Automatic', async () => {
    await show(ALONE);
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    expect(said('review.model.off')).toBeNull();
    expect(said('review.model.gone')).toBeNull();
  });
});
