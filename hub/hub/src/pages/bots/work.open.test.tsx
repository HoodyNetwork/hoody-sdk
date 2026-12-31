// Vitest: a task on the Work tab opens. Its title is a real link (keyboard, a name that says what it opens, an address a middle
// press or Ctrl/Cmd press opens in a new tab); a plain press opens the task view in place with one history entry, and Back closes
// it. The row itself opens it too. The view shows what the task waits on. A finished task opens the same way, also from a saved
// address that is not in the open list (the finished list opens and is read until it is there), and an address of a task the
// Bot does not have says so. A task that leaves the open list while shown stays shown, read only, as does one shown from a list
// whose last refresh failed. A live task's approval card offers the Bot's Allow everything in the Bot's words, only while it is
// confirmed Off.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import svStrings from '@kit/agent/SessionView.strings.en.json';
import { openMoreChoices } from './gate.testkit';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = (state?: string, extra = '') => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=work&wview=list${extra}` });
const tasks = async () => within(await screen.findByRole('table', { name: strings['work.title'] }));
const openName = (title: string) => strings['work.openOne'].replace('{{title}}', title);
const search = (router: { state: { location: { search: unknown } } }) => router.state.location.search as Record<string, unknown>;

describe('a task row opens its task', () => {
  it('its title is a link named for what it opens, to this view with the task open', async () => {
    await open();
    const link = (await tasks()).getByRole('link', { name: openName('Read deploy log') });
    const href = link.getAttribute('href') ?? '';
    expect(href).toContain('wsel=sess-a1');
    expect(href).toContain('tab=work');
    expect(href).not.toContain('finished=1');
  }, 30000);

  it('a plain press opens the task view in place with one history entry; Back closes it', async () => {
    const { router } = await open();
    const before = router.history.length;
    await userEvent.click((await tasks()).getByRole('link', { name: openName('Read deploy log') }));
    expect(await screen.findByRole('dialog', { name: 'Read deploy log' })).toBeInTheDocument();
    expect(search(router).wsel).toBe('sess-a1');
    expect(router.history.length).toBe(before + 1);
    act(() => router.history.back());
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Read deploy log' })).toBeNull());
    expect(search(router).wsel).toBeUndefined();
  }, 30000);

  // jsdom follows a link's address whatever the keys (it has no tabs), so the rule is proved on the press itself: only a plain
  // press is taken over (its default prevented); one with Ctrl, Cmd or Shift keeps the browser's own (a new tab or window,
  // proved in a real browser by tasks.open.spec.ts). A middle press is no click at all (auxclick): the link's address is native.
  it('a press with Ctrl, Cmd or Shift is left to the browser', async () => {
    await open();
    const link = (await tasks()).getByRole('link', { name: openName('Read deploy log') });
    for (const keys of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }]) {
      const ev = new MouseEvent('click', { bubbles: true, cancelable: true, ...keys });
      act(() => { link.dispatchEvent(ev); });
      expect(ev.defaultPrevented).toBe(false);
    }
  }, 30000);

  it('the keyboard reaches the link and Enter opens it', async () => {
    const { router } = await open();
    const link = (await tasks()).getByRole('link', { name: openName('Read deploy log') });
    // This Bot waits for the person: on this tab one line says so (BotPane). It never takes the keyboard.
    act(() => link.focus());
    await act(() => new Promise((r) => { setTimeout(r, 300); }));
    expect(link).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(search(router).wsel).toBe('sess-a1'));
  }, 30000);

  it('a press on the row itself opens the task as well', async () => {
    const { router } = await open();
    const row = (await (await tasks()).findByText('Draft reply to a reader')).closest('tr') as HTMLElement;
    const started = row.querySelectorAll('td')[row.querySelectorAll('td').length - 1] as HTMLElement;
    await userEvent.click(started);
    await waitFor(() => expect(search(router).wsel).toBe('sess-a2'));
  }, 30000);
});

describe('the task view', () => {
  it('a waiting task shows its state word, where it runs, and Open in AI to the same chat on the Bot\'s computer', async () => {
    await open(undefined, '&wsel=sess-a2');
    const view = await screen.findByRole('dialog', { name: 'Draft reply to a reader' });
    expect(within(view).getByText(strings['work.state.waiting'])).toBeInTheDocument();
    // Its facts: Runs on, then the computer.
    const runsOn = within(view).getByText(strings['task.view.factRunsOn']);
    expect(runsOn.closest('div, li')?.textContent).toContain('atlas');
    // The Bot's own computer and realm, never the top bar's: the address names both, and the end of the computer's id.
    expect(within(view).getByRole('link', { name: strings['task.view.openAI'] }).getAttribute('href')).toMatch(/\/ai\/c\/sess-a2\?computer=[^&]+&realm=[^&]+&idend=[^&]+$/);
    // An open task has Message and Stop; nothing is sent by opening it.
    expect(within(view).getByRole('button', { name: strings['task.message'] })).toBeInTheDocument();
    expect(within(view).getByRole('button', { name: strings['work.stopMenu'] })).toBeInTheDocument();
  }, 30000);

  it('a finished task\'s address opens it from the finished list (written finished=1, read until found)', async () => {
    const { router } = await open('manyFinished', '&wsel=sess-f20');
    const view = await screen.findByRole('dialog', { name: 'Finished task 20' }, { timeout: 10000 });
    expect(search(router).finished).toBe('1');
    // A finished task has nothing to send.
    expect(within(view).queryByRole('button', { name: strings['task.message'] })).toBeNull();
    expect(within(view).queryByRole('button', { name: strings['work.stopMenu'] })).toBeNull();
  }, 30000);

  it('a live task\'s approval card offers the Bot\'s Allow everything, in the Bot\'s words, beside its own choices', async () => {
    await open('tasksLive', '&wsel=s-wait');
    const view = await screen.findByRole('dialog', { name: 'Deploy the staging site' });
    // Until the conversation is read, the list's state stands above it.
    expect(within(view).getByText(strings['task.view.factState'])).toBeInTheDocument();
    // The offer is the Bot's setting, never the chat's: it is named for the Bot's tasks. Pressing it opens Settings > Behaviour
    // (tasks.open.spec.ts).
    await openMoreChoices(view);
    expect(await within(view).findByRole('button', { name: strings['allow.cardAll'] })).toBeInTheDocument();
    expect(within(view).queryByRole('button', { name: /in this chat/ })).toBeNull();
    // The card's own choices stay.
    expect(within(view).getByRole('button', { name: /^Allow once/ })).toBeInTheDocument();
    // Once it is read, that card says the state: the list's word is not repeated above it.
    await waitFor(() => expect(within(view).queryByText(strings['task.view.factState'])).toBeNull());
  }, 40000);

  it('the Bot\'s Allow everything is offered only while it is confirmed Off: not while mixed or unknown', async () => {
    const { queryClient } = await open('tasksLive', '&wsel=s-wait');
    const view = await screen.findByRole('dialog', { name: 'Deploy the staging site' });
    await openMoreChoices(view);
    expect(await within(view).findByRole('button', { name: strings['allow.cardAll'] })).toBeInTheDocument();
    const q = queryClient.getQueryCache().findAll().find((x) => x.queryKey[2] === 'view' && CHIEF in ((x.state.data as Record<string, unknown> | undefined) ?? {}));
    expect(q).toBeDefined();
    const setBot = (patch: Record<string, unknown>) =>
      act(() => {
        queryClient.setQueryData(q!.queryKey, (d: Record<string, Record<string, unknown>>) => ({ ...d, [CHIEF]: { ...d[CHIEF], ...patch } }));
      });
    // A task has not applied Off yet: mixed.
    setBot({ yolo: false, yoloUnapplied: { pending: 1, refused: 0 } });
    await waitFor(() => expect(within(view).queryByRole('button', { name: strings['allow.cardAll'] })).toBeNull());
    // Confirmed Off again: offered again; then a read that does not say what the tasks applied: unknown.
    setBot({ yolo: false, yoloUnapplied: { pending: 0, refused: 0 } });
    expect(await within(view).findByRole('button', { name: strings['allow.cardAll'] })).toBeInTheDocument();
    setBot({ yolo: false, yoloUnapplied: undefined });
    await waitFor(() => expect(within(view).queryByRole('button', { name: strings['allow.cardAll'] })).toBeNull());
  }, 40000);

  it('a task that leaves the open list while its view is shown stays shown, never called unavailable meanwhile', async () => {
    const { queryClient } = await open('tasksLive', '&wsel=s-wait');
    const view = await screen.findByRole('dialog', { name: 'Deploy the staging site' });
    // While open: the Bot's Allow everything offer and Stop are there (so their absence below is the kept task's).
    await openMoreChoices(view);
    expect(await within(view).findByRole('button', { name: strings['allow.cardAll'] })).toBeInTheDocument();
    expect(within(view).getByRole('button', { name: strings['work.stopMenu'] })).toBeInTheDocument();
    const q = queryClient.getQueryCache().findAll().find((x) => JSON.stringify(x.queryKey).includes('"delegates"') && JSON.stringify(x.state.data ?? null).includes('s-wait'));
    expect(q, 'the open tasks read').toBeDefined();
    const data = q!.state.data as Record<string, Array<{ sessionId: string }>>;
    // The next read of the open tasks no longer has it (it finished): the finished list is looked through, the view stays.
    act(() => queryClient.setQueryData(q!.queryKey, Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.filter((d) => d.sessionId !== 's-wait')]))));
    // Said so, the same view (its conversation not dropped), never called unavailable.
    expect(await within(view).findByText(strings['task.view.leaving'])).toBeInTheDocument();
    expect(view.isConnected).toBe(true);
    expect(screen.getByRole('dialog', { name: 'Deploy the staging site' })).toBeInTheDocument();
    expect(screen.queryByText(strings['task.view.missing'])).toBeNull();
    // Nothing that acts on it is offered meanwhile (no Message, Stop or the Bot's Allow everything), and its conversation is read
    // only: its approval card decides nothing new and says why.
    await waitFor(() => expect(within(view).queryByRole('button', { name: strings['allow.cardAll'] })).toBeNull());
    expect(within(view).queryByRole('button', { name: strings['work.stopMenu'] })).toBeNull();
    expect(within(view).queryByRole('button', { name: strings['task.message'] })).toBeNull();
    expect(await within(view).findByText(svStrings['sv.why.read_only'])).toBeInTheDocument();
  }, 40000);

  it('a task shown from a list whose last refresh failed is read only: its approval card decides nothing, and says why', async () => {
    const { queryClient } = await open('tasksLive', '&wsel=s-wait');
    const view = await screen.findByRole('dialog', { name: 'Deploy the staging site' });
    await openMoreChoices(view);
    expect(await within(view).findByRole('button', { name: strings['allow.cardAll'] })).toBeInTheDocument();
    expect(within(view).queryByText(svStrings['sv.why.read_only'])).toBeNull();
    const q = queryClient.getQueryCache().findAll().find((x) => JSON.stringify(x.queryKey).includes('"delegates"') && JSON.stringify(x.state.data ?? null).includes('s-wait'));
    expect(q, 'the open tasks read').toBeDefined();
    act(() => q!.setState({ ...q!.state, status: 'error', error: new Error('server'), fetchStatus: 'idle' }));
    expect(await within(view).findByText(svStrings['sv.why.read_only'])).toBeInTheDocument();
    expect(within(view).queryByRole('button', { name: strings['allow.cardAll'] })).toBeNull();
    expect(within(view).queryByRole('button', { name: strings['task.message'] })).toBeNull();
    expect(within(view).getAllByText(strings['bg.stale']).length).toBeGreaterThan(0);
  }, 40000);

  it('when the last refresh of the open tasks failed, the Tasks tab says its rows may be out of date', async () => {
    const { queryClient } = await open('tasksBackground');
    await tasks();
    const q = queryClient.getQueryCache().findAll().find((x) => JSON.stringify(x.queryKey).includes('"delegates"') && JSON.stringify(x.state.data ?? null).includes('s-wait'));
    expect(q).toBeDefined();
    expect(screen.queryByText(strings['bg.stale'])).toBeNull();
    // The data stays; only the last refresh failed.
    act(() => q!.setState({ ...q!.state, status: 'error', error: new Error('server'), fetchStatus: 'idle' }));
    expect(await screen.findByText(strings['bg.stale'])).toBeInTheDocument();
    expect((await tasks()).getByRole('link', { name: openName('Deploy the staging site') })).toBeInTheDocument();
  }, 30000);

  it('an address of a task this Bot does not have says it is unavailable', async () => {
    await open(undefined, '&wsel=sess-nope');
    expect(await screen.findByText(strings['task.view.missing'], undefined, { timeout: 10000 })).toBeInTheDocument();
  }, 30000);
});
