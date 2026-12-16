// Vitest: a Bot on Antigravity. Its own conversation (Runs on: `delegated_agent` on the Bot, `session_delegated_agent` in the
// view) and its delegated helpers (`worker_delegated_agent`): what a read says, the PATCH a form sends (an agent change sends the
// agent and the model the form holds, so a stored model of the other agent is never left behind: the agent refuses that with
// 422 model_unavailable), the policy after a save, the save proof, and Antigravity's set on the Bot's computer.
import { describe, expect, it } from 'vitest';
import { leadKept, leadOf, withAgy, type Workers } from './data';
import { agyFailKeys, claudeFailOf, leadAfter, leadAgentWaiting, leadDiffersFromNow, leadModelWaiting, leadWaiting, leadDirty, leadFormOf, leadPatch, leadRefusalKey, workersAfter, workersDirty, workersFormOf, workersPatch, workersRefusalKey } from './logic';
import { BOT_PROOFS } from './parts/proofs';

describe('leadOf: the Bot\'s delegated agent', () => {
  it('absent, empty or claude is Claude Code (no field); antigravity is Antigravity', () => {
    for (const da of [undefined, null, '', 'claude']) expect(leadOf({ backend: 'acp', delegated_model: 'haiku', delegated_agent: da })).toEqual({ backend: 'acp', delegatedModel: 'haiku', sessionBackend: null });
    expect(leadOf({ backend: 'acp', delegated_model: 'gemini-3-pro', delegated_agent: 'antigravity' })).toEqual({ backend: 'acp', delegatedModel: 'gemini-3-pro', sessionBackend: null, delegatedAgent: 'antigravity' });
  });
  it('the current conversation\'s agent, only beside a conversation on a delegated agent', () => {
    expect(leadOf({ backend: 'acp', delegated_agent: 'antigravity', session_backend: 'acp', session_id: 's-1', session_delegated_agent: 'antigravity' })).toMatchObject({ sessionBackend: 'acp', sessionAgent: 'antigravity' });
    expect(leadOf({ backend: 'acp', session_backend: 'acp', session_id: 's-1', session_delegated_agent: 'claude' })).not.toHaveProperty('sessionAgent');
  });
  it('a value outside the contract is unreadable', () => {
    for (const b of [{ delegated_agent: 'codex' }, { delegated_agent: 1 }, { session_delegated_agent: 'antigravity' }, { session_delegated_agent: 'gemini', session_backend: 'acp', session_id: 's' }]) expect(leadOf(b), JSON.stringify(b)).toBeUndefined();
  });
});

describe('Runs on: the PATCH for an agent change', () => {
  const claude = { backend: 'acp' as const, delegatedModel: 'haiku', sessionBackend: null };
  const agy = { ...claude, delegatedModel: 'gemini-3-pro', delegatedAgent: 'antigravity' as const };
  it('a Claude Code Bot is read into a form with no agent (unchanged), an Antigravity one with it', () => {
    expect(leadFormOf(claude)).toEqual({ backend: 'acp', model: 'haiku' });
    expect(leadFormOf(agy)).toEqual({ backend: 'acp', model: 'gemini-3-pro', agent: 'antigravity' });
  });
  it('to Antigravity: the agent and the model the form holds (the default clears the stored Claude model)', () => {
    const f = { backend: 'acp' as const, model: '', agent: 'antigravity' as const };
    expect(leadDirty(f, claude)).toBe(true);
    expect(leadPatch(f, claude)).toEqual({ delegated_agent: 'antigravity', delegated_model: '' });
    expect(leadPatch({ ...f, model: 'gemini-3-pro' }, claude)).toEqual({ delegated_agent: 'antigravity', delegated_model: 'gemini-3-pro' });
    expect(leadAfter(f, claude)).toEqual({ backend: 'acp', delegatedModel: '', sessionBackend: null, delegatedAgent: 'antigravity' });
  });
  it('back to Claude Code names claude; from Hoody AI models the backend goes with it', () => {
    expect(leadPatch({ backend: 'acp', model: '' }, agy)).toEqual({ delegated_agent: 'claude', delegated_model: '' });
    const llm = { backend: 'llm' as const, delegatedModel: '', sessionBackend: null };
    expect(leadPatch({ backend: 'acp', model: '', agent: 'antigravity' }, llm)).toEqual({ backend: 'acp', delegated_agent: 'antigravity' });
  });
  it('nothing about the agent is sent when it did not change, nor when Hoody AI models are chosen', () => {
    expect(leadPatch(leadFormOf(agy), agy)).toEqual({});
    expect(leadPatch({ backend: 'llm', model: 'gemini-3-pro', agent: 'antigravity' }, agy)).toEqual({ backend: 'llm' });
    expect(leadPatch({ backend: 'acp', model: 'sonnet' }, claude)).toEqual({ delegated_model: 'sonnet' });
  });
  it('the answer keeps the agent only when it says so; a model of the other agent has its own words', () => {
    expect(leadKept({ backend: 'acp', delegated_agent: 'antigravity' }, { delegated_agent: 'antigravity' })).toBe(true);
    expect(leadKept({ backend: 'acp' }, { delegated_agent: 'antigravity' })).toBe(false);
    expect(leadKept({ backend: 'acp' }, { delegated_agent: 'claude' })).toBe(true);
    expect(leadRefusalKey('model_unavailable', { field: 'delegated_model', reason: 'not_antigravity' })).toBe('runs.refused.agentModel');
    // not_claude keeps Claude Code's own words (a model that is not Claude's).
    expect(leadRefusalKey('model_unavailable', { field: 'delegated_model', reason: 'not_claude' })).toBe('runs.refused.model');
    expect(leadRefusalKey('model_unavailable', { field: 'delegated_model' })).toBe('runs.refused.model');
    expect(leadRefusalKey('model_unavailable', { field: 'delegated_model', reason: 'catalogue_unknown' })).toBe('runs.refused.catalogue');
    expect(leadRefusalKey('unsupported_setting', { field: 'delegated_agent', reason: 'lead_not_qualified' })).toBe('runs.refused.notQualified');
  });
});

describe('Helpers on Antigravity', () => {
  const base: Workers = { known: true, backend: 'acp', allowed: ['llm', 'acp'], agent: 'claude', model: 'claude-sonnet-5-5', options: { model: '', thinking: '', effort: 'high' } };
  it('a Claude Code policy reads into a form with no agent; an Antigravity one with it', () => {
    expect(workersFormOf(base)).not.toHaveProperty('agent');
    expect(workersFormOf({ ...base, agent: 'antigravity' }).agent).toBe('antigravity');
  });
  it('to Antigravity: the agent with the cleared model and effort the form holds', () => {
    const f = { ...workersFormOf(base), agent: 'antigravity' as const, model: '', effort: '' as const };
    expect(workersDirty(f, base)).toBe(true);
    expect(workersPatch(f, base)).toEqual({ worker_delegated_agent: 'antigravity', worker_delegated_model: '', worker_delegated_effort: '' });
    expect(workersAfter(f, base)).toMatchObject({ agent: 'antigravity', model: '' });
  });
  it('an agent change alone still clears a stored model of the other agent', () => {
    const f = { ...workersFormOf(base), agent: 'antigravity' as const };
    expect(workersPatch(f, base)).toMatchObject({ worker_delegated_agent: 'antigravity', worker_delegated_model: 'claude-sonnet-5-5' });
    const empty = { ...base, model: '' };
    expect(workersPatch({ ...workersFormOf(empty), agent: 'antigravity' }, empty)).toEqual({ worker_delegated_agent: 'antigravity' });
  });
  it('Claude Code is unchanged: an empty agent is named claude only with another change', () => {
    const none = { ...base, agent: '' };
    expect(workersPatch(workersFormOf(none), none)).toEqual({});
    expect(workersPatch({ ...workersFormOf(none), model: 'opus' }, none)).toEqual({ worker_delegated_model: 'opus', worker_delegated_agent: 'claude' });
    const agy = { ...base, agent: 'antigravity', model: 'gemini-3-pro' };
    expect(workersPatch({ ...workersFormOf(agy), model: 'gemini-3-flash' }, agy)).toEqual({ worker_delegated_model: 'gemini-3-flash' });
  });
  it('a model of the other agent has its own words', () => {
    expect(workersRefusalKey('model_unavailable', { field: 'worker_delegated_model', reason: 'not_antigravity' })).toBe('workers.refused.agentModel');
    expect(workersRefusalKey('model_unavailable', { field: 'worker_delegated_model', reason: 'not_claude' })).toBe('workers.refused.model');
  });
  it('a refused agent is named as the agent the form sent, never Claude Code for Antigravity', () => {
    expect(workersRefusalKey('bad_request', { field: 'worker_delegated_agent' }, 'antigravity')).toBe('workers.refused.worker_delegated_agent.agy');
    expect(workersRefusalKey('bad_request', { field: 'worker_delegated_agent' })).toBe('workers.refused.worker_delegated_agent');
    expect(workersRefusalKey('bad_request', { field: 'worker_delegated_agent' }, 'claude')).toBe('workers.refused.worker_delegated_agent');
  });
});

describe('save proof: the Bot\'s delegated agent', () => {
  it('the save records the agent it sent, and only then', () => {
    const id = BOT_PROOFS.saveSettings.identity({ botKey: 'c1/r/b', uid: 'u', revision: 4, patch: { delegated_agent: 'antigravity' } }) as Record<string, unknown>;
    expect(id.leadAgent).toBe('antigravity');
    const none = BOT_PROOFS.saveSettings.identity({ botKey: 'c1/r/b', uid: 'u', revision: 4, patch: { backend: 'acp' } }) as Record<string, unknown>;
    expect('leadAgent' in none).toBe(false);
  });
});

describe('withAgy: Antigravity on the Bot\'s computer beside Claude Code', () => {
  const claudeRow = { name: 'claude', installed: true, logged_in: 'logged_in', enabled: true, startable: true };
  const agyRow = { name: 'antigravity', installed: true, logged_in: 'logged_in', enabled: true, startable: true };
  it('no Antigravity row, or an answer that cannot be read: Claude Code\'s set alone', () => {
    expect(withAgy({ status: 'ok', report: { agents: [claudeRow] } })).not.toHaveProperty('agy');
    expect(withAgy({ claude_code: { models: [] } })).not.toHaveProperty('agy');
  });
  it('its row and models; not installed is offered as absent (helpers may run elsewhere; the form says what it needs)', () => {
    const s = withAgy({ status: 'ok', report: { agents: [claudeRow, agyRow] }, antigravity: { models: [{ id: 'gemini-3-pro', display_name: 'Gemini 3 Pro' }], efforts: ['high'], tier: null, quota: null, importable: false } });
    expect(s.agy).toEqual({ state: 'ready', models: [{ id: 'gemini-3-pro', label: 'Gemini 3 Pro' }], efforts: ['high'], signedOut: false });
    expect(withAgy({ status: 'ok', report: { agents: [{ ...agyRow, enabled: false }] } }).agy).toEqual({ state: 'setup', models: null, efforts: [], signedOut: false });
    expect(withAgy({ status: 'ok', report: { agents: [{ ...agyRow, installed: false, startable: false, enabled: false }] } }).agy).toEqual({ state: 'absent', models: null, efforts: [], signedOut: false });
  });
});

describe('Bot Settings: a switch between delegated agents waits for a restart', () => {
  const now = (agent?: 'antigravity') => ({ sessionId: 's-1', sessionModel: null, lead: { backend: 'acp' as const, delegatedModel: '', sessionBackend: 'acp' as const, ...(agent ? { sessionAgent: agent } : {}) } });
  it('Claude Code now, Antigravity saved with its default model: pending, and the restart is kept', () => {
    const bot = now();
    const saved = { ...bot.lead, delegatedAgent: 'antigravity' as const };
    const b = { ...bot, lead: saved };
    expect(leadWaiting(b)).toBeNull();
    expect(leadAgentWaiting(b)).toBe('antigravity');
    expect(leadModelWaiting(b)).toBeNull();
    expect(leadDiffersFromNow(bot, saved)).toBe(true);
  });
  it('Antigravity now, Claude Code saved: pending the other way; the same agent with the default model is not', () => {
    const bot = now('antigravity');
    const saved = { backend: 'acp' as const, delegatedModel: '', sessionBackend: 'acp' as const };
    expect(leadAgentWaiting({ ...bot, lead: { ...saved, sessionAgent: 'antigravity' as const } })).toBe('claude');
    expect(leadDiffersFromNow(bot, saved)).toBe(true);
    const same = { ...bot.lead, delegatedAgent: 'antigravity' as const };
    expect(leadAgentWaiting({ ...bot, lead: same })).toBeNull();
    expect(leadDiffersFromNow(bot, same)).toBe(false);
    expect(leadAgentWaiting(now())).toBeNull();
  });
});

describe('Activity: an Antigravity lead conversation\'s failures in Antigravity\'s words', () => {
  it('a sign-in failure says sign Antigravity in, never claude auth login', () => {
    const f = claudeFailOf('auth', true)!;
    expect(agyFailKeys(f)).toEqual({ cause: 'log.agy.cause.auth', next: 'log.agy.next.login' });
    expect(agyFailKeys(claudeFailOf('acp_stalled', true)!)).toEqual({ cause: 'log.agy.cause.auth', next: 'log.agy.next.login' });
  });
  it('every Claude Code code maps to an Antigravity key (none of Claude Code\'s own words)', () => {
    for (const c of ['budget', 'rate_limit', 'child_lost', 'claude_changed', 'claude_version_unreadable', 'step_hold_missing', 'prompt_replace_incapable', 'context_overflow']) {
      const k = agyFailKeys(claudeFailOf(c, true)!);
      expect(k.cause, c).toMatch(/^log\.agy\.cause\./);
      expect(k.next, c).toMatch(/^log\.(agy\.next\.|claude\.next\.(again|checkFirst)$)/);
    }
    expect(agyFailKeys(claudeFailOf('rate_limit', true)!).next).toBe('log.agy.next.wait');
  });
});

