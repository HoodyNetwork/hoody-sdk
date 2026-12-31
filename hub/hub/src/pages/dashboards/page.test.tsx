// Vitest: a dashboard on its page. What must hold above all: a script that does something is called by a press and by
// nothing else, once per press.
import { answers, botsListRoute, computerLifecycleRoute, containersRoute, fixtureWorld, queryClient, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { scriptRoute as dashboardScriptRoute } from '@core/dashboardActions';
import { ownRoute as dashboardReadRoute } from '@core/ownData';
import type { TileDoc } from '@kit';
import type { ComputerNumber, HubNumber, Reads } from '@kit/theme/v3/tiles';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { sampleDashboards, samples } from './fixtures';
import page from './page';

const calls = { read: [] as FixtureRequest[], run: [] as FixtureRequest[], power: [] as FixtureRequest[] };
const orders = {
  signups_today: 42, signups_yesterday: 37, revenue_today: 1893.4, signups_week: [31, 28, 40], days: ['Mon', 'Tue', 'Wed'], week_days: ['Mon', 'Tue', 'Wed'],
  signups: [{ id: '1043', fee: 59.9, at: '2026-12-24T09:00:00Z', state: 'ok' }],
  wait_minutes: 25, next: [{ job: 'Web', kind: 'build' }, { job: 'API', kind: 'test' }, { job: 'Docs', kind: 'deploy' }, { job: 'Data', kind: 'backup' }],
};
/** What the script behind the button answers in this test. */
let ran: () => FixtureAnswer | Promise<FixtureAnswer>;
/** What a start, stop or restart answers in this test. */
let power: () => FixtureAnswer;
const atlas = fixtureWorld.computer('atlas');
const rules = [
  reply(dashboardReadRoute, (req) => { calls.read.push(req); return answers.ok(orders); }),
  reply(dashboardScriptRoute, (req) => { calls.run.push(req); return ran(); }),
  reply(computerLifecycleRoute, (req) => { calls.power.push(req); return power(); }),
];
const open = (path: string) => renderPage(page, { path, rules, latency: 'instant' });
const restock = () => screen.findByRole('button', { name: /backup/ });
const refresh = () => act(async () => { await queryClient.refetchQueries(); });
const counter = samples.find((d) => d.id === 'counter')!;
beforeEach(() => {
  for (const list of Object.values(calls)) list.length = 0;
  ran = () => answers.ok({ ok: true });
  power = () => answers.ok({ data: {} });
  sampleDashboards(samples);
});

describe('a dashboard on its page', () => {
  it('draws the values its script answers, read with GET from the chosen address', async () => {
    await open('/dashboards/counter');
    expect((await screen.findAllByText('42')).length).toBeGreaterThan(0);
    expect(await screen.findByText('1043')).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('App counter · Hub'));
    // Four tiles read this one script: one call.
    expect(calls.read.map((r) => r.path)).toEqual(['/my-app/signups']);
  });

  it('draws each worked example whole: every tile has its value, none a trouble', async () => {
    for (const [id, words] of [['app', ['My app', '1043', 'support-desk']], ['developer', ['Machines', 'worker', 'package-cache']], ['beginner', ['Easy Hub', 'Chat', 'Help']]] as const) {
      const drawn = await open(`/dashboards/${id}`);
      for (const word of words) expect((await screen.findAllByText(word)).length, `${id}: ${word}`).toBeGreaterThan(0);
      await waitFor(() => expect(document.querySelectorAll('[data-kit="tile"]:not([data-kind])')).toHaveLength(0));
      expect(screen.queryByText(/did not answer/), id).toBeNull();
      drawn.unmount();
    }
  });

  it('has every value its sample dashboards read in the sample answer', async () => {
    expect(samples.length).toBeGreaterThan(10);
    for (const { id } of samples) {
      const drawn = await renderPage(page, { path: `/dashboards/${id}`, latency: 'instant' }); // no rules of this file: fixtures.ts answers
      await waitFor(() => expect(document.querySelectorAll('[data-kit="tile"]:not([data-kind])'), id).toHaveLength(0));
      expect(screen.queryAllByText(/in the answer$/).map((x) => x.textContent), id).toEqual([]);
      drawn.unmount();
    }
  });

  it('draws a strip as one line with the way to its page, and marks the lead and the two beside it', async () => {
    await open('/dashboards/day');
    expect((await screen.findByRole('link', { name: 'Open: Bots waiting for you' })).getAttribute('href')).toContain('/bots');
    expect(screen.getByRole('heading', { name: 'Bots waiting for you' })).toBeInTheDocument();
    expect([...document.querySelectorAll('[data-shape]')].map((x) => x.getAttribute('data-shape'))).toEqual(['strip', 'lead', 'beside', 'beside', 'strip', 'strip', 'strip']);
    // What the Hub counts and what one computer tells has a page to open; the buttons of a strip stay buttons.
    await screen.findByRole('link', { name: 'Open: App server' });
    expect(screen.getAllByRole('link', { name: /^Open:/ }).map((x) => x.getAttribute('aria-label'))).toEqual(['Open: Bots waiting for you', 'Open: App server']);
    expect(await restock()).toBeInTheDocument();
  });

  it('leads from every value of the Hub to its page, by a link with the tile’s name, and from own data nowhere', async () => {
    const count = (id: string, title: string, reads: Reads<HubNumber, ComputerNumber>): TileDoc => ({ id, title, number: { reads, as: 'default', unit: '', before: 'none', better: 'none', line: 'none' } });
    const tiles: TileDoc[] = [
      count('tile-1', 'Unread email', { hub: 'mail.unread' }), count('tile-2', 'Bots waiting', { hub: 'bots.waiting' }),
      count('tile-3', 'News', { hub: 'notifications.unread' }), count('tile-4', 'Machines', { hub: 'computers.all' }), count('tile-5', 'Money left', { hub: 'account.balance' }),
      { id: 'tile-6', title: 'All well', state: { reads: { hub: 'computers' }, says: 'none' } },
      count('tile-7', 'Orders', { from: 'own-1', field: 'signups_today' }), count('tile-8', 'Shop programs', { computer: 'own-2', reads: 'programs.running' }),
    ];
    sampleDashboards([{ ...counter, tiles: tiles.map((tile) => ({ size: 's' as const, tile })) }]);
    await open('/dashboards/counter');
    for (const [name, to] of [['Unread email', '/mail'], ['Bots waiting', '/bots'], ['News', '/notifications'], ['Machines', '/computers'], ['Money left', '/billing'], ['All well', '/computers'], ['Shop programs', '/computers?sel=']] as const) {
      expect((await screen.findByRole('link', { name })).getAttribute('href'), name).toContain(to);
    }
    expect(screen.getByRole('heading', { name: 'Orders' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Orders' })).toBeNull();
  });

  it('flags a count of failed programs, and says the whole of a small gauge', async () => {
    const failed = (id: string, title: string, computer: string): TileDoc => ({ id, title, number: { reads: { computer, reads: 'programs.failed' }, as: 'default', unit: '', before: 'none', better: 'down', line: 'none' } });
    const gauge = (id: string, title: string, computer: string, reads: 'cpu' | 'memory', warn: number, danger: number): TileDoc => ({ id, title, meter: { reads: { computer, reads }, as: 'default', unit: '', most: 'default', warn, danger } });
    const small = [failed('tile-1', 'Build: failed programs', 'own-1'), gauge('tile-2', 'Build: memory', 'own-1', 'memory', 80, 90), failed('tile-3', 'Live: failed programs', 'own-2'), gauge('tile-4', 'Live: processor', 'own-2', 'cpu', 70, 90)];
    // Both computers of the worked example, its values in tiles of their own.
    sampleDashboards([{ ...samples.find((d) => d.id === 'developer')!, tiles: small.map((x) => ({ size: 's' as const, tile: x })) }]);
    await open('/dashboards/developer');
    const tile = async (title: string) => (await screen.findByRole('heading', { name: title })).closest<HTMLElement>('[data-kind]')!;
    await waitFor(async () => expect(within(await tile('Live: failed programs')).getByText('Needs a look')).toBeInTheDocument());
    expect(within(await tile('Build: failed programs')).queryByText('Needs a look')).toBeNull();
    expect(within(await tile('Build: memory')).getByText(/^of .+ · .+, high$/)).toBeInTheDocument();
    // A gauge whose value is the share itself says it once.
    expect(within(await tile('Live: processor')).getByText('High')).toBeInTheDocument();
  });

  it('shows every tile with its title and a quiet place for its value while its script has not answered', async () => {
    const never = reply(dashboardReadRoute, () => new Promise<FixtureAnswer>(() => {}));
    await renderPage(page, { path: '/dashboards/app', rules: [never, ...rules], latency: 'instant' });
    for (const name of ['Sign-ups today', 'Revenue today', 'Last sign-ups']) {
      const card = (await screen.findByRole('heading', { name })).closest<HTMLElement>('[data-footprint]')!;
      expect(card.querySelector('[data-skeleton]'), name).not.toBeNull();
      expect(card.textContent).not.toMatch(/\d/);
    }
  });

  it('calls a computer that is starting neither off nor stopped', async () => {
    const list = reply(containersRoute, answers.ok({ data: { computers: [{ ...fixtureWorld.computer('atlas'), status: 'starting' }] } }));
    await renderPage(page, { path: '/dashboards/counter', rules: [list, ...rules], latency: 'instant' });
    expect(await screen.findByText('Starting')).toBeInTheDocument();
    expect((await screen.findAllByText('atlas: Starting')).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Stopped|is off/)).toBeNull();
    expect(calls.read).toEqual([]);
  });

  it('reads nothing for a dashboard nobody has connected, and offers the choice', async () => {
    await open('/dashboards/received');
    expect(await screen.findByRole('button', { name: 'Connect' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /backup/ })).toBeNull();
    // What the Hub knows by itself stands there all the same.
    expect(await screen.findByText('Your Bots')).toBeInTheDocument();
    expect(screen.queryByText('Sign-ups today')).toBeNull();
    expect([calls.read, calls.run]).toEqual([[], []]);
  });

  const pick = async () => {
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(await within(dialog).findByRole('button', { name: /Pick one/ }));
    await userEvent.click(await screen.findByRole('option', { name: /atlas/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Use this' }));
  };

  it('asks in one line while nothing is connected, then in one line for each computer, and one choice fills every box that waits for it', async () => {
    await open('/dashboards/sites');
    // Eight tiles read four computers: one line in place of all of them.
    expect(await screen.findByText(/^Nothing is connected yet\. .*the app.*the blog.*the forum.*the wiki/)).toBeInTheDocument();
    expect(document.querySelectorAll('[data-kit="tile"]')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Choose a computer' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Connect' }));
    expect(await screen.findByText('For: The computer the app runs on (1 of 4)')).toBeInTheDocument();
    await pick();
    // The next one is asked for at once; who has enough for now closes it.
    expect(await screen.findByText('For: The computer the blog runs on (2 of 4)')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText(/^Nothing is connected yet/)).toBeNull();
    expect(document.querySelectorAll('[data-kit="tile"]')).toHaveLength(8);
    expect(screen.getAllByRole('button', { name: 'Choose a computer' })).toHaveLength(3);
    expect(screen.getAllByText('Press to see your computers and pick the one to show here.')).toHaveLength(3);
    expect(screen.getAllByText(/^Shown once “/)).toHaveLength(3);
    expect(document.querySelectorAll('[data-empty-compact]')).toHaveLength(6);
  });

  it('shows named computers one below the other, and one choice fills every row of the same computer', async () => {
    await open('/dashboards/websites');
    const row = async (name: string) => (await screen.findByRole('rowheader', { name })).closest('tr')!;
    await waitFor(async () => expect((await row('Blog')).textContent).toMatch(/Running.*Needs a look.*worker.*48%/));
    expect((await row('App')).textContent).toMatch(/Running.*0.*76%/);
    expect(within(await row('App')).getByRole('link', { name: 'App' }).getAttribute('href')).toMatch(/^#\/computers\?sel=atlas\./);
    expect((await row('Forum')).textContent).toContain('The computer the forum runs on');
    expect((await row('Wiki')).textContent).toContain('Shown once “Forum” is connected');
    await userEvent.click(screen.getByRole('button', { name: 'Choose a computer' }));
    await pick();
    await waitFor(async () => expect((await row('Wiki')).textContent).toMatch(/76%/));
    expect((await row('Forum')).textContent).toMatch(/76%/);
    expect(screen.queryByRole('button', { name: 'Choose a computer' })).toBeNull();
  });

  it('begins the next choice with the computer of the one before', async () => {
    const received = samples.find((d) => d.id === 'received')!;
    const [orders1, server, script] = received.own;
    sampleDashboards([{ ...received, own: [server!, script!, orders1!] }]);
    await open('/dashboards/received');
    await userEvent.click(await screen.findByRole('button', { name: 'Connect' }));
    await pick();
    expect(await screen.findByText(/^For: the backup script \(2 of 3\)/)).toBeInTheDocument();
    await waitFor(() => expect(within(screen.getByRole('dialog')).getByRole('button', { name: /Computer/ })).toHaveTextContent('atlas'));
  });

  it('tells a wall how many lines a list and a table have, and how wide they are', async () => {
    const says = (name: string) => Number(document.querySelector<HTMLElement>('[data-lines]')!.style.getPropertyValue(name));
    const first = await open('/dashboards/waiting');
    await screen.findByText('API');
    expect(says('--down')).toBe(4);
    expect(says('--across')).toBeGreaterThan(5);
    first.unmount();
    await open('/dashboards/ten');
    await screen.findByText('1043');
    // One sign-up and the table's head.
    expect(says('--down')).toBe(2);
    expect(says('--across')).toBeGreaterThan(8);
  });
});

describe('a button', () => {
  it('never calls its script by being drawn, read again, shown again or when the network comes back', async () => {
    const first = await open('/dashboards/counter');
    await restock();
    for (let i = 0; i < 3; i += 1) await refresh();
    act(() => { for (const e of ['visibilitychange', 'focus', 'offline', 'online']) window.dispatchEvent(new Event(e)); });
    await refresh();
    first.unmount();
    await open('/dashboards/counter');
    await restock();
    await refresh();
    expect(calls.read.length).toBeGreaterThan(1);
    expect([calls.run, calls.power]).toEqual([[], []]);
  });

  it('calls it once for one press, says how it ended, and reads the values once more', async () => {
    await open('/dashboards/counter');
    await screen.findByText('1043');
    expect(calls.read).toHaveLength(1);
    await userEvent.click(await restock());
    expect(await screen.findByText('Done')).toBeInTheDocument();
    expect(calls.run.map((r) => [r.method, r.path])).toEqual([['POST', '/my-app/backup']]);
    await waitFor(() => expect(calls.read.map((r) => r.method)).toEqual(['GET', 'GET']));
  });

  it('sends nothing for a second press while the first is on its way', async () => {
    let end: (a: FixtureAnswer) => void = () => undefined;
    ran = () => new Promise<FixtureAnswer>((resolve) => { end = resolve; });
    await open('/dashboards/counter');
    const button = await restock();
    await userEvent.dblClick(button);
    expect(await screen.findByText('On its way')).toBeInTheDocument();
    await userEvent.click(button);
    expect(calls.run).toHaveLength(1);
    end(answers.ok({ ok: true }));
    expect(await screen.findByText('Done')).toBeInTheDocument();
    expect(calls.run).toHaveLength(1);
  });

  it('does not call again when the answer is lost, and says it is not known whether it ran', async () => {
    ran = () => answers.lost(0);
    await open('/dashboards/counter');
    await userEvent.click(await restock());
    expect(await screen.findByText(/It is not known whether it ran/)).toBeInTheDocument();
    act(() => { for (const e of ['offline', 'online', 'focus']) window.dispatchEvent(new Event(e)); });
    await refresh();
    expect(calls.run).toHaveLength(1);
  });

  it('does not say "did not work" for a script the way to it gave no answer from', async () => {
    for (const status of [502, 503, 504]) {
      ran = () => ({ status, body: { error: 'no answer' } });
      const drawn = await open('/dashboards/counter');
      await userEvent.click(await restock());
      expect(await screen.findByText(/It is not known whether it ran/), String(status)).toBeInTheDocument();
      expect(screen.queryByText('Did not work')).toBeNull();
      drawn.unmount();
    }
    expect(calls.run).toHaveLength(3);
  });

  it('keeps a restart nobody answered in sight, sends no second one, and lets it go only after the warning', async () => {
    power = () => answers.lost(0);
    await open('/dashboards/counter');
    const restart = () => screen.findByRole('button', { name: 'Restart atlas' });
    await userEvent.click(await restart());
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Restart' }));
    expect(await screen.findByText('Restart may have gone through')).toBeInTheDocument();
    expect(await restart()).toBeDisabled();
    // No read can prove a restart, so none is offered.
    expect(screen.queryByRole('button', { name: 'Check again' })).toBeNull();
    await refresh();
    expect(await screen.findByText('Restart may have gone through')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Stop tracking' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Stop tracking' }));
    await waitFor(() => expect(screen.queryByText('Restart may have gone through')).toBeNull());
    await waitFor(async () => expect(await restart()).toBeEnabled());
    expect(calls.power).toHaveLength(1);
  });

  it('proves a stop with a read, never with a second stop', async () => {
    power = () => answers.lost(0);
    const both: TileDoc = { id: 'tile-6', title: 'Do it now', actions: { buttons: [{ do: 'computer.restart', on: 'own-2' }, { do: 'computer.stop', on: 'own-2' }] } };
    sampleDashboards([{ ...counter, tiles: [{ size: 's', tile: both }] }]);
    let status = 'running';
    await renderPage(page, { path: '/dashboards/counter', latency: 'instant', rules: [...rules, reply(containersRoute, () => answers.ok({ data: { computers: [{ ...atlas, status }] } }))] });
    await userEvent.click(await screen.findByRole('button', { name: 'Stop atlas' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Stop' }));
    // Said once, at the button that sent it; the other one waits too.
    expect(await screen.findAllByText('Stop may have gone through')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Restart atlas' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText('Stop may have gone through')).toBeInTheDocument();
    status = 'stopped';
    await userEvent.click(await screen.findByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(screen.queryByText('Stop may have gone through')).toBeNull());
    expect(calls.power).toHaveLength(1);
  });

  it('says of a Bot whose computer did not answer that it cannot be reached, not that it is gone', async () => {
    const write: TileDoc = { id: 'tile-6', title: 'Write', actions: { buttons: [{ do: 'bot.write', on: 'own-4' }] } };
    const bot = { shape: 'bot', computer: atlas.id, realm: fixtureWorld.realm('Personal').id, bot: 'support-desk' } as const;
    sampleDashboards([{ ...counter, own: [{ id: 'own-4', says: 'the shop Bot', shape: 'bot', every: 'default' }], connections: { 'own-4': bot }, tiles: [{ size: 's', tile: write }] }]);
    await renderPage(page, { path: '/dashboards/counter', latency: 'instant', rules: [...rules, reply(botsListRoute, (r) => (r.target?.container.id === atlas.id ? { status: 500, body: {} } : answers.ok({ items: [], suspended_count: 0, meta: { total: 0 } })))] });
    expect(await screen.findByText('Not reachable now')).toBeInTheDocument();
    expect(screen.queryByText('No longer there')).toBeNull();
    expect(screen.queryByRole('button', { name: /Choose/ })).toBeNull();
  });

  it('asks before it restarts a computer, and sends nothing until the answer', async () => {
    await open('/dashboards/counter');
    await userEvent.click(await screen.findByRole('button', { name: 'Restart atlas' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(calls.power).toEqual([]);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Restart' }));
    await waitFor(() => expect(calls.power).toHaveLength(1));
    expect(calls.power[0]!.path).toMatch(/\/restart$/);
  });

  it('counts a choice only for the shape it was made for, in both directions', async () => {
    const { 'own-1': values, 'own-3': script } = counter.connections;
    sampleDashboards([{ ...counter, connections: { ...counter.connections, 'own-1': script!, 'own-3': values! } }]);
    await open('/dashboards/counter');
    // One tile of the values and the button of the script ask for a choice; neither address is called.
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Choose a script' })).toHaveLength(2));
    expect(screen.queryByRole('button', { name: /backup|signups/ })).toBeNull();
    await refresh();
    expect([calls.read, calls.run]).toEqual([[], []]);
  });
});

describe('the list', () => {
  it('names every dashboard and links to its page', async () => {
    await open('/dashboards');
    expect((await screen.findByRole('link', { name: /My app/ })).getAttribute('href')).toContain('/dashboards/app');
  });
  it('says so when there is none, and when one is not there', async () => {
    sampleDashboards([]);
    await open('/dashboards');
    expect(await screen.findByText('No dashboard yet')).toBeInTheDocument();
  });
  it('leads back from a dashboard that is not there', async () => {
    await open('/dashboards/nothing');
    expect(await screen.findByText('This dashboard is not here')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboards' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All dashboards' })).toBeInTheDocument();
  });
  it('says under its name that a dashboard has no tile yet', async () => {
    sampleDashboards([{ ...counter, tiles: [] }]);
    await open(`/dashboards/${counter.id}`);
    expect(await screen.findByText('Nothing on this dashboard')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: counter.name })).toBeInTheDocument();
  });
});
