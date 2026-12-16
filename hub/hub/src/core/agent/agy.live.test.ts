// An Antigravity chat (backend_kind acp, delegated_agent antigravity) in Details: it reads as its own backend, its model is
// Antigravity's own (agyModel, never a catalogue spec), its effort reads as any live chat's, and a live model switch sends
// only an Antigravity model id.
import { describe, expect, it, vi } from 'vitest';
import { fixedEffortOf, settingsOf } from './api';
import { agyLiveModelOf, agyLiveSpec, liveOf, sendLive, type LiveApi } from './live';

const row = (over: Record<string, unknown> = {}) => ({ ok: true as const, body: { session: { id: 's1', backend_kind: 'acp', delegated_agent: 'antigravity', delegated_model: 'gemini-3-pro', model: 'hoody/free', cwd: '/home/u', realm: 'global', state: 'idle', effort: 'high', verbosity: 'normal', ...over } } });

describe('an Antigravity chat in Details', () => {
  it('reads as Antigravity: its model is Antigravity\'s own, never a catalogue model', () => {
    const l = liveOf('s1', row());
    expect(l?.fixed.backend).toBe('antigravity');
    expect(l?.model).toBeNull();
    expect(l?.agyModel).toBe('antigravity/gemini-3-pro');
    // No delegated_model: Antigravity's own default. An id it could never name: unknown.
    expect(liveOf('s1', row({ delegated_model: undefined }))?.agyModel).toBe('antigravity');
    expect(liveOf('s1', row({ delegated_model: 'Not An Id' }))?.agyModel).toBeNull();
    expect(liveOf('s1', row({ delegated_model: 'sonnet' }))?.agyModel).toBeNull();
  });
  it('a fresh chat\'s summary (started false) never says which model: unknown, never Antigravity\'s default; nor does a malformed one', () => {
    // The agent's fresh-session summary carries no delegated_model even for a chat created on a picked model.
    expect(liveOf('s1', row({ delegated_model: undefined, started: false }))?.agyModel).toBeNull();
    expect(liveOf('s1', row({ delegated_model: 5 }))?.agyModel).toBeNull();
    expect(liveOf('s1', row({ delegated_model: null }))?.agyModel).toBeNull();
    expect(liveOf('s1', row({ delegated_model: '' }))?.agyModel).toBeNull();
    // A row without the persisted row's required members (cwd, model, realm) cannot say its omission means the default.
    for (const gone of ['cwd', 'model', 'realm']) expect(liveOf('s1', row({ delegated_model: undefined, [gone]: undefined }))?.agyModel, gone).toBeNull();
    expect(liveOf('s1', { ok: true, body: { session: { id: 's1', backend_kind: 'acp', delegated_agent: 'antigravity' } } })?.agyModel).toBeNull();
    // A realm that does not parse ('all', a name) is not the persisted row's realm either.
    for (const realm of ['all', 'Work', '']) expect(liveOf('s1', row({ delegated_model: undefined, realm }))?.agyModel, realm).toBeNull();
    expect(liveOf('s1', row({ delegated_model: undefined, realm: 'aaaaaaaaaaaaaaaaaaaaaaa1' }))?.agyModel).toBe('antigravity');
    // A fresh summary that does name one is read as named.
    expect(liveOf('s1', row({ started: false }))?.agyModel).toBe('antigravity/gemini-3-pro');
  });
  it('its settings name no catalogue model; its effort reads as reported', () => {
    expect(settingsOf('s1', row(), null)).toMatchObject({ backend: 'antigravity', model: null, effort: 'high' });
    expect(settingsOf('s1', row({ effort: undefined, verbosity: 'normal' }), null)).toMatchObject({ effort: '' });
  });
  it('Claude Code and Hoody chats read as before', () => {
    expect(liveOf('s1', row({ delegated_agent: 'claude', delegated_model: 'sonnet' }))).toMatchObject({ model: 'claude-code/sonnet', agyModel: null, fixed: { backend: 'claude_code' } });
    expect(liveOf('s1', row({ backend_kind: 'llm', delegated_agent: undefined }))).toMatchObject({ model: 'hoody/free', agyModel: null, fixed: { backend: 'hoody' } });
    expect(settingsOf('s1', row({ backend_kind: 'llm', delegated_agent: undefined }), null)).toMatchObject({ backend: 'hoody', effort: 'high' });
  });
  it('the spec of an Antigravity model, both ways', () => {
    expect(agyLiveSpec('gemini-3-pro')).toBe('antigravity/gemini-3-pro');
    expect(agyLiveSpec('')).toBe('antigravity');
    expect(agyLiveModelOf('antigravity/gemini-3-pro')).toBe('gemini-3-pro');
    expect(agyLiveModelOf('antigravity')).toBe('');
    for (const bad of ['gemini-3-pro', 'hoody/free', 'claude-code/sonnet', 'antigravity/', 'antigravity/Gemini', 'antigravity/opus', 'antigravity/a b']) expect(agyLiveModelOf(bad), bad).toBeNull();
  });
});

describe('the thinking a chat\'s create fixed (model_settings.thinking wins over a live effort change)', () => {
  it('reads the level, off, nothing fixed, or unknown', () => {
    const ms = (v: unknown) => ({ id: 's1', model_settings: v });
    expect(fixedEffortOf({ id: 's1' })).toBeNull();
    expect(fixedEffortOf(ms(null))).toBeNull();
    expect(fixedEffortOf(ms({}))).toBeNull();
    expect(fixedEffortOf(ms({ max_tokens: 9 }))).toBeNull();
    expect(fixedEffortOf(ms({ thinking: { type: 'enabled' } }))).toBeNull();
    expect(fixedEffortOf(ms({ thinking: { type: 'enabled', effort: 'high' } }))).toBe('high');
    expect(fixedEffortOf(ms({ thinking: { type: 'disabled' } }))).toBe('off');
    for (const bad of ['x', { thinking: 'high' }, { thinking: { type: 'enabled', effort: 'HIGH' } }, { thinking: { type: 'adaptive' } }]) expect(fixedEffortOf(ms(bad)), JSON.stringify(bad)).toBe('unknown');
  });
  it('a chat created with an effort carries it in its settings; one without carries none', () => {
    expect(settingsOf('s1', row({ model_settings: { thinking: { type: 'enabled', effort: 'high' } } }), null)).toMatchObject({ effort: 'high', fixedEffort: 'high' });
    expect(settingsOf('s1', row(), null)).not.toHaveProperty('fixedEffort');
    // Thinking off runs Antigravity's lowest level: shown as Low, still fixed.
    expect(settingsOf('s1', row({ model_settings: { thinking: { type: 'disabled' } } }), null)).toMatchObject({ fixedEffort: 'low' });
    // Claude Code's controls read exactly as they always did: nothing fixed is reported for it.
    expect(settingsOf('s1', row({ delegated_agent: 'claude', delegated_model: 'sonnet', model_settings: { thinking: { type: 'enabled', effort: 'high' } } }), null)).not.toHaveProperty('fixedEffort');
    // A native chat's live effort reads as it did.
    expect(settingsOf('s1', row({ backend_kind: 'llm', delegated_agent: undefined, model_settings: { thinking: { type: 'enabled', effort: 'high' } } }), null)).not.toHaveProperty('fixedEffort');
  });
});

describe('an Antigravity chat\'s live model switch', () => {
  const apiOf = () => {
    const setModel = vi.fn(async () => ({ ok: true as const, body: { status: 'ok', model: 'gemini-3-flash', persisted: true, scope: 'session' } }));
    return { setModel, api: { setModel, setAgent: vi.fn() } as unknown as LiveApi };
  };
  it('sends the Antigravity id itself, once, and reads as sent (the read-back decides it)', async () => {
    const { setModel, api } = apiOf();
    const r = await sendLive(api, 's1', { field: 'model', value: 'antigravity/gemini-3-flash' }, 'antigravity');
    expect(setModel).toHaveBeenCalledTimes(1);
    expect(setModel).toHaveBeenCalledWith('s1', 'gemini-3-flash');
    expect(r).toMatchObject({ state: 'sent', persisted: true, defaultChanged: false, applied: true });
  });
  it('the answer is a receipt only when it names exactly the model sent (bare or prefixed)', async () => {
    const answerWith = (body: Record<string, unknown>) => ({ setModel: vi.fn(async () => ({ ok: true as const, body })), setAgent: vi.fn() }) as unknown as LiveApi;
    const send = (body: Record<string, unknown>) => sendLive(answerWith(body), 's1', { field: 'model', value: 'antigravity/gemini-3-flash' }, 'antigravity');
    const whole = { status: 'ok', model: 'gemini-3-flash', persisted: true, scope: 'session' };
    expect(await send(whole)).toMatchObject({ applied: true });
    expect(await send({ ...whole, model: 'antigravity/gemini-3-flash', persisted: false })).toMatchObject({ applied: true });
    expect(await send({ ...whole, model: 'gemini-3-pro' })).toMatchObject({ applied: false });
    expect(await send({ ...whole, model: 5 })).toMatchObject({ applied: false });
    // Only the whole success answer counts: a bare model echo, or any success field missing or wrong, proves nothing.
    expect(await send({ model: 'gemini-3-flash' })).toMatchObject({ applied: false });
    for (const k of ['status', 'scope', 'persisted'] as const) {
      const { [k]: _gone, ...rest } = whole;
      expect(await send(rest), `no ${k}`).toMatchObject({ applied: false });
    }
    expect(await send({ ...whole, status: 'accepted' })).toMatchObject({ applied: false });
    expect(await send({ ...whole, scope: 'agent' })).toMatchObject({ applied: false });
    expect(await send({ ...whole, persisted: 'yes' })).toMatchObject({ applied: false });
  });
  it('a catalogue model, a Claude Code model, Claude\'s aliases or Antigravity\'s own default are never sent', async () => {
    for (const value of ['hoody/free', 'claude-code/sonnet', 'antigravity/sonnet', 'antigravity', 'gemini-3-pro']) {
      const { setModel, api } = apiOf();
      const r = await sendLive(api, 's1', { field: 'model', value }, 'antigravity');
      expect(r.state, value).toBe('failed');
      expect(setModel).not.toHaveBeenCalled();
    }
  });
  it('an Antigravity spec is never sent for a Claude Code chat', async () => {
    const { setModel, api } = apiOf();
    expect((await sendLive(api, 's1', { field: 'model', value: 'antigravity/gemini-3-flash' }, 'claude_code')).state).toBe('failed');
    expect(setModel).not.toHaveBeenCalled();
  });
});
