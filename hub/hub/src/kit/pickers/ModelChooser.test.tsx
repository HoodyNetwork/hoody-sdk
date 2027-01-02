// Vitest, model picker: ModelChooser end to end over a real
// useModelCatalogue with reads the test answers. Every row of the settlement table, from the setup press through
// the key save to the result words; an ended attempt has no effect; leaving is blocked while the caller saves, asks
// first about sections the draft does not carry and again when the trip cannot be stored; a restored trip keeps
// consent only for an equal scope and settles a browse attempt for the provider it set up.
import { act, render, screen, waitFor, within } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { StrictMode, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handoff, heldAttempts, providers, type Handoff } from '@core';
import { setTarget, startLoggingOut, type Target } from '@core/ctx';
import { boot } from '@core/test/env';
import type { CatalogueReader } from '@core/providers/read';
import type { Outcome, Settled } from '@core/providers/types';
import { ModelChooser, type ChooserLeave, type ModelChooserProps } from './ModelChooser';
import { useModelCatalogue, type CatalogueReads, type ModelCatalogue } from './useModelCatalogue';
import { RowSetup } from './RowSetup';
import strings from './ModelChooser.strings.en.json';
import setup from './ProviderSetup.strings.en.json';

const ERR: Outcome = { kind: 'failed', code: 'unavailable', status: 503, retryAfter: null, details: {} };
const ok = (body: unknown): Settled<unknown> => ({ ok: true, body });
const no: Settled<unknown> = { ok: false, err: ERR };
const st = (state: string, cap = true) => ({ state, via: 'stored_key', methods: ['api_key'], alternatives: {}, output_cap: cap, shares_with: [] });

const A: Target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } };
const FREE = 'hoody-ai/hoody-free';
const HIDDEN = 'hoody-ai/upstream';

/** One read's answer: OpenAI's state, the ready list, and which read fails. */
interface Answer {
  openai?: 'ready' | 'needs_key';
  ready?: string[];
  fail?: 'providers' | 'ready';
  legacy?: boolean;
  /** A custom endpoint that needs its key. */
  endpoint?: boolean;
  /** OpenAI offers no key method here: its setup step sends the person to the AI page. */
  aiOnly?: boolean;
  /** OpenAI no longer accepts an output cap (a ChatGPT sign-in): the Explain rules refuse its models. */
  noCap?: boolean;
  /** Hoody AI's state (default ready), its output cap, and whether it lists a model with no name to show. */
  hoody?: 'ready' | 'needs_key';
  hoodyNoCap?: boolean;
  hidden?: boolean;
  /** OpenCode needs its key, which is OpenCode Go's, too. */
  goKey?: boolean;
  /** CoralBricks and its subscription entry, both without a key. */
  coral?: boolean;
}
function bodies(a: Answer) {
  const s = (x: string) => (a.legacy ? {} : { status: st(x) });
  return {
    providers: { providers: [
      { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', ...(a.legacy ? {} : { status: st(a.hoody ?? 'ready', !a.hoodyNoCap) }) },
      { id: 'openai', prefix: 'openai/', display_name: 'OpenAI', model_count: 2, ...(a.legacy ? {} : { status: { ...st(a.openai ?? 'needs_key', !a.noCap), ...(a.aiOnly ? { methods: [] } : {}) } }) },
      // Two more: OpenAI may have a card of its own, and with a single provider beside it no search is drawn.
      { id: 'groq', prefix: 'groq/', display_name: 'Groq', model_count: 1, ...s('needs_key') },
      { id: 'mistral', prefix: 'mistral/', display_name: 'Mistral', model_count: 1, ...s('needs_key') },
      ...(a.endpoint ? [{ id: 'my-ep', prefix: 'my-ep/', display_name: 'My endpoint', model_count: 1, custom: true, ...s('needs_key') }] : []),
      ...(a.goKey ? [{ id: 'opencode', prefix: 'opencode/', display_name: 'OpenCode', model_count: 1, status: { ...st('needs_key'), shares_with: ['opencode-go'] } }] : []),
      ...(a.coral ? [['coralbricks', 'CoralBricks'], ['coralbricks-subscription', 'CoralBricks Subscription']].map(([id, display_name]) => ({ id, prefix: `${id}/`, display_name, model_count: 1, ...s('needs_key') })) : []),
    ] },
    models: { models: [{ spec: FREE }, ...(a.hidden ? [{ spec: HIDDEN }] : []), { spec: 'openai/gpt-5' }, { spec: 'openai/gpt-4o' }, { spec: 'groq/some-model' }, { spec: 'mistral/some-model' }, ...(a.endpoint ? [{ spec: 'my-ep/large' }] : []), ...(a.goKey ? [{ spec: 'opencode/some-model' }] : []), ...(a.coral ? [{ spec: 'coralbricks/some-model' }, { spec: 'coralbricks-subscription/some-model' }] : [])] },
    ready: { models: (a.ready ?? [FREE]).map((spec) => ({ spec })) },
  };
}

/** Reads the test answers in order: each read takes the next queued answer, or waits for one (`hold`). */
function world() {
  const queue: Array<Answer | 'throw'> = [];
  const waiting: Array<(a: Answer | 'throw') => void> = [];
  let count = 0;
  const reads = (): CatalogueReads => {
    count++;
    const gate = new Promise<Answer | 'throw'>((res) => {
      const next = queue.shift();
      if (next !== undefined) res(next);
      else waiting.push(res);
    });
    const after = <T,>(pick: (a: Answer) => T): Promise<T> => gate.then((a) => { if (a === 'throw') throw new Error('network'); return pick(a); });
    const catalogue = {
      providers: () => after((a) => (a.fail === 'providers' ? no : ok(bodies(a).providers))),
      models: (q: { ready?: boolean } = {}) => after((a) => (q.ready ? (a.fail === 'ready' ? no : ok(bodies(a).ready)) : ok(bodies(a).models))),
      auth: () => Promise.resolve(ok({ auth: { ready: true, api_key_stored: true } })),
    } as unknown as CatalogueReader;
    return { catalogue };
  };
  return {
    reads,
    get count() { return count; },
    /** Queue answers for the next reads; a read already waiting takes the first at once. */
    async next(...as: Array<Answer | 'throw'>) {
      await act(async () => {
        for (const a of as) {
          const w = waiting.shift();
          if (w) w(a);
          else queue.push(a);
        }
      });
      await flush();
    },
  };
}

async function flush() {
  for (let i = 0; i < 8; i++) await act(async () => { await Promise.resolve(); });
}

function fakeApi(over: Partial<providers.ProvidersApi> = {}): providers.ProvidersApi {
  const none = () => Promise.resolve({ ok: false, err: { kind: 'failed', code: 'unexpected', status: 500, retryAfter: null, details: {} } } as Settled<unknown>);
  return {
    version: none, providers: none, provider: none, auth: none,
    catalogue: none as never,
    oauthPoll: none, pkcePoll: none, pkceStart: none, pkceCode: none, pkceCancel: none,
    keyPut: () => Promise.resolve(ok({ check: 'valid' })),
    keyDelete: none, authTest: none, authDefault: none, oauthStart: none, oauthCancel: none, signOut: none,
    ...over,
  };
}

type HostProps = Partial<ModelChooserProps> & { w: ReturnType<typeof world>; target?: Target | null; onCat?: (c: ModelCatalogue) => void };
function Host({ w, target = A, onCat, ...p }: HostProps) {
  const cat = useModelCatalogue(target, { reads: w.reads });
  onCat?.(cat);
  const [value, setValue] = useState(p.value ?? '');
  // The model that was pressed as the window opened; none: all providers.
  const [pressed] = useState(p.value ?? '');
  return (
    <ModelChooser
      label="Model"
      catalogue={cat}
      computer={target ? { id: target.container.id, name: 'atlas', row: { id: target.container.id, project_id: target.project.id, server_name: target.container.server_name } } : null}
      rules={providers.rulesFor('bot')}
      purpose="bot"
      api={() => fakeApi()}
      go={() => undefined}
      connect={{ onEnd: () => undefined, ...(pressed ? { provider: pressed.split('/')[0], spec: pressed } : {}) }}
      {...p}
      value={value}
      onChoose={(c) => {
        if (c.kind === 'model') setValue(c.spec);
        p.onChoose?.(c);
      }}
    />
  );
}

/** Mount with the first read answered. */
async function mount(first: Answer, p: Partial<HostProps> = {}) {
  const w = world();
  const onChoose = vi.fn();
  const r = render(<Host w={w} onChoose={onChoose} {...p} />);
  await w.next(first);
  return { w, onChoose, ...r };
}

/** Types the key and presses Check and save; nothing waits for the answer. */
const sendKey = async (key = 'sk-test-1') => {
  await userEvent.type(screen.getByLabelText(/OpenAI API key/), key);
  await userEvent.click(screen.getByRole('button', { name: 'Check and save' }));
};
// The key is hashed before it is sent (SHA-256 in crypto.subtle, off the main thread), so on a loaded runner the
// answer can come after any number of microtask turns: save waits for the saved key's own state, the form gone and
// "Key saved." shown.
const save = async (key = 'sk-test-1') => {
  await sendKey(key);
  await waitFor(() => {
    expect(screen.queryByLabelText(/OpenAI API key/)).toBeNull();
    expect(stepText()).toMatch(/^Key saved\./);
  });
  await flush();
};
const stepText = () => document.querySelector('section[aria-labelledby$="-setup-h"] p[role="status"]')?.textContent ?? '';

/** Intent choose: a model that needs setup was pressed, so its provider's step stands there at once. */
async function openChoose(first: Answer = {}) {
  const onEnd = vi.fn();
  const m = await mount(first, { value: 'openai/gpt-5', connect: { provider: 'openai', spec: 'openai/gpt-5', onEnd } });
  expect(screen.getByRole('heading', { level: 4, name: /Set up OpenAI to use/ })).toBeInTheDocument();
  return { ...m, onEnd };
}
/** OpenAI's row among all providers, found by its name. */
const searched = () => screen.getByRole('button', { name: /^OpenAI/ });
const find = async () => { await userEvent.type(screen.getByRole('searchbox'), 'openai'); await screen.findByRole('button', { name: /^OpenAI/ }); };
/** Intent browse: OpenAI among all providers. */
async function openBrowse(first: Answer = {}) {
  const m = await mount(first);
  await find();
  await userEvent.click(searched());
  expect(screen.getByRole('heading', { level: 4, name: 'Connect OpenAI' })).toBeInTheDocument();
  return m;
}

beforeEach(() => {
  boot();
  setTarget(A);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('what a key field says about the key: OpenCode and CoralBricks', () => {
  const said = () => screen.queryByText(setup['key.goShared'], { exact: false });

  it("the model picker's step says it for OpenCode and not for OpenAI", async () => {
    const { unmount } = await mount({ goKey: true }, { value: 'opencode/some-model' });
    expect(screen.getByLabelText(/OpenCode API key/)).toBeInTheDocument();
    expect(said()).toBeInTheDocument();
    unmount();
    await mount({ goKey: true }, { value: 'openai/gpt-5' });
    expect(screen.getByLabelText(/OpenAI API key/)).toBeInTheDocument();
    expect(said()).toBeNull();
  });

  it("which CoralBricks entry a key belongs to, in the picker's step", async () => {
    const note = (key: 'key.coralPlan' | 'key.coralUse') => screen.queryByText(setup[key], { exact: false });
    const { unmount } = await mount({ coral: true }, { value: 'coralbricks-subscription/some-model' });
    expect(screen.getByLabelText(/CoralBricks Subscription API key/)).toBeInTheDocument();
    expect(note('key.coralPlan')).toBeInTheDocument();
    expect(note('key.coralUse')).toBeNull();
    unmount();
    await mount({ coral: true }, { value: 'coralbricks/some-model' });
    expect(screen.getByLabelText(/CoralBricks API key/)).toBeInTheDocument();
    expect(note('key.coralUse')).toBeInTheDocument();
    expect(note('key.coralPlan')).toBeNull();
  });

  it("so does the field under a form's row", async () => {
    const w = world();
    function Form({ provider }: { provider: string }) {
      const catalogue = useModelCatalogue(A, { reads: w.reads });
      return <RowSetup key={provider} connect={{ provider, how: 'key' }} spec={`${provider}/some-model`} catalogue={catalogue} target={A} computer="atlas" started={false} onReady={() => undefined} />;
    }
    const { rerender } = render(<Form provider="opencode" />);
    await w.next({ goKey: true, coral: true });
    expect(screen.getByLabelText(/OpenCode API key/)).toBeInTheDocument();
    expect(said()).toBeInTheDocument();
    for (const [id, key] of [['coralbricks-subscription', 'key.coralPlan'], ['coralbricks', 'key.coralUse']] as const) {
      rerender(<Form provider={id} />);
      expect(screen.getByText(setup[key], { exact: false })).toBeInTheDocument();
    }
    rerender(<Form provider="groq" />);
    expect(screen.getByLabelText(/Groq API key/)).toBeInTheDocument();
    expect(said()).toBeNull();
  });
});

describe('ModelChooser: the settlement table, end to end', () => {
  it('until the attempt settles: "Key saved. Checking OpenAI…", nothing chosen, the key form gone', async () => {
    const m = await openChoose();
    const before = m.w.count;
    await save();
    expect(m.w.count).toBe(before + 1);
    expect(stepText()).toBe('Key saved. Checking OpenAI…');
    expect(screen.queryByLabelText(/OpenAI API key/)).toBeNull();
    expect(m.onChoose).not.toHaveBeenCalled();
  });

  it('its own read failed, nothing newer settled it: "Key saved. Couldn\'t confirm readiness." with Check again, which reads again', async () => {
    const m = await openChoose();
    await save();
    await m.w.next('throw');
    expect(stepText()).toBe("Key saved. Couldn't confirm readiness.");
    const n = m.w.count;
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(m.w.count).toBe(n + 1);
    await m.w.next({ openai: 'ready', ready: [FREE, 'openai/gpt-5'] });
    expect(stepText()).toMatch(/is ready and chosen\.$/);
    expect(m.onChoose).toHaveBeenCalledTimes(1);
  });

  it('the provider still needs setup: the step stays open with "OpenAI still needs setup." and the key form back', async () => {
    const m = await openChoose();
    await save();
    await m.w.next({ openai: 'needs_key' });
    expect(stepText()).toBe('OpenAI still needs setup.');
    expect(screen.getByLabelText(/OpenAI API key/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: /Set up OpenAI to use/ })).toBeInTheDocument();
    expect(m.onChoose).not.toHaveBeenCalled();
  });

  it('no trusted ready list (the ready read failed): "Key saved. Couldn\'t confirm readiness." with Check again and Choose a model, which leads back to the models', async () => {
    const m = await openChoose();
    await save();
    await m.w.next({ openai: 'ready', fail: 'ready' });
    expect(stepText()).toBe("Key saved. Couldn't confirm readiness.");
    expect(screen.getByRole('button', { name: 'Check again' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Choose a model' }));
    await flush();
    expect(screen.queryByRole('heading', { level: 4, name: /^(Set up|Connect) / })).toBeNull();
    expect(m.onEnd).toHaveBeenCalledOnce();
    expect(m.onChoose).not.toHaveBeenCalled();
  });

  it('an older agent (no provider status): unconfirmed too, never chosen', async () => {
    const m = await openChoose({ openai: 'needs_key' });
    await save();
    await m.w.next({ legacy: true, ready: [FREE, 'openai/gpt-5'] });
    expect(stepText()).toBe("Key saved. Couldn't confirm readiness.");
    expect(m.onChoose).not.toHaveBeenCalled();
  });

  it('trusted list, intent choose, the remembered spec is ready: onChoose with readiness ready, and "{model} is ready and chosen."', async () => {
    const m = await openChoose();
    await save();
    await m.w.next({ openai: 'ready', ready: [FREE, 'openai/gpt-5'] });
    expect(m.onChoose).toHaveBeenCalledTimes(1);
    const c = m.onChoose.mock.calls[0]![0] as providers.Choice;
    expect(c).toMatchObject({ kind: 'model', spec: 'openai/gpt-5', readiness: 'ready', consent: false });
    expect(c.kind === 'model' && c.scope.computer).toBe('p1|c1|sv1');
    expect(stepText()).toMatch(/^.+ is ready and chosen\.$/);
  });

  it('trusted list, the provider has ready models but not the remembered spec: "OpenAI is set up, but … isn\'t ready yet." with Choose a model and Check again', async () => {
    const m = await openChoose();
    await save();
    await m.w.next({ openai: 'ready', ready: [FREE, 'openai/gpt-4o'] });
    expect(stepText()).toMatch(/^OpenAI is set up, but .+ isn't ready yet\.$/);
    expect(screen.getByRole('button', { name: 'Choose a model' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeInTheDocument();
    expect(m.onChoose).not.toHaveBeenCalled();
  });

  it('trusted list, intent browse, a model of the provider is ready: "OpenAI is ready." with Choose a model focused', async () => {
    const m = await openBrowse();
    await save();
    await m.w.next({ openai: 'ready', ready: [FREE, 'openai/gpt-4o'] });
    expect(stepText()).toBe('OpenAI is ready.');
    expect(screen.getByRole('button', { name: 'Choose a model' })).toHaveFocus();
    expect(m.onChoose).not.toHaveBeenCalled();
  });

  it('trusted list, no model of the provider in it: "Key saved. OpenAI reports no ready models yet." with Check again', async () => {
    const m = await openBrowse();
    await save();
    await m.w.next({ openai: 'ready', ready: [FREE] });
    expect(stepText()).toBe('Key saved. OpenAI reports no ready models yet.');
    expect(screen.getByRole('button', { name: 'Check again' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Choose a model' })).toBeNull();
  });
});

describe('ModelChooser: an ended attempt has no effect', () => {
  it('Back while checking: the attempt ends; the late answer chooses nothing, says nothing and opens nothing', async () => {
    let cat: ModelCatalogue | null = null;
    const w = world();
    const onChoose = vi.fn();
    render(<Host w={w} value="openai/gpt-5" onChoose={onChoose} onCat={(c) => (cat = c)} />);
    await w.next({});
    const m = { w, onChoose };
    await save();
    expect(cat!.setup).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Back to models' }));
    expect(cat!.setup).toBeNull();
    expect(screen.queryByRole('heading', { level: 4, name: /^(Set up|Connect) / })).toBeNull();
    await m.w.next({ openai: 'ready', ready: [FREE, 'openai/gpt-5'] });
    expect(m.onChoose).not.toHaveBeenCalled();
    expect(screen.queryByText(/is ready and chosen/)).toBeNull();
    expect(screen.queryByRole('heading', { level: 4, name: /^(Set up|Connect) / })).toBeNull();
  });

  it('an endpoint key after the context died (signing out) is never sent: the step\'s sends are bound to the context it opened in', async () => {
    const keyPut = vi.fn(() => Promise.resolve(ok({ check: 'valid' })));
    const provider = () => Promise.resolve(ok({ provider: { id: 'my-ep', display_name: 'My endpoint', definition_rev: 'rev-1' } }));
    const w = world();
    render(<Host w={w} value="my-ep/large" api={() => fakeApi({ keyPut, provider })} />);
    await w.next({ endpoint: true });
    await userEvent.type(screen.getByLabelText(/My endpoint API key/), 'sk-ep-1');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Check and save' })).toBeEnabled());
    act(() => startLoggingOut());
    await userEvent.click(screen.getByRole('button', { name: 'Check and save' }));
    await flush();
    expect(keyPut).not.toHaveBeenCalled();
  });

  it('a lost answer is read back only while the context holds: signed out meanwhile, nothing is read', async () => {
    let answer!: (r: Settled<unknown>) => void;
    const keyPut = vi.fn(() => new Promise<Settled<unknown>>((res) => { answer = res; }));
    const auth = vi.fn(() => Promise.resolve(ok({ auth: { api_key_fingerprint: 'x' } })));
    const w = world();
    render(<Host w={w} value="openai/gpt-5" api={() => fakeApi({ keyPut, auth })} />);
    await w.next({});
    await sendKey();
    await waitFor(() => expect(keyPut).toHaveBeenCalledTimes(1));
    act(() => startLoggingOut());
    await act(async () => { answer({ ok: false, err: { kind: 'pending', code: '', status: 0, retryAfter: null, details: {} } }); });
    // The first read-back waits 2 s, then asks the step's env whether the context still holds.
    await act(async () => { await new Promise((r) => setTimeout(r, 2300)); });
    await flush();
    // Only the read as the save began (what was stored before the key left); no read-back.
    expect(auth).toHaveBeenCalledTimes(1);
  });

  it("the key save is held on the credential of the step's computer, the lock the AI page reads", async () => {
    const keyPut = vi.fn(() => new Promise<Settled<unknown>>(() => undefined));
    const w = world();
    render(<Host w={w} value="openai/gpt-5" api={() => fakeApi({ keyPut })} />);
    await w.next({});
    await sendKey();
    await waitFor(() => expect(keyPut).toHaveBeenCalledTimes(1));
    expect(heldAttempts('ai.credential:p1/c1/openai').map((h) => h.by)).toEqual(['ai.key-save']);
  });

  it('another computer while the step is open: the step closes and its key is never sent', async () => {
    const keyPut = vi.fn(() => Promise.resolve(ok({ check: 'valid' })));
    const w = world();
    const B: Target = { project: { id: 'p1' }, container: { id: 'c2', server_name: 'sv1' } };
    const r = render(<Host w={w} value="openai/gpt-5" api={() => fakeApi({ keyPut })} />);
    await w.next({});
    await userEvent.type(screen.getByLabelText(/OpenAI API key/), 'sk-test-2');
    r.rerender(<Host w={w} value="openai/gpt-5" target={B} api={() => fakeApi({ keyPut })} />);
    await flush();
    expect(screen.queryByLabelText(/OpenAI API key/)).toBeNull();
    expect(screen.queryByRole('heading', { level: 4, name: /^(Set up|Connect) / })).toBeNull();
    expect(keyPut).not.toHaveBeenCalled();
  });
});

describe('ModelChooser: leaving for the AI page', () => {
  const origin: Handoff['origin'] = { page: 'bots', href: '/bots?drawer=new', label: 'New Bot', focus: 'nb-model' };
  const leaveOf = (o: Partial<ChooserLeave> = {}): ChooserLeave => ({
    origin,
    draft: () => ({ kind: 'newBot', name: 'Ada', instructions: 'Be brief.', link: false, computer: 'c1', model: { spec: FREE, consent: false } }),
    to: (id, dest, provider) => `/ai?dest=${dest}${provider ? `&p=${provider}` : ''}&handoff=${id}`,
    ...o,
  });

  it('blocked while the caller saves: Your own endpoint is disabled, says to wait, and goes nowhere', async () => {
    const go = vi.fn();
    await mount({}, { go, leave: leaveOf({ blocked: 'saving' }) });
    const b = screen.getByRole('button', { name: 'Your own endpoint' });
    expect(b).toBeDisabled();
    expect(screen.getByText('Wait for the save to finish')).toBeInTheDocument();
    await userEvent.click(b);
    expect(go).not.toHaveBeenCalled();
  });

  it('stores the trip with the draft and the scope, replaces the history entry with the origin, then goes', async () => {
    const go = vi.fn();
    await mount({}, { go, leave: leaveOf() });
    await userEvent.click(screen.getByRole('button', { name: 'Your own endpoint' }));
    expect(go).toHaveBeenCalledTimes(2);
    expect(go.mock.calls[0]).toEqual(['/bots?drawer=new', { replace: true }]);
    const to = String(go.mock.calls[1]![0]);
    const id = /handoff=([0-9a-f]{16})$/.exec(to)?.[1] ?? '';
    expect(to.startsWith('/ai?dest=endpoint&handoff=')).toBe(true);
    const h = handoff.readHandoff('c1', id);
    expect(h).toMatchObject({ dest: 'endpoint', origin, target: { computer: 'c1', name: 'atlas' }, draft: { kind: 'newBot', name: 'Ada' } });
    expect(h?.scope.computer).toBe('p1|c1|sv1');
  });

  it('"Leaving loses what you typed." when the trip cannot be stored: Stay goes nowhere, Leave goes without it', async () => {
    const go = vi.fn();
    const bad: Target = { project: { id: 'p1' }, container: { id: 'c|1', server_name: 'sv1' } };
    setTarget(bad);
    const w = world();
    render(<Host w={w} target={bad} go={go} leave={leaveOf()} />);
    await w.next({});
    await userEvent.click(screen.getByRole('button', { name: 'Your own endpoint' }));
    const ask = screen.getByRole('group', { name: strings['leave.lose'] });
    expect(within(ask).getByRole('button', { name: 'Stay' })).toHaveFocus();
    await userEvent.click(within(ask).getByRole('button', { name: 'Stay' }));
    expect(go).not.toHaveBeenCalled();
    expect(screen.queryByRole('group', { name: strings['leave.lose'] })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Your own endpoint' }));
    await userEvent.click(within(screen.getByRole('group', { name: strings['leave.lose'] })).getByRole('button', { name: 'Leave' }));
    expect(go).toHaveBeenCalledTimes(2);
    expect(String(go.mock.calls[1]![0])).toMatch(/^\/ai\?dest=endpoint&handoff=/);
  });

  it('dirty sections the draft does not carry are asked about first; Leave then stores and goes', async () => {
    const go = vi.fn();
    await mount({}, { go, leave: leaveOf({ unsaved: () => ['Voice', 'Helpers'] }) });
    await userEvent.click(screen.getByRole('button', { name: 'Your own endpoint' }));
    const text = "Unsaved changes in Voice, Helpers won't come back. Save first, or leave without them.";
    expect(screen.getByRole('group', { name: text })).toBeInTheDocument();
    expect(go).not.toHaveBeenCalled();
    await userEvent.click(within(screen.getByRole('group', { name: text })).getByRole('button', { name: 'Leave' }));
    expect(go).toHaveBeenCalledTimes(2);
  });

  it('an older agent\'s provider: "Set up on the AI page" leaves for Connect at that provider', async () => {
    const go = vi.fn();
    await mount({ legacy: true }, { go, value: 'openai/gpt-5', leave: leaveOf() });
    await userEvent.click(await screen.findByRole('button', { name: 'Set up on the AI page' }));
    expect(String(go.mock.calls[1]![0])).toMatch(/^\/ai\?dest=connect&p=openai&handoff=/);
  });
});

describe('ModelChooser: on the AI page itself (away)', () => {
  it('Your own endpoint and Set up on the AI page stay in the page: away gets the destination, nothing is stored or navigated', async () => {
    const go = vi.fn();
    const away = vi.fn();
    await mount({ legacy: true }, { go, away });
    await userEvent.click(screen.getByRole('button', { name: 'Your own endpoint' }));
    expect(away).toHaveBeenLastCalledWith('endpoint', undefined);
    await find();
    await userEvent.click(searched());
    const onAi = await screen.findByRole('button', { name: 'Set up on the AI page' });
    expect(onAi).toBeEnabled();
    await userEvent.click(onAi);
    expect(away).toHaveBeenLastCalledWith('connect', 'openai');
    expect(screen.queryByRole('button', { name: 'Set up on the AI page' })).toBeNull();
    expect(go).not.toHaveBeenCalled();
  });

  it('isDisabled holds the in-page way too', async () => {
    const away = vi.fn();
    await mount({}, { away, isDisabled: true });
    const b = screen.getByRole('button', { name: 'Your own endpoint' });
    expect(b).toBeDisabled();
    await userEvent.click(b);
    expect(away).not.toHaveBeenCalled();
  });

  // The press would do nothing while isDisabled (startLeave returns), so the button says so.
  it('isDisabled while the setup step is open: Set up on the AI page is disabled', async () => {
    const away = vi.fn();
    const m = await mount({ legacy: true }, { away, value: 'openai/gpt-5' });
    expect(await screen.findByRole('button', { name: 'Set up on the AI page' })).toBeEnabled();
    m.rerender(<Host w={m.w} onChoose={m.onChoose} away={away} value="openai/gpt-5" isDisabled />);
    const onAi = screen.getByRole('button', { name: 'Set up on the AI page' });
    expect(onAi).toBeDisabled();
    await userEvent.click(onAi);
    expect(away).not.toHaveBeenCalled();
  });
});

describe('ModelChooser: restoring a trip', () => {
  const rec = (scope: providers.Scope, over: Partial<Handoff> = {}): Handoff => ({
    v: 1,
    id: '0123456789abcdef',
    at: Date.now(),
    scope: { ...scope },
    origin: { page: 'bots', href: '/bots?drawer=new', label: 'New Bot', focus: 'nb-model' },
    target: { computer: 'c1', name: 'atlas' },
    dest: 'endpoint',
    draft: { kind: 'newBot', name: 'Ada', instructions: '', link: false, computer: 'c1', model: { spec: 'openai/gpt-5', consent: true } },
    ...over,
  });
  const scopeNow = (): providers.Scope => {
    let sc: providers.Scope | null = null;
    function Probe() {
      sc = useModelCatalogue(A, { reads: world().reads }).scope;
      return null;
    }
    const r = render(<Probe />);
    r.unmount();
    return sc!;
  };

  it('an equal scope keeps the consent: onChoose with consent once the evidence arrives; the trip is removed', async () => {
    const sc = scopeNow();
    const h = rec(sc);
    expect(handoff.writeHandoff(h)).toBe(true);
    const m = await mount({ openai: 'ready', ready: [FREE] }, { value: 'openai/gpt-5', restore: h });
    // The return asks for lists of its own: the first pair may be one kept from before.
    await m.w.next({ openai: 'ready', ready: [FREE] });
    await waitFor(() => expect(m.onChoose).toHaveBeenCalled());
    expect(m.onChoose.mock.calls[0]![0]).toMatchObject({ kind: 'model', spec: 'openai/gpt-5', readiness: 'unknown', consent: true });
    expect(handoff.readHandoff('c1', h.id)).toBeNull();
  });

  it('an equal scope, but the rules no longer accept the model (its provider needs setup): nothing is chosen', async () => {
    const sc = scopeNow();
    const m = await mount({ openai: 'needs_key' }, { value: 'openai/gpt-5', restore: rec(sc) });
    await flush();
    expect(m.onChoose).not.toHaveBeenCalled();
  });

  it('another page load (boot) or generation: consent is not kept, nothing is chosen', async () => {
    const sc = scopeNow();
    for (const other of [{ ...sc, boot: 'other-boot' }, { ...sc, gen: sc.gen + 7 }]) {
      const m = await mount({ openai: 'ready', ready: [FREE] }, { value: 'openai/gpt-5', restore: rec(other) });
      await flush();
      expect(m.onChoose).not.toHaveBeenCalled();
      m.unmount();
    }
  });

  // A New Bot's kept consent follows the rule of a trip's pick: the chooser stayed mounted through the trip (a kept page), so the
  // evidence it holds was read before the person left. Only a read started after the return judges the consent; that read
  // failing drops it.
  const okNow: Answer = { openai: 'ready', ready: [FREE] };
  const keptConsent = async (refreshFirst: boolean) => {
    let cat: ModelCatalogue | null = null;
    const m = await mount(okNow, { value: 'openai/gpt-5', onCat: (c) => (cat = c) });
    if (refreshFirst) act(() => cat!.retry());
    m.rerender(<Host w={m.w} onChoose={m.onChoose} onCat={(c) => (cat = c)} value="openai/gpt-5" restore={rec(scopeNow())} />);
    await flush();
    return m;
  };
  for (const refreshFirst of [false, true]) {
    it(`a kept consent is never handed over on evidence read before the trip${refreshFirst ? ' (a refresh already running)' : ''}`, async () => {
      const m = await keptConsent(refreshFirst);
      expect(m.onChoose).not.toHaveBeenCalled();
      await m.w.next({ openai: 'needs_key' });
      await flush();
      expect(m.onChoose).not.toHaveBeenCalled();
    });
  }
  it('a kept consent: the read after return accepts it, handed over once with consent', async () => {
    const m = await keptConsent(false);
    await m.w.next(okNow);
    await waitFor(() => expect(m.onChoose).toHaveBeenCalledTimes(1));
    expect(m.onChoose.mock.calls[0]![0]).toMatchObject({ kind: 'model', spec: 'openai/gpt-5', consent: true });
    await m.w.next(okNow);
    expect(m.onChoose).toHaveBeenCalledTimes(1);
  });
  it('a kept consent: the read after return fails while the old evidence is kept, so the consent is dropped for good', async () => {
    const m = await keptConsent(false);
    await m.w.next('throw');
    await flush();
    expect(m.onChoose).not.toHaveBeenCalled();
    await m.w.next(okNow);
    await flush();
    expect(m.onChoose).not.toHaveBeenCalled();
  });

  it('a trip that set up a provider opens its step and settles a browse attempt there; its models are behind the window', async () => {
    const sc = scopeNow();
    const h = rec(sc, { draft: undefined, result: { status: 'done', provider: 'openai' } });
    const onEnd = vi.fn();
    const m = await mount({ openai: 'needs_key' }, { restore: h, connect: { onEnd } });
    await flush();
    expect(stepText()).toBe('Key saved. Checking OpenAI…');
    await m.w.next({ openai: 'ready', ready: [FREE, 'openai/gpt-4o'] });
    expect(stepText()).toBe('OpenAI is ready.');
    await userEvent.click(screen.getByRole('button', { name: 'Choose a model' }));
    expect(onEnd).toHaveBeenCalledOnce();
    expect(m.onChoose).not.toHaveBeenCalled();
  });
});


describe('ModelChooser: attempts, focus and search across steps', () => {
  const origin: Handoff['origin'] = { page: 'bots', href: '/bots?drawer=new', label: 'New Bot', focus: 'nb-model' };
  const leaveOf = (o: Partial<ChooserLeave> = {}): ChooserLeave => ({
    origin,
    draft: () => ({ kind: 'newBot', name: 'Ada', instructions: 'Be brief.', link: false, computer: 'c1', model: { spec: FREE, consent: false } }),
    to: (id, dest, provider) => `/ai?dest=${dest}${provider ? `&p=${provider}` : ''}&handoff=${id}`,
    ...o,
  });

  it('a second save after "still needs setup" opens a new attempt; a read that started before it does not settle it', async () => {
    let cat: ModelCatalogue | null = null;
    const m = await openChoose();
    m.rerender(<Host w={m.w} onChoose={m.onChoose} value="openai/gpt-5" onCat={(c) => (cat = c)} />);
    await save();
    await m.w.next({ openai: 'needs_key' });
    expect(stepText()).toBe('OpenAI still needs setup.');
    // A read starts before the second save (Try again, a return to the tab) and answers after it.
    act(() => cat!.retry());
    await save('sk-test-2');
    expect(stepText()).toBe('Key saved. Checking OpenAI…');
    expect(screen.queryByLabelText(/OpenAI API key/)).toBeNull();
    await m.w.next({ openai: 'ready', ready: [FREE, 'openai/gpt-5'] });
    expect(stepText()).toBe('Key saved. Checking OpenAI…');
    expect(m.onChoose).not.toHaveBeenCalled();
    await m.w.next({ openai: 'ready', ready: [FREE, 'openai/gpt-5'] });
    expect(m.onChoose).toHaveBeenCalledTimes(1);
    expect(stepText()).toMatch(/is ready and chosen\.$/);
  });

  it('under StrictMode a restored provider attempt still settles, and the trip is consumed once', async () => {
    const h: Handoff = {
      v: 1,
      id: '0123456789abcdef',
      at: Date.now(),
      scope: { account: '', realm: '', computer: '', gen: 0, boot: '' },
      origin,
      target: { computer: 'c1', name: 'atlas' },
      dest: 'connect',
      result: { status: 'done', provider: 'openai' },
    };
    const w = world();
    const onChoose = vi.fn();
    render(
      <StrictMode>
        <Host w={w} onChoose={onChoose} restore={h} />
      </StrictMode>,
    );
    await w.next({ openai: 'needs_key' });
    await flush();
    expect(stepText()).toBe('Key saved. Checking OpenAI…');
    await w.next({ openai: 'ready', ready: [FREE, 'openai/gpt-4o'] }, { openai: 'ready', ready: [FREE, 'openai/gpt-4o'] });
    expect(stepText()).toBe('OpenAI is ready.');
    expect(screen.getByRole('button', { name: 'Choose a model' })).toHaveFocus();
    expect(onChoose).not.toHaveBeenCalled();
  });

  for (const kind of ['unsaved', 'lose'] as const) {
    it(`the ${kind} ask, then the caller starts saving: Leave is off and goes nowhere`, async () => {
      const go = vi.fn();
      const bad: Target = { project: { id: 'p1' }, container: { id: 'c|1', server_name: 'sv1' } };
      const target = kind === 'lose' ? bad : A;
      setTarget(target);
      const w = world();
      const unsaved = kind === 'unsaved' ? () => ['Voice'] : undefined;
      const r = render(<Host w={w} target={target} go={go} leave={leaveOf({ unsaved })} />);
      await w.next({});
      await userEvent.click(screen.getByRole('button', { name: 'Your own endpoint' }));
      const name = kind === 'lose' ? strings['leave.lose'] : /^Unsaved changes in Voice/;
      expect(screen.getByRole('group', { name })).toBeInTheDocument();
      r.rerender(<Host w={w} target={target} go={go} leave={leaveOf({ unsaved, blocked: 'saving' })} />);
      const leaveBtn = within(screen.getByRole('group', { name })).getByRole('button', { name: 'Leave' });
      expect(leaveBtn).toBeDisabled();
      await userEvent.click(leaveBtn);
      expect(go).not.toHaveBeenCalled();
    });
  }

  it('Back while checking, among all providers: back to those with the focus on the one that was pressed, and the late answer does nothing', async () => {
    const m = await openBrowse();
    await save();
    expect(stepText()).toBe('Key saved. Checking OpenAI…');
    await userEvent.click(screen.getByRole('button', { name: 'Back to models' }));
    await act(async () => { await new Promise((r) => requestAnimationFrame(() => r(undefined))); });
    expect(screen.queryByRole('heading', { level: 4, name: /^(Set up|Connect) / })).toBeNull();
    expect(screen.getByRole('searchbox')).toHaveValue('openai');
    expect(searched()).toHaveFocus();
    await m.w.next({ openai: 'ready', ready: [FREE, 'openai/gpt-5'] });
    expect(m.onChoose).not.toHaveBeenCalled();
    expect(screen.queryByRole('heading', { level: 4, name: /^(Set up|Connect) / })).toBeNull();
  });

  it('the computer answers anew while the step stands there: all providers stand there, never a wheel that turns for good', async () => {
    const m = await openChoose();
    const B: Target = { project: { id: 'p1' }, container: { id: 'c2', server_name: 'sv1' } };
    m.rerender(<Host w={m.w} onChoose={m.onChoose} value="openai/gpt-5" target={B} />);
    await m.w.next({});
    await flush();
    expect(screen.queryByRole('heading', { level: 4, name: /^(Set up|Connect) / })).toBeNull();
    expect(screen.getByRole('searchbox')).toBeEnabled();
  });

  it('ready but no longer eligible for these rules (Explain, no output cap): nothing is chosen, and the step says so', async () => {
    const m = await openChoose();
    m.rerender(<Host w={m.w} onChoose={m.onChoose} value="openai/gpt-5" rules={providers.rulesFor('explain')} purpose="explain" />);
    await save();
    // Every text the status line passes through: "ready and chosen" is never announced, not even for one render.
    // Each text value replaced (characterDataOldValue) or removed, so a value that lived for one render is seen too.
    const said: string[] = [];
    const obs = new MutationObserver((rs) => {
      for (const r of rs) {
        if (r.oldValue) said.push(r.oldValue);
        r.removedNodes.forEach((n) => said.push(n.textContent ?? ''));
      }
      said.push(stepText());
    });
    obs.observe(document.body, { subtree: true, childList: true, characterData: true, characterDataOldValue: true });
    await m.w.next({ openai: 'ready', ready: [FREE, 'openai/gpt-5'], noCap: true });
    obs.disconnect();
    expect(said.some((x) => /ready and chosen/.test(x))).toBe(false);
    expect(m.onChoose).not.toHaveBeenCalled();
    expect(stepText()).toBe(strings['setup.notUsable'].replace('{{model}}', 'GPT-5'));
    expect(screen.getByRole('button', { name: 'Choose a model' })).toBeInTheDocument();
  });

  it('opening a step moves focus to its heading', async () => {
    await openChoose();
    expect(screen.getByRole('heading', { level: 4, name: /Set up OpenAI to use/ })).toHaveFocus();
  });

  it("restore with the origin's control missing falls back to the step's heading", async () => {
    const h: Handoff = {
      v: 1,
      id: '0123456789abcdee',
      at: Date.now(),
      scope: { account: '', realm: '', computer: '', gen: 0, boot: '' },
      origin: { ...origin, focus: 'no-such-control' },
      target: { computer: 'c1', name: 'atlas' },
      dest: 'connect',
      result: { status: 'done', provider: 'openai' },
    };
    await mount({ openai: 'needs_key' }, { restore: h });
    await flush();
    await act(async () => { await new Promise((r) => requestAnimationFrame(() => r(undefined))); });
    expect(screen.getByRole('heading', { level: 4, name: 'Connect OpenAI' })).toHaveFocus();
  });

  it('restore with the origin control present focuses it', async () => {
    const h: Handoff = {
      v: 1,
      id: '0123456789abcded',
      at: Date.now(),
      scope: { account: '', realm: '', computer: '', gen: 0, boot: '' },
      origin: { ...origin, focus: 'outside-ctl' },
      target: { computer: 'c1', name: 'atlas' },
      dest: 'connect',
    };
    const btn = document.createElement('button');
    btn.id = 'outside-ctl';
    document.body.appendChild(btn);
    await mount({}, { restore: h });
    await act(async () => { await new Promise((r) => requestAnimationFrame(() => r(undefined))); });
    expect(btn).toHaveFocus();
    btn.remove();
  });
});

// While the key step's save is in flight or its outcome is unknown, nothing leaves the
// step: Back waits, and a catalogue change cannot turn it into another kind of setup (its answer would be lost).
describe('ModelChooser: the setup step holds while its key save is open', () => {
  const PENDING: Settled<unknown> = { ok: false, err: { kind: 'pending', code: '', status: 0, retryAfter: null, details: {} } };
  const back = () => screen.getByRole('button', { name: strings['setup.back'] });
  async function openWith(keyPut: () => Promise<Settled<unknown>>, auth?: () => Promise<Settled<unknown>>) {
    let cat: ModelCatalogue | null = null;
    const w = world();
    const api = fakeApi({ keyPut, ...(auth ? { auth } : {}) });
    const r = render(<Host w={w} value="openai/gpt-5" api={() => api} onCat={(c) => (cat = c)} />);
    await w.next({});
    await sendKey();
    return {
      w,
      reread: async (a: Answer) => { act(() => cat!.retry()); await w.next(a); await flush(); },
      withRestore: (h: Handoff, target?: Target | null) => r.rerender(<Host w={w} value="openai/gpt-5" {...(target !== undefined ? { target } : {})} api={() => api} onCat={(c) => (cat = c)} restore={h} />),
    };
  }
  /** The read-back of a lost answer waits 2 + 6 + 17 s before "may have been saved". */
  async function untilUnknown() {
    for (let i = 0; i < 6 && !screen.queryByText(/may have been saved/); i++) await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(screen.getByText(/may have been saved/)).toBeInTheDocument();
  }

  it('in flight: Back is disabled until the answer lands', async () => {
    let answer!: (r: Settled<unknown>) => void;
    await openWith(() => new Promise<Settled<unknown>>((res) => { answer = res; }));
    await waitFor(() => expect(back()).toBeDisabled());
    await act(async () => { answer(ok({ check: 'valid' })); });
    await waitFor(() => expect(stepText()).toMatch(/^Key saved\./));
    expect(back()).toBeEnabled();
  });

  it('outcome unknown: Back is disabled until "Stop tracking this save"', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await openWith(() => Promise.resolve(PENDING), () => Promise.resolve(ok({ auth: { api_key_fingerprint: 'other' } })));
    await untilUnknown();
    expect(back()).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Stop tracking this save' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Stop tracking anyway' }));
    await waitFor(() => expect(back()).toBeEnabled());
  });

  it('in flight: a catalogue that no longer offers the key keeps the key step, and the answer lands', async () => {
    let answer!: (r: Settled<unknown>) => void;
    const m = await openWith(() => new Promise<Settled<unknown>>((res) => { answer = res; }));
    await m.reread({ legacy: true });
    expect(screen.queryByRole('button', { name: 'Set up on the AI page' })).toBeNull();
    expect(screen.getByLabelText(/OpenAI API key/)).toBeInTheDocument();
    await act(async () => { answer(ok({ check: 'valid' })); });
    await waitFor(() => expect(stepText()).toMatch(/^Key saved\./));
  });

  it('outcome unknown: a catalogue that no longer offers the key keeps the step and its "may have been saved"', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const m = await openWith(() => Promise.resolve(PENDING), () => Promise.resolve(ok({ auth: { api_key_fingerprint: 'other' } })));
    await untilUnknown();
    await m.reread({ legacy: true });
    expect(screen.queryByRole('button', { name: 'Set up on the AI page' })).toBeNull();
    expect(screen.getByText(/may have been saved/)).toBeInTheDocument();
  });

  it('in flight, among all providers: Back waits, and the providers return only after leaving the step', async () => {
    let answer!: (r: Settled<unknown>) => void;
    const w = world();
    const api = fakeApi({ keyPut: () => new Promise<Settled<unknown>>((res) => { answer = res; }) });
    render(<Host w={w} api={() => api} />);
    await w.next({});
    await find();
  await userEvent.click(searched());
    await sendKey();
    await waitFor(() => expect(back()).toBeDisabled());
    expect(screen.queryByRole('searchbox')).toBeNull();
    await userEvent.click(back());
    expect(screen.getByRole('heading', { level: 4, name: 'Connect OpenAI' })).toBeInTheDocument();
    await act(async () => { answer(ok({ check: 'valid' })); });
    await waitFor(() => expect(stepText()).toMatch(/^Key saved\./));
    expect(back()).toBeEnabled();
    await userEvent.click(back());
    expect(searched()).toBeEnabled();
  });

  it('in flight: a trip that arrives waits until the save is answered, then opens', async () => {
    let answer!: (r: Settled<unknown>) => void;
    const m = await openWith(() => new Promise<Settled<unknown>>((res) => { answer = res; }));
    const h: Handoff = {
      v: 1,
      id: '0123456789abcdef',
      at: Date.now(),
      scope: { account: '', realm: '', computer: '', gen: 0, boot: '' },
      origin: { page: 'bots', href: '/bots?drawer=new', label: 'New Bot', focus: 'nb-model' },
      target: { computer: 'c1', name: 'atlas' },
      dest: 'connect',
      result: { status: 'done', provider: 'openai' },
    };
    m.withRestore(h);
    await flush();
    expect(back()).toBeDisabled();
    expect(screen.getByLabelText(/OpenAI API key/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 4, name: 'Connect OpenAI' })).toBeNull();
    await act(async () => { answer(ok({ check: 'valid' })); });
    await waitFor(() => expect(screen.getByRole('heading', { level: 4, name: 'Connect OpenAI' })).toBeInTheDocument());
  });

  it('in flight: a trip that waited is not opened in another computer the chooser moved to, and its handoff stays', async () => {
    const m = await openWith(() => new Promise<Settled<unknown>>(() => undefined));
    const h: Handoff = {
      v: 1,
      id: '0123456789abcdee',
      at: Date.now(),
      scope: { account: '', realm: '', computer: '', gen: 0, boot: '' },
      origin: { page: 'bots', href: '/bots?drawer=new', label: 'New Bot', focus: 'nb-model' },
      target: { computer: 'c1', name: 'atlas' },
      dest: 'connect',
      result: { status: 'done', provider: 'openai' },
    };
    const kept = handoff.writeHandoff(h);
    m.withRestore(h);
    await flush();
    expect(screen.getByLabelText(/OpenAI API key/)).toBeInTheDocument();
    const B: Target = { project: { id: 'p1' }, container: { id: 'c2', server_name: 'sv1' } };
    m.withRestore(h, B);
    await m.w.next({});
    await flush();
    expect(screen.queryByLabelText(/OpenAI API key/)).toBeNull();
    expect(screen.queryByRole('heading', { level: 4, name: 'Connect OpenAI' })).toBeNull();
    if (kept) expect(handoff.readHandoff('c1', h.id)).not.toBeNull();
  });

  it('in flight: a trip that comes with the move to another computer, in the same render, is not opened there either', async () => {
    const m = await openWith(() => new Promise<Settled<unknown>>(() => undefined));
    const h: Handoff = {
      v: 1,
      id: '0123456789abcded',
      at: Date.now(),
      scope: { account: '', realm: '', computer: '', gen: 0, boot: '' },
      origin: { page: 'bots', href: '/bots?drawer=new', label: 'New Bot', focus: 'nb-model' },
      target: { computer: 'c1', name: 'atlas' },
      dest: 'connect',
      result: { status: 'done', provider: 'openai' },
    };
    const kept = handoff.writeHandoff(h);
    m.withRestore(h, { project: { id: 'p1' }, container: { id: 'c2', server_name: 'sv1' } });
    await m.w.next({});
    await flush();
    expect(screen.queryByLabelText(/OpenAI API key/)).toBeNull();
    expect(screen.queryByRole('heading', { level: 4, name: 'Connect OpenAI' })).toBeNull();
    if (kept) expect(handoff.readHandoff('c1', h.id)).not.toBeNull();
  });

  it('in flight: a trip that comes as the computer goes (no scope yet) is not opened in the next computer chosen', async () => {
    const m = await openWith(() => new Promise<Settled<unknown>>(() => undefined));
    const h: Handoff = {
      v: 1,
      id: '0123456789abcdec',
      at: Date.now(),
      scope: { account: '', realm: '', computer: '', gen: 0, boot: '' },
      origin: { page: 'bots', href: '/bots?drawer=new', label: 'New Bot', focus: 'nb-model' },
      target: { computer: 'c1', name: 'atlas' },
      dest: 'connect',
      result: { status: 'done', provider: 'openai' },
    };
    m.withRestore(h, null);
    await flush();
    expect(screen.queryByLabelText(/OpenAI API key/)).toBeNull();
    m.withRestore(h, { project: { id: 'p1' }, container: { id: 'c2', server_name: 'sv1' } });
    await m.w.next({});
    await flush();
    expect(screen.queryByRole('heading', { level: 4, name: 'Connect OpenAI' })).toBeNull();
  });
});


// The sign-in capability read (GET /version) can answer after OpenAI setup is already
// up as a key form. ProviderSetup then adds its choice above the key step; the key step keeps its place, so what was
// typed, and a save already sent, stay.
describe('ModelChooser: the sign-in capability answers after the key form is up', () => {
  /** A version read held until `land`; the chooser reads it once per computer. */
  const lateVersion = () => {
    let answer: ((v: Settled<unknown>) => void) | undefined;
    const version = () => new Promise<Settled<unknown>>((res) => (answer = res));
    const land = async (body: unknown) => {
      await act(async () => answer?.(ok(body)));
      await flush();
    };
    return { version, land };
  };
  const openWith = async (api: () => providers.ProvidersApi, keyPut?: providers.ProvidersApi['keyPut']) => {
    const w = world();
    render(<Host w={w} value="openai/gpt-5" api={keyPut ? () => ({ ...api(), keyPut }) : api} />);
    await w.next({});
    return w;
  };
  const choice = () => screen.queryByRole('radiogroup', { name: 'How to connect OpenAI' });

  it('a typed key stays, with "Use an API key" chosen under the choice that appears', async () => {
    const v = lateVersion();
    await openWith(() => fakeApi({ version: v.version }));
    const field = screen.getByLabelText(/OpenAI API key/);
    expect(choice()).toBeNull();
    await userEvent.type(field, 'sk-typed-1');
    await v.land({ capabilities: [{ name: providers.CAPS.device }] });
    expect(choice()).not.toBeNull();
    expect(screen.getByRole('radio', { name: /Use an API key/ })).toBeChecked();
    // the same field, not a new one: the typed key is still in it
    expect(screen.getByLabelText(/OpenAI API key/)).toBe(field);
    expect(field).toHaveValue('sk-typed-1');
  });

  it('a save sent before the answer still lands: "Key saved." and the form gone', async () => {
    const v = lateVersion();
    let saved: (s: Settled<unknown>) => void = () => undefined;
    const keyPut = vi.fn(() => new Promise<Settled<unknown>>((res) => (saved = res)));
    const w = await openWith(() => fakeApi({ version: v.version }), keyPut as never);
    await sendKey('sk-typed-2');
    await waitFor(() => expect(keyPut).toHaveBeenCalledTimes(1));
    await v.land({ capabilities: [{ name: providers.CAPS.device }] });
    expect(choice()).not.toBeNull();
    await act(async () => saved(ok({ check: 'valid' })));
    await waitFor(() => {
      expect(screen.queryByLabelText(/OpenAI API key/)).toBeNull();
      expect(stepText()).toMatch(/^Key saved\./);
    });
    void w;
  });
});

// Over the real hook, a press shows pending on its button; the read a return to the tab fires, the same retry, is silent.
describe('ModelChooser: a Hoody AI model with no name to show, in the setup step', () => {
  const NEEDS = { hoody: 'needs_key', hidden: true } as const;
  async function openHidden(p: Partial<HostProps> = {}) {
    const m = await mount(NEEDS, { value: HIDDEN, ...p });
    return m;
  }
  const saveHoody = async () => {
    await userEvent.type(screen.getByLabelText(/Hoody AI API key/), 'sk-test-1');
    await userEvent.click(screen.getByRole('button', { name: 'Check and save' }));
    await waitFor(() => expect(stepText()).toMatch(/^Key saved\./));
    await flush();
  };
  const noSpec = () => expect(document.body.textContent).not.toContain(HIDDEN);

  it('the step is titled for "this model"', async () => {
    await openHidden();
    expect(screen.getByRole('heading', { level: 4, name: 'Set up Hoody AI to use this model' })).toBeInTheDocument();
    noSpec();
  });

  it('chosen: "This model is ready and chosen."', async () => {
    const m = await openHidden();
    await saveHoody();
    await m.w.next({ hidden: true, ready: [FREE, HIDDEN] });
    expect(stepText()).toBe('This model is ready and chosen.');
    noSpec();
  });

  it('not ready yet: "…but this model isn\'t ready yet."', async () => {
    const m = await openHidden();
    await saveHoody();
    await m.w.next({ hidden: true, ready: [FREE] });
    expect(stepText()).toBe("Hoody AI is set up, but this model isn't ready yet.");
    noSpec();
  });

  it('ready but not usable here: "This model is ready, but can\'t be used here."', async () => {
    const m = await openHidden();
    m.rerender(<Host w={m.w} onChoose={m.onChoose} value={HIDDEN} rules={providers.rulesFor('explain')} purpose="explain" />);
    await saveHoody();
    await m.w.next({ hidden: true, hoodyNoCap: true, ready: [FREE, HIDDEN] });
    expect(stepText()).toBe("This model is ready, but can't be used here. Choose another model.");
    noSpec();
  });
});
