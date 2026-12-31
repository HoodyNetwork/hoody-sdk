// Vitest, AI: Claude as the realm's default model (planDefault.ts): what GET /acp/default says of it, the order of the two
// writes, what is said when the second one is refused, and the Default model row and its chooser on a signed-in Claude.
import { act, cleanup, render, screen, waitFor, within } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Nav from '@kit/nav';
import { setTarget, type Target } from '@core/ctx';
import { boot } from '@core/test/env';
import { readCatalogue, type CatalogueReader } from '@core/providers/read';
import type { Outcome, Settled } from '@core/providers/types';
import { interpolate } from '@kit';
import kit from '@kit/strings.en.json';
import agentStrings from './agents/strings.en.json';
import type * as ToolsData from './agents/toolsData';
import type { Api } from './api';
import { defaults, list, rows } from './logic';
import { AiProvider, type AiCtx } from './parts/ctx';
import { DefaultSection } from './parts/Default';
import { confirmPlanDefault, planDefaultOf, planNameOf, planSpecOf, setPlanDefault } from './planDefault';
import strings from './strings.en.json';

vi.mock('@kit/nav', async (orig) => ({ ...(await orig<typeof Nav>()), useSearchParam: () => [undefined, () => undefined], useGo: () => () => undefined }));
// No top bar here: where an agent's own level would go is not known, and no test of this file sends one (Claude's goes with its model).
vi.mock('./agents/toolsData', async (orig) => ({ ...(await orig<typeof ToolsData>()), useToolsAt: () => null }));

const ok = (body: unknown): Settled<unknown> => ({ ok: true, body });
const no = (over: Partial<Outcome> = {}): Settled<unknown> => ({ ok: false, err: { kind: 'failed', code: 'unexpected', status: 500, retryAfter: null, details: {}, ...over } });
const refused = no({ code: 'forbidden', status: 403 });
const lost = no({ kind: 'pending', status: 0 });
const OPUS = 'claude-opus-5-6';
const FREE = 'hoody-ai/hoody-free';
const acpBody = {
  status: 'ok',
  report: { agents: [{ name: 'claude', installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true, login_verified: true }, { name: 'antigravity', installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true, login_verified: true }] },
  claude_code: { models: [{ id: OPUS, label: 'Opus 5.6' }, { id: 'claude-sonnet-5-6', label: 'Sonnet 5.6' }], efforts: ['low', 'high'] },
  antigravity: { models: [{ id: 'gemini-3-pro', display_name: 'Gemini 3 Pro' }], efforts: ['low', 'medium', 'high'], tier: null, importable: false, quota: null },
};

describe('planDefaultOf', () => {
  it('reads the stored model and effort, and what Claude offers', () => {
    const d = planDefaultOf(ok({ delegated_agent: 'claude', model: OPUS, effort: 'high' }), ok(acpBody));
    expect(d).toMatchObject({ model: OPUS, effort: 'high' });
    expect(d?.models.map((m) => m.id)).toContain(OPUS);
  });
  it('reads a missing field as not known, never as empty', () => {
    expect(planDefaultOf(ok({ delegated_agent: 'claude' }), ok(acpBody))).toBeNull();
    expect(planDefaultOf(ok({ delegated_agent: 'claude', model: OPUS }), ok(acpBody))).toBeNull();
    expect(planDefaultOf(no(), ok(acpBody))).toBeNull();
    expect(planDefaultOf(null, null)).toBeNull();
  });
  it('names a Claude model only while Claude is the default', () => {
    const d = planDefaultOf(ok({ delegated_agent: '', model: '', effort: '' }), ok(acpBody));
    expect(d).not.toBeNull();
    expect(planSpecOf(d, false)).toBeNull();
    const spec = planSpecOf(d && { ...d, model: OPUS }, true);
    expect(planNameOf(spec ?? '', d)).toMatch(/Opus 5.6/);
    expect(planNameOf(FREE, d)).toBeNull();
  });
});

/** The three calls of the change, over one stored state. `model` / `use`: how each write is answered instead of done. */
function agentOf(start: { on?: string; model?: string; effort?: string } = {}, o: { model?: Settled<unknown>; use?: Settled<unknown> } = {}) {
  const at = { delegated_agent: start.on ?? '', model: start.model ?? '', effort: start.effort ?? '' };
  const sent: unknown[][] = [];
  return {
    at, sent,
    acpModelPut: async (...a: [string, 'claude', string, string]) => {
      sent.push(['model', ...a]);
      if (o.model) return o.model;
      at.model = a[2]; at.effort = a[3];
      return ok({});
    },
    acpDefaultPut: async (...a: [string, '' | 'claude' | 'antigravity']) => {
      sent.push(['default', ...a]);
      if (o.use) return o.use;
      at.delegated_agent = a[1];
      return ok({});
    },
    // The agent says '' for both while Hoody's own models are the default.
    acpDefault: async () => ok(at.delegated_agent === '' ? { delegated_agent: '', model: '', effort: '' } : { ...at }),
  };
}

describe('setPlanDefault', () => {
  it('stores the model first, then makes Claude the default, and is saved once both read back', async () => {
    const a = agentOf();
    expect(await setPlanDefault(a, 'work', { v: OPUS, on: false, effort: '' })).toEqual({ state: 'saved' });
    expect(a.sent).toEqual([['model', 'work', 'claude', OPUS, ''], ['default', 'work', 'claude']]);
  });
  it('changes only the model while Claude is the default already, and keeps the stored effort', async () => {
    const a = agentOf({ on: 'claude', model: 'claude-sonnet-5-6', effort: 'high' });
    expect(await setPlanDefault(a, 'work', { v: OPUS, on: true, effort: 'high' })).toEqual({ state: 'saved' });
    expect(a.sent).toEqual([['model', 'work', 'claude', OPUS, 'high']]);
    expect(a.at.effort).toBe('high');
  });
  it('a refused model sends nothing else', async () => {
    const a = agentOf({}, { model: refused });
    expect((await setPlanDefault(a, 'work', { v: OPUS, on: false, effort: '' })).state).toBe('failed');
    expect(a.sent).toHaveLength(1);
    expect(a.at.delegated_agent).toBe('');
  });
  it('a lost model answer never makes Claude the default', async () => {
    const a = agentOf({}, { model: lost });
    expect((await setPlanDefault(a, 'work', { v: OPUS, on: false, effort: '' })).state).toBe('kept');
    expect(a.sent).toHaveLength(1);
  });
  it('a refused second write says that new chats stay as they are', async () => {
    const a = agentOf({}, { use: refused });
    expect((await setPlanDefault(a, 'work', { v: OPUS, on: false, effort: '' })).state).toBe('kept');
  });
  it('another stored model or level is not confirmed, and an older agent never confirms', async () => {
    const sent = { v: OPUS, effort: 'high' };
    expect(await confirmPlanDefault(agentOf({ on: 'claude', model: OPUS, effort: 'high' }), 'work', sent)).toEqual({ state: 'saved' });
    expect(await confirmPlanDefault(agentOf({ on: 'claude', model: OPUS, effort: 'low' }), 'work', sent)).toEqual({ state: 'not_confirmed' });
    expect(await confirmPlanDefault(agentOf({ on: 'claude', model: 'opus', effort: 'high' }), 'work', sent)).toEqual({ state: 'not_confirmed' });
    expect(await confirmPlanDefault({ acpDefault: async () => ok({ delegated_agent: 'claude' }) }, 'work', sent)).toEqual({ state: 'not_confirmed' });
  });
});

const A: Target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } };
const st = (state: string) => ({ state, via: 'stored_key', methods: ['api_key'], alternatives: {}, output_cap: true, shares_with: [] });
const reader = {
  providers: async () => ok({ providers: [{ id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', status: st('ready') }, { id: 'openai', prefix: 'openai/', display_name: 'OpenAI', status: st('ready') }] }),
  models: async () => ok({ models: [{ spec: FREE, display_name: 'Hoody Free' }, { spec: 'openai/gpt-5', display_name: 'GPT-5' },
    // More than fit a short list, all of them ready: only then has the chooser a search.
    ...Array.from({ length: 8 }, (_, i) => ({ spec: `openai/other-${i}`, display_name: `Other ${i}` }))] }),
  auth: async () => ok({ auth: { ready: true, api_key_stored: true } }),
} as unknown as CatalogueReader;

async function mount(world: ReturnType<typeof agentOf>) {
  const snap = await readCatalogue(reader);
  if (snap.state !== 'ok') throw new Error('no snapshot');
  const agents = { agents: [{ name: 'general', model: FREE, is_configured_default: true }, { name: 'bot', model: '' }] };
  const models: unknown[][] = [];
  // `lost`: a model write is done, but neither its answer nor the list read after it arrives.
  const net = { lost: false };
  const api = new Proxy({} as Api, {
    get: (_t, k) => {
      if (k === 'acpModelPut' || k === 'acpDefaultPut' || k === 'acpDefault') return world[k];
      if (k === 'acp') return async () => ok(acpBody);
      if (k === 'agents') return async () => (net.lost ? lost : ok(structuredClone(agents)));
      if (k === 'agentModel') return async (...a: unknown[]) => { models.push(a); agents.agents[0]!.model = a[2] as string; return net.lost ? lost : ok({}); };
      return async () => no();
    },
  });
  const env = { sleep: () => Promise.resolve(), now: () => 0, hidden: () => false, visible: () => Promise.resolve(), newKey: () => 'idem-1', digest: () => Promise.resolve('fp-1'), alive: () => true };
  const tree = () => {
    const on = world.at.delegated_agent === 'claude';
    const agy = world.at.delegated_agent === 'antigravity';
    const m = {
      computer: { id: 'c1', name: 'atlas' }, target: A, realm: 'global', realmIds: ['global'], caps: {},
      cat: snap.value.cat, models: list(snap.value.cat, 'worker', null), named: list(snap.value.cat, 'bot', null), defaults: defaults(rows(agents, 'agents')), bots: [], accounts: [],
      claude: { state: 'signed_in', selected: on, inUse: on }, antigravity: { state: 'signed_in', selected: agy, inUse: agy },
      planDefault: planDefaultOf(ok(on || agy ? { ...world.at } : { delegated_agent: '', model: '', effort: '' }), ok(acpBody)),
      bundle: { snap: snap.value, at: 0, err: null, refreshFailed: false }, readerFor: () => reader,
      loads: { catalogue: 'ok', defaults: 'ok', accounts: 'ok', claude: 'ok', checker: 'ok', bots: 'ok' },
    };
    return <AiProvider value={{ m, api, env, reload: () => again(), connect: vi.fn(), goto: vi.fn() } as unknown as AiCtx}><DefaultSection /></AiProvider>;
  };
  const r = render(tree());
  const again = () => r.rerender(tree());
  return { models, net };
}
const flush = async () => { for (let i = 0; i < 8; i++) await act(async () => { await Promise.resolve(); }); };
const row = () => document.querySelector<HTMLElement>('[data-def-change="helper"] button')!;
const choose = async (find: string, name: RegExp) => {
  await userEvent.click(row());
  await flush();
  await userEvent.type(within(screen.getByRole('dialog')).getByRole('combobox'), find);
  await userEvent.click(await within(screen.getByRole('dialog')).findByRole('option', { name }));
  const dlg = await screen.findByRole('alertdialog');
  return { dlg, save: async () => { await userEvent.click(within(dlg).getByRole('button', { name: strings['impact.save'] })); await flush(); } };
};

describe('Default model with Claude in the list', () => {
  beforeEach(() => {
    boot();
    setTarget(A);
    // The picker's list is virtualized: jsdom lays out nothing, so give it a viewport to draw rows into.
    for (const [k, v] of [['clientHeight', 600], ['clientWidth', 800], ['offsetHeight', 600], ['offsetWidth', 800]] as const) vi.spyOn(HTMLElement.prototype, k, 'get').mockReturnValue(v);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('chooses a Claude model like any other: both settings are written and the row shows it', async () => {
    const w = agentOf();
    await mount(w);
    const d = await choose('opus', /Opus 5\.6/);
    expect(within(d.dlg).getByText(strings['impact.claude'])).toBeInTheDocument();
    expect(within(d.dlg).getByText(interpolate(strings['impact.claudeRest'], { computer: 'atlas' }))).toBeInTheDocument();
    await d.save();
    expect(w.sent.map((x) => x[0])).toEqual(['model', 'default']);
    expect(w.at).toMatchObject({ delegated_agent: 'claude', model: OPUS });
    expect(await screen.findByText(interpolate(strings['def.claudeHint'], { computer: 'atlas', model: 'Hoody Free' }))).toBeInTheDocument();
    expect(screen.getByText(strings['def.botsStay'])).toBeInTheDocument();
  });

  it('Claude has its own mark on the current card and its heading, as every provider has', async () => {
    await mount(agentOf({ on: 'claude', model: OPUS }));
    await userEvent.click(row());
    await flush();
    const dialog = screen.getByRole('dialog');
    // Claude's mark by its outline (kit/icons.tsx).
    const marks = [...dialog.querySelectorAll('path[d^="m4.7144 15.9555"]')];
    expect(within(dialog).getAllByText(/Opus 5\.6/).length).toBeGreaterThan(0);
    expect(marks.length).toBeGreaterThanOrEqual(2);
  });

  it('choosing another model takes Claude off again', async () => {
    const w = agentOf({ on: 'claude', model: OPUS });
    const { models } = await mount(w);
    const d = await choose('gpt-5', /GPT-5/);
    expect(within(d.dlg).getByText(strings['impact.claudeOff'])).toBeInTheDocument();
    await d.save();
    await waitFor(() => expect(w.at.delegated_agent).toBe(''));
    expect(models).toHaveLength(1);
    expect(screen.queryByText(interpolate(strings['def.claudeHint'], { computer: 'atlas', model: 'GPT-5' }))).toBeNull();
  });

  it('a refused second write says what holds and shows no Claude model', async () => {
    await mount(agentOf({}, { use: refused }));
    const d = await choose('opus', /Opus 5\.6/);
    await d.save();
    expect(await screen.findByText(interpolate(strings['def.claudeKept'], { model: 'Hoody Free' }))).toBeInTheDocument();
    expect(screen.queryByText(strings['def.botsStay'])).toBeNull();
  });

  it('another model saved while Claude stays on says both', async () => {
    const w = agentOf({ on: 'claude', model: OPUS }, { use: refused });
    await mount(w);
    const d = await choose('gpt-5', /GPT-5/);
    await d.save();
    expect(await screen.findByText(interpolate(strings['def.hoodyKept'], { model: 'GPT-5' }))).toBeInTheDocument();
    expect(w.at.delegated_agent).toBe('claude');
  });

  it('Check again of a lost answer says that new chats still use Claude, and choosing again finishes it', async () => {
    const w = agentOf({ on: 'claude', model: OPUS });
    const { models, net } = await mount(w);
    net.lost = true;
    await (await choose('gpt-5', /GPT-5/)).save();
    expect(screen.getByText(strings['err.notConfirmed'])).toBeInTheDocument();
    net.lost = false;
    await userEvent.click(screen.getByRole('button', { name: kit['outcome.pending.check'] }));
    await flush();
    expect(await screen.findByText(interpolate(strings['def.hoodyKept'], { model: 'GPT-5' }))).toBeInTheDocument();
    expect(screen.queryByText(interpolate(strings['def.saved'], { model: 'GPT-5' }))).toBeNull();
    // A check sends nothing.
    expect(w.sent).toEqual([]);
    await (await choose('gpt-5', /GPT-5/)).save();
    await waitFor(() => expect(w.at.delegated_agent).toBe(''));
    expect(w.sent).toEqual([['default', 'global', '']]);
    expect(models).toHaveLength(1);
  });

  it('how hard Claude thinks is set under it: the model goes along as it is, and a refusal is said on that row', async () => {
    const w = agentOf({ on: 'claude', model: OPUS, effort: 'low' });
    await mount(w);
    const thinks = () => screen.getByRole('button', { name: new RegExp(agentStrings['ov.effort']) });
    expect(thinks().textContent).toContain('Low');
    await userEvent.click(thinks());
    expect(screen.getAllByRole('option')).toHaveLength(3);
    await userEvent.click(screen.getByRole('option', { name: /^High/ }));
    await flush();
    expect(w.sent).toEqual([['model', 'global', 'claude', OPUS, 'high']]);
    await waitFor(() => expect(thinks().textContent).toContain('High'));
    cleanup();
    await mount(agentOf({ on: 'claude', model: OPUS, effort: 'low' }, { model: refused }));
    await userEvent.click(thinks());
    await userEvent.click(screen.getByRole('option', { name: /^High/ }));
    await flush();
    expect(thinks().textContent).toContain('Low');
    expect(thinks().closest('[data-sg-row]')?.querySelector('[data-outcome="failed"]')).toBeTruthy();
    cleanup();
    // Hoody's own models are the default: Claude's level is not theirs.
    await mount(agentOf());
    expect(screen.queryByRole('button', { name: new RegExp(agentStrings['ov.effort']) })).toBeNull();
  });

  it('in the window the level stands in the row of the ticked model, and is kept once picked', async () => {
    const w = agentOf({ on: 'claude', model: OPUS, effort: 'low' });
    await mount(w);
    await userEvent.click(row());
    await flush();
    // The ticked model stands first and its levels are buttons in its row: the pressed one holds.
    const level = (name: string) => within(screen.getByRole('dialog')).getAllByRole('button', { name })[0]!;
    expect(within(screen.getByRole('dialog')).getAllByRole('option', { selected: true }).map((o) => o.textContent)).toEqual([expect.stringContaining('Opus 5.6')]);
    expect(level('Low')).toHaveAttribute('aria-pressed', 'true');
    expect(level('High')).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(level('High'));
    await flush();
    expect(w.sent).toEqual([['model', 'global', 'claude', OPUS, 'high']]);
    // The window stays open and shows the new level.
    await waitFor(() => expect(level('High')).toHaveAttribute('aria-pressed', 'true'));
    expect(level('Low')).toHaveAttribute('aria-pressed', 'false');
  });

  it('a level picked in the confirm goes along with the new model', async () => {
    const w = agentOf({ on: 'claude', model: 'claude-sonnet-5-6', effort: 'low' });
    await mount(w);
    const d = await choose('opus', /Opus 5\.6/);
    await userEvent.click(within(d.dlg).getByRole('button', { name: new RegExp(agentStrings['ov.effort']) }));
    await userEvent.click(await screen.findByRole('option', { name: /^High/ }));
    await d.save();
    expect(w.sent).toEqual([['model', 'global', 'claude', OPUS, 'high']]);
  });

  it('sends the stored effort only from one Claude model to another, never the one of Antigravity', async () => {
    const claude = agentOf({ on: 'claude', model: 'claude-sonnet-5-6', effort: 'low' });
    await mount(claude);
    await (await choose('opus', /Opus 5\.6/)).save();
    expect(claude.sent).toEqual([['model', 'global', 'claude', OPUS, 'low']]);
    cleanup();
    const agy = agentOf({ on: 'antigravity', model: 'gemini-4-pro', effort: 'high' });
    await mount(agy);
    await (await choose('opus', /Opus 5\.6/)).save();
    expect(agy.sent).toEqual([['model', 'global', 'claude', OPUS, ''], ['default', 'global', 'claude']]);
  });

  it('Google\'s plan as the default: its model stands in the row, its level goes to Google\'s own setting, and Claude\'s to Claude\'s', async () => {
    const w = agentOf({ on: 'antigravity', model: 'gemini-3-pro', effort: 'low' });
    await mount(w);
    expect(document.body.textContent).toContain('Gemini 3 Pro');
    const thinks = () => screen.getByRole('button', { name: new RegExp(agentStrings['ov.effort']) });
    expect(thinks().textContent).toContain('Low');
    await userEvent.click(thinks());
    await userEvent.click(screen.getByRole('option', { name: /^High/ }));
    await flush();
    expect(w.sent).toEqual([['model', 'global', 'antigravity', 'gemini-3-pro', 'high']]);
    await waitFor(() => expect(thinks().textContent).toContain('High'));
  });

  it('a stored level the new model does not have is not sent along: new chats start at that model\'s own setting', async () => {
    const claude = agentOf({ on: 'claude', model: 'claude-sonnet-5-6', effort: 'high' });
    await mount(claude);
    const models = acpBody.claude_code.models as { id: string; label: string; efforts?: string[] }[];
    models[0]!.efforts = ['low'];
    try {
      cleanup();
      await mount(claude);
      await (await choose('opus', /Opus 5\.6/)).save();
      expect(claude.sent).toEqual([['model', 'global', 'claude', OPUS, '']]);
      await userEvent.click(screen.getByRole('button', { name: new RegExp(agentStrings['ov.effort']) }));
      expect(screen.getAllByRole('option')).toHaveLength(2);
    } finally { delete models[0]!.efforts; }
  });
});
