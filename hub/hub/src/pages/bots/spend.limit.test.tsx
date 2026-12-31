// Vitest: the limit a day in Settings > Guardrails and limits, and what the agent's read of today's use becomes. A Bot has no
// limit until a person sets one; the amounts always say what is not in them; a save sends the limit only when it was changed.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen, userEvent } from '@app/testing';
import { CoreQueryProvider, queryClient } from '@core';
import { boot, onFetch, settle, type Call, type Reply } from '@core/test/env';
import { beforeEach, describe, expect, it } from 'vitest';
import type { BotView, Change, GuardrailsResult, SavedSettings, SettingsPatch } from './data';
import { registerTargets } from './data';
import { SettingsDrawer } from './parts/SettingsDrawer';
import { SpendNote } from './parts/SpendNote';
import { dayLimitOf, dollars, holdsForToday, limitProblem, planOnly, shortDollars, spendTodayOf, type SpendToday } from './spend';
import strings from './strings.en.json';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const ENDS = '2026-12-30T00:00:00Z';
const today: SpendToday = { used: 1.84, plan: 0, estimated: false, unpriced: 0, resetsAt: ENDS, reached: false, unread: false };
const botAt = (extra: Partial<BotView> = {}): BotView =>
  ({
    key: `c1~${R1}~chief`, id: 'chief', uid: 'u-chief', name: 'Chief', role: '', instructions: '', model: 'p/a', modelLabel: 'A',
    provider: { id: 'p', label: 'P', ready: 'ready' }, yolo: false, gate: null, turnRunning: false, turnId: null, sessionModel: null,
    pausedAtLimit: false, queued: 0, tasksOpen: 0, allowedComputers: null, allowedAgents: null, guardrails: [], guardrailCheck: 'strict',
    guardrailRevision: 6, checkerOk: true, routing: 'off', async: false, waitSeconds: 0, realtimeMaxItems: 0,
    speech: { enabled: false, ready: null, why: null, config: null }, workers: { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '' },
    caps: { botExpect: true, botGateHttp: true, botTurnCancel: true }, attention: [], createdAt: '', spendToday: today, dayLimit: null,
    ...extra,
  }) as BotView;

type Sent = { patch: SettingsPatch; rules: string[] };
let sent: Sent[] = [];
const change = <T, V>(run: (v: V) => Promise<unknown>) =>
  ({ run, outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false, readBack: async () => true, dismiss: () => undefined, reset: () => undefined }) as unknown as Change<T, V>;

async function open(bot: BotView): Promise<void> {
  const save = change<SavedSettings, never>(async () => ({ outcome: 'done' }));
  const saveRules = change<GuardrailsResult, Sent>(async (v) => { sent.push(v); return { outcome: 'done', data: { rules: 'saved', revision: 7 } }; });
  const Host = () => <SettingsDrawer section="guardrails" onSection={() => undefined} onClose={() => undefined} bot={bot} models={[]} computers={[]} save={save as never} saveRules={saveRules as never} />;
  const router = createRouter({ routeTree: createRootRoute({ component: Host }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  for (let i = 0; i < 10; i++) await act(async () => { await settle(); });
}
// What the computer's agent answers when it is asked what it can do.
const can = (...names: string[]): Reply => ({ status: 200, body: { capabilities: names.map((name) => ({ name, supported: true, available: true })) } });
let version: Reply = can();
let asked = 0;
beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  sent = [];
  version = can('bot_spend_today', 'bot_day_limit');
  asked = 0;
  onFetch((c: Call): Reply => {
    if (!/\/version(\?|$)/.test(c.url)) return { status: 200, body: { data: {} } };
    asked++;
    return version;
  });
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});

// The help button of the row carries the row's name too, so the choice is found as a field.
const limit = () => {
  const [choice, ...more] = screen.getAllByRole('button', { name: new RegExp(strings['spend.limit']) }).filter((b) => b.hasAttribute('data-pick-field'));
  expect(more).toEqual([]);
  return choice!;
};
const amount = () => screen.getByRole('textbox', { name: strings['spend.most'] });
const save = () => screen.getByRole('button', { name: /^Save/ });

describe('the limit a day', () => {
  it('a Bot has none, and the row says what it used', async () => {
    await open(botAt());
    expect(limit()).toHaveTextContent(strings['spend.none']);
    expect(screen.queryByRole('textbox', { name: strings['spend.most'] })).toBeNull();
    const words = screen.getByText(/Used today: \$1\.84\./);
    expect(words).toBeVisible();
    expect(screen.queryByText(strings['spend.mostHelp'])).toBeNull();
    expect(screen.queryByText(/\$\d+ a day/)).toBeNull();
  });

  it('a set one is named in the list of sections, with what happens then under the amount', async () => {
    await open(botAt({ dayLimit: 5, guardrails: ['a', 'b'] }));
    expect(screen.getByText('2 rules, $5 a day')).toBeVisible();
    expect(screen.getByText(strings['spend.mostHelp'])).toBeVisible();
  });

  it('an agent that does not count it: no row at all', async () => {
    await open(botAt({ spendToday: null }));
    expect(screen.queryByText(strings['spend.title'])).toBeNull();
  });

  it.each([
    ['only counts what was used', can('bot_spend_today')],
    ['lists the limit as not available', { status: 200, body: { capabilities: [{ name: 'bot_day_limit', supported: true, available: false }] } } as Reply],
    ['does not say what it can do', { status: 500, body: {} } as Reply],
  ])('an agent that %s: no row, and a save sends no limit', async (_what, answer) => {
    version = answer;
    await open(botAt());
    expect(asked).toBeGreaterThan(0);
    expect(screen.queryByText(strings['spend.title'])).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: strings['guard.rules'] }), { target: { value: 'Never buy anything.' } });
    await userEvent.click(save());
    expect(sent).toHaveLength(1);
    expect('day_limit_usd' in sent[0]!.patch).toBe(false);
  });

  it('a limit in the Bot\'s read is enough: the row stays when the agent does not say what it can do', async () => {
    version = { status: 500, body: {} };
    await open(botAt({ dayLimit: 5 }));
    expect(limit()).toHaveTextContent(strings['spend.amount']);
  });

  it('the note over the message box: only for a Bot whose read carries a limit', () => {
    const held: SpendToday = { ...today, used: 5.2, allowed: 5, reached: true, continueTo: 10.2 };
    const note = (dayLimit: number | null) => render(<CoreQueryProvider><SpendNote bot={botAt({ spendToday: held, dayLimit })} onChangeLimit={() => undefined} /></CoreQueryProvider>);
    const without = note(null);
    expect(without.container).toBeEmptyDOMElement();
    without.unmount();
    note(5);
    expect(screen.getByRole('button', { name: strings['spend.change'] })).toBeVisible();
  });

  it('an amount is saved with the section, and only once one is written', async () => {
    await open(botAt());
    await userEvent.click(limit());
    await userEvent.click(await screen.findByRole('option', { name: strings['spend.amount'] }));
    expect(save()).toBeDisabled();
    fireEvent.change(amount(), { target: { value: '5' } });
    fireEvent.blur(amount());
    await userEvent.click(save());
    expect(sent.map((s) => s.patch.day_limit_usd)).toEqual([5]);
  });

  it('taking it away sends null; a save of something else does not send it', async () => {
    await open(botAt({ dayLimit: 5 }));
    fireEvent.change(screen.getByRole('textbox', { name: strings['guard.rules'] }), { target: { value: 'Never buy anything.' } });
    await userEvent.click(save());
    expect('day_limit_usd' in (sent[0]?.patch ?? {})).toBe(false);
    await userEvent.click(limit());
    await userEvent.click(await screen.findByRole('option', { name: strings['spend.none'] }));
    await userEvent.click(save());
    expect(sent[1]?.patch.day_limit_usd).toBeNull();
  });

  it('says what the amount leaves out', async () => {
    await open(botAt({ spendToday: { ...today, plan: 1.2, unpriced: 2, countedFrom: '2026-12-29T15:00:00Z' } }));
    const words = screen.getByText(/Used since the update: \$1\.84/);
    expect(words).not.toHaveTextContent('plan');
    await userEvent.click(screen.getAllByRole('button', { name: new RegExp(strings['spend.limit']) }).find((b) => !b.hasAttribute('data-pick-field'))!);
    expect(await screen.findByText(/Hoody Free .* not counted\. \$1\.20 of today ran over a plan/)).toBeVisible();
    expect(words).toHaveTextContent('2 calls have no known price');
  });
});

describe('the read of today', () => {
  const raw = { used_usd: 7.4, plan_usd: 0, estimated: false, unpriced_calls: 0, resets_at: ENDS, allowed_usd: 5, reached: true, continue_usd: 12.4 };
  it('holds at the limit and when the use cannot be read, else not', () => {
    expect(spendTodayOf(raw)).toMatchObject({ used: 7.4, allowed: 5, reached: true, continueTo: 12.4 });
    expect(holdsForToday(spendTodayOf(raw))).toBe(true);
    expect(holdsForToday(spendTodayOf({ ...raw, reached: false, unread: true }))).toBe(true);
    expect(holdsForToday(spendTodayOf({ ...raw, reached: false }))).toBe(false);
    expect(holdsForToday(null)).toBe(false);
  });
  it.each([['used_usd', undefined], ['used_usd', -1], ['plan_usd', undefined], ['resets_at', 'soon']])('without %s (%s) it is no read, never a zero', (k, v) => {
    expect(spendTodayOf({ ...raw, [k]: v })).toBeNull();
  });
  it('says "nothing billed" only when a plan covered every dollar and every call has a price', () => {
    const at = (plan: number, unpriced = 0): SpendToday => ({ ...today, used: 6, plan, unpriced });
    expect([at(6), at(4), at(0), at(6, 1)].map(planOnly)).toEqual([true, false, false, false]);
  });
  it('amounts and limits', () => {
    expect(dollars(0)).toBe('$0.00');
    expect([shortDollars(5), shortDollars(2.5), shortDollars(1200)]).toEqual(['$5', '$2.50', '$1,200']);
    expect(dollars(0.004)).toBe('< $0.01');
    expect([dayLimitOf(null), dayLimitOf(0), dayLimitOf(5)]).toEqual([null, null, 5]);
    expect([null, 5, Number.NaN, 0, 2_000_000].map(limitProblem)).toEqual([false, false, true, true, true]);
  });
});
