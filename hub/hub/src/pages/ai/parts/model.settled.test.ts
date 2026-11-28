// GET /acp/agents as the page reads it (model.ts `settled` with its acp mark), with the agent's real answers: a 404 means
// "Claude Code is not available on this computer" only when the agent's own code is `unknown_agent`. A realm the agent's
// login does not serve answers 404 `not_found`, and a missing route a 404 with no code: both are failed reads (unknown,
// with Try again), so the connect drawer keeps offering the Claude plan. And claudePlanOf, the offer's one rule.
import { describe, expect, it } from 'vitest';
import { SourceError, type SourceErrorKind } from '@core';
import { claudeOf } from '../logic';
import type { ClaudeCode } from '../types';
import { claudePlanOf, settled } from './model';

/** A page read that failed as core's source reports it (SourceError: kind, the answer's code, its status). */
const failed = (kind: SourceErrorKind, code: string | null, status: number | null) => ({ isPending: false, data: undefined, error: new SourceError(kind, code, status) });
const answered = (data: unknown) => ({ isPending: false, data, error: null });
const AGENTS = { status: 'ok', report: { agents: [{ name: 'claude', installed: true, logged_in: 'logged_out', startable: false }] } };

describe('settled(acp): which 404 is "no Claude Code"', () => {
  it.each([
    ['404 unknown_agent, the agent\'s own code', failed('not_found', 'unknown_agent', 404), 'unknown_agent', 'unavailable'],
    ['404 UNKNOWN_AGENT in another case', failed('not_found', 'UNKNOWN_AGENT', 404), 'unknown_agent', 'unavailable'],
    ['404 not_found: a realm the agent\'s login does not serve', failed('not_found', 'not_found', 404), 'not_found', 'unknown'],
    ['404 with no code: a missing route', failed('not_found', null, 404), 'not_found', 'unknown'],
    ['404 with another code', failed('not_found', 'realm_denied', 404), 'not_found', 'unknown'],
  ] as const)('%s', (_n, q, code, state) => {
    const r = settled(q, true);
    expect(r).toMatchObject({ ok: false, err: { kind: 'failed', status: 404, code } });
    expect(claudeOf(r, null).state).toBe(state);
  });

  it('the code is kept only for the Claude Code read: any other read\'s 404 is a plain not_found', () => {
    expect(settled(failed('not_found', 'unknown_agent', 404))).toMatchObject({ ok: false, err: { status: 404, code: 'not_found' } });
  });

  it.each([
    ['403', failed('forbidden', 'forbidden', 403), { kind: 'failed', status: 403, code: 'forbidden' }],
    ['400 invalid_realm', failed('bad_request', 'invalid_realm', 400), { kind: 'failed', status: 0, code: '' }],
    ['a 5xx', failed('server', 'unknown_agent', 503), { kind: 'pending', status: 0, code: '' }],
    ['no answer', failed('network', null, null), { kind: 'pending', status: 0, code: '' }],
  ] as const)('other failures read as before, never as "no Claude Code" (%s)', (_n, q, err) => {
    const r = settled(q, true);
    expect(r).toMatchObject({ ok: false, err });
    expect(claudeOf(r, null).state).toBe('unknown');
  });

  it('a read that has not answered is null; an answer is its body', () => {
    expect(settled({ isPending: true, data: undefined, error: null }, true)).toBeNull();
    expect(settled(answered(AGENTS), true)).toEqual({ ok: true, body: AGENTS });
    expect(claudeOf(settled(answered(AGENTS), true), null).state).toBe('signed_out');
  });
});

describe('claudePlanOf: when "Use your Claude plan" is offered', () => {
  const ON = { computer: { id: 'c1', name: 'atlas' }, realm: 'global' };
  const loads = (claude: 'loading' | 'ok' | 'error') => ({ catalogue: 'ok', defaults: 'ok', accounts: 'ok', claude, checker: 'ok', bots: 'ok' }) as const;
  const state = (s: ClaudeCode['state']): ClaudeCode => ({ ...claudeOf(null, null), state: s });

  it.each(['unknown', 'agent_update', 'check_failed', 'not_installed', 'outdated', 'signed_out', 'sign_in_unknown', 'signed_in'] as const)('Claude Code answered (%s): offered', (s) => {
    expect(claudePlanOf({ ...ON, claude: state(s), loads: loads('ok') })).toBe(true);
  });

  it('the agent says it has no Claude Code: not offered', () => {
    expect(claudePlanOf({ ...ON, claude: state('unavailable'), loads: loads('ok') })).toBe(false);
  });

  it('a realm 404 on the read: a failed read, so still offered (the step shows the read failed, with Try again)', () => {
    const claude = claudeOf(settled(failed('not_found', 'not_found', 404), true), null);
    expect(claudePlanOf({ ...ON, claude, loads: loads('error') })).toBe(true);
  });

  it('the read has not answered yet: offered, so a drawer opened by a link lands on the plan', () => {
    expect(claudePlanOf({ ...ON, claude: null, loads: loads('loading') })).toBe(true);
  });

  it.each([
    ['no realm (the computer is in several, none chosen)', { ...ON, realm: null }, loads('loading')],
    ['no realm, nothing loading', { ...ON, realm: null }, loads('ok')],
    ['no computer', { computer: null, realm: 'global' }, loads('loading')],
    ['no Claude Code state and nothing on its way', ON, loads('ok')],
  ] as const)('%s: nothing is read, nothing is offered', (_n, at, l) => {
    expect(claudePlanOf({ ...at, claude: null, loads: l })).toBe(false);
  });
});
