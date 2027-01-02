// Vitest: the feed drawn from the platform's own notices (fixture state `feed`): what waits comes first, then the rest
// by age; several alike stand as one row; each notice leads to its place; news from Hoody carries its own link.
// Unfiltered, what waits is the list's first group "Needs you", with rows of its own (parts/NeedsFirst.tsx), and the reading
// pane shows the newest of it until a notice is opened.
import { beforeEach, describe, expect, it } from 'vitest';
import { bootFixtureCore, fixtureWorld } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
// eslint-disable-next-line no-restricted-imports -- what the app shell tells the page, a test harness
import type { ShellData } from '@shell/context';
import { links as keyLinks } from '../keys/links';
import { FEED, INCIDENT, KEY_NAMES, doneAckSends, resetFixtureServer } from './fixtures';
import { inboxTestkit, markAllName, markInboxName, sayYesToAll } from './inbox.testkit';
import page from './page';
import strings from './strings.en.json';

const { closeMenu, feedTable, menuOf, noticeRows, openNotice: detail, openNow, readItem, rowOf } = inboxTestkit(kitStrings);

const T = { timeout: 8000 };
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k]));
// The table is looked up at each read: opening the detail lays the list out again.
const rowsNow = () => noticeRows(screen.getByRole('table'));
const titles = () => rowsNow().map((r) => r.querySelector('bdi')?.textContent ?? '');
const heads = () => Array.from(screen.getByRole('table').querySelectorAll('tr[data-group-row] button[aria-expanded]')).map((b) => b.textContent ?? '');
/** What waits, as the list's first group: its rows, and the notices' titles among them (a notice's row
 *  has its id; its three dots go once it is read, where all that is left is the place its button leads to). */
const needs = () => within(screen.getByRole('list', { name: strings['period.needs'] }));
const needRow = (t: string) => needs().getByRole('link', { name: t }).closest('li') as HTMLElement;
const needTitles = () => needs().getAllByRole('listitem').filter((li) => /^[0-9a-f]{24}$/.test(li.dataset.topRow ?? '')).map((li) => within(li).getAllByRole('link')[0]!.textContent);
async function openNeed(t: string) {
  await userEvent.click(needs().getByRole('link', { name: t }));
  return detail();
}
async function feed(path = '/notifications', shell?: ShellData) {
  const out = await renderPage(page, { state: 'feed', path, ...(shell ? { shell } : {}) });
  const table = await feedTable();
  await waitFor(() => expect(rowsNow().length).toBeGreaterThan(0), T);
  return { ...out, table };
}
async function open(id: string) {
  (await rowOf(id)).focus();
  await userEvent.keyboard('{Enter}');
  return detail();
}

describe('the feed', () => {
  beforeEach(() => {
    bootFixtureCore();
    resetFixtureServer();
  });

  it('what waits for the person comes first, then today, this week and earlier, newest first in each', async () => {
    await feed();
    expect(needTitles()).toEqual(['Computer failed', 'Notice about one of your servers']);
    expect(titles()).toEqual([
      'Hoody SDK and CLI 1.0.2',
      'API token created',
      'Two-factor authentication enabled',
      'Payment received',
      'Support reply',
      'Paid server renewed',
      expect.stringMatching(/^Computer '.+' is now running$/),
      'Added to project',
      // The read ones are in the same list, each at its age: one that needed the person no longer waits.
      'Support reply',
      'Hoody SDK and CLI 1.0.1',
      'Password changed',
      'Computer failed',
    ]);
    expect(heads().map((h) => [strings['period.needs'], strings['period.today'], strings['period.week'], strings['period.earlier']].find((w) => h.startsWith(w)))).toEqual([
      strings['period.needs'],
      strings['period.today'],
      strings['period.week'],
      strings['period.earlier'],
    ]);
  });

  it('a level shows only where it matters: the two that wait say it, a token note and a payment do not', async () => {
    await feed();
    const byTitle = (t: string) => rowsNow().find((r) => r.querySelector('bdi')?.textContent === t) as HTMLElement;
    expect(within(needRow('Computer failed')).getByText(strings['sev.ERROR'])).toBeInTheDocument();
    expect(within(needRow('Notice about one of your servers')).getByText(strings['sev.WARNING'])).toBeInTheDocument();
    for (const t of ['API token created', 'Payment received', 'Two-factor authentication enabled', 'Hoody SDK and CLI 1.0.2']) {
      for (const w of [strings['sev.ERROR'], strings['sev.WARNING'], strings['sev.SUCCESS'], strings['sev.INFO']]) expect(within(byTitle(t)).queryByText(w), `${t}: ${w}`).toBeNull();
    }
    expect(within(byTitle('API token created')).getByText(strings['tag.security'])).toBeInTheDocument();
    expect(within(byTitle('Hoody SDK and CLI 1.0.2')).getAllByText(strings['kind.news'])).not.toHaveLength(0);
  });

  it('an open notice has its words and its button in the pane; its row stays the row it was', async () => {
    await feed();
    const row = async () => within(await rowOf(FEED.news));
    const before = (await rowOf(FEED.news)).textContent;
    expect(before).toContain('Hoody SDK and CLI 1.0.2');
    const box = within(await open(FEED.news));
    expect((await box.findAllByText(/TypeScript SDK/)).length).toBeGreaterThan(0);
    expect(box.getByRole('link', { name: /Release notes/ })).toBeInTheDocument();
    expect((await row()).queryByRole('button', { name: 'Release notes' })).toBeNull();
    expect((await row()).getByRole('button', { name: kitStrings['table.rowActions'] })).toBeInTheDocument();
    // Read now: the same words without the dot's.
    await waitFor(async () => expect((await rowOf(FEED.news)).textContent).toBe(before?.replace(strings.unreadDot, '')), T);
  });

  it('each row offers the one place its notice leads to, in words, in its menu', async () => {
    await feed();
    const action = (t: string) => menuOf(rowsNow().find((r) => r.querySelector('bdi')?.textContent === t)?.getAttribute('data-row-id') ?? '');
    const says = (words: string) => expect.arrayContaining([expect.stringContaining(words)]) as unknown;
    expect(within(needRow('Computer failed')).getByRole('link', { name: strings['action.computers'] })).toBeInTheDocument();
    expect(within(needRow('Notice about one of your servers')).getByRole('link', { name: strings['action.notices'] })).toBeInTheDocument();
    expect(await action('API token created')).toEqual(says(strings['action.keys']));
    expect(await action('Support reply')).toEqual(says(strings['action.support']));
    expect(await action('Paid server renewed')).toEqual(says(strings['action.subscriptions']));
    expect(await action('Added to project')).toEqual(says(strings['action.projects']));
    // A notice's own link names its action itself.
    expect(await action('Payment received')).toEqual(says('Open wallet'));
    expect(await action('Hoody SDK and CLI 1.0.2')).toEqual(says('Release notes'));
  }, 30_000);

  it('a row says which one it is about: the keys of a fold and where they were made, the amount of a payment', async () => {
    await feed();
    expect((await rowOf(FEED.token)).textContent).toContain(KEY_NAMES.join(', '));
    expect((await rowOf(FEED.token)).textContent).toContain('192.0.2.x');
    expect(rowsNow().find((r) => r.querySelector('bdi')?.textContent === 'Payment received')?.textContent).toContain('$50.00');
  });

  it('three token notices stand as one row, with their count and one Mark read for all of them', async () => {
    await feed();
    const row = await rowOf(FEED.token);
    expect(rowsNow().filter((r) => r.querySelector('bdi')?.textContent === 'API token created')).toHaveLength(1);
    expect(within(row).getByText(fill(strings['fold.count'], { n: 3 }))).toBeInTheDocument();
    await closeMenu();
    await userEvent.click(within(row).getByRole('button', { name: kitStrings['table.rowActions'] }));
    expect(within(await screen.findByRole('menu')).getByRole('menuitem', { name: fill(strings['fold.read'], { n: 3 }) })).toBeInTheDocument();
    await closeMenu();
  });

  it('a search shows the notice that matched, not the newest of its fold, and opens that one', async () => {
    const { router } = await feed();
    await rowOf(FEED.token);
    // The oldest of the three alike names another token than the row that stands for them.
    const [first, , third] = KEY_NAMES;
    await userEvent.type(screen.getByRole('searchbox'), third);
    await waitFor(() => expect(titles()).toEqual(['API token created']));
    const row = rowsNow()[0] as HTMLElement;
    expect(row.getAttribute('data-row-id')).not.toBe(FEED.token);
    expect(row.textContent).toContain(`"${third}"`);
    expect(row.textContent).not.toContain(`"${first}"`);
    expect(within(row).queryByText(fill(strings['fold.count'], { n: 3 }))).toBeNull();
    row.focus();
    await userEvent.keyboard('{Enter}');
    const pane = await detail();
    expect(within(pane).getByText(new RegExp(`"${third}"`))).toBeInTheDocument();
    expect(router.state.location.search).toMatchObject({ sel: row.getAttribute('data-row-id') });
    // With the search cleared the three stand as one row again (the open one keeps its own row while it is open).
    await userEvent.keyboard('{Escape}');
    await userEvent.clear(screen.getByRole('searchbox'));
    await waitFor(() => expect(titles().length).toBeGreaterThan(3));
  });

  it('the open token notice says it stands for three, leads to the tokens, and shows each one on request', async () => {
    await feed();
    const pane = await open(FEED.token);
    expect(within(pane).getByText(strings['kind.security'])).toBeInTheDocument();
    expect(within(pane).getByText(fill(strings['fold.metaMore'], { n: 3 }))).toBeInTheDocument();
    expect(within(pane).getByRole('link', { name: strings['action.keys'] })).toHaveAttribute('href', expect.stringContaining('keys'));
    // "Not you? Revoke it" opens the tokens searched for the one the notice names: the person revokes it there.
    const revoke = within(pane).getByRole('link', { name: strings['action.revoke'] });
    expect(revoke.getAttribute('href') ?? '').toContain(keyLinks.find(KEY_NAMES[0]));
    // While it is open and read its row has no dot, though two others in the fold are unread: the pane says "Read".
    expect(within(await rowOf(FEED.token)).getByText(fill(strings['fold.count'], { n: 3 }))).toBeInTheDocument();
    await waitFor(async () => expect(within(await rowOf(FEED.token)).queryByText(strings.unreadDot)).toBeNull(), T);
    // Opening it marks it read, and the row stands for its fold all along: the press lands whenever it comes.
    await userEvent.click(within(pane).getByRole('button', { name: strings['fold.showAll'] }));
    await waitFor(() => expect(doneAckSends()).toContain(FEED.token), T);
    await waitFor(() => expect(titles().filter((t) => t === 'API token created')).toHaveLength(3));
    expect(within(screen.getByRole('table')).queryByText(fill(strings['fold.count'], { n: 3 }))).toBeNull();
    expect(within(await detail()).queryByText(fill(strings['fold.metaMore'], { n: 3 }))).toBeNull();
    // The press is answered where it was made: the meta line says what happened, and its button folds them again.
    expect(within(await detail()).getByText(fill(strings['fold.metaEach'], { n: 3 }))).toBeInTheDocument();
    expect(within(await detail()).getByRole('button', { name: strings['fold.showOne'] })).toBeInTheDocument();
    // Each one has its own Mark read again (the one opened is read by now).
    const others = rowsNow().filter((r) => r.querySelector('bdi')?.textContent === 'API token created' && r.getAttribute('data-row-id') !== FEED.token);
    expect(others).toHaveLength(2);
    await readItem(others[0]!.getAttribute('data-row-id') as string);
    await closeMenu();
    // Folded again: one row for the three, the newest still open.
    await userEvent.click(within(await detail()).getByRole('button', { name: strings['fold.showOne'] }));
    await waitFor(() => expect(titles().filter((t) => t === 'API token created')).toHaveLength(1));
    expect(within(await detail()).getByRole('button', { name: strings['fold.showAll'] })).toBeInTheDocument();
    // Closed, the row has its dot again: the others in it are unread.
    await userEvent.click(within(await detail()).getByRole('button', { name: kitStrings['listDetail.close'] }));
    await waitFor(async () => expect(within(await rowOf(FEED.token)).getByText(strings.unreadDot)).toBeInTheDocument(), T);
  });

  it('a deep link to a notice inside a fold shows that notice on its own row', async () => {
    const second = `${(0x5e0004).toString(16)}${'0'.repeat(18)}`;
    await feed(`/notifications?sel=${second}`);
    await detail();
    await waitFor(() => expect(titles().filter((t) => t === 'API token created')).toHaveLength(3));
    expect(document.querySelector(`tr[data-row-id="${second}"]`)).not.toBeNull();
  });

  it('news from Hoody opens with its paragraphs, its list and its own link, which leaves the Hub', async () => {
    await feed();
    const pane = await open(FEED.news);
    expect(within(pane).getByText(strings['kind.news'])).toBeInTheDocument();
    expect(within(pane).getAllByRole('listitem').length).toBeGreaterThanOrEqual(2);
    expect(within(pane).getAllByText('hoody')[0]?.tagName).toBe('STRONG');
    const link = within(pane).getByRole('link', { name: /Release notes/ });
    expect(link).toHaveAttribute('href', 'https://github.com/HoodyNetwork/hoody-sdk/releases');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('data-variant', 'primary');
    // Its words are the notice's own: shown as written, in every theme.
    expect(link).toHaveAttribute('data-literal');
    // The link is the notice's one action: no second way to the same place.
    expect(within(pane).getAllByRole('link', { name: /Release notes/ })).toHaveLength(1);
  });

  it('a notice that waits offers its page first and a quieter second place', async () => {
    await feed();
    const pane = await openNeed('Computer failed');
    expect(within(pane).getByText(strings['sev.ERROR'])).toBeInTheDocument();
    expect(within(pane).getByRole('link', { name: strings['action.computers'] })).toHaveAttribute('data-variant', 'primary');
    // The Hub's own words: the theme decides their case.
    expect(within(pane).getByRole('link', { name: strings['action.computers'] })).not.toHaveAttribute('data-literal');
    // No way to the logs from a notice: it does not name its computer, and Logs would open the one chosen in the shell.
    expect(within(pane).getAllByRole('link').map((a) => a.getAttribute('href') ?? '').filter((h) => h.includes('logs'))).toEqual([]);
  });

  it('a notice opened under "Needs you" is read and keeps its place while it is open; closed, it goes to its day', async () => {
    await feed();
    const before = titles();
    expect(screen.getByRole('button', { name: markAllName(12) })).toBeInTheDocument();
    const waits = needTitles();
    await openNeed('Computer failed');
    await waitFor(() => expect(doneAckSends()).toContain(FEED.failed), T);
    await waitFor(() => expect(within(needRow('Computer failed')).queryByText(strings.unreadDot)).toBeNull(), T);
    expect(needTitles()).toEqual(waits);
    expect(needRow('Computer failed')).toHaveAttribute('aria-current', 'true');
    expect(titles()).toEqual(before);
    // The group stands once on the page, in the list.
    expect(screen.getAllByText(strings['period.needs'])).toHaveLength(1);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(needTitles()).toEqual(waits.filter((x) => x !== 'Computer failed')), T);
    await waitFor(() => expect(screen.getByRole('button', { name: markAllName(11) })).toBeInTheDocument(), T);
    // The newest of today now, and every other row where it was.
    await waitFor(() => expect(titles()).toEqual(['Computer failed', ...before]), T);
  });

  it('a failed computer and its notice are one row, first under "Needs you" and counted once; read, it stays while the computer is down', async () => {
    const down = fixtureWorld.computers.find((c) => c.status === 'failed')!;
    const shell = {
      realms: [], realmId: 'all', needNotices: [],
      computers: [{ id: down.id, name: down.name, state: 'failed', running: false, server: { name: down.server_name } }],
      botsNeedingYou: [{ id: 'chief', name: 'Chief', computerId: 'c1', realm: 'global', computerName: 'atlas' }],
    } as unknown as ShellData;
    await feed('/notifications', shell);
    const names = () => needs().getAllByRole('listitem').map((li) => within(li).getAllByRole('link')[0]!.textContent);
    const number = () => screen.getByRole('button', { name: new RegExp(`^${strings['period.needs']}`) }).textContent;
    const check = () => {
      // The notices first, the newest on top, then who waits for an answer.
      expect(names()).toEqual(['Computer failed', 'Notice about one of your servers', 'Chief']);
      expect(number()).toBe(`${strings['period.needs']}3`);
    };
    check();
    expect(within(needRow('Computer failed')).getByRole('link', { name: fill(strings['action.openNamed'], { name: down.name }) })).toBeInTheDocument();
    const before = titles();
    await openNeed('Computer failed');
    await waitFor(() => expect(doneAckSends()).toContain(FEED.failed), T);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(openNow()).toBeNull(), T);
    await waitFor(() => expect(within(needRow('Computer failed')).queryByText(strings.unreadDot)).toBeNull(), T);
    check();
    expect(titles()).toEqual(before);
  });

  it('Mark all read keeps every row, read, and goes; what waited stands in the list too', async () => {
    await feed();
    const before = titles();
    // Few, but three of them stand in one row that shows the newest sentence only: the press asks first.
    await userEvent.click(await screen.findByRole('button', { name: markAllName(12) }, T));
    await sayYesToAll();
    expect(doneAckSends()).toEqual([]);
    await waitFor(() => expect(screen.queryByRole('button', { name: markAllName() })).toBeNull(), T);
    await waitFor(() => expect(document.querySelector('tr[data-row-id] [data-message-title="unread"]')).toBeNull(), T);
    expect([...titles()].sort()).toEqual([...before, 'Computer failed', 'Notice about one of your servers'].sort());
  });

  it('only the read ones file by age: nothing waits there and single-group lists omit the group band', async () => {
    await feed('/notifications?box=archive');
    expect(titles()).toEqual(['Support reply', 'Hoody SDK and CLI 1.0.1', 'Password changed', 'Computer failed']);
    expect(heads().some((h) => h.startsWith(strings['period.needs']))).toBe(false);
    expect(heads()).toEqual([]);
  });
});

describe('a link with no words of its own', () => {
  beforeEach(() => {
    bootFixtureCore();
    resetFixtureServer();
  });

  it('is named by where it goes, in the row\'s menu and in the detail', async () => {
    await feed('/notifications?box=archive');
    const row = rowsNow().find((r) => r.querySelector('bdi')?.textContent === 'Hoody SDK and CLI 1.0.1') as HTMLElement;
    const name = fill(strings['action.linkTo'], { host: 'github.com' });
    expect((await menuOf(row.getAttribute('data-row-id') ?? '')).some((words) => words.includes(name))).toBe(true);
    row.focus();
    await userEvent.keyboard('{Enter}');
    expect(within(await detail()).getByRole('link', { name: new RegExp(name.replace('.', '\\.')) })).toHaveAttribute('href', 'https://github.com/HoodyNetwork/hoody-sdk');
  });
});

describe('what the page says without a match', () => {
  beforeEach(() => {
    bootFixtureCore();
    resetFixtureServer();
  });

  it('an address naming a notice the account no longer has opens nothing', async () => {
    await feed('/notifications?sel=ffffffffffffffffffffffff');
    await screen.findByRole('row', { name: /Hoody SDK and CLI 1\.0\.2/ }, T);
    expect(openNow()).toBeNull();
    expect(needTitles()).toEqual(['Computer failed', 'Notice about one of your servers']);
  });

  it('with more unread than the page read, the button says how many it marks in all', async () => {
    await renderPage(page, { state: 'capped' });
    await waitFor(async () => expect(noticeRows(await feedTable()).length).toBeGreaterThan(0), T);
    expect(screen.getByRole('button', { name: markInboxName(312) })).toBeInTheDocument();
  });

  it('with nothing unread the filter "Unread" says so', async () => {
    await renderPage(page, { state: 'caught-up', path: '/notifications?box=unread' });
    expect(await screen.findByText(strings.noneUnread, undefined, T)).toBeInTheDocument();
  });

  it('no notice at all: the empty state has the page', async () => {
    await renderPage(page, { state: 'empty' });
    expect(await screen.findByText(strings.noneAtAll, undefined, T)).toBeInTheDocument();
  });
});

describe('a filter that matches nothing', () => {
  beforeEach(() => {
    bootFixtureCore();
    resetFixtureServer();
  });

  it('"Read" with nothing read yet: Clear filters shows the unread notices again', async () => {
    const { router } = await renderPage(page, { state: 'no-archive', path: '/notifications?box=archive' });
    await userEvent.click(await screen.findByRole('button', { name: kitStrings['table.clearFilters'] }, T));
    await waitFor(() => expect(router.state.location.search).toEqual({}), T);
    // Both need the person and there is nothing else: then they are the table's own rows, under the same head.
    await waitFor(() => expect(titles()).toEqual(['Computer failed', 'Notice about one of your servers']), T);
    expect(heads()).toEqual([`${strings['period.needs']}2`]);
  });
});

describe('a notice for every account that the platform marked', () => {
  beforeEach(() => {
    bootFixtureCore();
    resetFixtureServer();
  });

  it('keeps its level on its row and in its detail, and files by its time', async () => {
    await renderPage(page, { state: 'incident' });
    const row = await rowOf(INCIDENT);
    expect(within(row).getByText(strings['sev.ERROR'])).toBeInTheDocument();
    expect(within(row).getAllByText(strings['kind.news'])).not.toHaveLength(0);
    expect(heads().some((h) => h.startsWith(strings['period.needs']))).toBe(false);
    const pane = await open(INCIDENT);
    expect(within(pane).getByText(strings['sev.ERROR'])).toBeInTheDocument();
  });

  it('an address in its text is a link only where the Hub may open it; any other stays plain text', async () => {
    await renderPage(page, { state: 'incident' });
    const pane = await open(INCIDENT);
    const links = within(pane).getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(links).toContain('https://status.hoody.com/incidents');
    expect(links.filter((h) => (h ?? '').includes('example.org'))).toEqual([]);
    expect(within(pane).getByText(/https:\/\/status\.hoody\.com\.example\.org\/incidents/)).toBeInTheDocument();
  });
});
