// drawn: the entries behind the bell are links with their Bot's own words; both are the drawn list's.
// The bell counts a Bot with a report nobody has looked at beside the unread notices, and its page has one entry per Bot.
import type { PageManifest } from '@kit/page';
// eslint-disable-next-line no-restricted-imports -- test harness for served links
import { PagesProvider } from '@shell/pageLinks';
import { render, screen, within } from '@app/testing';
import { CoreQueryProvider, type UnseenReport } from '@core';
import { expect, it } from 'vitest';

import { chatLink } from '../ai/links';

const ai = { id: 'ai', path: '/ai' } as unknown as PageManifest;
const bots = { id: 'bots', path: '/bots' } as unknown as PageManifest;
// eslint-disable-next-line no-restricted-imports -- test harness for the bell
import { bellCount, ShellDataProvider, type ShellData } from '@shell/context';
import { BotReports, WaitingChats } from './parts/BotReports';
import { NeedsFirst } from './parts/NeedsFirst';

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

it('one entry per Bot opens its chat, with what the report says; a failed one says so', () => {
  draw([row('Scout', 'The app did not answer.', true), row('Digest', 'Nightly check: all is well.')]);
  const list = within(screen.getByRole('list', { name: 'New from your Bots' }));
  const links = list.getAllByRole('link');
  expect(links.map((a) => a.getAttribute('href'))).toEqual(['scout', 'digest'].map((id) => `/bots?sel=${encodeURIComponent(`c1~global~${id}`)}`));
  expect(list.getByText('Run failed')).toBeTruthy();
  expect(list.getByText('New report')).toBeTruthy();
  expect(list.getByText('Nightly check · The app did not answer.')).toBeTruthy();
  // A first line that begins with the title says it once.
  expect(list.getByText('Nightly check: all is well.')).toBeTruthy();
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

it('"Needs you": a Bot that waits has its own face and its answer, beside an open notice too, where the yellow button is not here', () => {
  const chief = { id: 'chief', name: 'Chief', computerId: 'c1', realm: 'global', computerName: 'atlas' };
  const value = { ...empty, botsNeedingYou: [chief] } as unknown as ShellData;
  const draw = (beside: boolean) => <CoreQueryProvider><PagesProvider pages={[bots]}><ShellDataProvider value={value}><NeedsFirst rows={[]} leadOf={() => null} read={() => undefined} held={() => false} beside={beside} /></ShellDataProvider></PagesProvider></CoreQueryProvider>;
  const { rerender } = render(draw(false));
  const entry = () => within(screen.getByRole('list', { name: 'Needs you' })).getByRole('listitem');
  const answer = () => within(entry()).getByRole('link', { name: 'Answer: Chief' });
  expect(entry().querySelector('[data-size="32"][data-state="needs"]')).not.toBeNull();
  expect(answer()).toHaveAttribute('data-variant', 'primary');
  rerender(draw(true));
  expect(answer()).toHaveAttribute('data-variant', 'secondary');
});

it('"Needs you" counts what the shell says beside the notices: a failed computer and a payment, each a row with its way', () => {
  const ember = { id: 'c9', name: 'ember', state: 'failed', running: false };
  const value = { ...empty, computers: [ember], needNotices: [], due: { text: '$12.00 for fra-7', href: '/billing?view=pay' } } as unknown as ShellData;
  const computers = { id: 'computers', path: '/computers' } as unknown as PageManifest;
  render(<CoreQueryProvider><PagesProvider pages={[computers]}><ShellDataProvider value={value}><NeedsFirst rows={[]} leadOf={() => null} read={() => undefined} held={() => false} beside={false} /></ShellDataProvider></PagesProvider></CoreQueryProvider>);
  const rows = within(screen.getByRole('list', { name: 'Needs you' })).getAllByRole('listitem');
  expect(rows).toHaveLength(2);
  expect(within(rows[0]!).getByRole('link', { name: 'Open ember' })).toHaveAttribute('data-variant', 'primary');
  expect(within(rows[1]!).getByText('Payment due')).toBeTruthy();
  expect(within(rows[1]!).getByText('$12.00 for fra-7')).toBeTruthy();
  expect(within(rows[1]!).getByRole('link', { name: 'Open Billing' }).getAttribute('href')).toContain('/billing');
});
