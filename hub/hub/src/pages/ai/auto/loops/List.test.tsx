// Loops list on a live page: the real core over a fake fetch. Each row shows its chat (the session's title,
// read in the row's realm), how often, how far and its state in words; the count against the computer's 8-loop limit across
// every realm only when it is near; the pause warning on a paused loop. It sends nothing (every request is a GET).
// eslint-disable-next-line no-restricted-imports -- a router harness for the list's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a test harness: React Aria's links through the router, as the app's
import { RouterProvider as AriaRouterProvider } from 'react-aria-components';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { queryClient } from '@core';
import { boot, calls, onFetch, settle, type Reply } from '@core/test/env';
import { pin } from '@core/realm';
import { resetChatListsForTests } from '@core/chat-lists';
import { setRealm } from '@core/ctx';
import { interpolate } from '@kit';
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { LoopsList } from './List';
import strings from './List.strings.en.json';
import editStrings from './Edit.strings.en.json';
import whichStrings from '../Which.strings.en.json';
import aiStrings from '../../strings.en.json';
import kitStrings from '@kit/strings.en.json';
import { answerParts } from '../../faq.testing';
import readStrings from '@kit/data/GroupNotes.strings.en.json';
import stateStrings from '@kit/states/strings.en.json';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const R2 = 'bbbbbbbbbbbbbbbbbbbbbbb2';
const loop = (o: Record<string, unknown> = {}) => ({
  id: 'loop_0000aaaa', session_id: 'sess-1', prompt: 'Check CI on main', interval_ms: 1800000, max_runs: 50, run_count: 7,
  paused: false, state: 'running', realm: R1, spent_usd: 0.04, ...o,
});
let loops: unknown[] = [];
let sessions: Record<string, Reply> = {};
let pinned = false;
let failList = false;
let refuseList: Reply | null = null;
let badList = false;

const path = (u: string) => new URL(u).pathname;
const realmOf = (u: string) => new URL(u).searchParams.get('realm');
const listCalls = () => calls.filter((c) => path(c.url).endsWith('/agent/loops'));
const sessionCalls = () => calls.filter((c) => /\/agent\/sessions\/[^/]+$/.test(path(c.url)));

// Text inside a longer sentence of one element.
const within_ = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
/** The page's subtitle, exactly, when it carries the loop count `cap` after the description. */
const subtitle = (cap: string) => `${strings.desc} ${cap}`;
/** `n` more running loops in the first loop's chat: the head counts loops only when the limit is near (6 of 8). */
const crowd = (n: number) => { loops.push(...Array.from({ length: n }, (_, i) => loop({ id: `loop_more${i}`, prompt: `Look again ${i}` }))); };
const flush = async () => {
  for (let i = 0; i < 20; i++) await act(async () => { await settle(); });
};
/** `follow`: a pressed link goes through the router, as in the app; without it a press leads nowhere. */
async function show(o: { href?: boolean; at?: string; follow?: boolean } = {}) {
  const href = o.href === false ? undefined : (sid: string, realm: string) => `/ai/c/${realm}/${sid}`;
  const list = () => <LoopsList computer="atlas" chatHref={href} />;
  const router = createRouter({
    routeTree: createRootRoute({
      component: o.follow ? () => <AriaRouterProvider navigate={(to) => void router.navigate({ href: to } as never)}>{list()}</AriaRouterProvider> : list,
    }),
    history: createMemoryHistory({ initialEntries: [o.at ?? '/ai/auto/loops'] }),
  });
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  await flush();
  return router;
}

beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  // Core's pinned places (a computer whose agent refused `all`) last the session: each test starts with none.
  resetChatListsForTests();
  pinned = false;
  failList = false;
  refuseList = null;
  badList = false;
  loops = [
    loop(),
    loop({ id: 'loop_0000bbbb', session_id: 'sess-2', prompt: 'Watch the backup job', interval_ms: 300000, run_count: 12, paused: true, state: 'paused', realm: R2, spent_usd: undefined }),
  ];
  sessions = {
    'sess-1': { status: 200, body: { session: { id: 'sess-1', name: 'Fix the failing checkout tests', first_message: 'hi' } } },
    'sess-2': { status: 200, body: { session: { id: 'sess-2', first_message: 'Nightly backup of /data\nand more' } } },
  };
  onFetch((c) => {
    const p = path(c.url);
    if (p.endsWith('/agent/loops')) {
      if (failList) return { status: 500, body: { error: 'boom', code: 'internal' } };
      if (refuseList) return refuseList;
      if (badList) return { status: 200, body: { meta: {} } };
      if (pinned && realmOf(c.url) === 'all') return { status: 400, body: { error: 'pinned', code: 'realm_scope_unsupported' } };
      return { status: 200, body: { items: loops, meta: { total: loops.length } } };
    }
    const m = /\/agent\/sessions\/([^/]+)$/.exec(p);
    if (m) return sessions[decodeURIComponent(m[1]!)] ?? { status: 404, body: { error: 'session not found', code: 'not_found' } };
    return { status: 404, body: {} };
  });
});
afterEach(() => cleanup());

describe('loops list', () => {
  it('lists every realm and, when the 8-loop limit of the computer is near, counts active loops against it', async () => {
    loops.push(loop({ id: 'loop_0000cccc', state: 'firing', realm: R2 }), loop({ id: 'loop_0000dddd', state: 'ended', paused: true, run_count: 50 }));
    crowd(4);
    await show();
    expect(listCalls().length).toBeGreaterThan(0);
    expect(listCalls().every((c) => realmOf(c.url) === 'all')).toBe(true);
    expect(screen.getByText(subtitle(interpolate(strings.cap, { n: 6, max: 8, computer: 'atlas' })))).toBeInTheDocument();
  });

  it('far from the limit the head says what a loop is, and no count', async () => {
    crowd(4);
    await show();
    expect(await screen.findByText('Check CI on main')).toBeInTheDocument();
    expect(screen.getByText(strings.desc)).toBeInTheDocument();
    expect(screen.queryByText(/Loops that are on now/)).toBeNull();
  });

  it('no loops: the page says what one is good for and offers the one New loop, which opens its form', async () => {
    loops = [];
    await show();
    expect(await screen.findByText(strings['empty.title'])).toBeInTheDocument();
    expect(screen.getByText(strings['empty.body'])).toBeInTheDocument();
    const make = screen.getAllByRole('button', { name: editStrings.new });
    expect(make).toHaveLength(1);
    await userEvent.click(make[0]!);
    expect(await screen.findByRole('dialog', { name: editStrings['new.title'] })).toBeInTheDocument();
  });

  it('each row shows its chat: the title read in the row realm, linked when the host gives a link', async () => {
    await show();
    const chat = await screen.findByRole('link', { name: 'Fix the failing checkout tests' });
    expect(chat).toHaveAttribute('href', `/ai/c/${R1}/sess-1`);
    expect(screen.getByRole('link', { name: 'Nightly backup of /data' })).toHaveAttribute('href', `/ai/c/${R2}/sess-2`);
    const reads = sessionCalls().map((c) => [path(c.url).split('/').pop(), realmOf(c.url) ?? c.headers['x-hoody-realm']]);
    expect(reads).toEqual(expect.arrayContaining([['sess-1', R1], ['sess-2', R2]]));
    expect(reads).toHaveLength(2);
    expect(calls.every((c) => c.method === 'GET')).toBe(true);
  });

  // The Loops page draws this question itself, under the table: the link goes there and opens it. A small window with the same
  // answer would say it twice. (Where the list cannot be read there are no questions under it: the last test of this group.)
  it('the fold under the table tells a loop from a workflow and a TODO, and its link goes to their question on this page, open, with no small window', async () => {
    // jsdom draws nothing: every connected element counts as drawn here.
    const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
    const drawn = Object.getOwnPropertyDescriptor(proto, 'checkVisibility');
    Object.defineProperty(proto, 'checkVisibility', { configurable: true, value: () => true });
    onTestFinished(() => { if (drawn) Object.defineProperty(proto, 'checkVisibility', drawn); else delete proto['checkVisibility']; });
    await show({ follow: true });
    await userEvent.click(await screen.findByRole('button', { name: whichStrings.q }));
    // Only what the agent's own rules say of a loop.
    expect(screen.getByText(/^One request, repeated in a chat\. It ends when that chat closes .* after 50 times unless you change that\. At most 8 run at once on a computer\.$/)).toBeInTheDocument();
    // The page's questions are one closed row; the link opens it and the question in it.
    expect(screen.getByRole('button', { name: kitStrings['faq.title'] })).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(await screen.findByRole('link', { name: whichStrings.more }));
    await waitFor(() => expect(screen.getByRole('button', { name: aiStrings['faq.autoKinds.q'] })).toHaveAttribute('aria-expanded', 'true'));
    // Each line of the answer is drawn once, and it is the page's.
    for (const part of answerParts(aiStrings['faq.autoKinds.a'])) expect(part).toBeVisible();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a chat that cannot be read shows a short id, and plain text without a host link', async () => {
    delete sessions['sess-2'];
    await show({ href: false });
    // No link in the table: never one to the chat.
    expect(within(await screen.findByRole('table', { name: strings.title })).queryAllByRole('link')).toHaveLength(0);
    expect(await screen.findByText('Fix the failing checkout tests')).toBeInTheDocument();
    expect(screen.getByText(interpolate(strings['chat.unread'], { id: 'sess-2' }))).toBeInTheDocument();
  });

  it('a chat that has no title says so; it is not a chat that could not be read', async () => {
    sessions['sess-1'] = { status: 200, body: { session: { id: 'sess-1' } } };
    await show({ href: false });
    expect(await screen.findByText(strings['chat.untitled'])).toBeInTheDocument();
    expect(screen.queryByText(interpolate(strings['chat.unread'], { id: 'sess-1' }))).toBeNull();
  });

  it('a paused loop says, when it is open, that its chat may close and the loop with it', async () => {
    await show({ at: `/ai/auto/loops?sel=${encodeURIComponent(`${R2}/sess-2/loop_0000bbbb`)}` });
    expect(await screen.findByText('A paused loop no longer keeps its chat open. If nobody has the chat open, the chat may be closed, and the loop ends with it.')).toBeInTheDocument();
  });

  it.each([[1000, 'Every second'], [60_000, 'Every minute'], [3_600_000, 'Every hour'], [7_200_000, 'Every 2 hours']])('a loop of %i ms reads "%s"', async (ms, words) => {
    loops[0] = loop({ interval_ms: ms });
    await show();
    expect(within(screen.getByText('Check CI on main').closest('tr')!).getByText(words)).toBeInTheDocument();
  });

  it('a row says how often, how far and its state in words; what it spent stands in the open loop', async () => {
    await show();
    const row1 = screen.getByText('Check CI on main').closest('tr')!;
    expect(within(row1).getByText('Every 30 minutes')).toBeInTheDocument();
    expect(within(row1).getByText('7 of 50 runs')).toBeInTheDocument();
    expect(within(row1).getByText(strings['st.running'])).toBeInTheDocument();
    expect(within(row1).queryByText('$0.04')).toBeNull();
    const row2 = screen.getByText('Watch the backup job').closest('tr')!;
    expect(within(row2).getByText('Every 5 minutes')).toBeInTheDocument();
    expect(within(row2).getByText(strings['st.paused'])).toBeInTheDocument();
    await userEvent.click(screen.getByText('Check CI on main'));
    await flush();
    expect(screen.getByText('$0.04')).toBeInTheDocument();
  });

  it('an agent pinned to one realm: the list falls back to its plain listing (no realm on the wire) and the count says so', async () => {
    pinned = true;
    crowd(5);
    await show();
    expect(listCalls().some((c) => realmOf(c.url) === 'all')).toBe(true);
    expect(listCalls().some((c) => realmOf(c.url) === null)).toBe(true);
    expect(await screen.findByText('Check CI on main')).toBeInTheDocument();
    expect(screen.getByText(subtitle(interpolate(strings.capHere, { n: 6, max: 8, computer: 'atlas' })))).toBeInTheDocument();
    expect(screen.queryByText(within_(interpolate(strings.cap, { n: 6, max: 8, computer: 'atlas' })))).toBeNull();
  });

  it('an agent pinned to one realm: once refused, `all` is not asked again, and a later failure of it never replaces the realm\'s table', async () => {
    pinned = true;
    crowd(5);
    await show();
    expect(await screen.findByText('Check CI on main')).toBeInTheDocument();
    const allCalls = () => listCalls().filter((c) => realmOf(c.url) === 'all').length;
    const asked = allCalls();
    // From now on `all` would fail another way (a lost connection behind a proxy): the pinned realm's own read still answers.
    onFetch((c) => {
      const p = path(c.url);
      if (p.endsWith('/agent/loops')) {
        if (realmOf(c.url) === 'all') return { status: 502, body: { error: 'bad gateway', code: 'bad_gateway' } };
        return { status: 200, body: { items: loops, meta: { total: loops.length } } };
      }
      const m = /\/agent\/sessions\/([^/]+)$/.exec(p);
      if (m) return sessions[decodeURIComponent(m[1]!)] ?? { status: 404, body: { error: 'session not found', code: 'not_found' } };
      return { status: 404, body: {} };
    });
    await act(async () => { await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('auto.loops') }); });
    await flush();
    expect(allCalls()).toBe(asked);
    expect(screen.queryByText(strings['error.title'])).toBeNull();
    expect(screen.getByText('Check CI on main')).toBeInTheDocument();
    expect(screen.getByText(subtitle(interpolate(strings.capHere, { n: 6, max: 8, computer: 'atlas' })))).toBeInTheDocument();
  });

  it('an agent pinned to one realm under All realms: the fallback names no realm, so `all` is asked once and never again', async () => {
    setRealm('all');
    pinned = true;
    await show();
    expect(await screen.findByText('Check CI on main')).toBeInTheDocument();
    const all = () => listCalls().filter((c) => realmOf(c.url) === 'all').length;
    expect(all()).toBe(1);
    expect(listCalls().filter((c) => realmOf(c.url) === null).length).toBeGreaterThan(0);
    await act(async () => { await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('auto.loops') }); });
    await flush();
    expect(all()).toBe(1);
    expect(screen.queryByText(strings['error.title'])).toBeNull();
  });

  it('an agent pinned to one realm: reopening the list on the same computer does not ask `all` again', async () => {
    pinned = true;
    await show();
    expect(await screen.findByText('Check CI on main')).toBeInTheDocument();
    const asked = listCalls().filter((c) => realmOf(c.url) === 'all').length;
    cleanup();
    queryClient.clear();
    await show();
    expect(await screen.findByText('Check CI on main')).toBeInTheDocument();
    expect(listCalls().filter((c) => realmOf(c.url) === 'all').length).toBe(asked);
    expect(screen.queryByText(strings['error.title'])).toBeNull();
  });

  it('no count is claimed while the list cannot be read', async () => {
    failList = true;
    await show();
    expect(await screen.findByText(strings['error.title'])).toBeInTheDocument();
    expect(screen.queryByText(/Loops that are on now/)).toBeNull();
  });

  it.each([
    ['an access rule (403)', { status: 403, body: { error: 'no', code: 'forbidden' } }, readStrings['read.locked']],
    ['the computer\'s own password (401)', { status: 401, body: { error: { code: 'AUTH_REQUIRED' } } }, readStrings['read.password']],
  ])('a list the computer refused, %s: says so, never that the agent did not answer or that the Hub\'s sign-in ended', async (_what, answer, words) => {
    refuseList = answer;
    await show();
    expect(await screen.findByText(strings['error.title'])).toBeInTheDocument();
    expect(screen.getByText(words)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: readStrings['read.retry'] })).toBeInTheDocument();
    expect(screen.queryByText(/did not answer/)).toBeNull();
    for (const wrong of [stateStrings['err.signedOut'], stateStrings['err.forbidden']]) expect(screen.queryByText(wrong)).toBeNull();
  });

  it('the view for a list that cannot be read keeps the link to the loops, TODOs and workflows answer', async () => {
    failList = true;
    await show();
    expect(await screen.findByText(strings['error.title'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: strings.more }));
    await waitFor(() => { for (const part of answerParts(aiStrings['faq.autoKinds.a'])) expect(part).toBeInTheDocument(); });
  });

  it('a failed refresh drops the count; a recovered read brings it back', async () => {
    crowd(5);
    await show();
    const cap = subtitle(interpolate(strings.cap, { n: 6, max: 8, computer: 'atlas' }));
    expect(screen.getByText(cap)).toBeInTheDocument();
    const refresh = async () => {
      await act(async () => { await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('auto.loops') }); });
      await flush();
    };
    failList = true;
    await refresh();
    expect(screen.queryByText(/Loops that are on now/)).toBeNull();
    expect(screen.getByText('Check CI on main')).toBeInTheDocument();
    failList = false;
    await refresh();
    expect(screen.getByText(cap)).toBeInTheDocument();
  });

  it('an empty list that could not be read again still offers New loop', async () => {
    loops = [];
    await show();
    expect(await screen.findByText(strings['empty.title'])).toBeInTheDocument();
    failList = true;
    await act(async () => { await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('auto.loops') }); });
    await flush();
    expect(screen.queryByText(strings['empty.title'])).toBeNull();
    expect(screen.getByRole('button', { name: editStrings.new })).toBeInTheDocument();
  });

  it('a token session pinned to every realm still counts the whole computer', async () => {
    pin('all');
    crowd(5);
    await show();
    expect(await screen.findByText('Check CI on main')).toBeInTheDocument();
    expect(screen.getByText(subtitle(interpolate(strings.cap, { n: 6, max: 8, computer: 'atlas' })))).toBeInTheDocument();
  });

  it('a token session pinned to one realm counts that realm only', async () => {
    pin(R1);
    crowd(5);
    await show();
    expect(await screen.findByText('Check CI on main')).toBeInTheDocument();
    expect(screen.getByText(subtitle(interpolate(strings.capHere, { n: 6, max: 8, computer: 'atlas' })))).toBeInTheDocument();
    expect(screen.queryByText(within_(interpolate(strings.cap, { n: 6, max: 8, computer: 'atlas' })))).toBeNull();
  });

  it('an answer that is not a listing fails the read: never "no loops", never a count', async () => {
    badList = true;
    await show();
    expect(await screen.findByText(strings['error.title'])).toBeInTheDocument();
    expect(screen.queryByText(strings['empty.title'])).toBeNull();
    expect(screen.queryByText(/Loops that are on now/)).toBeNull();
  });

  it('a session answer that names no session is a chat not read, never an untitled one', async () => {
    sessions['sess-1'] = { status: 200, body: {} };
    await show({ href: false });
    expect(await screen.findByText(interpolate(strings['chat.unread'], { id: 'sess-1' }))).toBeInTheDocument();
    expect(screen.queryByText(strings['chat.untitled'])).toBeNull();
  });

  it('opening a loop shows its detail beside the list, with the selection in the URL', async () => {
    const router = await show();
    await userEvent.click(screen.getByText('Watch the backup job'));
    await flush();
    expect(router.state.location.search).toMatchObject({ sel: `${R2}/sess-2/loop_0000bbbb` });
    expect(screen.getByRole('heading', { name: 'Watch the backup job' })).toBeInTheDocument();
    // The paused note, one line: what pausing does now, and what follows if nobody has the chat open.
    expect(screen.getByText(`${strings['d.pausedNote']} ${strings['d.pausedNext']}`)).toBeInTheDocument();
    expect(screen.getByText(interpolate(strings['d.memory'], { computer: 'atlas' }))).toBeInTheDocument();
  });

  it('a loop that is over says why it stopped and the agent words on its last problem; no next run', async () => {
    loops = [loop({ state: 'stopped', paused: true, stop_reason: 'max_cost_usd', last_error: 'budget reached', next_in_ms: 0, prompt: 'Line one\nLine two' })];
    await show({ at: `/ai/auto/loops?sel=${encodeURIComponent(`${R1}/sess-1/loop_0000aaaa`)}` });
    expect(await screen.findByText(strings['stop.max_cost_usd'])).toBeInTheDocument();
    expect(screen.getByText('budget reached')).toBeInTheDocument();
    expect(screen.queryByText(strings['d.next'])).toBeNull();
    expect(screen.queryByText(within_(strings['d.pausedNote']))).toBeNull();
    // It ran (7 runs) but the agent gave no time for the last one: never "Not yet".
    expect(screen.queryByText(strings['d.notYet'])).toBeNull();
  });

  it('a loop that has not run yet says so', async () => {
    loops = [loop({ run_count: 0 })];
    await show({ at: `/ai/auto/loops?sel=${encodeURIComponent(`${R1}/sess-1/loop_0000aaaa`)}` });
    expect(await screen.findByText(strings['d.notYet'])).toBeInTheDocument();
  });

  it('a selected loop that is no longer listed says so', async () => {
    await show({ at: `/ai/auto/loops?sel=${encodeURIComponent(`${R1}/sess-9/loop_gone`)}` });
    expect(await screen.findByText(strings['d.notFound'])).toBeInTheDocument();
  });
});
