// Vitest: a Bot page that nobody touches is drawn once for each answer of its polls, never also when a read is only sent
// again. What an answer brings (new words, a failure, the failure's end) shows as before, and an answer that brings nothing
// new still draws the page once: its relative times ("5 minutes ago") have no clock of their own and move on with it.
import { CoreQueryProvider, queryClient } from '@core';
import { boot, deferred, onFetch, settle } from '@core/test/env';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { registerTargets, useBotLink, useBotView, useChannels, useLinkOffer, useLinkUrls, useLog } from './data';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const KEY = `c1~${R1}~chief`;
const row = (seq: number) => ({ seq, at: '2026-11-10T10:00:00Z', role: 'bot', text: `row ${seq}` });
const flush = async () => { for (let i = 0; i < 10; i++) await settle(); };

/** What the made-up agent answers now; `gate` holds every answer back until it opens. */
const w = { name: 'Chief', rows: [row(1)], status: 200, gate: null as null | ReturnType<typeof deferred<void>> };

beforeEach(() => {
  Object.assign(w, { name: 'Chief', rows: [row(1)], status: 200, gate: null });
  boot({ realm: R1 });
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
  onFetch(async (c) => {
    const { name, rows, status } = w;
    if (w.gate) await w.gate.p;
    if (status !== 200) return { status, body: { code: 'unavailable', message: 'no' } };
    if (/\/bots\/chief\/log/.test(c.url)) return { status: 200, body: { items: rows, meta: { has_more: false } } };
    if (/\/bots\/chief\/channels/.test(c.url)) return { status: 200, body: { items: [] } };
    if (/\/bots\/chief(\?|$)/.test(c.url)) return { status: 200, body: { id: 'chief', uid: 'u1', name } };
    if (/\/bot-urls(\?|$)/.test(c.url)) return { status: 200, body: { data: { bot_urls: [], next_cursor: null } } };
    return { status: 200, body: { data: {} } };
  });
});

/** Every read a Bot's page polls, and how often it was drawn. */
const mount = async () => {
  let drawn = 0;
  const r = renderHook(() => {
    drawn++;
    return { view: useBotView(KEY), log: useLog(KEY), link: useBotLink(KEY), urls: useLinkUrls(), offer: useLinkOffer(), chat: useChannels(KEY) };
  }, { wrapper: CoreQueryProvider });
  await act(flush);
  return { now: () => r.result.current, drawnSince: () => { const n = drawn; drawn = 0; return n; } };
};
/** Asks every read again as its poll does. */
const poll = async (page: Awaited<ReturnType<typeof mount>>, during?: () => void) => {
  w.gate = deferred();
  let all: Promise<unknown> = Promise.resolve();
  await act(async () => { all = queryClient.refetchQueries({ type: 'active' }); await flush(); });
  during?.();
  const out = page.drawnSince();
  await act(async () => { w.gate?.res(); w.gate = null; await all; await flush(); });
  return { out, answered: page.drawnSince() };
};

describe('a Bot page at rest', () => {
  it('is not drawn while its reads are on their way, and at most once for each answer', async () => {
    const page = await mount();
    page.drawnSince();
    const n = await poll(page);
    expect(n.out).toBe(0);
    // Six reads answer (view, log, links, link offer, chat apps and their settings); answers that come together are drawn together.
    expect(n.answered).toBeGreaterThanOrEqual(1);
    expect(n.answered).toBeLessThanOrEqual(6);
  });

  it('keeps what it shows until the answer, then shows the new one', async () => {
    const page = await mount();
    expect(page.now().view.bot?.name).toBe('Chief');
    w.name = 'Chief of staff';
    w.rows = [row(1), row(2)];
    const at = page.now().view.dataUpdatedAt;
    await poll(page, () => {
      expect(page.now().view.bot?.name).toBe('Chief');
      expect(page.now().log.page?.rows).toHaveLength(1);
    });
    expect(page.now().view.bot?.name).toBe('Chief of staff');
    expect(page.now().view.dataUpdatedAt).toBeGreaterThan(at);
    expect(page.now().log.page?.rows).toHaveLength(2);
  });

  it('says a refused read, keeps what was read, and says so no more once a read answers', async () => {
    const page = await mount();
    w.status = 503;
    await poll(page);
    expect(page.now().view).toMatchObject({ isError: true, isPending: false });
    expect(page.now().view.bot?.name).toBe('Chief');
    expect(page.now().log.isError).toBe(true);
    const failedAt = page.now().view.errorUpdatedAt;
    // A second refusal is a new one: the page learns its time.
    await poll(page);
    expect(page.now().view.errorUpdatedAt).toBeGreaterThan(failedAt);
    w.status = 200;
    await poll(page);
    expect(page.now().view).toMatchObject({ isError: false, error: null });
    expect(page.now().log.isError).toBe(false);
  });
});
