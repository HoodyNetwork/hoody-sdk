// Vitest: the Bot's tasks at work in the background (parts/BackgroundWork). An idle Bot with a task
// working and another waiting on an approval: the conversation's one line says so and has one button; its panel lists every
// open task (the waiting one first, with what it waits on and Open in AI; the working one with its step; the idle one with its
// report); a task's title opens its own view over the Messages tab (where its request is decided, never in the panel; the message
// being written stays under it). While only the Bot's count is
// known the panel says why and offers every task; the tooltip names three tasks at most. The header says the tasks in place of
// Idle, and the Bot's row in the list says "2 active" (this agent does not count the waiting ones; one that does:
// list.tasks.test.tsx). Once the work is done the
// line goes, and the status region says nothing is at work.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld, localSetting } from '@core';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);
afterEach(() => void localSetting('hub.v3.table.present.bots').set(null));

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = (state: string, extra = '') => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}${extra}` });
const SUMMARY = '1 task needs approval · 1 working';
const trigger = () => screen.findByRole('button', { name: strings['bg.trigger'].replace('{{summary}}', SUMMARY) });
const header = async () => (await screen.findByRole('heading', { level: 2, name: 'Chief' })).closest('header') as HTMLElement;
const dock = () => document.querySelector('[data-say-dock]') as HTMLElement;
const fill = (s: string, vars: Record<string, string>) => Object.entries(vars).reduce((x, [k, v]) => x.replace(`{{${k}}}`, v), s);

/** The conversation's one line, and the tasks' own status region on it. */
const line = () => document.querySelector('[data-activity-line]') as HTMLElement;
const words = () => line().querySelector('[role="status"]')?.textContent ?? '';
const tasksRegion = () => line().querySelector('[role="status"][data-bg-said]') as HTMLElement;

describe("background work: on the conversation's line", () => {
  it('an idle Bot with a task working and one waiting: the line says both, once, and its button opens the list', async () => {
    await open('tasksBackground');
    const button = await trigger();
    expect(line().contains(button)).toBe(true);
    // The line's words say it all: the button adds none, only its mark. The idle task is not counted: "1 working", not 2.
    expect(words()).toBe(SUMMARY);
    expect(button.textContent).toBe('');
    // Nothing of it above the message box any more.
    expect(dock().querySelector('[data-bg-work], [data-bg-said], [data-activity-line]')).toBeNull();
    const box = within(dock()).getByRole('textbox');
    expect(button.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }, 30000);

  it('while its tasks work the header never calls the Bot idle', async () => {
    await open('tasksBackground');
    await trigger();
    expect(within(await header()).queryByText(strings['status.idle'])).toBeNull();
  }, 30000);

  it('the Bot\'s row in the list of all Bots says its tasks are active (never Idle, never "needs approval": the list cannot tell)', async () => {
    await renderPage(page, { state: 'tasksBackground', path: '/bots?view=all' });
    const chief = await within(await screen.findByRole('table', { name: strings.title })).findByRole('row', { name: /Chief/ });
    expect(chief.textContent).toContain(fill(strings['bg.active_other'], { count: '2' }));
    expect(chief.textContent).not.toContain(strings['status.idle']);
    expect(chief.textContent).not.toContain('approval');
  }, 30000);

  it('nothing at work: no line', async () => {
    await open('tasksDone');
    await header();
    await waitFor(() => expect(line()).not.toBeNull());
    expect(screen.queryByRole('button', { name: /Show open tasks$/ })).toBeNull();
    expect(line().textContent).toBe('');
  }, 30000);

  it('when the work ends the line goes and the status region says nothing is at work', async () => {
    const { queryClient } = await open('tasksBackground');
    await trigger();
    const region = tasksRegion();
    // Opening with tasks at work announces nothing (the line is there to read).
    expect(region.textContent).toBe('');
    // The next poll of the open tasks answers with the work done: only the idle task is left.
    const q = queryClient.getQueryCache().findAll().find((x) => JSON.stringify(x.queryKey).includes('"delegates"') && JSON.stringify(x.state.data ?? null).includes('s-wait'));
    expect(q, 'the open tasks read').toBeDefined();
    const data = q!.state.data as Record<string, Array<{ sessionId: string }>>;
    act(() => queryClient.setQueryData(q!.queryKey, { ...data, [CHIEF]: (data[CHIEF] ?? []).filter((d) => d.sessionId === 's-old') }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Show open tasks$/ })).toBeNull());
    // The same region (never remounted) says it once.
    expect(region.isConnected).toBe(true);
    await waitFor(() => expect(region.textContent).toBe(strings['bg.none']));
  }, 30000);

  it("a request arriving is announced once, by the line's own words", async () => {
    const { queryClient } = await open('tasksBackground');
    await trigger();
    const q = queryClient.getQueryCache().findAll().find((x) => JSON.stringify(x.queryKey).includes('"delegates"') && JSON.stringify(x.state.data ?? null).includes('s-wait'));
    const data = q!.state.data as Record<string, Array<{ sessionId: string; state: string }>>;
    // The working task now waits too (on an approval of its own).
    const more = (data[CHIEF] ?? []).map((d) => (d.sessionId === 's-today' ? { ...d, state: 'waiting', asks: [{ id: 'g-9', kind: 'approval', summary: 'bash: npm test' }] } : d));
    act(() => queryClient.setQueryData(q!.queryKey, { ...data, [CHIEF]: more }));
    await waitFor(() => expect(words()).toBe('2 tasks need approval'));
    expect(tasksRegion().textContent).toBe('');
    expect(await screen.findByRole('button', { name: strings['bg.trigger'].replace('{{summary}}', '2 tasks need approval') })).toBeInTheDocument();
  }, 30000);
});

describe('a Bot with 30 agents', () => {
  it('the panel lists eight at most, those that wait first, and leads to all of them', async () => {
    const chief = `${fixtureWorld.computers[0]!.id}~${fixtureWorld.realms[0]!.id}~chief`;
    await renderPage(page, { state: 'manyAgents', path: `/bots?sel=${encodeURIComponent(chief)}` });
    await userEvent.click(await screen.findByRole('button', { name: /Show open tasks$/ }, { timeout: 15000 }));
    const panel = await screen.findByRole('dialog', { name: strings['work.title'] });
    const lead = strings['work.openOne'].split('{{title}}')[0] ?? '';
    const rows = within(panel).getAllByRole('link').filter((a) => (a.getAttribute('aria-label') ?? '').startsWith(lead));
    expect(rows).toHaveLength(8);
    // The four that wait stand before those at work.
    const states = within(panel).getAllByRole('listitem').map((x) => x.getAttribute('data-state'));
    expect(states).toEqual([...Array(4).fill('waiting'), ...Array(4).fill('working')]);
    // The sign alone says "at work" to the eye; it has the word for a screen reader. A waiting one says it in words.
    expect(within(panel).getAllByText(strings['work.state.waiting'])).toHaveLength(4);
    expect(within(panel).getByRole('link', { name: strings['bg.viewAll'] })).toHaveAttribute('href', expect.stringContaining('tab=work'));
  }, 30000);
});

describe('background work: the panel', () => {
  it('lists every open task, the waiting one first, each with what it does and its ways to open', async () => {
    await open('tasksBackground');
    await userEvent.click(await trigger());
    const panel = await screen.findByRole('dialog', { name: strings['work.title'] });
    const list = within(panel).getByRole('list', { name: strings['work.title'] });
    const lead = strings['work.openOne'].split('{{title}}')[0] ?? '';
    const titles = within(list).getAllByRole('link').filter((a) => (a.getAttribute('aria-label') ?? '').startsWith(lead)).map((a) => a.textContent?.trim());
    expect(titles).toEqual(['Deploy the staging site', 'Fix the failing sign-up tests', 'Plan the backup job']);
    // The waiting one: what it wants (a command is named, not written out) and Open in AI, named for its task. No button claims to
    // review a given request: the title opens the task, whose own conversation shows what it waits on.
    expect(panel.textContent).toContain(strings['work.asksCommand']);
    const ai = within(panel).getByRole('link', { name: fill(strings['bg.openAIName'], { title: 'Deploy the staging site' }) });
    expect(ai.getAttribute('href') ?? '').toContain('s-wait');
    expect(within(panel).queryAllByRole('button').filter((b) => /Review/.test(b.textContent ?? ''))).toEqual([]);
    // The working one: the workflow it runs, by its name.
    expect(panel.textContent).toContain('fix-tests');
    // The idle one: its last report.
    expect(panel.textContent).toContain('the backup job runs every night at 02:00');
    // A row's title is a real link to the task's view.
    const row = within(list).getByRole('link', { name: fill(strings['work.openOne'], { title: 'Deploy the staging site' }) });
    expect(row.getAttribute('href') ?? '').toContain('wsel=s-wait');
    // Stop stands at the two that can be stopped, not at the one whose work is done.
    expect(within(panel).getAllByRole('button', { name: /^Stop / }).map((b) => b.getAttribute('aria-label'))).toEqual(['Deploy the staging site', 'Fix the failing sign-up tests'].map((name) => fill(strings['line.stopName'], { name })));
  }, 30000);

  it('Stop asks first, in the task itself: the panel closes and the question names the task', async () => {
    const { router } = await open('tasksBackground');
    await userEvent.click(await trigger());
    const panel = await screen.findByRole('dialog', { name: strings['work.title'] });
    await userEvent.click(within(panel).getByRole('button', { name: fill(strings['line.stopName'], { name: 'Fix the failing sign-up tests' }) }));
    await waitFor(() => expect((router.state.location.search as Record<string, unknown>).wsel).toBe('s-today'));
    expect(await screen.findByRole('button', { name: strings['work.stopGo'] })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: strings['work.title'] })).toBeNull();
  }, 30000);

  it('a task that ends while the panel is open keeps its row as finished, and the panel stays when nothing is at work', async () => {
    const { queryClient } = await open('tasksBackground');
    await userEvent.click(await trigger());
    const panel = await screen.findByRole('dialog', { name: strings['work.title'] });
    const q = queryClient.getQueryCache().findAll().find((x) => JSON.stringify(x.queryKey).includes('"delegates"') && JSON.stringify(x.state.data ?? null).includes('s-wait'));
    const data = q!.state.data as Record<string, Array<{ sessionId: string }>>;
    act(() => queryClient.setQueryData(q!.queryKey, { ...data, [CHIEF]: (data[CHIEF] ?? []).filter((d) => d.sessionId === 's-old') }));
    await waitFor(() => expect(within(panel).getAllByRole('listitem').map((x) => x.getAttribute('data-state'))).toEqual(['idle', 'closed', 'closed']));
    expect(within(panel).getAllByText(strings['work.state.closed'])).toHaveLength(2);
    // Nothing at work any more: the panel is still there, with nothing to stop.
    expect(panel.isConnected).toBe(true);
    expect(within(panel).queryAllByRole('button', { name: /^Stop / })).toEqual([]);
  }, 30000);

  it('twelve tasks: eight stand here, with the one that failed right after the one that waits, its reason beside it', async () => {
    await open('tasksTwelve');
    await userEvent.click(await screen.findByRole('button', { name: /Show open tasks$/ }));
    const panel = await screen.findByRole('dialog', { name: strings['work.title'] });
    // Eight of the twelve, the count in the head, and the way to all of them.
    expect(within(panel).getByRole('heading').textContent).toBe(`${strings['work.title']} 12`);
    const rows = within(panel).getAllByRole('listitem');
    expect(rows).toHaveLength(8);
    expect(rows[0]!.textContent).toContain('Deploy the staging site');
    expect(rows[1]!.textContent).toContain('Failed · the archive disk is full, nothing was moved');
    expect(within(panel).getByRole('link', { name: strings['bg.viewAll'] })).toBeInTheDocument();
  }, 30000);

  it('the pointer resting on the line shows each task at work (title · what it does), not the idle one', async () => {
    await open('tasksBackground');
    await userEvent.hover(await trigger());
    const tip = await screen.findByRole('tooltip', {}, { timeout: 3000 });
    expect(tip.textContent).toContain(SUMMARY);
    expect(tip.textContent).toContain('Deploy the staging site');
    expect(tip.textContent).toContain('Fix the failing sign-up tests');
    expect(tip.textContent).not.toContain('Plan the backup job');
  }, 30000);

  it('a failed refresh keeps the last tasks read and the panel says they may be out of date', async () => {
    const { queryClient } = await open('tasksBackground');
    await trigger();
    const q = queryClient.getQueryCache().findAll().find((x) => JSON.stringify(x.queryKey).includes('"delegates"') && JSON.stringify(x.state.data ?? null).includes('s-wait'));
    expect(q).toBeDefined();
    expect(screen.queryByText(strings['bg.stale'])).toBeNull();
    // The data stays; only the last refresh failed.
    act(() => q!.setState({ ...q!.state, status: 'error', error: new Error('server'), fetchStatus: 'idle' }));
    // The tooltip says it first, then the summary and the tasks.
    await userEvent.hover(await trigger());
    const tip = await screen.findByRole('tooltip', {}, { timeout: 3000 });
    expect(tip.textContent?.startsWith(strings['bg.stale'])).toBe(true);
    expect(tip.textContent).toContain(SUMMARY);
    await userEvent.unhover(await trigger());
    await userEvent.click(await trigger());
    const panel = await screen.findByRole('dialog', { name: strings['work.title'] });
    expect(within(panel).getByText(strings['bg.stale'])).toBeInTheDocument();
    expect(panel.textContent).toContain('Deploy the staging site');
  }, 30000);

  it('a task\'s title opens its own view (its request is decided there), and the panel never decides anything', async () => {
    const { router } = await open('tasksBackground');
    await userEvent.click(await trigger());
    const panel = await screen.findByRole('dialog', { name: strings['work.title'] });
    // No Approve or Deny in the panel.
    expect(within(panel).queryByRole('button', { name: /^(Approve|Allow|Deny)/ })).toBeNull();
    await userEvent.click(within(panel).getByRole('link', { name: fill(strings['work.openOne'], { title: 'Deploy the staging site' }) }));
    expect(await screen.findByRole('dialog', { name: 'Deploy the staging site' })).toBeInTheDocument();
    // Over the Messages tab: the tab does not change.
    const search = router.state.location.search as Record<string, unknown>;
    expect(search.wsel).toBe('s-wait');
    expect(search.tab).toBeUndefined();
  }, 30000);

  it.each([
    ['a server error', () => new Error('server')],
    ['401', () => Object.assign(new Error('no'), { kind: 'forbidden', status: 401 })],
    ['403', () => Object.assign(new Error('no'), { kind: 'forbidden', status: 403 })],
    ['404', () => Object.assign(new Error('no'), { kind: 'not_found', status: 404 })],
  ])('a failed refresh of the Bot (%s) keeps its page, says so, and keeps the message being written; Try again clears the notice', async (_name, failure) => {
    const { queryClient } = await open('tasksBackground');
    await trigger();
    const box = within(dock()).getByRole('textbox');
    await userEvent.type(box, 'half-written note');
    const q = queryClient.getQueryCache().findAll().find((x) => x.queryKey[2] === 'view' && CHIEF in ((x.state.data as Record<string, unknown> | undefined) ?? {}));
    expect(q, 'the Bot read').toBeDefined();
    act(() => q!.setState({ ...q!.state, status: 'error', error: failure(), fetchStatus: 'idle' }));
    // The notice, and the message bar's reason why Send waits.
    expect((await screen.findAllByText(strings['bot.stale'])).length).toBeGreaterThan(0);
    expect(screen.queryByText(strings['bot.loadError'])).toBeNull();
    expect(within(dock()).getByRole('textbox')).toBe(box);
    expect(box).toHaveValue('half-written note');
    await userEvent.click(screen.getByRole('button', { name: strings['action.tryAgain'] }));
    await waitFor(() => expect(screen.queryAllByText(strings['bot.stale'])).toHaveLength(0));
    expect(within(dock()).getByRole('textbox')).toBe(box);
    expect(box).toHaveValue('half-written note');
  }, 40000);

  it('a task opened from the panel opens over Messages: the message being written is still there once it is closed', async () => {
    const { router } = await open('tasksBackground');
    const opener = await trigger();
    const at = () => (router.history.location.state as { __TSR_index?: number }).__TSR_index;
    const start = at();
    const box = within(dock()).getByRole('textbox');
    await userEvent.type(box, 'half-written note');
    await userEvent.click(opener);
    const panel = await screen.findByRole('dialog', { name: strings['work.title'] });
    await userEvent.click(within(panel).getByRole('link', { name: fill(strings['work.openOne'], { title: 'Deploy the staging site' }) }));
    const view = await screen.findByRole('dialog', { name: 'Deploy the staging site' });
    // The composer stayed mounted under the view, with its text.
    expect(within(dock()).getByRole('textbox')).toBe(box);
    await userEvent.click(within(view).getByRole('button', { name: /^Close/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Deploy the staging site' })).toBeNull());
    await waitFor(() => expect((router.state.location.search as Record<string, unknown>).wsel).toBeUndefined());
    // Closing stepped back over the one entry opening made: no second Messages entry is left behind.
    expect(at()).toBe(start);
    expect(within(dock()).getByRole('textbox')).toHaveValue('half-written note');
  }, 40000);

  it('while only the Bot\'s count is known and the list read failed, the panel says so and offers every task', async () => {
    const { queryClient } = await open('tasksBackground');
    await trigger();
    const q = queryClient.getQueryCache().findAll().find((x) => JSON.stringify(x.queryKey).includes('"delegates"') && JSON.stringify(x.state.data ?? null).includes('s-wait'));
    expect(q).toBeDefined();
    // The list was never read (no data) and its read failed: the line says the count ("2 active tasks").
    act(() => q!.setState({ ...q!.state, data: undefined, dataUpdatedAt: 0, status: 'error', error: new Error('server'), fetchStatus: 'idle' }));
    const opener = await screen.findByRole('button', { name: fill(strings['bg.trigger'], { summary: fill(strings['bg.active_other'], { count: '2' }) }) });
    await userEvent.click(opener);
    const panel = await screen.findByRole('dialog', { name: strings['work.title'] });
    expect(within(panel).getByText(strings['bg.unreadFailed'])).toBeInTheDocument();
    expect(within(panel).queryByRole('list')).toBeNull();
    expect(within(panel).getByRole('link', { name: strings['bg.viewAll'] }).getAttribute('href') ?? '').toContain('tab=work');
  }, 30000);

  it('the tooltip names at most three tasks at work, then how many more', async () => {
    const { queryClient } = await open('tasksBackground');
    await trigger();
    const q = queryClient.getQueryCache().findAll().find((x) => JSON.stringify(x.queryKey).includes('"delegates"') && JSON.stringify(x.state.data ?? null).includes('s-wait'));
    const data = q!.state.data as Record<string, Array<{ sessionId: string; title: string; state: string }>>;
    const base = (data[CHIEF] ?? []).find((d) => d.sessionId === 's-today')!;
    const five = [1, 2, 3, 4, 5].map((n) => ({ ...base, sessionId: `s-w${n}`, title: `Job ${n}` }));
    act(() => queryClient.setQueryData(q!.queryKey, { ...data, [CHIEF]: five }));
    await userEvent.hover(await screen.findByRole('button', { name: fill(strings['bg.trigger'], { summary: fill(strings['bg.working_other'], { count: '5' }) }) }));
    const tip = await screen.findByRole('tooltip', {}, { timeout: 3000 });
    expect(tip.textContent).toContain('Job 3');
    expect(tip.textContent).not.toContain('Job 4');
    expect(tip.textContent).toContain(fill(strings['bg.tipMore_other'], { count: '2' }));
  }, 30000);
});
