// Grok's sign-in (xAI): what xAI decides is said before anything starts, only the three hosts of xAI are opened, and a sign-in that
// ended says why in Grok's words. An agent that lists no sign-in for it gets the key alone.
// drawn: what happens to a sign-in when its step is left, started again or cancelled half way lies in the step's own mount and unmount
import { providers } from '@core';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '../states/Toast';
import { toastQueue } from '../states/Toast.store';
import { CodeStep, type CodeStepProps } from './CodeStep';
import { GROK_USAGE, grokRefusal, grokUnused } from './grok';
import words from './Grok.strings.en.json';
import { GrokSetup, ProviderSetup } from './ProviderSetup';
import strings from './ProviderSetup.strings.en.json';

type Settled = providers.Settled<unknown>;
const ok = (body: unknown): Settled => ({ ok: true, body });
const no: Settled = { ok: false, err: { kind: 'failed', code: 'unexpected', status: 500, retryAfter: null, details: {} } };

const JOB = { job_id: 'j1', user_code: 'ABCD-1234', verification_uri: 'https://accounts.x.ai/device' };
function setup(over: Partial<providers.ProvidersApi> = {}) {
  const oauthStart = vi.fn(() => Promise.resolve(ok(JOB)));
  const api = new Proxy({ auth: () => Promise.resolve(ok({ auth: { oauth_stored: false } })), oauthStart, oauthPoll: () => Promise.resolve(ok({ state: 'pending' })), ...over }, {
    get: (t, k) => (t as Record<PropertyKey, unknown>)[k] ?? (() => Promise.resolve(no)),
  }) as unknown as providers.ProvidersApi;
  let polls = 0;
  const env: providers.Env = {
    // The first wait ends at once, the next never: one answer of the job is read.
    sleep: () => (polls++ < 1 ? Promise.resolve() : new Promise<void>(() => undefined)),
    now: () => 0, hidden: () => false, visible: () => Promise.resolve(), newKey: () => 'k-1', digest: () => Promise.resolve('fp-1'), alive: () => true,
  };
  return { api, env, oauthStart };
}

const CodeStepAlone = ({ api, env, onSignedLate }: Pick<CodeStepProps, 'api' | 'env' | 'onSignedLate'>) => <CodeStep api={api} env={env} provider="xai" name="Grok" t={(k) => strings[k as keyof typeof strings] ?? k} unusedText={grokUnused} onSigned={() => {}} onSignedLate={onSignedLate} onBack={() => {}} />;

// The queue of toasts outlives a test and its page: one test's toast is not the next one's.
const clearToasts = () => act(() => { const q = toastQueue(); for (let i = 0; i < 50 && q.visibleToasts[0]; i++) q.close(q.visibleToasts[0].key); });
afterEach(clearToasts);

describe('Grok in a provider setup', () => {
  it('says what xAI decides first; the sign-in starts on its button alone', async () => {
    const { api, env, oauthStart } = setup();
    render(<ProviderSetup api={api} env={env} providerId="xai" providerLabel="Grok" signin at={null} onConnected={() => {}} />);
    expect(screen.getByText(words.before)).toBeInTheDocument();
    expect(oauthStart).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: words.sign }));
    expect(await screen.findByText('ABCD-1234')).toBeInTheDocument();
    expect(oauthStart).toHaveBeenCalledTimes(1);
    expect((oauthStart.mock.calls[0] as unknown[]).at(-1)).toBe('xai');
  });

  it('an agent that lists no sign-in gets the key alone', () => {
    const { api, env } = setup();
    render(<ProviderSetup api={api} env={env} providerId="xai" providerLabel="Grok" at={null} onConnected={() => {}} />);
    expect(screen.queryByText(words.before)).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it.each([['denied', words.denied], ['code_not_enabled', words.off], ['code_expired', strings['gpt.expired']]])('a sign-in that ended as %s says so', async (error_code, said) => {
    const { api, env } = setup({ oauthPoll: () => Promise.resolve(ok({ state: 'error', error_code })) });
    render(<ProviderSetup api={api} env={env} providerId="xai" providerLabel="Grok" signin at={null} onConnected={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: words.sign }));
    expect(await screen.findByText(said)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['gpt.again'] })).toBeInTheDocument();
  });

  // As the agent answers: an ended sign-in stays stored and reads ready; only its account says so.
  it.each(['ended', 'other_computer'])('signing in again after a sign-in that is %s is seen as new', async (was) => {
    let state = was;
    const { api, env } = setup({
      auth: () => Promise.resolve(ok({ auth: { oauth_stored: true, ready: true, default: 'oauth', accounts: [{ id: 'person-1', active: true, state }] } })),
      oauthPoll: () => {
        state = 'ok';
        return Promise.resolve(ok({ state: 'complete', done: true }));
      },
    });
    const onConnected = vi.fn();
    render(<ProviderSetup api={api} env={env} providerId="xai" providerLabel="Grok" signin at={null} onConnected={onConnected} />);
    await userEvent.click(screen.getByRole('button', { name: words.sign }));
    await vi.waitFor(() => expect(onConnected).toHaveBeenCalledWith({ how: 'signin' }));
    expect(screen.queryByText(strings['gpt.unconfirmedTitle'])).toBeNull();
  });

  // The agent keeps the way used before when the other one comes beside it: what the person just set up is asked for, and read back.
  const both = (used: string, takes = true) => {
    const auth = { oauth_stored: true, api_key_stored: true, ready: true, default: used, accounts: [{ id: 'person-1', active: true, state: 'ok' }] };
    const authDefault = vi.fn((which: string) => { if (takes) auth.default = which; return Promise.resolve(ok({})); });
    return { auth, authDefault, over: { auth: () => Promise.resolve(ok({ auth })), authDefault } as never };
  };
  it('a key saved beside the sign-in is the one used from then on; for another provider nothing is chosen', async () => {
    const grok = both('oauth');
    const keyPut = () => Promise.resolve(ok({ check: 'valid' }));
    const { api, env } = setup({ ...(grok.over as object), keyPut });
    expect(await providers.saveKey(api, env, 'xai', 'xai-1', null)).toEqual({ state: 'valid' });
    expect(grok.authDefault.mock.calls).toEqual([['api_key', 'xai']]);
    expect(await providers.saveKey(api, env, 'openai', 'sk-1', null)).toEqual({ state: 'valid' });
    expect(grok.authDefault).toHaveBeenCalledTimes(1);
  });
  it('a saved key that is not seen in use is never said as done', async () => {
    const grok = both('oauth', false);
    const { api, env } = setup({ ...(grok.over as object), keyPut: () => Promise.resolve(ok({ check: 'valid' })) });
    expect(await providers.saveKey(api, env, 'xai', 'xai-1', null)).toEqual({ state: 'valid', unused: true });
  });
  it.each([true, false])('a finished sign-in is used in place of a key stored beside it (seen: %s)', async (takes) => {
    const grok = both('api_key', takes);
    grok.auth.accounts[0]!.state = 'ended';
    const { api, env } = setup({ ...(grok.over as object), oauthPoll: () => { grok.auth.accounts[0]!.state = 'ok'; return Promise.resolve(ok({ state: 'complete', done: true })); } });
    const onConnected = vi.fn();
    render(<ProviderSetup api={api} env={env} providerId="xai" providerLabel="Grok" signin at={null} onConnected={onConnected} />);
    await userEvent.click(screen.getByRole('button', { name: words.sign }));
    if (takes) await vi.waitFor(() => expect(onConnected).toHaveBeenCalledWith({ how: 'signin' }));
    else {
      expect(await screen.findByText(words.signUnused)).toBeInTheDocument();
      expect(onConnected).not.toHaveBeenCalled();
    }
    expect(grok.authDefault.mock.calls).toEqual([['oauth', 'xai']]);
  });

  it('signing in again over a login that still holds, to leave the key beside it: the finished job is enough', async () => {
    const grok = both('api_key');
    const { api, env } = setup({ ...(grok.over as object), oauthPoll: () => Promise.resolve(ok({ state: 'complete', done: true })) });
    const onConnected = vi.fn();
    render(<ProviderSetup api={api} env={env} providerId="xai" providerLabel="Grok" signin at={null} onConnected={onConnected} />);
    await userEvent.click(screen.getByRole('button', { name: words.sign }));
    await vi.waitFor(() => expect(onConnected).toHaveBeenCalledWith({ how: 'signin' }));
    expect(grok.auth.default).toBe('oauth');
  });
  it('a key save that ends after a newer sign-in began changes nothing and says that the key is not in use', async () => {
    const grok = both('oauth');
    const answers: ((r: Settled) => void)[] = [];
    const { api, env } = setup({ ...(grok.over as object), keyPut: () => new Promise<Settled>((r) => { answers.push(r); }) });
    const saving = providers.saveKey(api, env, 'xai', 'xai-1', null);
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    providers.claimWay();
    answers[0]!(ok({ check: 'valid' }));
    expect(await saving).toEqual({ state: 'valid', unused: true });
    expect(grok.authDefault).not.toHaveBeenCalled();
  });
  it('a sign-in that was left and finished late is used, unless a key was saved since: then a toast says so', async () => {
    for (const since of [false, true]) {
      const grok = both('api_key');
      const ends: ((r: Settled) => void)[] = [];
      const { api, env } = setup({ ...(grok.over as object), oauthCancel: () => new Promise<Settled>((r) => { ends.push(r); }) });
      const r = render(<><Toaster /><CodeStepAlone api={api} env={env} /></>);
      await screen.findByText('ABCD-1234');
      r.rerender(<Toaster />);
      if (since) providers.claimWay();
      await vi.waitFor(() => expect(ends).toHaveLength(1));
      ends[0]!(ok({ state: 'complete' }));
      if (since) expect(await screen.findByText(words.signUnused)).toBeInTheDocument();
      else await vi.waitFor(() => expect(grok.auth.default).toBe('oauth'));
      expect(grok.authDefault).toHaveBeenCalledTimes(since ? 0 : 1);
      r.unmount();
    }
  });

  it('a key save that was left before anything was sent is no choice: the sign-in begun since keeps its place', async () => {
    const grok = both('api_key');
    const keyPut = vi.fn(() => Promise.resolve(ok({ check: 'valid' })));
    const { api, env } = setup({ ...(grok.over as object), keyPut });
    const signIn = providers.claimWay();
    expect(await providers.saveKey(api, env, 'xai', 'xai-1', null, () => false)).toEqual({ state: 'ended' });
    expect(keyPut).not.toHaveBeenCalled();
    expect(signIn()).toBe(true);
    expect(await providers.takeWay(api, 'xai', 'oauth', signIn)).toBe(true);
    expect(grok.auth.default).toBe('oauth');
  });
  it.each([true, false])('a step left while it reads the finished sign-in: the sign-in is used all the same, or a toast says it is not (seen: %s)', async (takes) => {
    const grok = both('api_key', takes);
    let polled = false;
    const reads: (() => void)[] = [];
    const { api, env } = setup({
      ...(grok.over as object),
      oauthPoll: () => { polled = true; return Promise.resolve(ok({ state: 'complete', done: true })); },
      // The first read after the job's end waits: the step is left meanwhile.
      auth: () => (polled && reads.length === 0 ? new Promise<Settled>((r) => { reads.push(() => r(ok({ auth: grok.auth }))); }) : Promise.resolve(ok({ auth: grok.auth }))),
    });
    const onSignedLate = vi.fn();
    const r = render(<><Toaster /><CodeStepAlone api={api} env={env} onSignedLate={onSignedLate} /></>);
    await vi.waitFor(() => expect(reads).toHaveLength(1));
    expect(toastQueue().visibleToasts).toHaveLength(0);
    r.rerender(<Toaster />);
    reads[0]!();
    // Told once the way was asked for and read back: only then no toast means that there is none.
    await vi.waitFor(() => expect(onSignedLate).toHaveBeenCalledTimes(1));
    expect(grok.authDefault.mock.calls).toEqual([['oauth', 'xai']]);
    expect(grok.auth.default).toBe(takes ? 'oauth' : 'api_key');
    if (takes) expect(toastQueue().visibleToasts).toHaveLength(0);
    else expect(await screen.findByText(words.signUnused)).toBeInTheDocument();
  });
  it('a change already sent for an older choice never overtakes the newer one', async () => {
    const auth = { oauth_stored: true, api_key_stored: true, default: 'oauth' };
    const sent: (() => void)[] = [];
    const authDefault = vi.fn((which: string) => new Promise<Settled>((r) => { sent.push(() => { auth.default = which; r(ok({})); }); }));
    const { api } = setup({ auth: () => Promise.resolve(ok({ auth: { ...auth } })), authDefault } as never);
    const older = providers.takeWay(api, 'xai', 'api_key', providers.claimWay());
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const newer = providers.takeWay(api, 'xai', 'oauth', providers.claimWay());
    sent[0]!();
    expect(await older).toBe(true);
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    sent[1]!();
    expect(await newer).toBe(true);
    expect(auth.default).toBe('oauth');
  });
  it('a change whose answer was lost may still come: the newer choice is sent, whatever the read shows', async () => {
    const auth = { oauth_stored: true, api_key_stored: true, default: 'oauth' };
    const lost: Settled = { ok: false, err: { kind: 'pending', code: '', status: 502, retryAfter: null, details: {} } };
    const authDefault = vi.fn((which: string) => Promise.resolve(which === 'api_key' ? lost : ok({})));
    const { api } = setup({ auth: () => Promise.resolve(ok({ auth: { ...auth } })), authDefault } as never);
    expect(await providers.takeWay(api, 'xai', 'api_key', providers.claimWay())).toBe(false);
    expect(await providers.takeWay(api, 'xai', 'oauth', providers.claimWay())).toBe(true);
    expect(authDefault.mock.calls.map(([w]) => w)).toEqual(['api_key', 'oauth']);
    expect(await providers.takeWay(api, 'xai', 'oauth', providers.claimWay())).toBe(true);
    expect(authDefault).toHaveBeenCalledTimes(2);
  });

  it('a refused change does not settle an older one whose answer was lost: Check again sends the newer choice once more', async () => {
    const auth = { oauth_stored: true, api_key_stored: true, default: 'oauth' };
    const lost: Settled = { ok: false, err: { kind: 'pending', code: '', status: 502, retryAfter: null, details: {} } };
    const answers: Settled[] = [lost, no, ok({})];
    const authDefault = vi.fn((_which: string) => Promise.resolve(answers.shift()!));
    const { api } = setup({ auth: () => Promise.resolve(ok({ auth: { ...auth } })), authDefault } as never);
    expect(await providers.takeWay(api, 'xai', 'api_key', providers.claimWay())).toBe(false);
    const signIn = providers.claimWay();
    expect(await providers.takeWay(api, 'xai', 'oauth', signIn)).toBe(false);
    expect(await providers.takeWay(api, 'xai', 'oauth', signIn)).toBe(true);
    expect(authDefault.mock.calls.map(([w]) => w)).toEqual(['api_key', 'oauth', 'oauth']);
  });
  it('two changes without an answer: a read that shows the newer choice, as it did before, settles nothing', async () => {
    const auth = { oauth_stored: true, api_key_stored: true, default: 'oauth' };
    const lost: Settled = { ok: false, err: { kind: 'pending', code: '', status: 502, retryAfter: null, details: {} } };
    const answers: Settled[] = [lost, lost, ok({})];
    const authDefault = vi.fn((_which: string) => Promise.resolve(answers.shift()!));
    const { api } = setup({ auth: () => Promise.resolve(ok({ auth: { ...auth } })), authDefault } as never);
    expect(await providers.takeWay(api, 'xai', 'api_key', providers.claimWay())).toBe(false);
    const signIn = providers.claimWay();
    expect(await providers.takeWay(api, 'xai', 'oauth', signIn)).toBe(false);
    expect(await providers.takeWay(api, 'xai', 'oauth', signIn)).toBe(true);
    expect(authDefault.mock.calls.map(([w]) => w)).toEqual(['api_key', 'oauth', 'oauth']);
  });
  it('an older change read back late settles nothing that was sent since', async () => {
    vi.useFakeTimers();
    try {
      const auth = { oauth_stored: true, api_key_stored: true, default: 'api_key' };
      const lost: Settled = { ok: false, err: { kind: 'pending', code: '', status: 502, retryAfter: null, details: {} } };
      const authDefault = vi.fn((which: string) => { if (which === 'api_key') return Promise.resolve(lost); auth.default = which; return Promise.resolve(ok({})); });
      let reads = 0;
      let release = () => {};
      // The second read, the one after the older change, waits for longer than the newer choice does.
      const read = () => (++reads === 2 ? new Promise<Settled>((r) => { release = () => r(ok({ auth: { ...auth } })); }) : Promise.resolve(ok({ auth: { ...auth } })));
      const { api } = setup({ auth: read, authDefault } as never);
      const older = providers.takeWay(api, 'xai', 'oauth', providers.claimWay());
      await vi.advanceTimersByTimeAsync(0);
      expect(reads).toBe(2);
      const newer = providers.takeWay(api, 'xai', 'api_key', providers.claimWay());
      await vi.advanceTimersByTimeAsync(30_000);
      expect(await newer).toBe(false);
      release();
      expect(await older).toBe(true);
      expect(await providers.takeWay(api, 'xai', 'oauth', providers.claimWay())).toBe(true);
      expect(authDefault.mock.calls.map(([w]) => w)).toEqual(['oauth', 'api_key', 'oauth']);
    } finally {
      vi.useRealTimers();
    }
  });
  it('a choice the computer can not read is made anew, for the key and for the sign-in', async () => {
    for (const which of ['api_key', 'oauth'] as const) {
      const auth = { oauth_stored: true, api_key_stored: true, default: '' };
      const authDefault = vi.fn((w: string) => { auth.default = w; return Promise.resolve(ok({})); });
      const { api } = setup({ auth: () => Promise.resolve(ok({ auth: { ...auth } })), authDefault } as never);
      expect(await providers.takeWay(api, 'xai', which, providers.claimWay())).toBe(true);
      expect(authDefault.mock.calls).toEqual([[which, 'xai']]);
    }
  });
  // 'first': the cancel the person sent says that it finished. 'second': that answer is lost and the job reads as open, so the leave asks again.
  it.each(['first', 'second', null])('another attempt\'s sign-in, left here (the person had it cancelled, told by answer: %s): only then its answer is read, and a finished one is used', async (pressed) => {
    const grok = both('api_key');
    const ends: ((r: Settled) => void)[] = [];
    const oauthCancel = vi.fn(() => new Promise<Settled>((r) => { ends.push(r); }));
    const { api, env } = setup({
      ...(grok.over as object), oauthCancel,
      oauthStart: () => Promise.resolve({ ok: false, err: { kind: 'failed', code: 'oauth_in_progress', status: 409, retryAfter: null, details: { job_id: 'j9' } } } as Settled),
    });
    const onSignedLate = vi.fn();
    const r = render(<><Toaster /><CodeStepAlone api={api} env={env} onSignedLate={onSignedLate} /></>);
    const again = await screen.findByRole('button', { name: strings['gpt.restart'] });
    if (pressed) {
      await userEvent.click(again);
      await vi.waitFor(() => expect(ends).toHaveLength(1));
    }
    r.rerender(<Toaster />);
    if (!pressed) {
      await Promise.resolve();
      expect(oauthCancel).not.toHaveBeenCalled();
      return;
    }
    if (pressed === 'second') {
      ends[0]!(no);
      await vi.waitFor(() => expect(ends).toHaveLength(2));
    }
    ends.at(-1)!(ok({ state: 'complete' }));
    await vi.waitFor(() => expect(onSignedLate).toHaveBeenCalledTimes(1));
    expect(oauthCancel).toHaveBeenCalledTimes(pressed === 'second' ? 2 : 1);
    expect(grok.auth.default).toBe('oauth');
  });

  it('while the caller takes no press, its button takes none either', async () => {
    const { api, env, oauthStart } = setup();
    render(<GrokSetup api={api} env={env} onConnected={() => {}} isDisabled />);
    await userEvent.click(screen.getByRole('button', { name: words.sign }));
    expect(oauthStart).not.toHaveBeenCalled();
    expect(screen.getByText(words.before)).toBeInTheDocument();
  });
});

describe('Grok: the agent\'s names in the Hub\'s words', () => {
  it('only the hosts of xAI are opened, and never an address that carries the code', () => {
    for (const host of ['auth.x.ai', 'accounts.x.ai', 'accounts.spacexsi.com']) expect(providers.linkFor('xai', `https://${host}/device`, 'ABCD-1234'), host).toBe(`https://${host}/device`);
    for (const uri of ['https://x.ai/device', 'https://accounts.x.ai.example.com/device', 'http://accounts.x.ai/device', 'https://auth.openai.com/device', 'https://accounts.x.ai/device?user_code=ABCD-1234']) expect(providers.linkFor('xai', uri, 'ABCD-1234'), uri).toBeNull();
    expect(providers.linkFor('openai', 'https://accounts.x.ai/device', 'ABCD-1234')).toBeNull();
  });

  it('each refusal has words and ways of its own; none says that a plan pays', () => {
    for (const r of providers.GROK_REASONS) {
      const said = grokRefusal(providers.grokCode('xai', r))!;
      expect(said.text, r).toBe(words[`no.${r}`]);
      expect(said.text).not.toMatch(/your plan pays/i);
      expect(said.ways.length > 0 || said.again, r).toBe(true);
    }
    expect(GROK_USAGE).toBe('https://grok.com/?_s=usage');
  });

  it('a limit is a plain limit; another provider and an unknown reason keep their own code', () => {
    expect(providers.grokCode('xai', 'too_fast')).toBe('rate_limit');
    expect(providers.grokCode('openai', 'used_up')).toBeNull();
    expect(providers.grokCode('xai', 'something_new')).toBeNull();
    expect(grokRefusal('auth')).toBeNull();
  });

  it('who pays is not known on the sign-in; a key stays the person\'s key', () => {
    const cat = providers.catalogue({ providers: { providers: [{ id: 'xai', prefix: 'xai/', display_name: 'SpaceXSI', status: { state: 'ready', via: 'signin' } }] }, models: { models: [] } } as never);
    expect(cat.byId.xai?.label).toBe('Grok');
    expect(providers.providerState(cat, cat.byId.xai)).toMatchObject({ state: 'ready', pay: 'unknown' });
  });
});
