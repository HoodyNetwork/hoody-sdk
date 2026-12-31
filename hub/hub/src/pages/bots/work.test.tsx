// Vitest: the running tasks on the Work tab are a data view: newest first, a count, and a search over the task, what it waits on
// and the computer (its box is found by its placeholder: every kit search box is named "Search", and the Bots list has one too), kept in the address under a `w` prefix so it does not clash with the page's own keys.
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import { fixtureWorld } from '@core';
import mapStrings from './map/strings.en.json';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = (extra = '', state?: string) => renderPage(page, { ...(state ? { state } : {}), path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=work&wview=list${extra}` });
const table = async () => within(await screen.findByRole('table', { name: strings['work.title'] }));
/** The headings between the rows, in their order. */
const HEADS = [strings['work.group.waits'], strings['work.state.working'], strings['work.group.rest']];
const heads = (t: ReturnType<typeof within>): string[] => t.getAllByRole('row').flatMap((r: HTMLElement) => (within(r).queryByRole('link') ? [] : HEADS.filter((h) => (r.textContent ?? '').startsWith(h))));
const tasks = (t: ReturnType<typeof within>): string[] =>
  t
    .getAllByRole('row')
    .map((r: HTMLElement) => r.textContent ?? '')
    .filter((x: string) => /Read deploy log|Draft reply to a reader/.test(x));

describe('what opens first', () => {
  const bare = (state: string, extra = '') => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=work${extra}` });
  const map = () => screen.findByRole('region', { name: mapStrings.label.replace('{{bot}}', 'Chief') }, { timeout: 15000 });

  it('the map, with a way into every task; List is one press beside it', async () => {
    await bare('tasksFive');
    const m = within(await map());
    expect(await m.findAllByRole('link')).toHaveLength(5);
    expect(screen.queryByRole('table', { name: strings['work.title'] })).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: mapStrings.list }));
    await table();
    expect(screen.queryByRole('region', { name: mapStrings.label.replace('{{bot}}', 'Chief') })).toBeNull();
  }, 40000);

  it('the list for one task, and for an address with a search', async () => {
    await bare('taskAlone');
    await table();
    cleanup();
    await bare('tasksFive', '&wq=zzz');
    expect(await screen.findByText(strings['work.noMatch'])).toBeInTheDocument();
  }, 40000);
});

describe('running tasks', () => {
  it('a few: a task that waits on the person first, then the newest first, the count in the head; no search and no headings', async () => {
    // The activity line's Tasks for "needs approval" opens here: the waiting task is never behind a page of newer ones.
    await open();
    const t = await table();
    await t.findByText('Read deploy log');
    expect(tasks(t).map((x: string) => (/Read deploy log/.test(x) ? 'a1' : 'a2'))).toEqual(['a2', 'a1']);
    expect(screen.getByRole('heading', { name: `${strings['work.title']} · 2` })).toBeInTheDocument();
    expect(t.queryByText(strings['work.group.waits'])).toBeNull();
    expect(screen.queryByPlaceholderText(strings['work.search'])).toBeNull();
    // What it waits on is a sentence of its own under its state.
    const waiting = t.getAllByRole('row').find((r) => /Draft reply to a reader/.test(r.textContent ?? ''))!;
    expect(waiting).toHaveTextContent('Run a command that changes files in the my-app repository');
  });

  it('more than a glance holds: a search, a count and the headings, the tasks that wait first', async () => {
    await open('', 'manyTasks');
    const t = await table();
    await t.findByText('Read deploy log');
    expect(heads(t)).toEqual([strings['work.group.waits'], strings['work.state.working']]);
    expect(screen.getByText('14 tasks')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(strings['work.search'])).toBeInTheDocument();
  });

  it('30, and 200 of which none waits: what works stands before what rests, a page at a time', async () => {
    const chief = `${fixtureWorld.computers[0]!.id}~${fixtureWorld.realms[0]!.id}~chief`;
    const openOne = (sel: string) => renderPage(page, { state: 'manyAgents', path: `/bots?sel=${encodeURIComponent(sel)}&tab=work&wview=list` });
    await openOne(chief);
    const t = await table();
    await waitFor(() => expect(screen.getByText('30 tasks')).toBeInTheDocument());
    expect(heads(t).slice(0, 2)).toEqual([strings['work.group.waits'], strings['work.state.working']]);
    // A page, not a wall: 20 of them, then Show more.
    expect(t.getAllByRole('link', { name: /^Open task/ })).toHaveLength(20);
    cleanup();
    await openOne(chief.replace('chief', 'scout'));
    const u = await table();
    await waitFor(() => expect(screen.getByText('200 tasks')).toBeInTheDocument());
    expect(heads(u)[0]).toBe(strings['work.state.working']);
  }, 30000);

  it('search finds a task by what it waits on and never writes it to the address', async () => {
    const { router } = await open('', 'manyTasks');
    const t = await table();
    await t.findByText('Read deploy log');
    // One paste, not a keystroke per letter: each key re-renders the whole Bots page and writes the address (15 s under load).
    await userEvent.click(screen.getByPlaceholderText(strings['work.search']));
    await userEvent.paste('my-app repository');
    await waitFor(() => expect(t.queryByText('Read deploy log')).toBeNull());
    expect(t.getByText('Draft reply to a reader')).toBeInTheDocument();
    expect((router.state.location.search as Record<string, unknown>).wq).toBeUndefined();
    expect(router.state.location.href).not.toContain('my-app');
  }, 30000);

  it('a kept search that hides the task waiting on the person says so above the list, and Show all tasks shows it (keyboard to the search)', async () => {
    // The line's "1 task needs approval" opens Tasks with the search kept from before ("deploy log": not the waiting one).
    await open('&wq=deploy%20log');
    const t = await table();
    await t.findByText('Read deploy log');
    expect(t.queryByText('Draft reply to a reader')).toBeNull();
    expect(screen.getByText(strings['work.waitsHidden_one'].replace('{{count}}', '1'))).toBeInTheDocument();
    // From the keyboard: the button goes with its note, and the keyboard is left on the search it cleared, not the page.
    screen.getByRole('button', { name: strings['work.clearSearch'] }).focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(t.getByText('Draft reply to a reader')).toBeInTheDocument());
    expect(screen.queryByText(strings['work.waitsHidden_one'].replace('{{count}}', '1'))).toBeNull();
    expect(document.activeElement).toBe(screen.getByPlaceholderText(strings['work.search']));
  }, 30000);

  it('a search from the address with no match says so and offers to clear it', async () => {
    await open('&wq=zzz');
    expect(await screen.findByText(strings['work.noMatch'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Clear filters/ })).toBeInTheDocument();
  });
});
