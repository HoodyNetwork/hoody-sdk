// The left menu under Notifications: the Inbox has the number of the row above it, since all it counts stands in the Inbox;
// Server notices, which hold none of it, have no number.
import { render, screen } from '@app/testing';
// eslint-disable-next-line no-restricted-imports -- test harness for the menu's numbers
import { bellCount, ShellDataProvider, type ShellData } from '@shell/context';
import type * as Nav from '@kit/nav';
import { expect, it, vi } from 'vitest';
import { links } from './links';
import { useNotificationRows } from './menu';

vi.mock('@kit/nav', async (orig) => ({ ...(await orig<typeof Nav>()), usePathname: () => links.inbox }));

const chat = { id: '1234', computer: 'atlas.1234', realm: 'global', sid: 'saved', title: 'Review edits' };
const report = { key: 'c1~global~scout', name: 'Scout', report: { seq: 5, at: 0, failed: false, title: 'Nightly check', firstLine: 'x' } };
const value = { realms: [], realmId: 'all', computers: [], unread: 2, waitingChats: [chat], botsWaiting: 1, needsBeside: 1, reports: { rows: [report], atLeast: false } } as unknown as ShellData;
const Rows = () => <>{useNotificationRows().map((r) => <p key={r.key}>{`${r.href} ${'count' in r ? r.count : '-'}`}</p>)}</>;
const draw = (v: ShellData) => render(<ShellDataProvider value={v}><Rows /></ShellDataProvider>);

it('a new report counts in the Inbox, where it stands, and the Inbox says what the row above says', () => {
  draw(value);
  expect(bellCount(value)).toBe(6);
  expect(screen.getByText(`${links.inbox} 6`)).toBeInTheDocument();
  expect(screen.getByText(`${links.notices} -`)).toBeInTheDocument();
});

it('no number while a part of it is still being counted', () => {
  draw({ ...value, bellCounting: true });
  expect(screen.getByText(`${links.inbox} -`)).toBeInTheDocument();
});
