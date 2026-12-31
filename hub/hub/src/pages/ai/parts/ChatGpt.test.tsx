// ChatGPT's row in "Your own plans": it stands there in every state of the computer, says the state in words, and always has a next step.
import { act, render, screen, userEvent } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { providers } from '@core';
import { interpolate } from '@kit';
import { boot } from '@core/test/env';
import type { Api } from '../api';
import { CAPS } from '../logic';
import strings from '../strings.en.json';
import { ChatGptSection } from './ChatGpt';
import { AiProvider, type AiCtx } from './ctx';

type Auth = () => providers.Settled<unknown>;
const failed: Auth = () => ({ ok: false, err: { kind: 'failed', code: 'unexpected', status: 500, retryAfter: null, details: {} } });
const stored = (oauth: boolean): Auth => () => ({ ok: true, body: { auth: { oauth_stored: oauth, api_key_stored: false } } });

/** What OpenAI's sign-in read answers now; every other call fails. */
let auth: Auth = failed;
const reads = vi.fn();
const api = new Proxy({} as Api, { get: (_t, call) => () => {
  if (call !== 'auth') return Promise.resolve(failed());
  reads();
  return Promise.resolve(auth());
} });
const env = { sleep: () => Promise.resolve(), now: () => 0, hidden: () => false, visible: () => Promise.resolve(), newKey: () => 'idem-1', digest: () => Promise.resolve('fp-1'), alive: () => true };
const reload = vi.fn();
const connect = vi.fn();
function tree(o: { device?: boolean; version?: 'loading' | 'error' | 'ok'; at?: number; ended?: number } = {}) {
  const m = { computer: { id: 'c1', name: 'atlas' }, caps: { [CAPS.device]: o.device ?? true }, bundle: { snap: null, at: o.at ?? 0, err: null, ended: o.ended ?? o.at ?? 0 }, loads: { version: o.version ?? 'ok' } };
  return <AiProvider value={{ m, api, env, reload, connect, goto: () => undefined } as unknown as AiCtx}><ChatGptSection /></AiProvider>;
}
const button = (name: string) => screen.queryByRole('button', { name });

beforeEach(() => { boot(); auth = failed; reads.mockClear(); reload.mockClear(); connect.mockClear(); });

describe('ChatGPT in "Your own plans"', () => {
  it('not signed in: says so, and "Sign in with ChatGPT" opens the accounts drawer at OpenAI', async () => {
    auth = stored(false);
    render(tree());
    expect(await screen.findByText(strings['gpt.out'])).toBeInTheDocument();
    expect(screen.getByText(interpolate(strings['gpt.on'],{ computer: 'atlas' }))).toBeInTheDocument();
    await userEvent.click(button(strings['connect.chatgpt'])!);
    expect(connect).toHaveBeenCalledWith('openai');
  });

  it('while the page still reads what the agent can do, the row stands there and says that it is being checked', () => {
    render(tree({ version: 'loading' }));
    expect(screen.getByText(strings['gpt.reading'])).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    expect(reads).not.toHaveBeenCalled();
  });

  it('signed in: says so, with nothing to press', async () => {
    auth = stored(true);
    render(tree());
    expect(await screen.findByText(strings['gpt.in'])).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it.each([
    ['the key is the default: says that the key is used', true, 'api_key', 'gpt.inKey'],
    ['the plan is the default: says only that it is signed in', true, 'oauth', 'gpt.in'],
    ['no key is stored, whatever the default says', false, 'api_key', 'gpt.in'],
    ['a key is stored and the answer names no default: does not claim the plan', true, undefined, 'gpt.unread'],
  ] as const)('signed in, %s', async (_what, key, by, words) => {
    auth = () => ({ ok: true, body: { auth: { oauth_stored: true, api_key_stored: key, default: by } } });
    render(tree());
    expect(await screen.findByText(strings[words])).toBeInTheDocument();
  });

  it('a sign-in that could not be read is no "not signed in": "Check again" reads it', async () => {
    render(tree());
    expect(await screen.findByText(strings['gpt.unread'])).toBeInTheDocument();
    expect(button(strings['connect.chatgpt'])).toBeNull();
    auth = stored(true);
    await userEvent.click(button(strings['claude.check'])!);
    expect(await screen.findByText(strings['gpt.in'])).toBeInTheDocument();
  });

  it('an agent too old for it: says so, and the key is the way', async () => {
    render(tree({ device: false }));
    expect(screen.getByText(strings['gpt.old'])).toBeInTheDocument();
    expect(reads).not.toHaveBeenCalled();
    await userEvent.click(button(strings['connect.apikey'])!);
    expect(connect).toHaveBeenCalledWith('openai');
  });

  it('what the agent can do could not be read: never "too old"; "Check again" reads the page', async () => {
    render(tree({ device: false, version: 'error' }));
    expect(screen.getByText(strings['gpt.unread'])).toBeInTheDocument();
    await userEvent.click(button(strings['claude.check'])!);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('signed in or disconnected elsewhere on the page: the row follows the page\'s next read, and says the old state until then', async () => {
    auth = stored(false);
    const r = render(tree());
    expect(await screen.findByText(strings['gpt.out'])).toBeInTheDocument();
    auth = stored(true);
    act(() => r.rerender(tree({ at: 1 })));
    expect(screen.queryByText(strings['gpt.reading'])).toBeNull();
    expect(await screen.findByText(strings['gpt.in'])).toBeInTheDocument();
  });

  it('the page\'s next read fails after a sign-in: the row reads its own all the same, and offers Check again when that fails too', async () => {
    auth = stored(false);
    const r = render(tree({ at: 1 }));
    expect(await screen.findByText(strings['gpt.out'])).toBeInTheDocument();
    // A failed run keeps the time of the last answer (`at`); only `ended` moves, with every one of them.
    auth = stored(true);
    act(() => r.rerender(tree({ at: 1, ended: 2 })));
    expect(await screen.findByText(strings['gpt.in'])).toBeInTheDocument();
    auth = failed;
    act(() => r.rerender(tree({ at: 1, ended: 3 })));
    expect(await screen.findByText(strings['gpt.unread'])).toBeInTheDocument();
    expect(button(strings['claude.check'])).toBeInTheDocument();
  });
});
