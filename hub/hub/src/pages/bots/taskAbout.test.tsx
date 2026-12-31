// A helper's card (parts/TaskAbout, taskAbout.logic): the model comes from the helper's own record and never from its Bot's, a
// model that was not reported is never guessed, and hover, keyboard focus and a tap open it on the running task's line and on the
// helper's rows in the thread.
import { act, cleanup, fireEvent, render, renderPage, screen, waitFor, within } from '@app/testing';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { delegateOf, type BotView, type Delegate, type Lead } from './data';
import page from './page';
import { TaskAbout } from './parts/TaskAbout';
import strings from './strings.en.json';
import { botRunsOn, claudeWords, otherModel, taskFactsOf, taskRunsOn, type RunsOn, type TaskFacts } from './taskAbout.logic';

const raw = (o: Record<string, unknown> = {}) => ({
  session_id: 's1', computer: '', title: 'Fix the shop', model: 'hoody-ai/hoody-free', backend: 'llm', delegated_agent: '', state: 'open', opened_at: '2026-12-25T08:00:00Z', open_gates: [], ...o,
});
const runs = (o: Record<string, unknown>) => taskRunsOn(delegateOf(raw(o)));
const lead = (o: Partial<Lead> = {}): Lead => ({ backend: 'llm', delegatedModel: '', sessionBackend: null, ...o });
const bot = (o: Partial<Pick<BotView, 'sessionId' | 'lead' | 'sessionModel'>> = {}) => ({ sessionId: 's0', lead: lead(), sessionModel: null, ...o });

describe('what a helper runs on', () => {
  it('its own record: Hoody, Claude Code, Antigravity, another provider', () => {
    expect(runs({})).toEqual({ agent: 'hoody', model: 'Hoody Free' });
    expect(runs({ model: 'anthropic/claude-sonnet-5-5' })).toEqual({ agent: 'hoody', model: 'Claude Sonnet 5.5' });
    expect(runs({ model: 'openai/gpt-5' })).toEqual({ agent: 'hoody', model: 'GPT-5' });
    expect(runs({ backend: 'acp', delegated_agent: 'claude', model: 'claude-sonnet-5-5' })).toEqual({ agent: 'claude', model: 'Claude Sonnet 5.5' });
    // An empty delegated agent is Claude Code, the agent's own default.
    expect(runs({ backend: 'acp', model: 'opus' })).toEqual({ agent: 'claude', model: 'Claude Opus' });
    expect(runs({ backend: 'acp', delegated_agent: 'antigravity', model: 'gemini-3-pro' })).toEqual({ agent: 'antigravity', model: 'Gemini 3 Pro' });
  });
  it('a model the record does not say is not reported, never guessed', () => {
    expect(runs({ backend: 'acp', delegated_agent: 'claude', model: '' })).toEqual({ agent: 'claude', model: '' });
    // A Hoody model on a Claude Code helper's row is not what Claude Code runs.
    expect(runs({ backend: 'acp', delegated_agent: 'claude', model: 'hoody-ai/hoody-free' })).toEqual({ agent: 'claude', model: '' });
    expect(runs({ backend: 'acp', delegated_agent: 'antigravity', model: 'hoody-ai/hoody-free' })).toEqual({ agent: 'antigravity', model: '' });
    expect(runs({ backend: 'acp', delegated_agent: 'codex', model: 'sonnet' })).toEqual({ agent: 'other', model: '' });
    expect(runs({ model: '' })).toEqual({ agent: 'hoody', model: '' });
    // An older agent's row names no backend, a broken one names a wrong one: the model alone is said.
    for (const backend of [undefined, null, 3, 'x']) expect(runs({ backend })).toEqual({ agent: 'other', model: 'Hoody Free' });
  });
  it('Claude ids in words', () => {
    const words = { 'claude-sonnet-5-5': 'Claude Sonnet 5.5', 'claude-opus-4-20250514': 'Claude Opus 4', 'claude-sonnet-4-5[1m]': 'Claude Sonnet 4.5', 'claude-haiku-4-5-20251001': 'Claude Haiku 4.5', fable: 'Claude Fable', 'gpt-5': '', '': '' };
    for (const [id, w] of Object.entries(words)) expect(claudeWords(id), id).toBe(w);
  });
});

describe('what the Bot itself runs on, and whether that is another model', () => {
  it('its current conversation first, then what is saved; unknown stays unknown', () => {
    expect(botRunsOn(bot({ sessionModel: 'anthropic/claude-sonnet-5-5' }), 'hoody-ai/hoody-free')).toEqual({ agent: 'hoody', model: 'Claude Sonnet 5.5' });
    expect(botRunsOn(bot(), 'hoody-ai/hoody-free')).toEqual({ agent: 'hoody', model: 'Hoody Free' });
    expect(botRunsOn(bot(), '')).toBeNull();
    expect(botRunsOn(bot({ lead: undefined }), 'hoody-ai/hoody-free')).toBeNull();
    // On Claude Code the saved model is not what the running conversation uses.
    expect(botRunsOn(bot({ lead: lead({ backend: 'acp', delegatedModel: 'opus', sessionBackend: 'acp' }) }), '')).toEqual({ agent: 'claude', model: '' });
    expect(botRunsOn(bot({ sessionId: null, lead: lead({ backend: 'acp', delegatedModel: 'opus' }) }), '')).toEqual({ agent: 'claude', model: 'Claude Opus' });
  });
  it('says "another" only when it is known', () => {
    const r = (agent: RunsOn['agent'], model: string): RunsOn => ({ agent, model });
    const free = r('hoody', 'Hoody Free'), sonnet = r('claude', 'Claude Sonnet 5.5');
    expect(otherModel(free, sonnet)).toBe(true);
    expect(otherModel(sonnet, r('hoody', 'Claude Sonnet 5.5'))).toBe(false);
    expect(otherModel(r('claude', 'Claude Sonnet'), sonnet)).toBe(false);
    expect(otherModel(r('claude', ''), sonnet)).toBe(false);
    expect(otherModel(r('claude', ''), free)).toBe(true);
    expect(otherModel(r('hoody', ''), sonnet)).toBe(false);
    expect(otherModel(r('claude', ''), r('antigravity', ''))).toBe(false);
  });
});

describe('the card', () => {
  const home = { id: 'c1', name: 'atlas' }, others = [home, { id: 'c2', name: 'cinder' }];
  const facts = (o: Record<string, unknown> = {}, own: RunsOn | null = null) => taskFactsOf(delegateOf(raw(o)), own, home, others);
  afterEach(cleanup);

  it('the computer it works on: the Bot\'s own when it names none, nothing for one that is not listed', () => {
    expect(facts().computer).toBe('atlas');
    expect(facts({ computer: 'c2' }).computer).toBe('cinder');
    expect(facts({ computer: 'c9' }).computer).toBe('');
  });
  it('its steps only when its workflow says them', () => {
    const step = (w: object) => ({ current_step: { kind: 'tool', tool: 'run_workflow', since: '2026-12-25T08:01:00Z', workflow: { name: 'w', ...w } } });
    expect(facts().steps).toBeNull();
    expect(facts(step({ step_id: 'c', step_idx: 4, total_steps: 8 })).steps).toEqual({ done: 3, total: 8 });
    expect(facts(step({ step_id: 'c', step_idx: 0, total_steps: 8 })).steps).toBeNull();
  });
  it('stays a card with the longest names (the kit refuses more than 200 characters)', () => {
    const long = 'x'.repeat(90);
    const f: TaskFacts = {
      title: long, runsOn: { agent: 'hoody', model: long }, botRunsOn: { agent: 'hoody', model: long }, startedAt: new Date(Date.now() - 3 * 86_400_000).toISOString(), working: true,
      steps: { done: 100, total: 200 }, computer: long,
    };
    expect(() => render(<TaskAbout facts={f} />)).not.toThrow();
    cleanup();
    expect(() => render(<TaskAbout facts={{ ...f, startedAt: new Date().toISOString(), working: false }} />)).not.toThrow();
  });
  it('a helper whose model was not reported says so, or names the agent that runs it', async () => {
    const show = (d: Delegate) => { cleanup(); render(<TaskAbout facts={taskFactsOf(d, null, home, others)} />); fireEvent.click(screen.getByRole('button')); return screen.findByRole('dialog'); };
    expect((await show(delegateOf(raw({ model: '' })))).textContent).toContain(strings['details.modelMissing']);
    expect((await show(delegateOf(raw({ backend: 'acp', model: '' })))).textContent).toMatch(/Claude(?! Code)/);
  });
});

describe('on the page', () => {
  beforeAll(async () => { await import('./view'); }, 30000);
  afterEach(() => { vi.restoreAllMocks(); });
  const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
  const NAME = 'About Read deploy log';
  const open = async (state: string) => {
    await renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
    await waitFor(() => expect(line()).not.toBeNull(), { timeout: 5000 });
  };
  const line = () => document.querySelector<HTMLElement>('[data-activity-line] button[aria-label^="About"]');
  const card = () => screen.queryByRole('dialog', { name: 'Read deploy log' });
  const said = () => [...(card()?.querySelectorAll('dt') ?? [])].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);

  it('the line: a tap opens it, with the helper\'s own model, since when, its steps, its computer, and the Bot\'s model', async () => {
    await open('workingOtherModel');
    expect(line()!.getAttribute('aria-label')).toBe(NAME);
    fireEvent.click(line()!);
    const [model, since, steps, computer] = said();
    expect(model).toEqual(['Runs on', 'Claude Sonnet 5.5This Bot itself runs on Hoody Free.']);
    expect(since?.[0]).toBe('Working since');
    expect(since?.[1]).toMatch(/14 min$/);
    expect(steps).toEqual(['Steps', '3 of 8 done']);
    expect(computer).toEqual(['Computer', 'cinder']);
    // Stop keeps its place at the end of the line.
    expect(line()!.closest('[data-activity-line]')!.lastElementChild!.lastElementChild!.textContent).toBe('Stop');
  }, 30000);
  it('the line: a resting mouse opens it, and so does keyboard focus; both close it when they leave', async () => {
    await open('workingOtherModel');
    const mark = line()!;
    fireEvent.pointerOver(mark, { pointerType: 'mouse' });
    fireEvent.pointerEnter(mark, { pointerType: 'mouse' });
    await waitFor(() => expect(card()).not.toBeNull());
    fireEvent.pointerOut(mark, { pointerType: 'mouse' });
    fireEvent.pointerLeave(mark, { pointerType: 'mouse' });
    await waitFor(() => expect(card()).toBeNull());
    const matches = mark.matches.bind(mark);
    vi.spyOn(mark, 'matches').mockImplementation((sel) => (sel === ':focus-visible' ? true : matches(sel)));
    act(() => mark.focus());
    await waitFor(() => expect(card()).not.toBeNull());
    act(() => mark.blur());
    await waitFor(() => expect(card()).toBeNull());
  }, 30000);
  it('the helper\'s rows in the thread have the same card', async () => {
    await open('workingOtherModel');
    const rows = [...document.querySelectorAll<HTMLElement>('li[data-kind]')].filter((li) => within(li).queryByRole('button', { name: NAME }));
    expect(rows.length).toBeGreaterThan(0);
    for (const li of rows) expect(['note', 'report', 'gone']).toContain(li.dataset.kind);
    fireEvent.click(within(rows[0]!).getByRole('button', { name: NAME }));
    expect(said()[0]).toEqual(['Runs on', 'Claude Sonnet 5.5This Bot itself runs on Hoody Free.']);
  }, 30000);
  it('a helper on its Bot\'s model says that model once', async () => {
    await open('working');
    fireEvent.click(line()!);
    expect(said()[0]).toEqual(['Runs on', 'Hoody Free']);
  }, 30000);
});
