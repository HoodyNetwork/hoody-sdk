// bots.tasks.test.tsx: a Bot whose task waits for a person (the agent's waiting_delegates) needs a person like one that asks
// by itself: in the badge's count (side bar, Home) and in what the browser alert watches. And the one rule of "needs you" the
// badge shares with the Bots page: a Bot at its limit counts, a Bot another program serves does not.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { botNeedsYou, botsListRoute, botWaiting, useBotWaits, useBotsWaitingRead, type BotsWaitingRead, type BotWaits } from './bots';
import { bootFixtureCore } from './fixture-boot';
import { containersRoute } from './computer';
import { queryClient } from './query';
import { answers, reply } from './transport';

const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
async function flush(): Promise<void> { for (let i = 0; i < 30; i++) await act(async () => { await new Promise((r) => setTimeout(r, 1)); }); }
const box = (id: string) => ({ id, status: 'running', project_id: 'p-' + id, server_name: 's-' + id });
/** A Bot's row as the agent lists it: nothing of its own waits, `waiting` of its `working` tasks do. */
const bot = (id: string, over: Record<string, unknown> = {}) => ({ id, realm: 'global', name: id, pending_gate: null, channels: [], open_delegates: 0, working_delegates: 0, waiting_delegates: 0, ...over });
const asking = { open_delegates: 2, working_delegates: 2, waiting_delegates: 1 };

function read(items: unknown[]): { badge: () => BotsWaitingRead | undefined; waits: () => readonly BotWaits[] | undefined } {
  bootFixtureCore({
    rules: [
      reply(containersRoute, answers.ok({ data: { computers: [box('c1')], pagination: { total: 1, page: 1, limit: 100, totalPages: 1 } } })),
      reply(botsListRoute, () => ({ status: 200, body: { items } })),
    ],
  });
  queryClient.clear();
  let badge: BotsWaitingRead | undefined;
  let waits: readonly BotWaits[] | undefined;
  function Probe() { badge = useBotsWaitingRead(); waits = useBotWaits(false); return null; }
  render(<Probe />, { wrapper: wrap });
  return { badge: () => badge, waits: () => waits };
}

describe('a Bot whose task waits for a person', () => {
  it('needs you, though nothing of its own waits; a task at work alone does not', () => {
    expect(botWaiting(bot('a', asking))).toBe(false);
    expect(botNeedsYou(bot('a', asking))).toBe(true);
    expect(botNeedsYou(bot('a', { ...asking, waiting_delegates: 0 }))).toBe(false);
  });
  it('a count that is no whole number from 0, or none (an older agent), says nothing', () => {
    for (const waiting_delegates of [undefined, null, '1', -1, 1.5, Number.NaN]) expect(botNeedsYou(bot('a', { ...asking, waiting_delegates })), String(waiting_delegates)).toBe(false);
  });
  it('is in the badge\'s count, once however many of its tasks ask', async () => {
    const h = read([bot('a', asking), bot('b', { ...asking, waiting_delegates: 2 }), bot('calm')]);
    await flush();
    expect(h.badge()).toEqual({ count: 2, atLeast: false });
  });
  it('is what the browser alert watches: how many of its tasks wait', async () => {
    const h = read([bot('a', { ...asking, waiting_delegates: 2 }), bot('calm', { working_delegates: 1, open_delegates: 1 })]);
    await flush();
    expect([...(h.waits()?.[0]?.states ?? [])]).toEqual([['c1~global~a~tasks:', 2]]);
  });
});

describe('the badge counts by the Bots page\'s rule', () => {
  const limit = { autonomy: { used: 5, max: 5, per_delegate_max: 2, waiting_for_you: true } };
  it('a Bot that stopped at its limit waits for the person\'s next message', () => {
    expect(botNeedsYou(bot('a', limit))).toBe(true);
    expect(botNeedsYou(bot('a', { autonomy: { ...limit.autonomy, used: 4, waiting_for_you: false } }))).toBe(false);
  });
  it('a Bot another program serves has no action here, whatever waits on it', () => {
    const elsewhere = { owned_elsewhere: true };
    expect(botNeedsYou(bot('a', { ...asking, ...elsewhere }))).toBe(false);
    expect(botNeedsYou(bot('a', { ...elsewhere, pending_gate: { gate_id: 'g1', generation: 1, type: 'confirm', summary: 'x' } }))).toBe(false);
  });
});
