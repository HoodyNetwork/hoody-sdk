// drawn: the entries behind the bell are links with their Bot's own words; both are the drawn list's.
// The bell counts a Bot with a report nobody has looked at beside the unread notices, and its page has one entry per Bot.
import type { PageManifest } from '@kit/page';
// eslint-disable-next-line no-restricted-imports -- test harness for served links
import { PagesProvider } from '@shell/pageLinks';
import { render, screen, userEvent, within } from '@app/testing';
import { CoreQueryProvider, type UnseenReport } from '@core';
import { expect, it, vi } from 'vitest';

import { chatLink } from '../ai/links';
import type { Notice } from './data';
import strings from './strings.en.json';

const ai = { id: 'ai', path: '/ai' } as unknown as PageManifest;
const bots = { id: 'bots', path: '/bots' } as unknown as PageManifest;
// eslint-disable-next-line no-restricted-imports -- test harness for the bell
import { bellCount, ShellDataProvider, type ShellData } from '@shell/context';
import { BotReportRows } from './parts/BotReportRows';
import { BotReports, WaitingChats } from './parts/BotReports';
import { NeedsFirst } from './parts/NeedsFirst';
import { rowLine } from './parts/noticeBits';

const empty: ShellData = { realms: [], realmId: 'all', computers: [] };
const row = (name: string, firstLine: string, failed = false, title = 'Nightly check'): UnseenReport => ({ key: `c1~global~${name.toLowerCase()}`, name, report: { seq: 5, at: Date.now() - 3_600_000, title, firstLine, failed } });
const draw = (rows: UnseenReport[]) => render(
  <PagesProvider pages={[bots]}><ShellDataProvider value={{ ...empty, reports: { rows, atLeast: false } }}><BotReports /></ShellDataProvider></PagesProvider>,
);

it('the bell counts both, and nothing while neither is known', () => {
  expect(bellCount(empty)).toBeUndefined();
  expect(bellCount({ ...empty, unread: 2 })).toBe(2);
  expect(bellCount({ ...empty, reports: { rows: [row('Scout', 'x')], atLeast: true } })).toBe(1);
  expect(bellCount({ ...empty, unread: 2, reports: { rows: [row('Scout', 'x')], atLeast: false } })).toBe(3);
});

it('one entry per Bot, the newest first, opens its chat, with what the report says; a failed one says so', () => {
  const digest = row('Digest', 'Nightly check: all is well.');
  draw([row('Scout', 'The app did not answer.', true), { ...digest, report: { ...digest.report, at: digest.report.at + 60_000 } }]);
  const list = within(screen.getByRole('list', { name: 'New from your Bots' }));
  const links = list.getAllByRole('link');
  expect(links.map((a) => a.getAttribute('href'))).toEqual(['digest', 'scout'].map((id) => `/bots?sel=${encodeURIComponent(`c1~global~${id}`)}`));
  expect(list.getByText('Run failed')).toBeTruthy();
  expect(list.getByText('New report')).toBeTruthy();
  expect(list.getByText('Nightly check · The app did not answer.')).toBeTruthy();
  // A first line that begins with the title says it once.
  expect(list.getByText('Nightly check: all is well.')).toBeTruthy();
});

it('a Bot that has written counts once and stands beside the reports in words of its own', () => {
  const note = row('Ada', 'The tests are green.', false, '');
  const reports = { rows: [row('Scout', 'x')], wrote: [{ ...note, report: { ...note.report, message: true as const } }], atLeast: false };
  expect(bellCount({ ...empty, unread: 2, reports })).toBe(4);
  render(<PagesProvider pages={[bots]}><ShellDataProvider value={{ ...empty, reports }}><BotReports /></ShellDataProvider></PagesProvider>);
  const list = within(screen.getByRole('list', { name: 'New from your Bots' }));
  expect(list.getAllByRole('link')).toHaveLength(2);
  expect(list.getByText('New message')).toBeTruthy();
});

it('a message that says why an answer did not come is a message, not a failed run', () => {
  const note = row('Ada', 'The model did not answer.', true, '');
  render(<PagesProvider pages={[bots]}><ShellDataProvider value={{ ...empty, reports: { rows: [], wrote: [{ ...note, report: { ...note.report, message: true as const } }], atLeast: false } }}><BotReports /></ShellDataProvider></PagesProvider>);
  expect(screen.getByText('New message')).toBeTruthy();
  expect(screen.queryByText('Run failed')).toBeNull();
});

it('no report, no part', () => {
  const { container } = draw([]);
  expect(container.textContent).toBe('');
});

it('the bell adds the saved approval and opens the chat without a live card', () => {
  const chat = { id: '1234', computer: 'atlas.1234', realm: 'global', sid: 'saved', title: 'Review edits' };
  const value = { ...empty, unread: 2, waitingChats: [chat] };
  expect(bellCount(value)).toBe(3);
  render(<PagesProvider pages={[ai]}><ShellDataProvider value={value}><WaitingChats /></ShellDataProvider></PagesProvider>);
  expect(screen.getByRole('link', { name: chat.title }).getAttribute('href')).toBe(chatLink(chat));
});

it('"Needs you": a Bot that waits has its own face and its answer, a quiet button as in every row: the yellow thing is the number', () => {
  const chief = { id: 'chief', name: 'Chief', computerId: 'c1', realm: 'global', computerName: 'atlas' };
  const value = { ...empty, botsNeedingYou: [chief] } as unknown as ShellData;
  const draw = (isTight: boolean) => <CoreQueryProvider><PagesProvider pages={[bots]}><ShellDataProvider value={value}><NeedsFirst rows={[]} leadOf={() => null} isTight={isTight} /></ShellDataProvider></PagesProvider></CoreQueryProvider>;
  const { rerender } = render(draw(false));
  const entry = () => within(screen.getByRole('list', { name: 'Needs you' })).getByRole('listitem');
  const answer = () => within(entry()).getByRole('link', { name: 'Answer: Chief' });
  expect(entry().querySelector('[data-size="32"][data-state="needs"]')).not.toBeNull();
  expect(answer()).toHaveAttribute('data-variant', 'secondary');
  // The same in a list with little room.
  rerender(draw(true));
  expect(entry().querySelector('[data-size="32"][data-state="needs"]')).not.toBeNull();
  expect(answer()).toHaveAttribute('data-variant', 'secondary');
});

it('"Needs you" with little room: a notice has its button in sight and its three dots, its title and its time once', () => {
  const at = new Date(Date.now() - 3_600_000).toISOString();
  const notice: Notice = { id: 'n1', title: 'Computer atlas stopped', message: 'atlas stopped after running out of memory.', severity: 'ERROR', type: 'STATUS_UPDATE', at, read: false };
  const value = { ...empty, needNotices: ['n1'] } as unknown as ShellData;
  render(
    <CoreQueryProvider><PagesProvider pages={[bots]}><ShellDataProvider value={value}>
      <NeedsFirst isTight isNarrow rows={[notice]} leadOf={() => ({ label: 'Open Computers', href: '/computers', own: false })} menuOf={(_n, hasButton) => (hasButton ? [{ id: 'read', label: 'Mark read', onAction: () => undefined }] : [])} />
    </ShellDataProvider></PagesProvider></CoreQueryProvider>,
  );
  const row = within(screen.getByRole('list', { name: 'Needs you' })).getByRole('listitem');
  expect(within(row).getAllByRole('link').map((a) => a.textContent)).toEqual(['Computer atlas stopped', 'Open Computers']);
  expect(row.querySelectorAll('button[aria-haspopup]')).toHaveLength(1);
  expect(row.querySelectorAll('time')).toHaveLength(1);
});

it('with little room the button stands beside the title where both fit whole, else under the words; the time and the dots stay', () => {
  const at = new Date(Date.now() - 3_600_000).toISOString();
  const notice = (id: string, title: string): Notice => ({ id, title, message: 'x', severity: 'ERROR', type: 'STATUS_UPDATE', at, read: false });
  // jsdom lays nothing out: a row of 300 px with 120 px for its title, and 8 px a letter.
  const isTitle = (el: HTMLElement) => el.hasAttribute('data-top-title');
  const box = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return isTitle(this) ? 120 : 300; });
  const words = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return isTitle(this) ? (this.textContent ?? '').length * 8 : 300; });
  try {
    render(
      <CoreQueryProvider><PagesProvider pages={[bots]}><ShellDataProvider value={empty}>
        <NeedsFirst isTight isNarrow rows={[notice('n1', 'Payment failed'), notice('n2', 'Two-factor authentication turned off')]} leadOf={() => ({ label: 'Open', href: '/computers', own: false })} menuOf={() => [{ id: 'read', label: 'Mark read', onAction: () => undefined }]} />
      </ShellDataProvider></PagesProvider></CoreQueryProvider>,
    );
    const rows = within(screen.getByRole('list', { name: 'Needs you' })).getAllByRole('listitem');
    expect(rows.map((r) => r.getAttribute('data-act-place'))).toEqual(['beside', 'below']);
    // The same parts in the same order in both: two lines, the second with the time at its end, the button, the dots.
    for (const r of rows) {
      expect(r.querySelector('p')?.lastElementChild?.querySelector('time')).not.toBeNull();
      expect(r.lastElementChild?.querySelector('button[aria-haspopup]')).not.toBeNull();
      expect(r.lastElementChild?.previousElementSibling?.textContent).toBe('Open');
    }
  } finally {
    box.mockRestore();
    words.mockRestore();
  }
});

it('"New from your Bots" in the list: the newest first, each with the dot of the unread; only a failed run says how it went', () => {
  const older = row('Scout', 'The app did not answer.', true);
  const newer = { ...row('Digest', 'Nightly check: all is well.'), report: { ...row('Digest', 'Nightly check: all is well.').report, at: older.report.at + 60_000 } };
  render(<PagesProvider pages={[bots]}><ShellDataProvider value={{ ...empty, reports: { rows: [older, newer], atLeast: false } }}><BotReportRows /></ShellDataProvider></PagesProvider>);
  const rows = within(screen.getByRole('list', { name: 'New from your Bots' })).getAllByRole('listitem');
  expect(rows.map((r) => within(r).getByRole('link').textContent)).toEqual(['Digest', 'Scout']);
  expect(within(rows[0]!).getByText('Nightly check: all is well.')).toBeTruthy();
  expect(within(rows[1]!).getByText('Run failed · Nightly check · The app did not answer.')).toBeTruthy();
  expect(rows[1]!.querySelector('[data-size="32"][data-state="failed"]')).not.toBeNull();
  for (const r of rows) {
    expect(within(r).getByText(strings.unreadDot)).toBeTruthy();
    expect(r.querySelectorAll('time')).toHaveLength(1);
  }
});

it('"Needs you" counts what the shell says beside the notices: a failed computer and a payment, each a row with its way', () => {
  const ember = { id: 'c9', name: 'ember', state: 'failed', running: false };
  const value = { ...empty, computers: [ember], needNotices: [], due: { text: '$12.00 for fra-7', href: '/billing?view=pay' } } as unknown as ShellData;
  const computers = { id: 'computers', path: '/computers' } as unknown as PageManifest;
  render(<CoreQueryProvider><PagesProvider pages={[computers]}><ShellDataProvider value={value}><NeedsFirst rows={[]} leadOf={() => null} /></ShellDataProvider></PagesProvider></CoreQueryProvider>);
  const rows = within(screen.getByRole('list', { name: 'Needs you' })).getAllByRole('listitem');
  expect(rows).toHaveLength(2);
  expect(within(rows[0]!).getByRole('link', { name: 'Open ember' })).toHaveAttribute('data-variant', 'secondary');
  expect(within(rows[1]!).getByText('Payment due')).toBeTruthy();
  expect(within(rows[1]!).getByText('$12.00 for fra-7')).toBeTruthy();
  expect(within(rows[1]!).getByRole('link', { name: 'Open Billing' }).getAttribute('href')).toContain('/billing');
});

it('"Needs you": the notices first, then the Bots, then the chats, then what has no notice; three rows, the rest at a press', async () => {
  const at = new Date(Date.now() - 3_600_000).toISOString();
  const notice: Notice = { id: 'n1', title: 'Computer atlas stopped', message: 'x', severity: 'ERROR', type: 'STATUS_UPDATE', at, read: false };
  const value = {
    ...empty,
    computers: [{ id: 'c9', name: 'ember', state: 'failed', running: false }], needNotices: [], due: { text: '$12.00 for fra-7', href: '/billing?view=pay' },
    botsNeedingYou: [{ id: 'chief', name: 'Chief', computerId: 'c1', realm: 'global', computerName: 'atlas' }],
    waitingChats: [{ id: '1234', computer: 'atlas.1234', realm: 'global', sid: 'saved', title: 'Review edits' }],
  } as unknown as ShellData;
  const computers = { id: 'computers', path: '/computers' } as unknown as PageManifest;
  render(<CoreQueryProvider><PagesProvider pages={[computers, bots, ai]}><ShellDataProvider value={value}><NeedsFirst rows={[notice]} leadOf={() => null} /></ShellDataProvider></PagesProvider></CoreQueryProvider>);
  const names = () => within(screen.getByRole('list', { name: 'Needs you' })).getAllByRole('listitem').map((li) => within(li).getAllByRole('link')[0]!.textContent);
  expect(names()).toEqual(['Computer atlas stopped', 'Chief', 'Review edits']);
  await userEvent.click(screen.getByRole('button', { name: 'Show 2 more' }));
  expect(names()).toEqual(['Computer atlas stopped', 'Chief', 'Review edits', 'ember', 'Payment due']);
});

it('the second line: the words and the place are apart, each in its own direction, and what may be cut has it on itself', () => {
  const { container } = render(<>{rowLine({ what: 'ci-deploy, home-server', where: '192.0.2.x', when: null })}</>);
  const [words, place] = [...container.querySelectorAll('bdi')];
  expect([words?.textContent, place?.textContent]).toEqual(['ci-deploy, home-server', '192.0.2.x']);
  // The dot between them is drawn by the place's own box, which has the page's direction.
  expect(place?.parentElement?.tagName).toBe('SPAN');
  expect(container.textContent).toBe('ci-deploy, home-server 192.0.2.x');
});
