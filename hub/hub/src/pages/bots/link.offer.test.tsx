// Vitest: the suggested name of a Bot link is used once. A form sends the name it shows, and a name is permanent, so after a
// create that was answered, refused or may have gone through, the next form shows (and would send) another suggestion. The
// page's own hooks run on the real core over a fake network that suggests a new name at every read.
import { act, cleanup, renderHook, waitFor } from '@app/testing';
import { CoreQueryProvider, queryClient } from '@core';
import { boot, calls, onFetch, type Reply } from '@core/test/env';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { registerTargets, useCreateBot, useCreateLink, useLinkOffer, type NewBotVars } from './data';

const C1 = 'c1c1c1c1c1c1c1c1c1c1c1c1';
const BOT = { botKey: `${C1}~global~chief`, uid: '00000000-0000-4000-8000-000000000001' };
const wrap = ({ children }: { children: ReactNode }) => <CoreQueryProvider>{children}</CoreQueryProvider>;
const pathOf = (url: string) => new URL(url, 'http://hub.test').pathname;
const posts = () => calls.filter((c) => c.method === 'POST' && pathOf(c.url).endsWith('/bot-urls')).map((c) => c.body as Record<string, unknown>);

/** A network where the nth read of the suggestion names `name-n` and a link create answers `made`. */
function network(made: Reply): void {
  let n = 0;
  onFetch((c) => {
    const path = pathOf(c.url);
    if (path.endsWith('/bot-urls/suggest-label')) {
      n += 1;
      return { status: 200, body: { data: { label: `name-${n}`, url: `https://name-${n}.bots.example.test` } } };
    }
    if (c.method === 'POST' && path.endsWith('/bot-urls')) return made;
    if (c.method === 'POST' && path.endsWith('/agent/bots')) return { status: 201, body: { id: 'support', realm: 'global', uid: BOT.uid } };
    return { status: 200, body: { data: [] } };
  });
}

beforeEach(async () => {
  await boot();
  queryClient.clear();
  registerTargets([{ id: C1, project_id: 'p1', server_name: 's1' }]);
});
afterEach(cleanup);

describe('the suggested name after a create', () => {
  it.each<[string, Reply]>([
    ['made', { status: 201, body: { data: { id: 'bu_1', label: 'name-1', revision: 1 } } }],
    ['refused as taken', { status: 409, body: { error: 'BOT_LABEL_TAKEN', code: 'BOT_LABEL_TAKEN' } }],
    ['unanswered', { status: 502, body: {} }],
  ])('a link %s: the next form shows another name', async (_what, made) => {
    network(made);
    const h = renderHook(() => ({ offer: useLinkOffer(), create: useCreateLink(BOT) }), { wrapper: wrap });
    await waitFor(() => expect(h.result.current.offer.data?.suggestedLabel).toBe('name-1'));
    await act(async () => { await h.result.current.create.run({ label: 'name-1', cors: true }); });
    expect(posts().map((b) => b.label)).toEqual(['name-1']);
    await waitFor(() => expect(h.result.current.offer.data?.suggestedLabel).toBe('name-2'));
  });

  const vars: NewBotVars = { name: 'Support', computerId: C1, model: '', instructions: '', withLink: true, label: 'name-1', yolo: true };
  it('a New Bot made with a link uses it up too', async () => {
    network({ status: 409, body: { error: 'SERVER_BOT_URL_LIMIT', code: 'SERVER_BOT_URL_LIMIT' } });
    const h = renderHook(() => ({ offer: useLinkOffer(), create: useCreateBot(C1) }), { wrapper: wrap });
    await waitFor(() => expect(h.result.current.offer.data?.suggestedLabel).toBe('name-1'));
    await act(async () => { await h.result.current.create.run(vars); });
    expect(posts().map((b) => b.label)).toEqual(['name-1']);
    await waitFor(() => expect(h.result.current.offer.data?.suggestedLabel).toBe('name-2'));
  });

  it('control: a New Bot without a link leaves it as it is', async () => {
    network({ status: 500, body: {} });
    const h = renderHook(() => ({ offer: useLinkOffer(), create: useCreateBot(C1) }), { wrapper: wrap });
    await waitFor(() => expect(h.result.current.offer.data?.suggestedLabel).toBe('name-1'));
    await act(async () => { await h.result.current.create.run({ ...vars, withLink: false }); });
    expect(posts()).toEqual([]);
    expect(h.result.current.offer.data?.suggestedLabel).toBe('name-1');
  });
});
