// What the search asks of Notes and which answers count: an unused Notes is asked for nothing that could open its notebook, every notebook
// is searched, a late answer to an earlier request says nothing, and the top search names who was not searched.
// drawn: only the hooks useFind and useFound, whose requests and dropped answers live in their effects and nowhere else.
import { act, renderHook, waitFor } from '@testing-library/react';
import { answers, bootFixtureCore, fixtureWorld, reply } from '@core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Api } from './api';
import { coreApi } from './coreApi';
import type { FoundOn, Hit } from './find';
import { routes } from './routes';
import type { Computer } from './types';
import { useFind, useNear } from './useFind';

const at = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const atlas: Computer = { id: at.id, projectId: at.project_id, name: at.name, serverName: at.server_name, state: 'running' };
const id = (c: string) => c.repeat(24);
const USUAL = id('b'), OTHER = id('d'), ME = id('a'), THERE = id('e');

function notes(o: { hasNotebook?: boolean; features?: string[]; search?: (nb: string) => unknown }) {
  const calls: string[] = [];
  bootFixtureCore({ rules: [
    reply(routes.caps, () => { calls.push('caps'); return answers.ok({ service: 'hoody-notes', features: o.features ?? ['recent', 'search'], hasNotebook: o.hasNotebook ?? true }); }),
    reply(routes.me, () => { calls.push('me'); return answers.ok({ notebookId: USUAL, userId: ME, role: 'owner' }); }),
    reply(routes.notebooks, () => { calls.push('notebooks'); return answers.ok({ notebooks: [{ id: USUAL, name: 'Notes', user: { id: ME, role: 'owner' }, status: 1 }, { id: OTHER, name: 'Team', user: { id: THERE, role: 'editor' }, status: 1 }] }); }),
    reply(routes.search, (c) => { calls.push('search'); return (o.search?.(c.path.includes(OTHER) ? OTHER : USUAL) ?? answers.ok({ items: [], nextCursor: null, partial: false })) as never; }),
  ] });
  return { api: coreApi(), calls };
}

describe('one computer', () => {
  it('an unused Notes is asked for its capabilities alone', async () => {
    const { api, calls } = notes({ hasNotebook: false });
    expect(await api.find!(atlas, 'restore')).toEqual({ state: 'ok', hits: [], more: false, partial: false });
    expect(calls).toEqual(['caps']);
  });

  it('an older Notes without the search is told apart', async () => {
    const { api, calls } = notes({ features: ['recent'] });
    expect(await api.find!(atlas, 'restore')).toEqual({ state: 'titles' });
    expect(calls).toEqual(['caps']);
  });

  it('searches pages, comments and table entries of every notebook, and asks which there are only once', async () => {
    const { api, calls } = notes({});
    expect(await api.find!(atlas, 'restore')).toMatchObject({ state: 'ok', partial: false });
    await api.find!(atlas, 'restored');
    expect(calls.filter((c) => c === 'search')).toHaveLength(12);
    expect(calls.filter((c) => c !== 'search')).toEqual(['caps', 'me', 'notebooks']);
  });

  it('a notebook that does not answer is said, and which notebooks there are is asked anew then', async () => {
    const { api, calls } = notes({ search: (nb) => (nb === OTHER ? answers.refused(500, 'INTERNAL') : undefined) });
    expect(await api.find!(atlas, 'restore')).toMatchObject({ state: 'ok', partial: true });
    await api.find!(atlas, 'restored');
    expect(calls.filter((c) => c === 'notebooks')).toHaveLength(2);
  });
});

const hit = (n: string): Hit => ({ id: `${atlas.id}~${n}`, computerId: atlas.id, computer: 'atlas', nodeId: n, notebookId: USUAL, userId: ME, title: `Restore ${n}`, place: '', line: null, comment: false, at: 1 });
const ok = (n: string): FoundOn => ({ state: 'ok', hits: [hit(n)], more: false, partial: false });

describe('which answers count', () => {
  afterEach(() => { vi.useRealTimers(); });
  const setup = () => {
    bootFixtureCore({ rules: [] });
    const open: { q: string; say: (x: FoundOn) => Promise<void> }[] = [];
    const api = { find: (_c: Computer, q: string) => new Promise<FoundOn>((r) => { open.push({ q, say: async (x) => { await act(async () => { r(x); }); } }); }) } as unknown as Api;
    const list = [atlas];
    const h = renderHook(({ q, computers }: { q: string; computers: Computer[] }) => useFind(api, computers, q), { initialProps: { q: 'restore', computers: list } });
    return { open, h, list };
  };

  it('a slow answer to an earlier request never takes the place of the newer one', async () => {
    const { open, h, list } = setup();
    await waitFor(() => expect(open).toHaveLength(1));
    h.rerender({ q: 'restore x', computers: list });
    await waitFor(() => expect(open).toHaveLength(2));
    h.rerender({ q: 'restore', computers: list });
    await waitFor(() => expect(open).toHaveLength(3));
    await open[2]!.say(ok('new'));
    await open[0]!.say({ state: 'away' });
    expect(h.result.current.on[atlas.id]?.state).toBe('ok');
    expect(h.result.current.hits.map((x) => x.nodeId)).toEqual(['new']);
  });

  it('finds of other words go at once, and those of a computer that stopped too', async () => {
    const { open, h, list } = setup();
    await waitFor(() => expect(open).toHaveLength(1));
    await open[0]!.say(ok('one'));
    expect(h.result.current.hits).toHaveLength(1);
    h.rerender({ q: 'invoice', computers: list });
    expect(h.result.current).toMatchObject({ hits: [], busy: true });
    h.rerender({ q: 'restore', computers: [{ ...atlas, state: 'stopped' }] });
    expect(h.result.current.hits).toEqual([]);
  });

  it('an answer that arrives after a change of account or realm says nothing', async () => {
    const { open, h } = setup();
    await waitFor(() => expect(open).toHaveLength(1));
    act(() => { bootFixtureCore({ rules: [] }); });
    await open[0]!.say(ok('old'));
    expect(h.result.current.hits).toEqual([]);
  });

  it('notes with some of the words go when their computer stops, and a word it did not answer names it', async () => {
    const api = { find: async (_c: Computer, w: string): Promise<FoundOn> => (w === 'restore' ? ok('one') : { state: 'away' }) } as unknown as Api;
    const h = renderHook(({ computers }: { computers: Computer[] }) => useNear(api, computers, 'restore gearbox', true), { initialProps: { computers: [atlas] } });
    await waitFor(() => expect(h.result.current?.hits).toHaveLength(1));
    expect([...h.result.current!.missed]).toEqual([atlas.id]);
    h.rerender({ computers: [{ ...atlas, state: 'stopped' }] });
    expect(h.result.current?.hits).toEqual([]);
  });

  it('Try again takes the old answer away until the new one is there', async () => {
    const { open, h } = setup();
    await waitFor(() => expect(open).toHaveLength(1));
    await open[0]!.say({ state: 'away' });
    act(() => h.result.current.again(atlas));
    expect(h.result.current).toMatchObject({ on: {}, busy: true });
    await open[1]!.say(ok('two'));
    expect(h.result.current.hits).toHaveLength(1);
  });
});
