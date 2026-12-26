// New chat with Antigravity: Runs with offers it only while it is ready, its model is one the agent lists (or its default),
// and a start hands Antigravity its model.
import { describe, expect, it } from 'vitest';
import { agyOf } from '../logic';
import { agyEffortOf, agyModelOf, agyRunsNote, agySpec, claudeView, FIRST, parseRemembered, preselectOf, startOptsOf } from './logic';
import { planStands } from '@kit';

const row = (over: Record<string, unknown> = {}) => ({ name: 'antigravity', installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true, ...over });
const acp = (r: Record<string, unknown>, info: unknown = { models: [{ id: 'gemini-3-pro', display_name: 'Gemini 3 Pro' }], efforts: ['low', 'high'], tier: null, quota: null, importable: false }) => ({ ok: true as const, body: { status: 'ok', report: { agents: [r] }, antigravity: info } });
const def = (agent: string) => ({ ok: true as const, body: { delegated_agent: agent } });

describe('New chat: Runs with Antigravity', () => {
  it('a remembered Google pick is kept with its model, and what it still needs is said, never a Hoody model in its place', () => {
    const kept = parseRemembered({ v: 2, agent: null, approvals: 'default', runsWith: 'antigravity', model: 'antigravity/gemini-3-pro' });
    expect(kept).toMatchObject({ runsWith: 'antigravity', model: 'antigravity/gemini-3-pro' });
    expect(planStands(agyOf(acp(row()), def('antigravity')))).toBe('ready');
    expect(planStands(agyOf(acp(row({ logged_in: 'logged_out' })), def('')))).toBe('signedOut');
    expect(planStands(agyOf(acp(row({ enabled: false })), def('')))).toBe('off');
    expect(planStands(null)).toBe('unknown');
  });

  it('a model is Antigravity\'s default or one the agent lists, never a typed id', () => {
    const a = agyOf(acp(row()), def(''));
    expect(agySpec('gemini-3-pro')).toBe('antigravity/gemini-3-pro');
    expect(agySpec('')).toBe('');
    expect(agyModelOf('', a)).toBe('');
    expect(agyModelOf('antigravity/gemini-3-pro', a)).toBe('gemini-3-pro');
    expect(agyModelOf('antigravity/gemini-9', a)).toBeNull();
    expect(agyModelOf('claude-code/sonnet', a)).toBeNull();
    // Not read yet: no model is known, only the default.
    expect(agyModelOf('antigravity/gemini-3-pro', agyOf(acp(row(), { models: null, efforts: [], tier: null, quota: null, importable: false }), def('')))).toBeNull();
  });

  it('a start on Antigravity hands the start its model (the ask create test: the create body)', () => {
    const opts = startOptsOf({ agent: { kind: 'general' }, folder: '', approvals: 'default', runsWith: 'antigravity', model: 'antigravity/gemini-3-pro' });
    expect(opts).toMatchObject({ antigravity: { model: 'antigravity/gemini-3-pro' } });
    expect(opts && 'model' in opts).toBe(false);
  });
});

describe('New chat with Antigravity as the realm default', () => {
  it('a first run preselects Antigravity from GET /acp/default, and starts on it once it is ready', () => {
    const a = agyOf(acp(row()), def('antigravity'));
    expect(a.selected).toBe(true);
    const pre = preselectOf(FIRST, false, a.selected);
    expect(pre).toBe('antigravity');
    expect(planStands(a)).toBe('ready');
    expect(startOptsOf({ agent: { kind: 'general' }, folder: '', approvals: 'default', runsWith: pre, model: '' })).toMatchObject({ antigravity: { model: '' } });
  });
  it('Claude Code as the default wins as before; a stored pick is the person\'s; nothing known is Hoody models', () => {
    expect(preselectOf(FIRST, true, false)).toBe('claude');
    expect(preselectOf(FIRST, null, null)).toBe('hoody');
    expect(preselectOf(parseRemembered({ v: 2, agent: null, approvals: 'default', runsWith: 'hoody' }), false, true)).toBe('hoody');
    expect(preselectOf(FIRST, false, agyOf(acp(row()), def('claude')).selected)).toBe('hoody');
  });
});

describe('New chat Options: Antigravity\'s disabled segment always says why', () => {
  it('an Antigravity state that cannot be read says so (with Check again), beside a readable Claude Code', () => {
    const unreadable = agyOf(acp(row({ enabled: 'on' })), def(''));
    const av = claudeView(unreadable, false);
    expect(av).toBe('unknown');
    expect(agyRunsNote('ready', av, true)).toBe('unknown');
    expect(agyRunsNote('notReady', av, true)).toBe('unknown');
    // Claude Code's own unknown band already says the answer could not be read: not said twice.
    expect(agyRunsNote('unknown', av, true)).toBeNull();
    expect(agyRunsNote('ready', claudeView(agyOf(acp(row({ logged_in: 'logged_out' })), def('')), false), true)).toBe('notReady');
    expect(agyRunsNote('ready', 'ready', true)).toBeNull();
    expect(agyRunsNote('ready', av, false)).toBeNull();
  });
});

describe('New chat: how hard Antigravity thinks', () => {
  it('an effort is one the agent lists for Antigravity, else its own default', () => {
    const a = agyOf(acp(row()), def(''));
    expect(agyEffortOf('high', a)).toBe('high');
    expect(agyEffortOf('low', a)).toBe('low');
    // Not listed here (the fixture lists low and high), not one at all, or nothing read: its own default.
    expect(agyEffortOf('medium', a)).toBe('');
    expect(agyEffortOf('max', a)).toBe('');
    expect(agyEffortOf('', a)).toBe('');
    expect(agyEffortOf('high', null)).toBe('');
  });

  it('a start hands Antigravity its effort only when one is picked', () => {
    const c = { agent: { kind: 'general' } as const, folder: '', approvals: 'default' as const, runsWith: 'antigravity' as const, model: 'antigravity/gemini-3-pro' };
    expect(startOptsOf({ ...c, effort: 'high' })).toMatchObject({ antigravity: { model: 'antigravity/gemini-3-pro', effort: 'high' } });
    expect(startOptsOf({ ...c, effort: '' })!.antigravity).toEqual({ model: 'antigravity/gemini-3-pro' });
    expect(startOptsOf(c)!.antigravity).toEqual({ model: 'antigravity/gemini-3-pro' });
    // Another backend never carries it.
    expect(startOptsOf({ ...c, runsWith: 'claude', model: '', effort: 'high' })).toEqual(expect.objectContaining({ claude: { model: '' } }));
    expect(startOptsOf({ ...c, runsWith: 'claude', model: '', effort: 'high' })).not.toHaveProperty('antigravity');
  });
});
