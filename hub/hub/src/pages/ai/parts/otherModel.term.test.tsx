// A chat whose plan limit is used up, in the terminal: "Use another model" beside the limit opens the chat's list of models.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';
import { fixtureWorld } from '../../../core';
import { can, provideActiveConversations, type ActiveSource, type CapFacts, type ConvSnapshot, type RateLimitReading, type StartState } from '../../../kit';
import { act, queryAllByRole, semanticsOf } from '../../../term/prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; provideActiveConversations(null); });

const atlas = fixtureWorld.computers[0]!;
const REALM = fixtureWorld.realms[0]!.id;
const LIVE: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' }, completedTurns: 2,
};
const OUT: RateLimitReading = {
  status: 'rejected', windows: [{ name: 'five_hour', utilization: 1, hasUtilization: true, resetsAt: Math.floor(Date.now() / 1000) + 3600, limiting: true }],
  usingOverage: false, overageStatus: '', rev: 1, epoch: 1,
};
const IDLE: StartState = { door: { ok: true }, phase: { k: 'none' } };
const done = async () => ({ k: 'done' as const });
const opened = async () => ({ k: 'opened' as const, sid: 's-x' });

function provide(): void {
  const snap: ConvSnapshot = { facts: LIVE, turnConfirmed: true, title: 'Fix the cart total', blocks: [{ k: 'user', key: 'u1', text: 'Round it half up.', at: 1000 }], gates: [], meta: { computer: `atlas.${atlas.id.slice(-4)}`, realm: REALM, status: 'idle' } };
  provideActiveConversations({
    open: (_account, ref) => ({
      source: {
        kind: 'session', ref, snapshot: () => snap, subscribe: () => () => {}, watch: () => {}, can: (a) => can(a, LIVE),
        send: done, stop: done, decide: done, answer: done, check: done, dismissDecision: () => {}, canDismiss: () => false, retry: done,
        rateLimit: () => OUT, continueOnHoody: opened, fork: opened, checkFork: opened, forks: () => [],
      } as ActiveSource,
      release: () => {},
    }),
    starter: () => ({ state: () => IDLE, subscribe: () => () => {}, start: () => false, check: () => {}, settle: () => false, release: () => {} }),
  });
}

test('"Use another model" under a used-up limit opens the list of models', async () => {
  s = await renderPage({ page: 'ai', path: `/ai/c/c-done?computer=atlas.${atlas.id.slice(-4)}&realm=${REALM}`, cols: 140, rows: 50, settleMs: 30000, afterBoot: provide });
  const find = (role: 'button' | 'link', name: RegExp) => {
    const r = s!.renderer as unknown as { root: never; stdin: never };
    return queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), role, { name })[0];
  };
  const way = () => find('button', /^Use another model/) ?? find('link', /^Use another model/);
  for (let i = 0; i < 8 && !way(); i++) await s.settle();
  if (!way()) throw new Error(`no way out on the screen: ${JSON.stringify(s.failures).slice(-900)}`);
  expect(s.frame).not.toContain('Search models');
  act(way()!, 'press');
  for (let i = 0; i < 8 && !/All models/.test(s.frame); i++) await s.settle();
  expect(s.frame).toContain('All models');
  expect(s.failures).toEqual([]);
}, 120_000);
