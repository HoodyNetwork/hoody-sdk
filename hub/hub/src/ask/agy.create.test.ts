// The chat create for a start on Antigravity (createBody): backend acp with delegated_agent antigravity and its model
// (`antigravity/<id>`, or none for its default) and its thinking level (model_settings thinking effort, or none for its
// default); a model of another kind, an effort Antigravity does not take, or Claude Code beside it, is no body.
import { describe, expect, it } from 'vitest';
import { routes } from './data';
import { createBody } from './logic';

describe('createBody: Antigravity', () => {
  it('a start on Antigravity creates a delegated chat with its agent and model', () => {
    expect(createBody('global', 'c1', { antigravity: { model: 'antigravity/gemini-3-pro' } })).toMatchObject({ backend: 'acp', delegated_agent: 'antigravity', model: 'antigravity/gemini-3-pro' });
    // POST /sessions reads a delegated chat's model from `model` only.
    expect('delegated_model' in createBody('global', 'c1', { antigravity: { model: 'antigravity/gemini-3-pro' } })!).toBe(false);
    const d = createBody('global', 'c1', { antigravity: { model: '' } });
    expect(d).toMatchObject({ backend: 'acp', delegated_agent: 'antigravity' });
    expect(d && ('delegated_model' in d || 'model' in d)).toBe(false);
  });

  it('refuses an Antigravity start with a model of another kind, or beside Claude Code or a Hoody model', () => {
    expect(createBody('global', 'c1', { antigravity: { model: 'claude-code/sonnet' } })).toBeNull();
    expect(createBody('global', 'c1', { antigravity: { model: '' }, claude: { model: '' } })).toBeNull();
    expect(createBody('global', 'c1', { antigravity: { model: '' }, model: 'hoody/free' })).toBeNull();
    // Claude Code's start is unchanged.
    expect(createBody('global', 'c1', { claude: { model: '' } })).toMatchObject({ backend: 'acp', delegated_agent: 'claude' });
  });
});

describe('createBody: Antigravity\'s effort', () => {
  it('a chosen effort rides the create as model_settings thinking effort; none sends no model_settings', () => {
    const b = createBody('global', 'c1', { antigravity: { model: 'antigravity/gemini-3-pro', effort: 'high' } });
    expect(b).toMatchObject({ backend: 'acp', delegated_agent: 'antigravity', model: 'antigravity/gemini-3-pro', model_settings: { thinking: { type: 'enabled', effort: 'high' } } });
    expect(createBody('global', 'c1', { antigravity: { model: '', effort: 'xhigh' } })).toMatchObject({ model_settings: { thinking: { type: 'enabled', effort: 'xhigh' } } });
    expect(createBody('global', 'c1', { antigravity: { model: '' } })).not.toHaveProperty('model_settings');
    // Every field it sends is on the create route's body list, and the dead delegated_model is not.
    for (const k of Object.keys(b!)) expect(routes.create.body).toContain(k);
    expect(routes.create.body).not.toContain('delegated_model');
  });

  it('refuses an effort Antigravity does not take (nothing is built)', () => {
    for (const effort of ['max', '', 'HIGH', 'none']) expect(createBody('global', 'c1', { antigravity: { model: '', effort: effort as never } }), effort).toBeNull();
  });

  it('the create body with no options stays byte for byte as before', () => {
    expect(JSON.stringify(createBody('global', 'c1'))).toBe('{"realm":"global","computer":"c1","tool_mode":"standard","dir_scope":"home","approval":{"mode":"default"},"expected_binding":{"realm":"global","computer":"c1"}}');
  });
});
