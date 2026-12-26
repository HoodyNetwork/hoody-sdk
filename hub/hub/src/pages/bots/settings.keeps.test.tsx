// Vitest: what is typed in one section of Settings stays when another one is discarded, and no press takes it away unasked; and the
// Model section shows the model the Bot has now, also when somebody else changed it while Settings is open.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, userEvent } from '@app/testing';
import { CoreQueryProvider, queryClient } from '@core';
import { boot, onFetch, settle } from '@core/test/env';
import formStrings from '@kit/forms/forms.strings.en.json';
import { useState, type ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BotView, Change, SavedSettings, SettingsPatch } from './data';
import { registerTargets, viewOf } from './data';
import type { SettingsSection } from './logic';
import type * as Model from './parts/ModelSettings';
import { SettingsDrawer } from './parts/SettingsDrawer';
import strings from './strings.en.json';

// The list of models needs a computer's answers: here it only says which one it shows, and hands one over.
vi.mock('./parts/ModelSettings', async (orig) => ({
  ...(await orig<typeof Model>()),
  ModelSettings: ({ value, small }: { value: string; small: { onPick: (spec: string) => void } }) => (
    <><output data-testid="model">{value}</output><button type="button" onClick={() => small.onPick('openai/gpt-made-up')}>Pick GPT</button></>
  ),
}));

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const KEY = `c1~${R1}~chief`;
const FREE = 'hoody-ai/hoody-free';
const GPT = 'openai/gpt-made-up';
/** The Bot as a read gives it: its conversation runs another model than the saved one, so Model offers the restart. */
const read = (over: Record<string, unknown> = {}): BotView => viewOf({
  id: 'chief', uid: 'u1', name: 'Chief', role: '', instructions: 'Be kind.', model: FREE, yolo: true, turn_running: false, queued: 0, guardrails: '', guardrail_check: 'strict',
  revision: 5, backend: 'llm', session_id: 's1', session_model: GPT, ...over,
}, KEY) as BotView;

type Sent = { patch: SettingsPatch; uid?: string; revision?: number };
let saveSays: Partial<Change<SavedSettings, Sent>> = {};
let rulesSay: { outcome?: string; code?: string } = {};
const resets: string[] = [];
const change = (name: string) => ({
  run: async () => ({ outcome: 'done', data: { revision: 6 } }), outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false,
  readBack: async () => true, dismiss: () => undefined, reset: () => { resets.push(name); },
});

let go: (s: SettingsSection) => void = () => undefined;
let hold: (b: BotView) => void = () => undefined;
let restarts = 0;
function Host() {
  const [section, setSection] = useState<SettingsSection | undefined>('behaviour');
  const [bot, setBot] = useState(read);
  go = setSection;
  hold = setBot;
  const save = { ...change('save'), ...saveSays } as unknown as Change<SavedSettings, Sent>;
  return (
    <SettingsDrawer section={section} onSection={setSection} onClose={() => setSection(undefined)} bot={bot} models={[]} computers={[]} save={save} saveRules={{ ...change('rules'), ...rulesSay } as unknown as ComponentProps<typeof SettingsDrawer>['saveRules']}
      lastSave={{ [`${KEY}:u1`]: { hook: 'save', section: 'behaviour' } } as never} onSaveStart={() => undefined}
      // As the page does it: the restart closes Settings.
      onRestart={() => { restarts++; setSection(undefined); }} />
  );
}
const flush = async () => {
  for (let i = 0; i < 20; i++) await act(async () => { await settle(); });
};
const show = async (s: SettingsSection) => { await act(async () => go(s)); await flush(); };
const open = async () => {
  const router = createRouter({ routeTree: createRootRoute({ component: Host }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  await flush();
};
const instructions = () => screen.getByRole('textbox', { name: strings['behaviour.instructions'] });
const rulesBox = () => screen.getByRole('textbox', { name: strings['guard.rules'] });
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const discard = async () => { await userEvent.click(screen.getByRole('button', { name: formStrings['form.discard'] })); await flush(); };

beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  saveSays = {};
  rulesSay = {};
  resets.length = 0;
  restarts = 0;
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
  onFetch(() => ({ status: 200, body: { data: {} } }));
});
afterEach(() => cleanup());

const LONG = 'A long text the person has just written.';

describe('Discard is for the section it stands in', () => {
  it('on Guardrails it empties the rules and keeps what is typed on Behaviour', async () => {
    await open();
    type(instructions(), LONG);
    await show('guardrails');
    type(rulesBox(), 'Never delete files');
    await discard();
    expect(rulesBox()).toHaveValue('');
    expect(screen.queryByRole('button', { name: formStrings['form.discard'] })).toBeNull();
    await show('behaviour');
    expect(instructions()).toHaveValue(LONG);
    // And the other way round: the rules stay, the instructions go back to the Bot's.
    await show('guardrails');
    type(rulesBox(), 'Ask before you pay');
    await show('behaviour');
    await discard();
    expect(instructions()).toHaveValue('Be kind.');
    await show('guardrails');
    expect(rulesBox()).toHaveValue('Ask before you pay');
  });

  it('with nothing else edited it reads the whole form again, as before', async () => {
    await open();
    type(instructions(), LONG);
    await discard();
    expect(instructions()).toHaveValue('Be kind.');
    expect(resets).toEqual(['save', 'rules']);
  });

  it('what a refused save of the section said goes with it', async () => {
    saveSays = { outcome: 'failed', code: 'bad_request' };
    await open();
    await show('guardrails');
    type(rulesBox(), 'Never delete files');
    await show('behaviour');
    type(instructions(), LONG);
    await discard();
    expect(resets).toEqual(['save']);
    expect(instructions()).toHaveValue('Be kind.');
  });

  it('what refused rules said goes with them', async () => {
    rulesSay = { outcome: 'failed', code: 'internal_error' };
    await open();
    type(instructions(), LONG);
    await show('guardrails');
    type(rulesBox(), 'Never delete files');
    await discard();
    expect(resets).toEqual(['rules']);
    expect(rulesBox()).toHaveValue('');
  });

  it('right after a save, before the Bot is read again, it never puts the old text back as a new edit', async () => {
    await open();
    await show('guardrails');
    type(rulesBox(), 'Never delete files');
    await show('behaviour');
    type(instructions(), LONG);
    await userEvent.click(screen.getByRole('button', { name: formStrings['form.save'] }));
    await flush();
    const press = screen.queryByRole('button', { name: formStrings['form.discard'] });
    if (press) { await userEvent.click(press); await flush(); }
    expect(instructions()).toHaveValue(LONG);
    // Read again: nothing here is an edit, and Discard is there for the next one.
    await act(async () => hold(read({ instructions: LONG, revision: 6 })));
    await flush();
    expect(instructions()).toHaveValue(LONG);
    type(instructions(), 'Once more.');
    await discard();
    expect(instructions()).toHaveValue(LONG);
    await show('guardrails');
    expect(rulesBox()).toHaveValue('Never delete files');
  });
});

describe('Restart the conversation on Model', () => {
  const restart = () => screen.getByRole('button', { name: strings['conv.reset'] });
  it('waits while something typed in another section is not saved: the restart closes Settings, and it would be gone', async () => {
    await open();
    type(instructions(), LONG);
    await show('model');
    await userEvent.click(restart());
    await flush();
    expect(restarts).toBe(0);
    expect(document.getElementById(restart().getAttribute('aria-describedby') ?? '')?.textContent ?? restart().getAttribute('title')).toContain(strings['settings.unsaved']);
    await show('behaviour');
    expect(instructions()).toHaveValue(LONG);
  });

  it('with nothing unsaved it goes', async () => {
    await open();
    await show('model');
    await userEvent.click(restart());
    expect(restarts).toBe(1);
  });
});

describe('the model somebody else saved meanwhile', () => {
  const shown = () => screen.getByTestId('model').textContent;
  it('is the one the list shows, and no older read brings the former one back', async () => {
    await open();
    await show('model');
    expect(shown()).toBe(FREE);
    await act(async () => hold(read({ model: GPT, revision: 6 })));
    await flush();
    expect(shown()).toBe(GPT);
    await act(async () => hold(read({ revision: 5 })));
    await flush();
    expect(shown()).toBe(GPT);
  });

  it('leaves the own pick shown when its save is answered and the Bot is not read again yet', async () => {
    let answer: () => void = () => undefined;
    saveSays = { run: () => new Promise((ok) => { answer = () => ok({ outcome: 'done' } as never); }) };
    await open();
    await show('model');
    await userEvent.click(screen.getByRole('button', { name: 'Pick GPT' }));
    await flush();
    expect(shown()).toBe(GPT);
    await act(async () => answer());
    await flush();
    expect(shown()).toBe(GPT);
  });

  it('never replaces a pick whose save may have gone through', async () => {
    saveSays = { outcome: 'pending' };
    await open();
    await show('model');
    await act(async () => hold(read({ model: GPT, revision: 6 })));
    await flush();
    expect(shown()).toBe(FREE);
  });
});
