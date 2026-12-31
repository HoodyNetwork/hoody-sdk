// "@" in a chat of another realm than the one at the top: the list holds the chat's computers, read from the account's list once the "@" is
// open, and never one of the realm at the top.
import { CoreQueryProvider, queryClient } from '@core';
import { boot, calls, onFetch } from '@core/test/env';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { mentionsOfDraft, useMentionHost, type MentionFor } from './useMentionHost';

const TOP = 'a'.repeat(24), CHAT = 'b'.repeat(24), OTHER = 'd'.repeat(24);
const raw = (id: string, name: string, realm: string) => ({ id, name, project_id: 'c'.repeat(24), server_name: 'sv1', status: 'running', realm_ids: [realm] });
const ofTop = raw('1'.repeat(24), 'in-the-bar', TOP), ofChat = raw('2'.repeat(24), 'in-the-chat', CHAT);
const ended = { ...raw('3'.repeat(24), 'server-ended', CHAT), status: 'stopped', server_expired: true };
/** The list of the realm at the top goes to that realm's address, the whole account's to the one without a realm. */
const atTop = (url: string) => url.startsWith(`https://${TOP}.`);
const whole = () => calls.filter((c) => /\/computers\b/.test(c.url) && !atTop(c.url));

/** A computer of both realms. The list of the realm at the top has it only where a test asks for it. */
const ofBoth = { ...raw('4'.repeat(24), 'in-both', TOP), realm_ids: [TOP, CHAT] };
let both: (typeof ofBoth)[] = [];
/** The account's list does not answer; how many pages it says it has. */
let down = false, pages = 1;

beforeEach(() => { both = []; down = false; pages = 1; begin(TOP); });
function begin(realm: string): void {
  boot({ realm });
  queryClient.clear();
  onFetch((c) => {
    if (!/\/computers\b/.test(c.url)) return { status: 200, body: { data: [] } } as never;
    if (down && !atTop(c.url)) return { status: 500, body: { error: 'INTERNAL' } } as never;
    const computers = atTop(c.url) ? [ofTop, ...both] : [ofTop, ofChat, ended, ofBoth];
    return { status: 200, body: { data: { computers, pagination: { page: 1, limit: 100, total: computers.length, totalPages: atTop(c.url) ? 1 : pages } } } } as never;
  });
}

const host = (realm: string, draft: string) => {
  const at: MentionFor = { realm, own: null, draft };
  return renderHook(() => useMentionHost(at), { wrapper: CoreQueryProvider });
};
const names = (h: ReturnType<typeof host>) => (h.result.current?.computers ?? []).map((c) => c.name);

it('shows the computers of the chat\'s realm, not those of the realm at the top', async () => {
  const h = host(CHAT, 'other');
  // Nothing is read before the "@" is open.
  expect(whole()).toHaveLength(0);
  expect(names(h)).toEqual([]);
  act(() => h.result.current?.want(''));
  await waitFor(() => expect(names(h)).toEqual(['in-the-chat', 'server-ended', 'in-both']));
  expect(whole()).toHaveLength(1);
});

it('says that a computer\'s server has expired and offers no Start for it', async () => {
  const h = host(CHAT, 'expired');
  act(() => h.result.current?.want(''));
  await waitFor(() => expect(h.result.current?.computers?.find((c) => c.name === 'server-ended')?.off).toEqual({ why: 'Its server has expired' }));
});

it('takes the list the Hub has when the chat is of the realm at the top', async () => {
  const h = host(TOP, 'same');
  act(() => h.result.current?.want(''));
  await waitFor(() => expect(names(h)).toEqual(['in-the-bar']));
  expect(whole()).toHaveLength(0);
});

describe('something mentioned, then another realm chosen for the chat', () => {
  const two = (realm: string, draft: string) => renderHook(({ r }) => useMentionHost({ realm: r, own: null, draft }), { wrapper: CoreQueryProvider, initialProps: { r: realm } });
  const words = (h: ReturnType<typeof two>) => ({ known: [...(h.result.current?.known.keys() ?? [])], lost: h.result.current?.lost && [...h.result.current.lost.keys()] });
  const pick = async (h: ReturnType<typeof two>) => {
    await waitFor(() => expect(h.result.current?.computers?.map((c) => c.name)).toEqual(['in-the-chat', 'server-ended', 'in-both']));
    act(() => h.result.current?.onPicked('@in-the-chat/plan.md', { kind: 'file', name: 'plan.md', computer: { id: ofChat.id, name: 'in-the-chat' }, path: '/plan.md' }));
    expect(words(h)).toEqual({ known: ['@in-the-chat/plan.md'], lost: undefined });
  };
  beforeEach(() => begin('all'));

  it('it is told as lost there, and is known again in its own realm', async () => {
    const h = two(CHAT, 'moves');
    await pick(h);
    h.rerender({ r: TOP });
    expect(words(h)).toEqual({ known: [], lost: ['@in-the-chat/plan.md'] });
    h.rerender({ r: CHAT });
    expect(words(h)).toEqual({ known: ['@in-the-chat/plan.md'], lost: undefined });
  });
  it('it is told with one realm at the top too, where the "@" list is not open any more', async () => {
    begin(TOP);
    const h = renderHook(({ r }) => useMentionHost({ realm: r, own: null, draft: 'one-at-top' }), { wrapper: CoreQueryProvider, initialProps: { r: TOP } });
    await waitFor(() => expect(h.result.current?.computers?.map((c) => c.name)).toEqual(['in-the-bar']));
    act(() => h.result.current?.onPicked('@in-the-bar/plan.md', { kind: 'file', name: 'plan.md', computer: { id: ofTop.id, name: 'in-the-bar' }, path: '/plan.md' }));
    act(() => h.result.current?.want(null));
    h.rerender({ r: CHAT });
    await waitFor(() => expect(words(h)).toEqual({ known: [], lost: ['@in-the-bar/plan.md'] }));
  });
  it('one on a computer that is in both realms stays known', async () => {
    both = [ofBoth];
    begin(TOP);
    const h = renderHook(({ r }) => useMentionHost({ realm: r, own: null, draft: 'in-both' }), { wrapper: CoreQueryProvider, initialProps: { r: TOP } });
    await waitFor(() => expect(h.result.current?.computers?.map((c) => c.name)).toEqual(['in-the-bar', 'in-both']));
    act(() => h.result.current?.onPicked('@in-both/plan.md', { kind: 'file', name: 'plan.md', computer: { id: ofBoth.id, name: 'in-both' }, path: '/plan.md' }));
    h.rerender({ r: CHAT });
    await waitFor(() => expect(h.result.current?.computers?.map((c) => c.name)).toContain('in-both'));
    expect(words(h)).toEqual({ known: ['@in-both/plan.md'], lost: undefined });
  });
  /** Picked in the realm at the top, then the chat goes to another realm. */
  const moved = async (draft: string) => {
    begin(TOP);
    // Another sign-in in between: the account's list an earlier test read is kept for its sign-in, and still fresh.
    mentionsOfDraft('somebody-else', draft);
    const h = renderHook(({ r }) => useMentionHost({ realm: r, own: null, draft }), { wrapper: CoreQueryProvider, initialProps: { r: TOP } });
    await waitFor(() => expect(h.result.current?.computers?.map((c) => c.name)).toEqual(['in-the-bar']));
    act(() => h.result.current?.onPicked('@in-the-bar/plan.md', { kind: 'file', name: 'plan.md', computer: { id: ofTop.id, name: 'in-the-bar' }, path: '/plan.md' }));
    h.rerender({ r: CHAT });
    return h;
  };
  const unsure = (h: Awaited<ReturnType<typeof moved>>) => [...(h.result.current?.unchecked?.keys() ?? [])];
  it('a list that does not answer: told as unchecked, never as lost, and asked again at the next realm', async () => {
    down = true;
    const h = await moved('list-down');
    await waitFor(() => expect(unsure(h)).toEqual(['@in-the-bar/plan.md']), { timeout: 8000 });
    expect(words(h)).toEqual({ known: [], lost: undefined });
    down = false;
    h.rerender({ r: OTHER });
    await waitFor(() => expect(words(h).lost).toEqual(['@in-the-bar/plan.md']), { timeout: 8000 });
    expect(unsure(h)).toEqual([]);
  });
  it('a list longer than what is read: told as unchecked, never as lost', async () => {
    pages = 99;
    const h = await moved('long-list');
    h.rerender({ r: OTHER });
    act(() => h.result.current?.onPicked('@far/a.md', { kind: 'file', name: 'a.md', computer: { id: '9'.repeat(24), name: 'far' }, path: '/a.md' }));
    h.rerender({ r: CHAT });
    await waitFor(() => expect(unsure(h)).toContain('@far/a.md'), { timeout: 8000 });
    expect(words(h).lost).toBeUndefined();
  });
  it('with all realms at the top, the Hub\'s own list says the same: unchecked while it is cut or did not load', async () => {
    for (const [draft, set] of [['all-long', () => { pages = 99; }], ['all-down', () => { down = true; }]] as const) {
      down = false; pages = 1; set();
      begin('all');
      const h = renderHook(({ r }) => useMentionHost({ realm: r, own: null, draft }), { wrapper: CoreQueryProvider, initialProps: { r: OTHER } });
      act(() => h.result.current?.onPicked('@far/a.md', { kind: 'file', name: 'a.md', computer: { id: '9'.repeat(24), name: 'far' }, path: '/a.md' }));
      h.rerender({ r: CHAT });
      await waitFor(() => expect(unsure(h)).toEqual(['@far/a.md']), { timeout: 8000 });
      expect(words(h).lost).toBeUndefined();
      h.unmount();
    }
  }, 20_000);
  it('nothing is told while no realm is chosen', async () => {
    const h = two(CHAT, 'none-yet');
    await pick(h);
    h.rerender({ r: 'all' });
    expect(words(h).lost).toBeUndefined();
  });
});
