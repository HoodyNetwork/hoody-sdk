// bots.awaiting.test.tsx: the Board's read of Bots whose approval waits (useBotsAwaitingDecision), from the badge's lists:
// by Bot key, only Bots this Hub can act on, and a list that fails keeps what it showed last.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { AUTH_REQUIRED, agentHeld, noteAgentAnswer } from './agent-backoff';
import { botGetRoute, botsListRoute, useBotsAwaitingDecision, type BotsAwaitingDecision } from './bots';
import { bootFixtureCore } from './fixture-boot';
import { containersRoute } from './computer';
import { queryClient } from './query';
import { answers, reply, type FixtureRule } from './transport';

const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
async function flush(): Promise<void> { for (let i = 0; i < 30; i++) await act(async () => { await new Promise((r) => setTimeout(r, 1)); }); }
const box = (id: string, status: string) => ({ id, status, project_id: 'p-' + id, server_name: 's-' + id });
const gate = { gate_id: 'g', generation: 1, type: 'confirm', summary: 'x' };
const whole = (items: unknown[]) => ({ status: 200, body: { items, suspended_count: 0, meta: { total: items.length } } });

function probe<T>(rules: FixtureRule[], use: () => T): { current: () => T | undefined } {
  bootFixtureCore({ rules });
  queryClient.clear();
  let last: T | undefined;
  function Probe() { last = use(); return null; }
  render(<Probe />, { wrapper: wrap });
  return { current: () => last };
}

describe('useBotsAwaitingDecision: the Bots whose approval waits, by Bot key', () => {
  it('names each waiting Bot of each answered computer; not one paused at its limit, served elsewhere or malformed', async () => {
    const h = probe<BotsAwaitingDecision>([
      reply(containersRoute, answers.ok({ data: { computers: [box('c1', 'running'), box('c2', 'running'), box('c3', 'stopped')] } })),
      reply(botsListRoute, (r) => {
        const id = r.target?.container.id;
        if (id === 'c1') {
          return whole([
            { id: 'gk', realm: 'global', pending_gate: gate },
            { id: 'limit', realm: 'global', pending_gate: null, autonomy: { used: 20, max: 20 } },
            { id: 'away', realm: 'global', pending_gate: gate, owned_elsewhere: true },
            { id: 'bad~id', realm: 'global', pending_gate: gate },
          ]);
        }
        return whole([{ id: 'second', realm: '0123456789abcdef01234567', pending_gate: gate }]);
      }),
    ], useBotsAwaitingDecision);
    await flush();
    expect([...(h.current()?.keys ?? [])].sort()).toEqual(['c1~global~gk', 'c2~0123456789abcdef01234567~second']);
    expect([...(h.current()?.known ?? [])].sort()).toEqual(['c1', 'c2']);
  });

  it('a computer whose list failed is not known: its Bots are unknown, never "not waiting"', async () => {
    const h = probe<BotsAwaitingDecision>([
      reply(containersRoute, answers.ok({ data: { computers: [box('c1', 'running'), box('c2', 'running')] } })),
      reply(botsListRoute, (r) => (r.target?.container.id === 'c1' ? whole([{ id: 'gk', realm: 'global', pending_gate: gate }]) : answers.refused(500, 'SERVER_ERROR'))),
    ], useBotsAwaitingDecision);
    await flush();
    expect([...(h.current()?.keys ?? [])]).toEqual(['c1~global~gk']);
    expect([...(h.current()?.known ?? [])]).toEqual(['c1']);
  });

  it('a refetch that fails keeps the gate its last answer showed (the computer is unknown again)', async () => {
    let down = false;
    const h = probe<BotsAwaitingDecision>([
      reply(containersRoute, answers.ok({ data: { computers: [box('c1', 'running')] } })),
      reply(botsListRoute, () => (down ? answers.refused(500, 'SERVER_ERROR') : whole([{ id: 'gk', realm: 'global', pending_gate: gate }]))),
    ], useBotsAwaitingDecision);
    await flush();
    expect([...(h.current()?.keys ?? [])]).toEqual(['c1~global~gk']);
    down = true;
    await act(async () => { await queryClient.refetchQueries(); });
    await flush();
    expect([...(h.current()?.known ?? [])]).toEqual([]);
    expect([...(h.current()?.keys ?? [])]).toEqual(['c1~global~gk']);
  });

  it('a computers refresh that fails keeps the gates of the computers its last answer listed (their lists stay read)', async () => {
    let down = false;
    let listReads = 0;
    const h = probe<BotsAwaitingDecision>([
      reply(containersRoute, () => (down ? answers.refused(500, 'SERVER_ERROR') : answers.ok({ data: { computers: [box('c1', 'running')] } }))),
      reply(botsListRoute, () => { listReads++; return whole([{ id: 'gk', realm: 'global', pending_gate: gate }]); }),
    ], useBotsAwaitingDecision);
    await flush();
    expect([...(h.current()?.keys ?? [])]).toEqual(['c1~global~gk']);
    down = true;
    const before = listReads;
    await act(async () => { await queryClient.refetchQueries(); });
    await flush();
    expect([...(h.current()?.keys ?? [])]).toEqual(['c1~global~gk']);
    expect(h.current()?.gates.get('c1~global~gk')).toBe('g:1');
    // The list itself is still read (a refetch reached it).
    expect(listReads).toBeGreaterThan(before);
  });
});

describe('useBotsAwaitingDecision: a failed list never hides a watched Bot', () => {
  it('a list refetch that fails with an idle row kept: the watched Bot is read on its own and its new gate is named', async () => {
    let down = false;
    const seen: string[] = [];
    const h = probe<BotsAwaitingDecision>([
      reply(containersRoute, answers.ok({ data: { computers: [box('c1', 'running')] } })),
      reply(botsListRoute, () => (down ? answers.refused(500, 'SERVER_ERROR') : whole([{ id: 'calm', realm: 'global', pending_gate: null }]))),
      reply(botGetRoute, (r) => { seen.push(r.path); return { status: 200, body: { id: 'calm', realm: 'global', pending_gate: { ...gate, generation: 2 } } }; }),
    ], () => useBotsAwaitingDecision([{ computer: 'c1', realm: 'global', bot: 'calm' }]));
    await flush();
    expect([...(h.current()?.keys ?? [])]).toEqual([]);
    expect(seen).toEqual([]); // listed by an answered list: not read on its own
    down = true;
    await act(async () => { await queryClient.refetchQueries(); });
    await flush();
    expect(seen).toContain('/bots/calm');
    expect([...(h.current()?.keys ?? [])]).toEqual(['c1~global~calm']);
    expect(h.current()?.gates.get('c1~global~calm')).toBe('g:2');
  });

  it("a failed list's kept gate gives way to the Bot's own fresher answer (decided since: not waiting)", async () => {
    let down = false;
    const h = probe<BotsAwaitingDecision>([
      reply(containersRoute, answers.ok({ data: { computers: [box('c1', 'running')] } })),
      reply(botsListRoute, () => (down ? answers.refused(500, 'SERVER_ERROR') : whole([{ id: 'gk', realm: 'global', pending_gate: gate }]))),
      reply(botGetRoute, { status: 200, body: { id: 'gk', realm: 'global', pending_gate: null } }),
    ], () => useBotsAwaitingDecision([{ computer: 'c1', realm: 'global', bot: 'gk' }]));
    await flush();
    expect([...(h.current()?.keys ?? [])]).toEqual(['c1~global~gk']);
    down = true;
    await act(async () => { await queryClient.refetchQueries(); });
    await flush();
    expect([...(h.current()?.keys ?? [])]).toEqual([]);
  });
});

describe("useBotsAwaitingDecision: a Bot's own read is taken only about that Bot, with a readable gate", () => {
  const REALM = '0123456789abcdef01234567';
  const useWatchAway = () => useBotsAwaitingDecision([{ computer: 'c1', realm: REALM, bot: 'away' }]);
  const base = (body: unknown): FixtureRule[] => [
    reply(containersRoute, answers.ok({ data: { computers: [box('c1', 'running')] } })),
    reply(botsListRoute, whole([])),
    reply(botGetRoute, () => ({ status: 200, body: typeof body === 'function' ? (body as () => unknown)() : body })),
  ];

  it.each([
    ['another Bot', { id: 'other', realm: REALM, pending_gate: gate }],
    ['the Bot of another realm', { id: 'away', realm: 'global', pending_gate: gate }],
    ['no id', { realm: REALM, pending_gate: gate }],
  ])('an answer naming %s is not taken as this Bot waiting', async (_what, body) => {
    const h = probe<BotsAwaitingDecision>(base(body), useWatchAway);
    await flush();
    expect([...(h.current()?.keys ?? [])]).toEqual([]);
  });

  it('an answer with an unreadable gate keeps the last answer (the gate stays named), never "not waiting"', async () => {
    let pending: unknown = gate;
    const h = probe<BotsAwaitingDecision>(base(() => ({ id: 'away', realm: REALM, pending_gate: pending })), useWatchAway);
    await flush();
    expect([...(h.current()?.keys ?? [])]).toEqual(['c1~0123456789abcdef01234567~away']);
    // The wire contract: pending_gate is always there, null or a gate with its id and its generation.
    for (const g of [{ gate_id: 7 }, 'g', { gate_id: 'g', generation: -1 }, { gate_id: '' }, { gate_id: 'g' }, { gate_id: 'g', generation: 1.5 }, undefined]) {
      pending = g;
      await act(async () => { await queryClient.refetchQueries(); });
      await flush();
      expect([...(h.current()?.keys ?? [])]).toEqual(['c1~0123456789abcdef01234567~away']);
    }
  });
});

describe('useBotsAwaitingDecision: watched Bots the lists do not show are read on their own', () => {
  const REALM = '0123456789abcdef01234567';
  const one = (seen: string[]) => reply(botGetRoute, (r) => {
    seen.push(r.path);
    return r.path.endsWith('/away') ? { status: 200, body: { id: 'away', realm: REALM, pending_gate: { ...gate, generation: 3 } } } : { status: 200, body: { id: 'calm', realm: REALM, pending_gate: null } };
  });

  it('a Bot of another realm than the list shows: read on its own, its gate kept with its identity', async () => {
    const seen: string[] = [];
    const h = probe<BotsAwaitingDecision>([
      reply(containersRoute, answers.ok({ data: { computers: [box('c1', 'running')] } })),
      reply(botsListRoute, whole([{ id: 'gk', realm: 'global', pending_gate: gate }])),
      one(seen),
    ], () => useBotsAwaitingDecision([{ computer: 'c1', realm: 'global', bot: 'gk' }, { computer: 'c1', realm: REALM, bot: 'away' }, { computer: 'c1', realm: REALM, bot: 'calm' }]));
    await flush();
    expect([...(h.current()?.keys ?? [])].sort()).toEqual(['c1~0123456789abcdef01234567~away', 'c1~global~gk']);
    expect(h.current()?.gates.get('c1~0123456789abcdef01234567~away')).toBe('g:3');
    expect(h.current()?.gates.get('c1~global~gk')).toBe('g:1');
    // Only the Bots the list leaves out are read; the listed one is not read again.
    expect([...new Set(seen)].sort()).toEqual(['/bots/away', '/bots/calm']);
  });

  it('a Bot past the first 100 of its computer (a partial list) is read on its own', async () => {
    const seen: string[] = [];
    const h = probe<BotsAwaitingDecision>([
      reply(containersRoute, answers.ok({ data: { computers: [box('c1', 'running')] } })),
      reply(botsListRoute, { status: 200, body: { items: [{ id: 'gk', realm: 'global' }], suspended_count: 0, meta: { total: 140 } } }),
      one(seen),
    ], () => useBotsAwaitingDecision([{ computer: 'c1', realm: REALM, bot: 'away' }]));
    await flush();
    expect([...(h.current()?.keys ?? [])]).toEqual(['c1~0123456789abcdef01234567~away']);
  });

  it('a computer whose list never answered: its watched Bots are read on their own', async () => {
    const seen: string[] = [];
    const h = probe<BotsAwaitingDecision>([
      reply(containersRoute, answers.ok({ data: { computers: [box('c1', 'running')] } })),
      reply(botsListRoute, answers.refused(500, 'SERVER_ERROR')),
      one(seen),
    ], () => useBotsAwaitingDecision([{ computer: 'c1', realm: REALM, bot: 'away' }]));
    await flush();
    expect([...(h.current()?.keys ?? [])]).toEqual(['c1~0123456789abcdef01234567~away']);
    expect([...(h.current()?.known ?? [])]).toEqual([]);
  });

  it('never reads a Bot on a computer the lists do not read (stopped)', async () => {
    const seen: string[] = [];
    const h = probe<BotsAwaitingDecision>([
      reply(containersRoute, answers.ok({ data: { computers: [box('c1', 'stopped')] } })),
      reply(botsListRoute, whole([])),
      one(seen),
    ], () => useBotsAwaitingDecision([{ computer: 'c1', realm: REALM, bot: 'away' }]));
    await flush();
    expect(seen).toEqual([]);
    expect([...(h.current()?.keys ?? [])]).toEqual([]);
  });
});

describe('useBotsAwaitingDecision: the newest answer about a Bot wins, whatever its source', () => {
  const GK = 'c1~global~gk';
  const useWatchGk = () => useBotsAwaitingDecision([{ computer: 'c1', realm: 'global', bot: 'gk' }]);
  const refetch = async () => { await act(async () => { await queryClient.refetchQueries(); }); await flush(); };

  it('a gate a list showed is kept when a later list leaves the Bot out and its own read fails', async () => {
    let phase = 1;
    const h = probe<BotsAwaitingDecision>([
      reply(containersRoute, answers.ok({ data: { computers: [box('c1', 'running')] } })),
      reply(botsListRoute, () => (phase === 1
        ? whole([{ id: 'gk', realm: 'global', pending_gate: gate }])
        : { status: 200, body: { items: [{ id: 'other', realm: 'global', pending_gate: null }], suspended_count: 0, meta: { total: 140 } } })),
      reply(botGetRoute, answers.refused(500, 'SERVER_ERROR')),
    ], useWatchGk);
    await flush();
    expect([...(h.current()?.keys ?? [])]).toEqual([GK]);
    phase = 2;
    await refetch();
    expect([...(h.current()?.keys ?? [])]).toEqual([GK]);
    expect(h.current()?.gates.get(GK)).toBe('g:1');
  });

  it("an older answer never brings back a gate a newer list cleared (the Bot's own read, kept from before)", async () => {
    let list: 'fail' | 'idle' = 'fail';
    let own: 'waiting' | 'fail' = 'waiting';
    const h = probe<BotsAwaitingDecision>([
      reply(containersRoute, answers.ok({ data: { computers: [box('c1', 'running')] } })),
      reply(botsListRoute, () => (list === 'fail' ? answers.refused(500, 'SERVER_ERROR') : whole([{ id: 'gk', realm: 'global', pending_gate: null }]))),
      reply(botGetRoute, () => (own === 'fail' ? answers.refused(500, 'SERVER_ERROR') : { status: 200, body: { id: 'gk', realm: 'global', pending_gate: gate } })),
    ], useWatchGk);
    await flush();
    expect([...(h.current()?.keys ?? [])]).toEqual([GK]); // read on its own: waiting
    list = 'idle';
    await refetch();
    expect([...(h.current()?.keys ?? [])]).toEqual([]); // the list, newer: decided
    list = 'fail';
    own = 'fail';
    await refetch();
    // The list failed (its idle answer kept) and the Bot's own read failed (its older waiting answer kept): the newer wins.
    expect([...(h.current()?.keys ?? [])]).toEqual([]);
  });

  it('a list row whose gate is unreadable does not hide a watched Bot: it is read on its own', async () => {
    const seen: string[] = [];
    const h = probe<BotsAwaitingDecision>([
      reply(containersRoute, answers.ok({ data: { computers: [box('c1', 'running')] } })),
      reply(botsListRoute, whole([{ id: 'gk', realm: 'global', pending_gate: 'g' }])),
      reply(botGetRoute, (r) => { seen.push(r.path); return { status: 200, body: { id: 'gk', realm: 'global', pending_gate: gate } }; }),
    ], useWatchGk);
    await flush();
    expect(seen).toContain('/bots/gk');
    expect([...(h.current()?.keys ?? [])]).toEqual([GK]);
  });

  it('a Bot read on its own that is not there (404) waits for nothing', async () => {
    let gone = false;
    const h = probe<BotsAwaitingDecision>([
      reply(containersRoute, answers.ok({ data: { computers: [box('c1', 'running')] } })),
      reply(botsListRoute, whole([])),
      reply(botGetRoute, () => (gone ? answers.refused(404, 'not_found') : { status: 200, body: { id: 'gk', realm: 'global', pending_gate: gate } })),
    ], useWatchGk);
    await flush();
    expect([...(h.current()?.keys ?? [])]).toEqual([GK]);
    gone = true;
    await refetch();
    expect([...(h.current()?.keys ?? [])]).toEqual([]);
  });

  it("a computer under a password hold (its reads suspended) keeps its watched Bots' gates", async () => {
    const h = probe<BotsAwaitingDecision>([
      reply(containersRoute, answers.ok({ data: { computers: [box('c1', 'running')] } })),
      reply(botsListRoute, whole([{ id: 'gk', realm: 'global', pending_gate: gate }])),
    ], useWatchGk);
    await flush();
    expect([...(h.current()?.keys ?? [])]).toEqual([GK]);
    act(() => { noteAgentAnswer({ project: { id: 'p-c1' }, container: { id: 'c1', server_name: 's-c1' } }, 401, AUTH_REQUIRED); });
    await flush();
    expect(agentHeld({ project: { id: 'p-c1' }, container: { id: 'c1', server_name: 's-c1' } })).toBe(true);
    expect([...(h.current()?.keys ?? [])]).toEqual([GK]);
  });
});
