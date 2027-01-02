// Vitest: Runs on, the Bot's own backend (capability bot_backend). What a Bot read says it runs on (leadOf: backend and
// delegated_model only when set, session_backend only while the current conversation runs on Claude Code), whether the computer's
// agent offers it (leadCapOf), the PATCH a form sends (only the keys that changed), what waits for a restart, a refusal's words,
// and the Claude Code failure of a Bot's [error] row, read from its typed error_code only (capability bot_row_error_code), never
// from the agent's sentence.
import { describe, expect, it } from 'vitest';
import { leadCapOf, leadOf, logOf } from './data';
import { CLAUDE_FAIL_CODES, CLAUDE_SHARED_CODES, claudeFailOf, leadDirty, leadFormOf, leadNow, leadPatch, leadRefusalKey, leadWaiting } from './logic';

const LLM = { backend: 'llm', delegatedModel: '', sessionBackend: null } as const;

describe('leadOf: what a Bot read says it runs on', () => {
  it('a read that names no backend is Hoody AI models (the default), with no model and no Claude Code conversation', () => {
    expect(leadOf({ id: 'chief' })).toEqual(LLM);
    expect(leadOf({ id: 'chief', backend: null, delegated_model: null })).toEqual(LLM);
  });

  it('Claude Code with its model, and the conversation it holds on Claude Code', () => {
    expect(leadOf({ backend: 'acp', delegated_model: 'haiku', session_backend: 'acp', session_id: 's-1' })).toEqual({ backend: 'acp', delegatedModel: 'haiku', sessionBackend: 'acp' });
    // Saved back to Hoody AI models while the conversation still runs on Claude Code (applies after a restart).
    expect(leadOf({ backend: 'llm', delegated_model: 'haiku', session_backend: 'acp', session_id: 's-1' })).toEqual({ backend: 'llm', delegatedModel: 'haiku', sessionBackend: 'acp' });
  });

  it('a value outside the contract is unreadable, never a guess', () => {
    for (const b of [{ backend: 'claude' }, { backend: 1 }, { delegated_model: 7 }, { session_backend: 'llm', session_id: 's' }, { session_backend: 'acp' }, { session_backend: 'acp', session_id: '' }]) {
      expect(leadOf(b), JSON.stringify(b)).toBeUndefined();
    }
  });
});

describe('leadCapOf: whether the computer\'s agent runs a Bot on Claude Code', () => {
  it('only a bot_backend that is supported and available', () => {
    expect(leadCapOf({ capabilities: [{ name: 'bot_backend', supported: true, available: true }] })).toBe(true);
    expect(leadCapOf({ capabilities: [{ name: 'bot_backend', supported: true, available: false }] })).toBe(false);
    expect(leadCapOf({ capabilities: [{ name: 'bot_expect', supported: true, available: true }] })).toBe(false);
    expect(leadCapOf({ capabilities: [] })).toBe(false);
  });

  it('an answer with no capability list is no answer (the read fails and stays unknown)', () => {
    expect(leadCapOf({ capabilities: [] })).toBe(false);
    expect(() => leadCapOf({ version: '1' })).toThrow();
    expect(() => leadCapOf(null)).toThrow();
  });
});

describe('the Runs on form', () => {
  const acp = { backend: 'acp', delegatedModel: 'haiku', sessionBackend: null } as const;

  it('an untouched form sends nothing', () => {
    expect(leadPatch(leadFormOf(LLM), LLM)).toEqual({});
    expect(leadPatch(leadFormOf(acp), acp)).toEqual({});
    expect(leadDirty(leadFormOf(acp), acp)).toBe(false);
  });

  it('Claude Code with no model sends only the backend; a model adds delegated_model', () => {
    expect(leadPatch({ backend: 'acp', model: '' }, LLM)).toEqual({ backend: 'acp' });
    expect(leadPatch({ backend: 'acp', model: ' haiku ' }, LLM)).toEqual({ backend: 'acp', delegated_model: 'haiku' });
  });

  it('a new model alone sends only the model; clearing it sends "" (Claude Code\'s default)', () => {
    expect(leadPatch({ backend: 'acp', model: 'sonnet' }, acp)).toEqual({ delegated_model: 'sonnet' });
    expect(leadPatch({ backend: 'acp', model: '' }, acp)).toEqual({ delegated_model: '' });
  });

  it('back to Hoody AI models sends only the backend and keeps the Claude model', () => {
    expect(leadPatch({ backend: 'llm', model: 'haiku' }, acp)).toEqual({ backend: 'llm' });
    expect(leadPatch({ backend: 'llm', model: 'other' }, acp)).toEqual({ backend: 'llm' });
    // A model typed while Hoody AI models stays chosen is not a change.
    expect(leadDirty({ backend: 'llm', model: 'x' }, LLM)).toBe(false);
  });

  it('a Bot whose view cannot be read sends nothing', () => {
    expect(leadPatch({ backend: 'acp', model: 'haiku' }, undefined)).toEqual({});
  });
});

describe('now and after a restart', () => {
  it('what the conversation runs on now: Claude Code by the view, Hoody AI models for any other conversation, nothing without one', () => {
    expect(leadNow({ sessionId: 's', lead: { ...LLM, sessionBackend: 'acp' } })).toBe('acp');
    expect(leadNow({ sessionId: 's', lead: LLM })).toBe('llm');
    expect(leadNow({ sessionId: null, lead: LLM })).toBeNull();
    expect(leadNow({ sessionId: 's', lead: undefined })).toBeNull();
  });

  it('a switch waits only when the saved backend differs from the conversation\'s', () => {
    expect(leadWaiting({ sessionId: 's', lead: { backend: 'acp', delegatedModel: '', sessionBackend: null } })).toBe('acp');
    expect(leadWaiting({ sessionId: 's', lead: { backend: 'llm', delegatedModel: 'haiku', sessionBackend: 'acp' } })).toBe('llm');
    expect(leadWaiting({ sessionId: 's', lead: { backend: 'acp', delegatedModel: '', sessionBackend: 'acp' } })).toBeNull();
    // No conversation yet: the next message opens one on the saved choice.
    expect(leadWaiting({ sessionId: null, lead: { backend: 'acp', delegatedModel: '', sessionBackend: null } })).toBeNull();
  });
});

describe('a refused Runs on save', () => {
  it('is worded by the agent\'s code and the field it names', () => {
    expect(leadRefusalKey('model_unavailable', { field: 'delegated_model', reason: 'not_claude' })).toBe('runs.refused.model');
    expect(leadRefusalKey('bad_request', { field: 'delegated_model' })).toBe('runs.refused.model');
    expect(leadRefusalKey('bad_request', { field: 'backend' })).toBe('runs.refused.backend');
    expect(leadRefusalKey('bad_request', { field: 'name' })).toBe('runs.refused.generic');
    expect(leadRefusalKey('model_unavailable', undefined)).toBe('runs.refused.generic');
  });
});

// The agent's row, as the agent writes it: "[error] The Bot's turn stopped on an error (<cause>), so <what> was not carried out; <done>. <next>".
const sentence = "[error] The Bot's turn stopped on an error (Claude Code is not logged in on the machine that runs it), so what you asked was not carried out; anything it did earlier in this turn (an answered gate, a message to a delegate) may have gone through: check before repeating it. Log Claude Code in on the computer that runs it (claude auth login there), then send it again.";

describe('claudeFailOf: the Claude Code failure of a Bot\'s [error] row, by its error_code', () => {
  it('every Claude Code code is worded on a row of the Bot\'s current Claude Code conversation', () => {
    for (const code of CLAUDE_FAIL_CODES) expect(claudeFailOf(code, true)?.code, code).toBe(code);
  });

  it('a code only Claude Code ends a turn with is Claude Code\'s on any row; a code a native turn shares only on the Claude Code conversation', () => {
    for (const code of CLAUDE_FAIL_CODES) {
      expect(claudeFailOf(code, false)?.code ?? null, code).toBe(CLAUDE_SHARED_CODES.has(code) ? null : code);
    }
    expect([...CLAUDE_SHARED_CODES].sort()).toEqual(['auth', 'context_overflow', 'rate_limit']);
  });

  it('the next step follows the agent\'s next step', () => {
    const next = (code: string) => claudeFailOf(code, true)?.next;
    expect(next('auth')).toBe('login');
    expect(next('delegated_connect_timeout')).toBe('login');
    for (const c of ['step_limit_unavailable', 'prompt_replace_unavailable', 'system_prompt_empty', 'owned_compaction_unavailable', 'claude_surface_mismatch', 'prompt_replace_incapable', 'delegated_version_unsupported']) expect(next(c), c).toBe('update');
    expect(next('claude_changed')).toBe('changed');
    expect(next('claude_version_unreadable')).toBe('checkRuns');
    expect(next('step_hold_missing')).toBe('updateClaude');
    expect(next('rate_limit')).toBe('wait');
    expect(next('budget')).toBe('again');
    // A lost process or connection: check the prompt's effects first, never a plain resend.
    expect(next('transport_dropped')).toBe('checkFirst');
    expect(next('child_lost')).toBe('checkFirst');
  });

  it('no code, or a native code, is not a Claude Code row (the agent\'s sentence stays)', () => {
    expect(claudeFailOf(undefined, true)).toBeNull();
    expect(claudeFailOf('', true)).toBeNull();
    expect(claudeFailOf('timeout', true)).toBeNull();
    expect(claudeFailOf('spend_cap', true)).toBeNull();
  });
});

describe('the log rows of a Bot on Claude Code', () => {
  const at = '2026-12-02T05:00:00Z';
  it('a compaction row is its own quiet kind; an [error] row keeps its error_code', () => {
    const page = logOf({ items: [
      { seq: 1, role: 'system', kind: 'compaction', text: "[compaction] Claude Code compacted the Bot's conversation on its own during this turn.", at },
      { seq: 2, role: 'system', kind: 'error', text: sentence, at, error_code: 'prompt_replace_incapable' },
    ] });
    const [c, e] = page.rows;
    expect(c?.kind).toBe('compaction');
    expect(e?.kind).toBe('error');
    expect(e?.errorCode).toBe('prompt_replace_incapable');
  });

  it('no phrase fallback: an [error] row without error_code (an older agent) carries none, whatever its sentence says', () => {
    const [e] = logOf({ items: [{ seq: 2, role: 'system', kind: 'error', text: sentence, at }] }).rows;
    expect(e?.errorCode).toBeUndefined();
    expect(claudeFailOf(e?.errorCode, true)).toBeNull();
  });

  it('xAI\'s refusal of a Grok sign-in names the cause; another provider\'s reason leaves the error_code', () => {
    const [grok, other] = logOf({ items: [
      { seq: 1, role: 'system', kind: 'error', text: sentence, at, error_code: 'auth', error_provider: 'xai', error_reason: 'signed_out' },
      { seq: 2, role: 'system', kind: 'error', text: sentence, at, error_code: 'auth', error_provider: 'openai', error_reason: 'signed_out' },
    ] }).rows;
    expect(grok?.errorCode).toBe('grok_signed_out');
    expect(other?.errorCode).toBe('auth');
  });

  it('error_code is read only on [error] rows and only as a code', () => {
    const rows = logOf({ items: [
      { seq: 1, role: 'system', kind: 'note', text: 'x', at, error_code: 'auth' },
      { seq: 2, role: 'system', kind: 'error', text: 'x', at, error_code: 'Not A Code!' },
      { seq: 3, role: 'system', kind: 'error', text: 'x', at, error_code: 7 },
      { seq: 4, role: 'system', kind: 'error', text: 'x', at, error_code: 'claude_changed' },
    ] }).rows;
    expect(rows.map((r) => r.errorCode)).toEqual([undefined, undefined, undefined, 'claude_changed']);
  });
});
