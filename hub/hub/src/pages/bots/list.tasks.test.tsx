// Vitest: a Bot whose task waits for the person (an approval or an answer in a task's own conversation; the agent counts them
// in waiting_delegates) needs the person as much as one that asks by itself: the count above the list, its filter, the card's
// words and button, the list's row and Home's widget all say so. And a Bot's last activity: a time, never (null), or not told.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ALL_BOTS, forgetNarrow, narrowRow, renderCards, renderNarrow } from './list.testkit';
import page from './page';
import { rowOf, type BotRow } from './data';
import { listSummary, needsYou, widgetRows } from './logic';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);
afterEach(forgetNarrow);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const ONE = strings['bg.waiting_one'].replace('{{count}}', '1');
const wire = (over: Record<string, unknown> = {}): BotRow =>
  rowOf({ id: 'a', uid: 'u', name: 'A', role: '', realm: 'global', model: '', queued: 0, turn_running: false, pending_gate: null, channels: [], open_delegates: 2, working_delegates: 2, waiting_delegates: 1, ...over }, 'c');
const table = () => screen.findByRole('table', { name: strings.title });
const chiefCard = async () => within(await table()).findByRole('row', { name: /Chief/ });
const needsCount = () => within(screen.getByRole('tablist', { name: strings['strip.label'] })).getByRole('tab', { name: new RegExp(`^${strings['strip.needs']}`) });

describe('the row of a Bot whose task waits', () => {
  it('needs you and is counted, once; tasks at work alone, or a Bot another program serves, are not', () => {
    expect(needsYou(wire())).toBe(true);
    expect(needsYou(wire({ waiting_delegates: 0 }))).toBe(false);
    expect(needsYou(wire({ waiting_delegates: undefined }))).toBe(false);
    expect(needsYou(wire({ owned_elsewhere: true }))).toBe(false);
    expect(listSummary([wire({ waiting_delegates: 2 }), wire({ waiting_delegates: 0 })], 0).needs).toBe(1);
  });
  it('tasks at work whose agent does not say whether they wait are counted as not told; told ones never', () => {
    const untold = (...rows: Parameters<typeof listSummary>[0]) => listSummary(rows, 0).tasksUntold;
    expect(untold(wire({ working_delegates: 2, waiting_delegates: undefined }), wire({ working_delegates: 1, waiting_delegates: undefined }))).toBe(3);
    // The Bot itself at work: its tasks can wait all the same.
    expect(untold(wire({ turn_running: true, working_delegates: 1, waiting_delegates: undefined }))).toBe(1);
    expect(untold(wire({ working_delegates: 2, waiting_delegates: 0 }), wire({ working_delegates: 2, waiting_delegates: 1 }))).toBe(0);
    expect(untold(wire({ working_delegates: 0, waiting_delegates: undefined }), wire({ working_delegates: undefined, waiting_delegates: undefined }))).toBe(0);
    expect(untold(wire({ owned_elsewhere: true, working_delegates: 2, waiting_delegates: undefined }))).toBe(0);
  });
  it('comes first in Home\'s widget, before a Bot that works', () => {
    const rows = [wire({ id: 'w', name: 'W', turn_running: true, waiting_delegates: 0 }), wire({ id: 'q', name: 'Q' })];
    expect(widgetRows(rows).map((r) => r.id)).toEqual(['q', 'w']);
  });
});

describe('what the row keeps of the Bot itself', () => {
  it('its own state, only when it waits for its tasks alone', () => {
    expect(wire()).toMatchObject({ status: 'waiting', ownStatus: 'idle', tasksWaiting: 1 });
    expect(wire({ turn_running: true })).toMatchObject({ status: 'waiting', ownStatus: 'working' });
    expect(wire({ pending_gate: { gate_id: 'g', generation: 1, type: 'confirm', summary: 'x' } }).ownStatus).toBeUndefined();
    expect(wire({ waiting_delegates: 0 })).toMatchObject({ status: 'idle', tasksWaiting: 0 });
    expect(wire({ owned_elsewhere: true })).toMatchObject({ status: 'idle', locked: true });
  });
});

describe('the Bots page while a Bot\'s task waits', () => {
  it('a Bot that waits only for its tasks offers no Stop (it has no turn of its own)', async () => {
    await renderCards(page, { state: 'tasksWaiting' });
    await userEvent.click(within(await chiefCard()).getByRole('button', { name: /actions/i }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: strings['bot.settings'] })).toBeInTheDocument();
    expect(within(menu).queryByRole('menuitem', { name: strings['bot.stopMenu'] })).toBeNull();
  });
  it('groups that ask to be let in do not hide the tasks', async () => {
    await renderCards(page, { state: 'tasksAndGroupsWaiting' });
    const chief = await chiefCard();
    expect(chief.textContent).toContain(ONE);
    // Its computer stays on the card: nothing empty stands there in place of the groups.
    expect(within(chief).getByText('atlas')).toBeVisible();
  });
  it('nor in the narrow list: the row says them, and its computer stays on the line', async () => {
    await renderNarrow(page, { state: 'tasksAndGroupsWaiting' });
    const chief = narrowRow('Chief');
    expect(chief.textContent).toContain(ONE);
    // By itself, for the eye too: with the groups in its place the name is only in the words for a screen reader.
    expect(within(chief.querySelector<HTMLElement>('[class*="railMeta"]')!).getByText('atlas')).toBeVisible();
  });
  it('counts it under Need you, and the filter shows it', async () => {
    const { router } = await renderCards(page, { state: 'tasksWaiting' });
    await table();
    // Ledger is paused at its limit; Chief's task waits.
    expect(needsCount().textContent).toContain('2');
    await userEvent.click(needsCount());
    await waitFor(() => expect((router.state.location.search as Record<string, unknown>).needs).toBe('yes'));
    await waitFor(() => {
      const ids = within(screen.getByRole('table', { name: strings.title })).getAllByRole('row').map((r) => r.getAttribute('data-row-id')).filter(Boolean).map((id) => id!.split('~')[2]).sort();
      expect(ids).toEqual(['chief', 'ledger']);
    });
  });
  it('its card says that a task waits, never only that one is active, and Answer opens the Bot\'s tasks', async () => {
    const { router } = await renderCards(page, { state: 'tasksWaiting' });
    const chief = await chiefCard();
    expect(chief.textContent).toContain(ONE);
    expect(chief.textContent).not.toContain(strings['bg.active_other'].replace('{{count}}', '2'));
    await userEvent.click(within(chief).getByRole('button', { name: strings['row.answerName'].replace('{{name}}', 'Chief') }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ sel: CHIEF, tab: 'work' }));
  });
  it('its row in the table says Needs you, and an open Bot has no second list beside it', async () => {
    const { router } = await renderPage(page, { state: 'tasksWaiting', path: ALL_BOTS });
    const chief = await within(await table()).findByRole('row', { name: /Chief/ });
    expect(chief.textContent).toContain(strings['status.needsYou']);
    // The menu at the left is the one list of Bots: the open Bot takes the whole page.
    act(() => router.history.push(`/bots?sel=${encodeURIComponent(CHIEF)}`));
    await screen.findByRole('heading', { level: 2, name: 'Chief' });
    expect(document.querySelector('[data-rail]')).toBeNull();
    expect(screen.queryByRole('table', { name: strings.title })).toBeNull();
  });
});

describe('a Bot\'s last activity', () => {
  it('is a time, never (the agent says null), or not told: only "never" is a new Bot', () => {
    expect(wire({ last_activity: '2026-12-24T11:00:00Z' }).lastActivityAt).toBe('2026-12-24T11:00:00Z');
    expect(wire({ last_activity: null }).lastActivityAt).toBeNull();
    expect(wire().lastActivityAt).toBeUndefined();
    expect(wire({ last_activity: '' }).lastActivityAt).toBeUndefined();
  });
  it('not told: the card never says "Ready for the first message"', async () => {
    await renderCards(page, { state: 'activityUnknown' });
    // An idle Bot of the first page.
    const iris = await within(await table()).findByRole('row', { name: /Iris/ });
    expect(iris.textContent).toContain(strings['status.idle']);
    expect(iris.textContent).not.toContain(strings['now.new']);
    expect(iris.textContent).not.toContain(strings['now.idle'].split('{{when}}')[0]);
  });
});
