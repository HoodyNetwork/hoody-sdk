// What a press of Add or Go on learns about the agent, through core and a live transport: only two answers that say
// "signed in" let the call go. Each press reads anew, whatever the page read before.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderHook, waitFor } from '@app/testing';
import { CoreQueryProvider, containersRoute, queryClient } from '@core';
import { bump } from '@core/ctx';
import { installTransport, startFixtureMode, type Transport } from '@core/transport';
import type { ReactNode } from 'react';
import { useComputers } from '../data';
import { agentNow } from './agentNow';
import { createBotFromTemplate } from './create';

type Answer = { status: number; body: unknown } | 'silent';
const LIST: Answer = { status: 200, body: { items: [], suspended_count: 0, meta: { total: 0 } } };
const IN: Answer = { status: 200, body: { auth_active: true } };
const w = { list: LIST as Answer, status: IN as Answer, asked: [] as string[] };
const live: Transport = {
  hoody(_method, _url, _body, _opts, meta) {
    if (meta?.route?.id === containersRoute.id) return Promise.resolve({ data: { computers: [{ id: 'c1', name: 'atlas', status: 'running', project_id: 'p1', server_name: 's1', server: { name: 'n12' } }] } });
    return Promise.reject({ status: 503, code: 'unavailable' });
  },
  fetch(url) {
    const path = new URL(url).pathname;
    w.asked.push(path);
    const a = path.endsWith('/hoody/auth/status') ? w.status : w.list;
    if (a === 'silent') return Promise.reject(new TypeError('Failed to fetch'));
    return Promise.resolve(new Response(JSON.stringify(a.body), { status: a.status, headers: { 'content-type': 'application/json' } }));
  },
};
const wrap = ({ children }: { children: ReactNode }) => <CoreQueryProvider>{children}</CoreQueryProvider>;

/** The page has read the computer and its Bots once, and all was well. */
beforeEach(async () => {
  bump('test-boot');
  startFixtureMode([], { realm: 'global', target: { project: { id: 'p1' }, container: { id: 'c1', server_name: 's1' } } });
  installTransport(live);
  queryClient.clear();
  w.list = LIST;
  w.status = IN;
  const page = renderHook(() => useComputers(), { wrapper: wrap });
  await waitFor(() => expect(page.result.current.data?.[0]).toMatchObject({ id: 'c1', listState: 'ok' }), { timeout: 10_000 });
  await waitFor(() => expect(page.result.current.data?.[0]?.reading).toBeUndefined(), { timeout: 10_000 });
  w.asked = [];
});
afterEach(() => installTransport(null));

const refused = (code: string, cause?: string): Answer => ({ status: 503, body: { code, message: 'refused', ...(cause ? { details: { cause } } : {}) } });

describe('the agent, read at the press', () => {
  it('signed in: both reads were sent now and say so', async () => {
    expect(await agentNow('c1')).toBe('ready');
    expect(w.asked.some((p) => p.endsWith('/bots'))).toBe(true);
    expect(w.asked.some((p) => p.endsWith('/hoody/auth/status'))).toBe(true);
  });

  it.each<[string, Answer, Answer]>([
    ['the Bots are refused, though the page had read them before', refused('restriction_unknown', 'login_refused'), IN],
    ['an older agent refuses the Bots without a cause, and its status says so', refused('restriction_unknown'), { status: 200, body: { auth_active: false } }],
    ['only the status says so', LIST, { status: 200, body: { auth_active: false } }],
    ['the status still names another account', LIST, { status: 200, body: { auth_active: false, account_id: 'someone-else' } }],
    ['its login was rejected', LIST, { status: 200, body: { auth_active: true, last_error: { credential_rejected: true } } }],
    ['one read is silent and the other says so', 'silent', { status: 200, body: { auth_active: false } }],
  ])('signed out: %s', async (_what, list, status) => {
    w.list = list;
    w.status = status;
    expect(await agentNow('c1')).toBe('signedOut');
  });

  it('an older agent refuses the Bots without a cause, and its status still says signed in: unsure', async () => {
    w.list = refused('restriction_unknown');
    w.status = IN;
    expect(await agentNow('c1')).toBe('unsure');
  });

  it.each<[string, Answer, Answer]>([
    ['the agent could not ask Hoody', refused('restriction_unknown', 'platform_unavailable'), IN],
    ['nothing answers', 'silent', 'silent'],
    ['the Bots do not answer', 'silent', IN],
    ['the status does not answer', LIST, 'silent'],
    ['another refusal', refused('unavailable'), IN],
    ['an answer that says nothing', LIST, { status: 200, body: {} }],
  ])('not known: %s', async (_what, list, status) => {
    w.list = list;
    w.status = status;
    expect(await agentNow('c1')).toBe('unread');
  });

  it('and on live the call goes to the real helper: what it refuses by itself, it refuses unsent', async () => {
    const input = { template: 'hoody/site-guard', version: '0.0.1', answers: {}, computerId: 'c1', botId: 'site-guard', name: 'Site Guard', model: 'hoody-ai/hoody-free' };
    expect(await createBotFromTemplate(input, () => undefined, new AbortController().signal)).toEqual({ state: 'refused', code: 'OTHER_VERSION' });
    expect(w.asked).toEqual([]);
  });

  it('not known: a computer without an address is not asked', async () => {
    expect(await agentNow('c-other')).toBe('unread');
    expect(w.asked).toEqual([]);
  });
});
