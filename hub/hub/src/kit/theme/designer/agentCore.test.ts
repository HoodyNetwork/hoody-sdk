// What the dashboard agent's session takes from the Hub (agentCore.ts): a design as a card, through the Hub's own reader,
// with its place and what stands behind its data, up to the preview and Keep; the one realm a chat starts in; the model.
import { describe, expect, it, vi } from 'vitest';
import { capture } from '@core';
import { boot, calls, onFetch, R1, TARGET } from '@core/test/env';
import { registerThemeApply, type KeepDoc } from '@core/themeApply';
import { createFakeThemeApply } from '@core/themeApply.fake';
import { createBody } from '../../../ask/logic';
import { dashboardExamples } from '../v3/examples';
import type { Json } from '../v3/walk';
import { agentDeps, pickedBefore, realmFor, showDesign, type CardWords } from './agentCore';
import { HUB_DESIGNER, HUB_DESIGNER_CAP, type DraftOfSession } from './agentDrafts';
import { keepLive, previewLive, readGate, summarize } from './wiring.live';
import type { WiringCore } from './wiring';

const WORDS: CardWords = { read: readGate, summarize, conform: () => [] };
const SHOP = dashboardExamples()[0]!.doc;
const PC = 'a'.repeat(24);
const design = (o: Partial<DraftOfSession> = {}): DraftOfSession => ({ nr: 1, document: SHOP as DraftOfSession['document'], place: 'beside', bindings: [{ own: 'own-1', computer: PC, path: '/shop/orders', shape: 'values' }], cannot: [], unconnected: [], warnings: [], ...o });
const shown = (o?: Partial<DraftOfSession>) => {
  const r = showDesign(design(o), WORDS);
  if (!r.ok) throw new Error(`refused: ${JSON.stringify(r.detail)}`);
  return r.card;
};

describe('a design as a card', () => {
  it('says where it is shown first; beside Home the menu and the frame are not counted up', () => {
    const beside = shown().summary.map((l) => l.key);
    expect(beside[0]).toBe('place.beside');
    expect(beside.some((k) => k.startsWith('summary.nav') || k.startsWith('summary.shell'))).toBe(false);
    expect(shown({ place: 'home' }).summary.length).toBeGreaterThan(beside.length);
  });
  it('its notes are asked for the place it is shown in', () => {
    const conform = vi.fn<CardWords['conform']>(() => []);
    for (const place of ['home', 'beside', 'screen'] as const) showDesign(design({ place }), { ...WORDS, conform });
    expect(conform.mock.calls.map(([, place]) => place)).toEqual(['home', 'beside', 'screen']);
  });
  it('one the Hub\'s reader refuses is no card, and says at which part', () => {
    const broken = { ...(SHOP as Record<string, Json>), name: 'OpenRouter shop' } as DraftOfSession['document'];
    expect(showDesign(design({ document: broken }), WORDS)).toEqual({ ok: false, detail: { key: 'refusal.word', vars: { path: '/name' } } });
  });
  it('preview and Keep get its place and what stands behind its data', async () => {
    const f = createFakeThemeApply();
    const off = registerThemeApply(f.impl);
    try {
      const { doc } = shown({ place: 'home' });
      previewLive(doc);
      expect(f.current()).not.toBeNull();
      expect(await keepLive(doc)).toBe('kept');
      const kept = (f.calls.find((c) => c.kind === 'keep') as { doc: KeepDoc }).doc;
      expect(kept.place).toBe('home');
      expect(Object.keys(kept.connections ?? {})).toEqual(['own-1']);
    } finally {
      off();
    }
  });
});

describe('where and with what a chat starts', () => {
  it('the realm at the top, else the computer\'s only one; with several none', () => {
    const [a, b] = ['b'.repeat(24), 'c'.repeat(24)];
    expect(realmFor(a!, { realm_ids: [b] })).toBe(a);
    expect(realmFor('all', { realm_ids: [] })).toBe('global');
    expect(realmFor('all', { realm_ids: [b] })).toBe(b);
    expect(realmFor('all', { realm_ids: [a, b] })).toBeNull();
    expect(realmFor('all', undefined)).toBeNull();
  });
  it('Claude Code is started as such, any other model by its name', () => {
    const { runsWith } = agentDeps({} as WiringCore, WORDS);
    expect(runsWith('acme/small')).toEqual({ model: 'acme/small' });
    expect(runsWith('claude-code/claude-sonnet-5-5')).toEqual({ claude: { model: 'claude-code/claude-sonnet-5-5' } });
    expect(runsWith('claude-code')).toEqual({ claude: { model: '' } });
  });
  it('the start takes every model the panel can pick', () => {
    const { runsWith } = agentDeps({} as WiringCore, WORDS);
    for (const [spec, model] of [['acme/small', 'acme/small'], ['claude-code', undefined], ['claude-code/claude-sonnet-5-5', 'claude-code/claude-sonnet-5-5']] as const) {
      const body = createBody('global', PC, { ...runsWith(spec), agent: HUB_DESIGNER, strict: false });
      expect(body, spec).not.toBeNull();
      expect(body?.model, spec).toBe(model);
    }
  });
});

describe('what is read from the agent on the computer', () => {
  const answer: Record<string, unknown> = {};
  const asked = (): string[] => calls.map((c) => new URL(c.url).pathname.replace('/api/v1/agent', ''));
  function agentThere() {
    boot({ realm: R1, target: TARGET });
    for (const k of Object.keys(answer)) delete answer[k];
    onFetch((c) => {
      const p = new URL(c.url).pathname.replace('/api/v1/agent', '');
      return p in answer ? { status: 200, body: answer[p] } : { status: 404, body: { status: 'error', code: 'not_found' } };
    });
    const deps = agentDeps({ nowComputer: () => ({ id: 'c1', name: 'pc', running: true }) } as unknown as WiringCore, WORDS);
    const ctx = capture();
    return { deps, ctx, at: deps.where(ctx)! };
  }

  it('the chat starts on the chosen computer, in the realm at the top', () => {
    expect(agentThere().at).toEqual({ computer: { project: 'p1', id: 'c1', name: 'pc', server: 'sv1' }, realm: R1 });
  });
  it('whether the agent has the designer; no answer is no "no"', async () => {
    const { deps, ctx } = agentThere();
    answer['/version'] = { capabilities: [{ name: HUB_DESIGNER_CAP, supported: true, available: true }] };
    expect(await deps.capable(ctx)).toBe(true);
    answer['/version'] = { capabilities: [{ name: 'session_state', supported: true, available: true }] };
    expect(await deps.capable(ctx)).toBe(false);
    delete answer['/version'];
    await expect(deps.capable(ctx)).rejects.toBeDefined();
  });
  it('the newest chat of the designer, with the model it runs with; other chats and a closed one are passed over', async () => {
    const { deps, ctx, at } = agentThere();
    const row = (id: string, more: object = {}) => ({ id, realm: R1, agent: HUB_DESIGNER, state: 'idle', ...more });
    answer['/sessions'] = { items: [row('s1', { agent: 'build' }), row('s2', { state: 'closed' }), row('s3'), row('s4')] };
    answer['/sessions/s3'] = { status: 'ok', session: row('s3', { model: 'acme/small', effort: 'high' }) };
    expect(await deps.newest(ctx, at)).toEqual({ sid: 's3', spec: 'acme/small', level: 'high' });
    answer['/sessions/s3'] = { status: 'ok', session: row('s3', { backend_kind: 'acp', delegated_agent: 'claude', delegated_model: 'sonnet' }) };
    expect(await deps.newest(ctx, at)).toEqual({ sid: 's3', spec: 'claude-code/sonnet', level: null });
    delete answer['/sessions/s3'];
    expect(await deps.newest(ctx, at)).toEqual({ sid: 's3', spec: null, level: null });
    answer['/sessions'] = { items: [row('s1', { agent: 'build' })] };
    expect(await deps.newest(ctx, at)).toBeNull();
  });
  it('the models: Claude Code only when it is signed in, never Antigravity; marked is the one New chat takes here', async () => {
    const { deps, ctx } = agentThere();
    const usual = async () => (await deps.models(ctx, new AbortController().signal)).filter((m) => m.usual).map((m) => m.spec);
    const specs = async () => (await deps.models(ctx, new AbortController().signal)).map((m) => m.spec);
    const row = (name: string, more: object = {}) => ({ name, installed: true, enabled: true, startable: true, logged_in: 'logged_in', ...more });
    answer['/providers'] = { providers: [{ id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', status: { state: 'ready', via: 'stored_key', methods: ['api_key'], alternatives: {}, output_cap: true, shares_with: [] } }] };
    answer['/models'] = { models: [{ spec: 'hoody-ai/hoody-free' }] };
    answer['/version'] = { capabilities: [{ name: 'acp_default', supported: true, available: true }] };
    answer['/acp/default'] = { delegated_agent: 'claude' };
    answer['/acp/agents'] = { status: 'ok', report: { agents: [row('claude'), row('antigravity')] }, claude_code: { models: [{ id: 'sonnet', label: 'Sonnet' }] } };
    expect((await specs()).filter((s) => /^(claude-code|antigravity)/.test(s))).toEqual(['claude-code', 'claude-code/sonnet']);
    expect(await usual()).toEqual(['claude-code']);
    answer['/acp/default'] = { delegated_agent: '' };
    expect(await usual()).toEqual(['hoody-ai/hoody-free']);
    answer['/acp/default'] = { delegated_agent: 'antigravity' };
    expect(await usual()).toEqual(['hoody-ai/hoody-free']);
    answer['/acp/default'] = { delegated_agent: 'claude' };
    answer['/acp/agents'] = { status: 'ok', report: { agents: [row('claude', { logged_in: 'logged_out' })] } };
    expect(await specs()).toEqual(['hoody-ai/hoody-free']);
    expect(await usual()).toEqual(['hoody-ai/hoody-free']);
  });
  it('the levels a model takes, as the computer lists them, and only from an agent that takes one with a chat', async () => {
    const { deps, ctx } = agentThere();
    const levels = async () => (await deps.models(ctx, new AbortController().signal)).map((m) => [m.spec, m.levels]);
    answer['/providers'] = { providers: [{ id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', status: { state: 'ready', via: 'stored_key', methods: ['api_key'], alternatives: {}, output_cap: true, shares_with: [] } }] };
    answer['/models'] = { models: [{ spec: 'hoody-ai/hoody-free', efforts: ['low', 'high'] }] };
    answer['/acp/agents'] = { status: 'ok', report: { agents: [{ name: 'claude', installed: true, enabled: true, startable: true, logged_in: 'logged_in' }] }, claude_code: { models: [], efforts: ['low', 'max'] } };
    answer['/version'] = { capabilities: [{ name: 'session_effort', supported: true, available: true }] };
    expect(await levels()).toEqual([['hoody-ai/hoody-free', ['low', 'high']], ['claude-code', ['low', 'max']]]);
    answer['/version'] = { capabilities: [] };
    expect(await levels()).toEqual([['hoody-ai/hoody-free', undefined], ['claude-code', undefined]]);
  });
  it('the person\'s own pick on New chat is read as New chat reads it; anything else is no pick', () => {
    expect(pickedBefore({ v: 2, agent: null, approvals: 'default', runsWith: 'claude' })).toBe('claude');
    expect(pickedBefore({ v: 2, agent: null, approvals: 'strict', runsWith: 'antigravity' })).toBe('antigravity');
    for (const raw of [null, 'claude', { runsWith: 'claude' }, { approvals: 'default', runsWith: 'else' }]) expect(pickedBefore(raw)).toBeNull();
  });
  it('the chat\'s record as the agent answers it; null when it was not read', async () => {
    const { deps, ctx, at } = agentThere();
    answer['/sessions/s3/transcript'] = { session_id: 's3', messages: [] };
    expect(await deps.record(ctx, at, 's3')).toEqual({ session_id: 's3', messages: [] });
    expect(await deps.record(ctx, at, 's4')).toBeNull();
    expect(asked().filter((p) => p.endsWith('/transcript'))).toEqual(['/sessions/s3/transcript', '/sessions/s4/transcript']);
  });
});
