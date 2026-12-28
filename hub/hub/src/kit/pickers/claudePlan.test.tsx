// The Claude plan's offer in a model chooser (claudePlan.ts): planOffered over the real answers of GET /acp/agents with
// their real status codes, and useClaudePlan, the read for a caller without one of its own.
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { agent, plan, type providers } from '@core';
import { bump, setTarget, type Target } from '@core/ctx';
import { boot, onFetch } from '@core/test/env';
import { planOffered, useClaudePlan, type PlanRead } from './claudePlan';

type Settled = providers.Settled<unknown>;
const ok = (body: unknown): Settled => ({ ok: true, body });
const err = (status: number, code: string, kind: providers.Outcome['kind'] = 'failed'): Settled => ({ ok: false, err: { kind, code, status, retryAfter: null, details: {} } });
/** The agent's own answer: the claude row is always there, whatever its state. */
const report = (agents: unknown[]) => ok({ status: 'ok', report: { agents }, claude_code: { aliases: ['sonnet'], models: [], efforts: [] } });
const CLAUDE = { name: 'claude', installed: false, logged_in: 'unknown', startable: false };
const A: Target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } };

describe('planOffered: the connect drawer\'s rule over GET /acp/agents', () => {
  it.each([
    ['the agent lists Claude Code, not installed', report([CLAUDE]), true],
    ['the agent lists Claude Code, signed in', report([{ ...CLAUDE, installed: true, logged_in: 'logged_in', startable: true, enabled: true }]), true],
    ['a readable list with no Claude Code row', report([]), false],
    ['a readable list of other agents only', report([{ name: 'codex', installed: true, logged_in: 'unknown', startable: false }]), false],
    ['404 unknown_agent: an agent with no Claude Code', err(404, 'unknown_agent'), false],
    ['404 UNKNOWN_AGENT: the same code in capitals', err(404, 'UNKNOWN_AGENT'), false],
    ['404 not_found: a realm the agent\'s login does not serve', err(404, 'not_found'), true],
    ['404 with no code: a missing route', err(404, ''), true],
    ['400 invalid_realm', err(400, 'invalid_realm'), true],
    ['400 realm_scope_unsupported', err(400, 'realm_scope_unsupported'), true],
    ['403 forbidden', err(403, 'forbidden'), true],
    ['503: no answer that can be trusted', err(503, 'unavailable', 'pending'), true],
    ['a lost answer', err(0, '', 'pending'), true],
  ] as const)('%s', (_n, read, want) => {
    expect(planOffered(read)).toBe(want);
  });

  it.each([
    ['not an object', 'ok'],
    ['null', null],
    ['no status', { report: { agents: [] } }],
    ['another status', { status: 'error', report: { agents: [] } }],
    ['no report', { status: 'ok' }],
    ['agents is not a list', { status: 'ok', report: { agents: {} } }],
    ['the older shape (items)', { status: 'ok', report: { items: [] } }],
    ['a second list beside agents', { status: 'ok', report: { items: [], agents: [] } }],
    ['a row that is not an object', { status: 'ok', report: { agents: ['claude', null] } }],
    ['a row with no name', { status: 'ok', report: { agents: [{}] } }],
  ])('an answer that is not the report\'s shape says nothing about Claude Code: still offered (%s)', (_n, body) => {
    expect(planOffered(ok(body))).toBe(true);
  });

  it('a row that only looks like Claude Code is not it: the name is exact', () => {
    expect(planOffered(report([{ name: 'claude-code' }, { name: 'Claude' }]))).toBe(false);
  });

  it('reads the wire as the AI page\'s parser does: one envelope reading (core agent.acpRows), so the two never disagree', () => {
    const bodies: unknown[] = [
      { status: 'ok', report: { agents: [] } }, { status: 'ok', report: { agents: [{ name: 'codex' }] } },
      { status: 'ok', report: { agents: ['claude'] } }, { status: 'ok', report: { items: [], agents: [] } }, { status: 'error', report: { agents: [] } }, null,
    ];
    for (const body of bodies) {
      const rows = agent.acpRows(body);
      // Unreadable: offered. Readable: offered exactly when a claude row is there.
      expect(planOffered(ok(body))).toBe(rows === null || rows.some((r) => r.name === 'claude'));
    }
    expect(agent.acpRows(bodies[0])).toEqual([]);
    expect(agent.acpRows(bodies[2])).toBeNull();
    expect(agent.noClaudeCode({ status: 404, code: 'Unknown_Agent' })).toBe(true);
    expect(agent.noClaudeCode({ status: 404, code: 'not_found' })).toBe(false);
  });

  it('a 404 is "no Claude Code" only by its code: unknown_agent under another status is a failed read', () => {
    // The mutant that reads every 404 as unavailable fails the not_found row above; this one pins the status too.
    expect(planOffered(err(500, 'unknown_agent'))).toBe(true);
  });
});

describe('useClaudePlan', () => {
  beforeEach(() => {
    boot();
    setTarget(A);
  });

  it('reads the computer in the realm named, once, and offers the plan when the agent lists Claude Code', async () => {
    const read = vi.fn<PlanRead>(() => Promise.resolve(report([CLAUDE])));
    const h = renderHook(({ realm }) => useClaudePlan(A, realm, { read }), { initialProps: { realm: 'global' } });
    // Not offered until the read answers.
    expect(h.result.current).toBe(false);
    await waitFor(() => expect(h.result.current).toBe(true));
    expect(read).toHaveBeenCalledTimes(1);
    expect(read.mock.calls[0]![0]).toBe(A);
    expect(read.mock.calls[0]![2]).toBe('global');
    h.rerender({ realm: 'global' });
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('no computer or no realm: nothing is asked, nothing is offered', async () => {
    const read = vi.fn<PlanRead>(() => Promise.resolve(report([CLAUDE])));
    const a = renderHook(() => useClaudePlan(null, 'global', { read }));
    const b = renderHook(() => useClaudePlan(A, null, { read }));
    await act(async () => { await Promise.resolve(); });
    expect(a.result.current).toBe(false);
    expect(b.result.current).toBe(false);
    expect(read).not.toHaveBeenCalled();
  });

  it.each([
    ['an agent with no Claude Code', err(404, 'unknown_agent'), false],
    ['a realm the agent does not serve', err(404, 'not_found'), true],
    ['a read refused before it was sent', err(0, 'realm_refused', 'not_sent'), false],
    ['a read whose context ended', err(0, '', 'stale'), false],
  ] as const)('%s', async (_n, answer, want) => {
    const read = vi.fn<PlanRead>(() => Promise.resolve(answer));
    const h = renderHook(() => useClaudePlan(A, 'global', { read }));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(read).toHaveBeenCalledTimes(1);
    expect(h.result.current).toBe(want);
  });

  it.each([
    ['nobody signed in yet', report([CLAUDE, { ...CLAUDE, name: 'antigravity' }]), { claude: 'signedOut', antigravity: 'setup' }],
    ['an agent that knows no Google account', report([CLAUDE]), { claude: 'signedOut', antigravity: 'unavailable' }],
    ['an agent without either', err(404, 'unknown_agent'), { claude: 'unavailable', antigravity: 'unavailable' }],
    ['a read that failed', err(503, 'unavailable', 'pending'), { claude: 'unknown', antigravity: 'unknown' }],
  ] as const)('the accounts of a list always have both, first as being read (%s)', async (_n, answer, want) => {
    const read = vi.fn<PlanRead>(() => Promise.resolve(answer));
    const h = renderHook(() => useClaudePlan(A, 'global', { read, accounts: true }));
    expect(h.result.current).toEqual({ claude: 'checking', antigravity: 'checking' });
    await waitFor(() => expect(h.result.current).toEqual(want));
  });

  it('signed in here a moment ago: the account of a list reads signed in, whatever a read says that does not know of it yet', async () => {
    plan.endPlanJobs();
    const OUT = { ...CLAUDE, installed: true, install_state: 'ok', logged_in: 'logged_out', enabled: true, startable: true };
    onFetch((c) => (new URL(c.url, 'https://base.test').pathname.endsWith('/acp/agents') ? { status: 200, body: { status: 'ok', report: { agents: [{ ...OUT, logged_in: 'logged_in' }] } } } : { status: 200, body: {} }));
    const job = plan.planJob({ target: A, realm: 'global' }, 'claude');
    act(() => job.start());
    await waitFor(() => expect(job.view().at).toBe('done'));
    const read = vi.fn<PlanRead>(() => Promise.resolve(report([OUT])));
    const h = renderHook(() => useClaudePlan(A, 'global', { read, accounts: true }));
    await waitFor(() => expect(h.result.current).toMatchObject({ claude: 'signedIn' }));
    act(() => plan.endPlanJobs());
  });

  it('another realm is another read; the earlier realm\'s late answer changes nothing', async () => {
    const R1 = 'a'.repeat(24);
    let first: (r: Settled) => void = () => undefined;
    const read = vi.fn<PlanRead>((_t, _c, realm) => (realm === 'global' ? new Promise<Settled>((res) => { first = res; }) : Promise.resolve(err(404, 'unknown_agent'))));
    const h = renderHook(({ realm }) => useClaudePlan(A, realm, { read }), { initialProps: { realm: 'global' } });
    h.rerender({ realm: R1 });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(read.mock.calls.map((c) => c[2])).toEqual(['global', R1]);
    expect(h.result.current).toBe(false);
    await act(async () => { first(report([CLAUDE])); await Promise.resolve(); });
    expect(h.result.current).toBe(false);
  });

  it('a realm switch (a new generation) reads again, and the old generation\'s answer is not shown meanwhile', async () => {
    const answers: Settled[] = [report([CLAUDE]), err(404, 'unknown_agent')];
    const read = vi.fn<PlanRead>(() => Promise.resolve(answers.shift()!));
    const h = renderHook(() => useClaudePlan(A, 'global', { read }));
    await waitFor(() => expect(h.result.current).toBe(true));
    act(() => { bump('switch'); });
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    await act(async () => { await Promise.resolve(); });
    expect(h.result.current).toBe(false);
  });
});
