// drawn: two drawn choosers must share one request and both show its answer; only mounted hooks can prove that.
// Only the wire and clock are controlled. The callers share the real provider API.
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { capture, providers, type Target } from '@core';
import * as wire from '@core/api';
import { bump } from '@core/ctx';
import data from '@core/providers/rank.rows.json';
import { levelPressed, modelLevels } from '../agent/useChatThinking';
import { ModelField } from '../pick/ModelField';
import { formRows } from './planRows';
import { usePlanStep } from './usePlanStep';
import { useModelCatalogue } from './useModelCatalogue';

// Stop at the credential step. Everything after its success uses the real attempt.
vi.mock('./ProviderSetup', () => ({
  KeySetup: ({ providerId, onConnected }: { providerId: string; onConnected(): void }) =>
    <button onClick={() => onConnected()}>Key for {providerId}</button>,
  ChatGptSetup: ({ providerId, onConnected }: { providerId: string; onConnected(result: { how: 'signin' }): void }) =>
    <button onClick={async () => {
      await api().oauthPoll('job', 'openai');
      onConnected({ how: 'signin' });
    }}>Sign in to {providerId}</button>,
  ProviderSetup: ({ providerId, onConnected }: { providerId: string; onConnected(): void }) =>
    <button onClick={async () => {
      await api().oauthPoll('job', 'openai');
      onConnected();
    }}>Sign in to {providerId}</button>,
}));

const target: Target = { project: { id: 'p' }, container: { id: 'a', server_name: 'one' } };
const api = () => providers.providersApi(target);
const free = { spec: providers.FREE, display_name: 'Hoody Free', efforts: ['low', 'high'] };
const other = { spec: 'openai/one', display_name: 'First model' };
const calls: string[] = [];
const choose = vi.fn();
let blocked: Promise<void> | undefined;
let checking: Promise<void> | undefined;
let accountRows: providers.RawModel[] | undefined;
let discovering: Promise<void> | undefined;
let fail: string, connected: string, single: number;

function gate() {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => { open = resolve; });
  return { promise, open };
}
const settle = () => act(async () => { await Promise.resolve(); });

beforeEach(() => {
  providers.clearModelLists();
  calls.length = 0;
  choose.mockClear();
  fail = connected = '';
  single = 0;
  blocked = checking = discovering = undefined;
  accountRows = undefined;
  vi.spyOn(wire, 'api').mockImplementation(async (route, input) => {
    const name = route.path === '/models' ? input?.query?.ready ? 'ready' : String(input?.query?.provider ?? 'full') : route.path;
    calls.push(name);
    if (name === fail) throw { code: 'NETWORK', status: 0 };
    if (name === '/providers') {
      await checking;
      if (fail === 'timeout') throw { code: 'timeout', status: 0 };
      return { providers: ['hoody-ai', 'anthropic', 'google', 'openai'].map((id) => ({
        id, display_name: id === 'openai' ? 'OpenAI' : id, model_count: 2,
        status: { state: id === 'hoody-ai' || id === connected ? 'ready' : 'needs_key', methods: id === 'openai' ? ['signin', 'api_key'] : ['api_key'] },
      })) };
    }
    if (name === '/providers/:pid/auth/oauth/:job') {
      connected = 'openai';
      return { state: 'complete' };
    }
    if (name === 'ready' && accountRows && connected) {
      await discovering;
      return { models: [free, ...accountRows] };
    }
    if (name === 'ready') return { models: connected ? [free, { spec: connected + '/usable' }] : [free] };
    if (name.startsWith('/models/')) {
      await blocked;
      if (single) throw { status: single };
      return { model: other };
    }
    if (name === 'full') await blocked;
    return { models: [other] };
  });
});
afterEach(() => { providers.clearModelLists(); vi.restoreAllMocks(); });

it('a level pressed with a model that only "All models" read goes along; one the model does not take does not', async () => {
  const c = renderHook(() => useModelCatalogue(target));
  await settle();
  const ev = c.result.current.evidence;
  expect(modelLevels(ev, other.spec)).toEqual([]);
  expect(levelPressed(ev, other.spec, 'high')).toBe('high');
  expect(levelPressed(ev, providers.FREE, 'high')).toBe('high');
  expect(levelPressed(ev, providers.FREE, 'medium')).toBe('');
});

it('two choosers and chat settings share one pair, keep its age and read again after a key', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
  const a = renderHook(() => useModelCatalogue(target));
  renderHook(() => useModelCatalogue(target));
  await act(async () => { await api().catalogue(); });
  expect(calls).toEqual(['/providers', 'ready']);
  expect(modelLevels(a.result.current.evidence, providers.FREE)).toEqual(['low', 'high']);
  clock.mockReturnValue(299000);
  const b = renderHook(() => useModelCatalogue(target));
  expect(b.result.current.evidence?.at).toBe(1000);
  await settle();
  expect(calls).toHaveLength(2);
  await api().keyPut('openai', { api_key: 'test', check: true });
  await api().catalogue();
  expect(calls.slice(-2)).toEqual(['/providers', 'ready']);
  expect(calls.filter((c) => c === 'ready')).toHaveLength(2);
  act(() => { bump('test'); });
  expect(providers.heldCatalogue(capture(target))).toBeUndefined();
});

it.each([0, 404, 503])('only a single 404 proves absence (%i)', async (status) => {
  const wait = gate();
  blocked = wait.promise;
  single = status;
  const spec = status ? 'fusion/team' : other.spec;
  const h = renderHook(() => useModelCatalogue(target, { wanted: [spec, spec, 'claude-code/x', 'antigravity/y'] }));
  await settle();
  const evidence = () => h.result.current.evidence!;
  expect(providers.readinessOf(evidence(), providers.FREE)).toBe('ready');
  expect(providers.readinessOf(evidence(), spec)).not.toBe('gone');
  await act(async () => wait.open());
  expect(calls).toEqual(['/providers', 'ready', '/models/:provider/:model']);
  expect(providers.readinessOf(evidence(), spec)).toBe(status === 404 ? 'gone' : status ? 'unknown' : 'needs_key');
  if (!status) expect(formRows(evidence(), { chosen: spec, word: '', free: '' })).toContainEqual(expect.objectContaining({ label: other.display_name }));
});

function Field() {
  const c = useModelCatalogue(target);
  return <ModelField label="Model" catalogue={c} computer={{ id: 'a', name: 'atlas', row: { id: 'a', project_id: 'p', server_name: 'one' } }}
    value={providers.FREE} rules={providers.rulesFor('default')} purpose="default" onPick={choose} />;
}

it('the list opens on what is ready, and "All models" or a search reads every one', async () => {
  render(<Field />);
  await settle();
  fireEvent.click(screen.getByRole('button', { name: /Model/ }));
  const all = await screen.findByRole('button', { name: /^All models/ });
  expect(calls).toEqual(['/providers', 'ready']);
  fireEvent.click(all);
  await waitFor(() => expect(calls).toContain('full'));
  expect(await screen.findByRole('option', { name: /First model/ })).toBeInTheDocument();
});

it('the list and its connect window read the ready models alone, and OpenAI connects from its button', async () => {
  render(<Field />);
  await settle();
  fireEvent.click(screen.getByRole('button', { name: /Model/ }));
  fireEvent.click(await screen.findByRole('button', { name: /^OpenAI/ }));
  await waitFor(() => expect(document.body).toHaveTextContent('Sign in to openai'), { timeout: 4000 });
  const setup = screen.getByRole('button', { name: 'Sign in to openai' });
  expect(calls).not.toContain('full');
  fireEvent.click(setup);
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Sign in to openai' })).toBeNull());
  expect(calls).not.toContain('full');
});

it('a saved key, a removed key and a sign-out take the kept models away at once', async () => {
  connected = 'openai';
  for (const send of [() => api().keyPut('openai', { api_key: 'test', check: true }), () => api().keyDelete('openai'), () => api().signOut('openai')]) {
    await api().catalogue();
    expect(providers.heldCatalogue(capture(target))).toBeDefined();
    await send();
    expect(providers.heldCatalogue(capture(target))).toBeUndefined();
  }
});

it('a changed provider of the person\'s own is read anew, and the old list is not shown meanwhile', async () => {
  const ctx = capture(target);
  await api().catalogue();
  await providers.changingModels(ctx, () => Promise.resolve());
  expect(providers.heldCatalogue(ctx)).toBeUndefined();
  await api().catalogue();
  expect(calls.filter((name) => name === 'ready')).toHaveLength(2);
});

it('a read spanning a sign-out cannot put the old pair back', async () => {
  const wait = gate();
  checking = wait.promise;
  const before = api().catalogue();
  await api().signOut('openai');
  checking = undefined;
  const after = await api().catalogue();
  wait.open();
  await before;
  expect(after.ok && providers.heldCatalogue(capture(target))?.cat).toBe(after.ok && after.body);
  expect(calls.filter((name) => name === 'ready')).toHaveLength(2);
});

it('Try again, a setup attempt and a fresh judgement always request another pair', async () => {
  const h = renderHook(() => useModelCatalogue(target));
  await settle();
  await act(async () => { h.result.current.pressRetry(); });
  await act(async () => { h.result.current.attempt({ provider: 'google', intent: 'browse' }); });
  await act(async () => { h.result.current.freshRead!(); });
  expect(calls).toEqual(Array(4).fill(['/providers', 'ready']).flat());
});

it('shares discovery from a finished sign-in with every reader while the full list never answers', async () => {
  blocked = gate().promise;
  const wait = gate();
  discovering = wait.promise;
  accountRows = data.openai.filter(r => r.spec.startsWith('openai/gpt-6'));
  const otherReader = renderHook(() => useModelCatalogue(target));
  await settle();
  calls.length = 0;
  await act(async () => { await api().oauthPoll('job', 'openai'); });
  expect(providers.heldCatalogue(capture(target))).toBeUndefined();
  const first = api().catalogue();
  const settings = api().catalogue([], true);
  void providers.readBundle(api());
  const direct = api().models({ ready: true });
  expect(calls.filter(c => c === 'ready')).toHaveLength(1);
  await act(async () => { wait.open(); await Promise.all([first, settings, direct]); });
  expect(otherReader.result.current.evidence?.catalogue.state).toBe('ok');
  await api().catalogue([], true);
  expect(calls.filter(c => c === 'ready')).toHaveLength(1);
  expect(calls.filter(c => c === 'full')).toHaveLength(1);
});

it('checks the first OpenAI pair again only on an opening at least thirty seconds later', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
  await api().oauthPoll('job', 'openai');
  await api().catalogue();
  clock.mockReturnValue(30_999);
  const first = renderHook(() => useModelCatalogue(target));
  await settle();
  act(() => { window.dispatchEvent(new Event('focus')); });
  await settle();
  first.unmount();
  expect(calls.filter(c => c === 'ready')).toHaveLength(1);
  clock.mockReturnValue(31_000);
  renderHook(() => useModelCatalogue(target));
  await settle();
  expect(calls.filter(c => c === 'ready')).toHaveLength(2);
  expect(calls).not.toContain('full');
});

it('reads a completed plan immediately even with the sign-in panel closed', () => {
  const read = vi.fn();
  const { result, rerender } = renderHook((done: boolean) => usePlanStep({
    member: 'claude', read, known: false, models: true,
    view: done ? { at: 'done', doing: null, url: null, code: 'open', note: null, why: null, term: null, doneAt: 1 } : null,
  }), { initialProps: false });
  expect(read).not.toHaveBeenCalled();
  rerender(true);
  expect(result.current?.at).toBe('models');
  expect(read).toHaveBeenCalledTimes(1);
});

it('a hanging first list is given up after 8 s and asked for anew; the request two readers share is not cancelled, and "All" works after that', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  try {
    const hang = gate();
    checking = hang.promise;
    const one = renderHook(() => useModelCatalogue(target));
    const two = renderHook(() => useModelCatalogue(target));
    await settle();
    expect(calls).toEqual(['/providers', 'ready']);
    await act(async () => { await vi.advanceTimersByTimeAsync(8_000); });
    for (const r of [one, two]) expect(r.result.current.waking).toBe('unreachable');
    for (const [, input] of vi.mocked(wire.api).mock.calls) expect(input?.signal?.aborted ?? false).toBe(false);
    checking = undefined;
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    for (const r of [one, two]) {
      expect(r.result.current.waking).toBeUndefined();
      expect(r.result.current.evidence?.catalogue.state).toBe('ok');
    }
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    const ev = one.result.current.evidence;
    const more = ev?.catalogue.state === 'ok' ? ev.catalogue.value.cat.more : undefined;
    expect((await more!()).ok).toBe(true);
    hang.open();
    await settle();
    expect(one.result.current.evidence?.catalogue.state).toBe('ok');
  } finally { vi.useRealTimers(); }
});

it('a slow list of ready models is no hanging computer: /providers answered', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  try {
    connected = 'openai';
    accountRows = [other];
    const slow = gate();
    discovering = slow.promise;
    const { result } = renderHook(() => useModelCatalogue(target));
    await settle();
    await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
    expect(result.current.waking).toBeUndefined();
    expect(calls).toEqual(['/providers', 'ready']);
    await act(async () => { slow.open(); });
    await settle();
    expect(result.current.evidence?.catalogue.state).toBe('ok');
  } finally { vi.useRealTimers(); }
});
