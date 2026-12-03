// Vitest: Runs on saves and reads. A lost Runs on save is settled by a fresh view of the same Bot at a
// newer revision showing what it sent (PROVES.saveSettings); an answer that dropped the fields it sent is never a save (leadKept,
// saveSettingsSend, createBotFlow); a lost Claude Code process asks to check the prompt's effects first; a model-only save waits for a
// restart; a stored agent-syntax model is never judged; a bot_backend row or a Claude Code envelope the Hub cannot read is unknown.
import { answers, bootFixtureCore, reply } from '@core';
import { describe, expect, it } from 'vitest';
import { claudeHereOf, createBotFlow, holdView, IDENTITIES, leadCapOf, leadKept, PROVES, registerTargets, ROUTES, saveSettingsSend, viewOf, type BotView, type Lead } from './data';
import { claudeFailOf, claudeModelKey, leadDiffersFromNow, leadModelNow, leadModelWaiting } from './logic';
import { rawViewOk } from './parts/proofs';
import { claudeModelOk, runsOnProblem } from './parts/RunsOn';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const KEY = `c1~${R1}~chief`;
const rawView = (over: Record<string, unknown> = {}) => ({
  id: 'chief', uid: 'u-chief', name: 'Chief', role: '', instructions: '', model: 'p/a', yolo: false, turn_running: false, revision: 7,
  guardrail_check: 'strict', guardrails: '', allowed_computers: [], allowed_agents: [], pending_gate: null, session_id: 's-1', ...over,
});
// The view read as its select answers it (data.ts `view`: the page's view plus the raw check's `ok`).
const viewAnswer = (raw: Record<string, unknown>) => ({ [KEY]: { ...viewOf(raw, KEY), ok: rawViewOk(raw) } });

describe('a lost Runs on save is settled by a fresh view of the same Bot', () => {
  const vars = { botKey: KEY, uid: 'u-chief', revision: 6, patch: { backend: 'acp', delegated_model: 'haiku' } };
  const identity = IDENTITIES.saveSettings!(vars);
  const proves = (raw: Record<string, unknown>) => PROVES.saveSettings!(identity, [[viewAnswer(raw)]]);

  it('applied: the same Bot (id, uid), a newer revision, the backend and model sent', () => {
    expect(proves(rawView({ backend: 'acp', delegated_model: 'haiku' }))).toBe('applied');
  });

  it('unknown: the old values, the same revision, another uid, or a view that lacks a field the proof reads', () => {
    expect(proves(rawView())).toBeUndefined();
    expect(proves(rawView({ backend: 'acp', delegated_model: 'haiku', revision: 6 }))).toBeUndefined();
    expect(proves(rawView({ backend: 'acp', delegated_model: 'haiku', uid: 'u-other' }))).toBeUndefined();
    expect(proves(rawView({ backend: 'acp', delegated_model: 'haiku', pending_gate: undefined }))).toBeUndefined();
  });

  it('only a Runs on save is judged here; the Auto-approve pill still tells its own save by the identity', () => {
    const behaviour = IDENTITIES.saveSettings!({ ...vars, patch: { name: 'Chief', backend: 'acp' } });
    expect(PROVES.saveSettings!(behaviour, [[viewAnswer(rawView({ backend: 'acp', name: 'Chief' }))]])).toBeUndefined();
    const auto = IDENTITIES.saveSettings!({ botKey: KEY, uid: 'u-chief', revision: 6, patch: { yolo: true } });
    expect(holdView('saveSettings', { botKey: KEY, slot: 'auto' })!.shows(auto)).toBe(true);
    expect(holdView('saveSettings', { botKey: KEY })!.shows(identity)).toBe(true);
  });
});

describe('an answer that does not hold the Runs on fields sent is not a save', () => {
  it('leadKept: the backend and model must be the ones sent (an answer without them reads Hoody AI models)', () => {
    expect(leadKept({ backend: 'acp', delegated_model: 'haiku' }, { backend: 'acp', delegated_model: 'haiku' })).toBe(true);
    expect(leadKept({ id: 'chief' }, { backend: 'acp' })).toBe(false);
    expect(leadKept({ backend: 'acp' }, { backend: 'acp', delegated_model: 'haiku' })).toBe(false);
    expect(leadKept({ id: 'chief' }, { backend: 'llm' })).toBe(true);
  });

  it('saveSettingsSend: a PATCH answered without the fields is leadIgnored; one that holds them is a plain save', async () => {
    registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
    let answer: Record<string, unknown> = rawView();
    bootFixtureCore({ realm: R1, rules: [reply(ROUTES.patch, () => answers.ok(answer))] });
    expect(await saveSettingsSend({ botKey: KEY, uid: 'u-chief', patch: { backend: 'acp' } })).toEqual({ revision: 7, leadIgnored: true });
    answer = rawView({ backend: 'acp' });
    expect(await saveSettingsSend({ botKey: KEY, uid: 'u-chief', patch: { backend: 'acp' } })).toEqual({ revision: 7 });
    // A save that sent no Runs on field is never judged by it.
    answer = rawView();
    expect(await saveSettingsSend({ botKey: KEY, uid: 'u-chief', patch: { name: 'Chief' } })).toEqual({ revision: 7 });
  });

  it('createBotFlow: a Bot asked for on Claude Code made without it stops there (no link, no key)', async () => {
    registerTargets([{ id: 'c1', project_id: 'p-1', server_name: 'srv-c1' }]);
    let linked = 0;
    bootFixtureCore({
      rules: [
        reply(ROUTES.create, () => answers.ok({ id: 'support', realm: 'global', uid: 'u-1' })),
        reply(ROUTES.urlCreate, () => { linked++; return answers.ok({}); }),
      ],
    });
    const r = await createBotFlow({ name: 'Support', computerId: 'c1', model: 'hoody-ai/hoody-free', instructions: '', withLink: true, label: '', yolo: false, claude: { model: 'haiku' } });
    expect(r.state).toBe('runsignored');
    expect(linked).toBe(0);
  });
});

describe('a lost Claude Code process or connection', () => {
  it('asks to check the prompt\'s effects before sending it again, never a plain resend', () => {
    expect(claudeFailOf('child_lost', true)?.next).toBe('checkFirst');
    expect(claudeFailOf('transport_dropped', false)?.next).toBe('checkFirst');
    expect(claudeFailOf('agent_error', true)?.next).toBe('again');
  });
});

describe('now and next after a model-only save', () => {
  const at = (lead: Lead, sessionModel: string | null): Pick<BotView, 'sessionId' | 'lead' | 'sessionModel'> => ({ sessionId: 's-1', lead, sessionModel });
  it('haiku runs, sonnet saved: haiku now, sonnet waits', () => {
    const b = at({ backend: 'acp', delegatedModel: 'sonnet', sessionBackend: 'acp' }, 'haiku');
    expect(leadModelNow(b)).toBe('haiku');
    expect(leadModelWaiting(b)).toBe('sonnet');
  });
  it('the saved model is the running one, or the conversation has not reported one: nothing is said to wait', () => {
    expect(leadModelWaiting(at({ backend: 'acp', delegatedModel: 'haiku', sessionBackend: 'acp' }, 'haiku'))).toBeNull();
    expect(leadModelWaiting(at({ backend: 'acp', delegatedModel: 'haiku', sessionBackend: 'acp' }, null))).toBeNull();
  });
  it('a save back to what the conversation runs differs from nothing; another backend or model does', () => {
    const b = at({ backend: 'acp', delegatedModel: 'haiku', sessionBackend: 'acp' }, 'haiku');
    expect(leadDiffersFromNow(b, { backend: 'acp', delegatedModel: 'haiku', sessionBackend: 'acp' })).toBe(false);
    expect(leadDiffersFromNow(b, { backend: 'llm', delegatedModel: 'haiku', sessionBackend: 'acp' })).toBe(true);
    expect(leadDiffersFromNow(b, { backend: 'acp', delegatedModel: 'sonnet', sessionBackend: 'acp' })).toBe(true);
    expect(leadDiffersFromNow({ ...b, sessionId: null, lead: { backend: 'acp', delegatedModel: 'haiku', sessionBackend: null } }, { backend: 'llm', delegatedModel: '', sessionBackend: null })).toBe(false);
  });
});

describe('a model the Bot already holds is never judged; the agent\'s own syntax is taken', () => {
  it('the anthropic/ form the agent stores is a valid model', () => {
    expect(claudeModelOk('anthropic/claude-sonnet-4-5')).toBe(true);
    expect(claudeModelOk('claude-code/sonnet')).toBe(true);
    expect(claudeModelOk('bad id')).toBe(false);
  });
  it('a held model is not sent, so it never blocks Save; a typed bad one does', () => {
    const held: Lead = { backend: 'llm', delegatedModel: 'weird model', sessionBackend: null };
    expect(runsOnProblem({ backend: 'acp', model: 'weird model' }, held)).toBeUndefined();
    expect(runsOnProblem({ backend: 'acp', model: 'bad id' }, held)).toBe('badId');
  });
});

describe('a bot_backend row the Hub cannot read is unknown, never "too old"', () => {
  it('a row without available, or with a non-boolean flag, fails the read', () => {
    expect(() => leadCapOf({ capabilities: [{ name: 'bot_backend', supported: true }] })).toThrow();
    expect(() => leadCapOf({ capabilities: [{ name: 'bot_backend', supported: 'yes', available: true }] })).toThrow();
  });
  it('two bot_backend rows that disagree fail the read; two that agree are read', () => {
    expect(() => leadCapOf({ capabilities: [{ name: 'bot_backend', supported: true, available: true }, { name: 'bot_backend', supported: true, available: false }] })).toThrow();
    expect(leadCapOf({ capabilities: [{ name: 'bot_backend', supported: true, available: true }, { name: 'bot_backend', supported: true, available: true }] })).toBe(true);
  });
});

describe('Claude Code on the computer, from the agent\'s typed install state', () => {
  const env = (row: Record<string, unknown>) => ({ status: 'ok', report: { agents: [{ name: 'claude', ...row }] } });
  it('installed false is not installed, not "set it up"', () => {
    expect(claudeHereOf(env({ installed: false, startable: false, enabled: false })).state).toBe('absent');
    expect(claudeHereOf(env({ installed: true, startable: false, enabled: false })).state).toBe('setup');
    expect(claudeHereOf(env({ installed: true, startable: true, enabled: true })).state).toBe('ready');
  });
  it('an envelope that is not the agent\'s success shape is unknown, never "not installed"', () => {
    expect(claudeHereOf({ status: 'error', report: { agents: [] } }).state).toBe('unknown');
    expect(claudeHereOf({ report: { agents: [] } }).state).toBe('unknown');
    expect(claudeHereOf({ status: 'ok', report: { agents: [{ installed: true }] } }).state).toBe('unknown');
  });
});

describe('models compared as the agent does; an unreported current model stays unknown', () => {
  const at = (lead: Lead, sessionModel: string | null): Pick<BotView, 'sessionId' | 'lead' | 'sessionModel'> => ({ sessionId: 's-1', lead, sessionModel });
  it('claudeModelKey drops the claude-code/ and anthropic/ prefixes', () => {
    expect(claudeModelKey(' anthropic/claude-sonnet-4-5 ')).toBe('claude-sonnet-4-5');
    expect(claudeModelKey('claude-code/anthropic/claude-sonnet-4-5')).toBe('claude-sonnet-4-5');
    expect(claudeModelKey('claude-code/sonnet')).toBe('sonnet');
    expect(claudeModelKey('')).toBe('');
  });
  it('the saved anthropic/ form and the reported short id are the same model: nothing waits', () => {
    const b = at({ backend: 'acp', delegatedModel: 'anthropic/claude-sonnet-4-5', sessionBackend: 'acp' }, 'claude-sonnet-4-5');
    expect(leadModelWaiting(b)).toBeNull();
    expect(leadDiffersFromNow(b, b.lead!)).toBe(false);
  });
  it('an unreported current model is unknown, never the saved one, and a save keeps its restart', () => {
    const b = at({ backend: 'acp', delegatedModel: 'sonnet', sessionBackend: 'acp' }, null);
    expect(leadModelNow(b)).toBeNull();
    expect(leadModelWaiting(b)).toBeNull();
    expect(leadDiffersFromNow(b, b.lead!)).toBe(true);
  });
});

describe('an empty saved model is Claude Code\'s default, which no reported model contradicts', () => {
  const at = (lead: Lead, sessionModel: string | null): Pick<BotView, 'sessionId' | 'lead' | 'sessionModel'> => ({ sessionId: 's-1', lead, sessionModel });
  it('default saved, the conversation reports the configured default (haiku): nothing waits', () => {
    const b = at({ backend: 'acp', delegatedModel: '', sessionBackend: 'acp' }, 'haiku');
    expect(leadModelWaiting(b)).toBeNull();
    expect(leadDiffersFromNow(b, b.lead!)).toBe(false);
    expect(leadModelNow(b)).toBe('haiku');
  });
});

describe('acp_stalled (Claude Code stopped responding)', () => {
  it('is a Claude Code code whose next step is to check the login', () => {
    expect(claudeFailOf('acp_stalled', true)).toEqual({ code: 'acp_stalled', next: 'login' });
    expect(claudeFailOf('acp_stalled', false)?.next).toBe('login');
  });
});
