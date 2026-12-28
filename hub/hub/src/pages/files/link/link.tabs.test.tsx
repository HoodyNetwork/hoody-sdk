// Vitest: Transfers as another tab draws it. A download its own tab is about to send again is waiting, not "Not sent", as
// long as that tab may still send it; past that moment it reads as not sent and can be cleared. And a Cancel the computer
// refuses is said on the row of a download this tab did not start. "Another tab" is this module's memory hidden from the
// page (`tab.other`); the hold is the stored one.
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { resetFiles } from '../fixtures';
import page from '../page';
import places from '../places/strings.en.json';
import ps from '../pc/pc.strings.en.json';
import strings from '../strings.en.json';
import xs from '../transfers/transfers.strings.en.json';
import us from '../Upload.strings.en.json';
import type * as Links from './data';
import { WAIT_GRACE_MS, endBusyWaitsForTest, metaOf, resetLinksForTest, setBusyWaitsForTest, waitsUntil, type LinkMeta } from './data';
import { linkSends } from './fixtures';
import ls from './link.strings.en.json';
import { cancelRoute } from './routes';

const tab = vi.hoisted(() => ({ other: false }));
vi.mock('./data', async (orig) => {
  const m = await orig<typeof Links>();
  return {
    ...m,
    useLinkEntries: (c?: string) => { const mine = m.useLinkEntries(c); return tab.other ? [] : mine; },
    ownsHold: (id: string) => !tab.other && m.ownsHold(id),
  };
});

const HELD_WAIT = 3_600_000;
const fill = (s: string, v: Record<string, string>): string => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
const at = (t = ''): string => `/files?a=atlas.00a1&ap=%2Ftmp${t ? `&tab=${t}` : ''}`;
async function send(state: string): Promise<void> {
  await renderPage(page, { path: at(), state });
  await waitFor(() => expect(screen.getByRole('button', { name: us['action.upload'] })).toBeEnabled(), { timeout: 8000 });
  await userEvent.click((await screen.findAllByRole('button', { name: strings['action.more'] }))[0]!);
  await userEvent.click(await screen.findByRole('menuitem', { name: `${ls.action}…` }));
  const d = await screen.findByRole('dialog');
  await userEvent.click(within(d).getByLabelText(ls['field.link']));
  await userEvent.paste('https://downloads.example/big.iso');
  const go = within(d).getByRole('button', { name: ls.send });
  await waitFor(() => expect(go).toBeEnabled());
  await userEvent.click(go);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}
/** To Transfers, by its line in the places list. */
const toTransfers = async () => userEvent.click(within(await screen.findByRole('navigation', { name: places.list }, { timeout: 20_000 })).getByRole('link', { name: new RegExp(`^${xs['tab.transfers']}`) }));
async function rowOf(timeout = 8000): Promise<HTMLElement> {
  const row = (await screen.findByText('big.iso → tmp', {}, { timeout })).closest<HTMLElement>('[role="row"], tr');
  if (!row) throw new Error('no row');
  return row;
}

beforeAll(async () => { await import('../view'); }, 120_000);
// eslint-disable-next-line no-restricted-globals -- each case starts with nothing held in browser storage
beforeEach(() => { cleanup(); tab.other = false; resetFiles(); resetLinksForTest(); localStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); });

it('a download its own tab sends again soon is waiting in the other tab, with nothing to press', async () => {
  setBusyWaitsForTest([HELD_WAIT, HELD_WAIT]);
  await send('linkBusy');
  expect(linkSends).toHaveLength(1);
  tab.other = true;
  // The folder's notice counts it as running, not as one that needs the person.
  await toTransfers();
  const row = await rowOf();
  expect(within(row).getByText(xs['state.waiting'])).toBeInTheDocument();
  expect(within(row).getByText(fill(xs['detail.waitingElsewhere'], { computer: 'atlas' }))).toBeInTheDocument();
  expect(within(row).queryByRole('button', { name: /More actions|Row actions/ })).toBeNull();
  // The sending tab's wait ends: it does send again, the same id.
  endBusyWaitsForTest();
  await waitFor(() => expect(linkSends).toHaveLength(2), { timeout: 8000 });
  expect(linkSends[1]).toBe(linkSends[0]);
}, 40_000);

it('once that tab can no longer be expected to send it, the row says not sent and offers Clear', async () => {
  setBusyWaitsForTest([HELD_WAIT]);
  await send('linkBusyAlways');
  tab.other = true;
  await toTransfers();
  expect(within(await rowOf()).getByText(xs['state.waiting'])).toBeInTheDocument();
  // Away and back on the same page: a page drawn anew here would start with an empty storage.
  await userEvent.click(within(screen.getByRole('navigation', { name: places.list })).getByRole('link', { name: new RegExp(`^${ps['tab.pc']}`) }));
  await waitFor(() => expect(screen.queryByText('big.iso → tmp')).toBeNull());
  const real = Date.now.bind(Date);
  vi.spyOn(Date, 'now').mockImplementation(() => real() + HELD_WAIT + WAIT_GRACE_MS);
  await toTransfers();
  const row = await rowOf();
  expect(within(row).getByText(xs['state.notSent'])).toBeInTheDocument();
  expect(within(row).getByRole('button', { name: /More actions|Row actions/ })).toBeInTheDocument();
}, 40_000);

it('until when: only a waiting hold with its next send, never one further ahead than a wait', () => {
  const now = 1_000_000;
  const m: LinkMeta = { v: 1, computer: 'c', name: 'atlas', folder: '/tmp', filename: 'big.iso', id: '11111111-1111-4111-8111-111111111111', phase: 'waiting', lost: false, at: now, next: now + 5_000 };
  expect(waitsUntil(m, now)).toBe(now + 5_000 + WAIT_GRACE_MS);
  expect(waitsUntil(m, now + 5_000 + WAIT_GRACE_MS)).toBeNull();
  expect(waitsUntil({ ...m, next: now + 60_001 }, now)).toBeNull();
  expect(waitsUntil({ ...m, phase: 'sending' }, now)).toBeNull();
  expect(waitsUntil({ ...m, lost: true }, now)).toBeNull();
  const { next: _next, ...old } = m; // one stored before the time was kept
  expect(waitsUntil(old, now)).toBeNull();
  expect(metaOf(old)).toEqual(old);
  expect(metaOf(m)).toEqual(m);
  expect(metaOf({ ...m, next: 'soon' })).toBeNull();
});

it('a refused Cancel of a download this tab did not start is said on its row', async () => {
  await send('linkRunning');
  cleanup();
  resetLinksForTest();
  const asked = { n: 0 };
  await renderPage(page, { path: at('transfers'), state: 'linkRunning', rules: [reply(cancelRoute, () => { asked.n += 1; return answers.refused(403, 'FORBIDDEN'); })] });
  await userEvent.click(within(await rowOf()).getByRole('button', { name: new RegExp(`^${ls.cancel}`) }));
  await waitFor(() => expect(asked.n).toBe(1), { timeout: 8000 });
  await waitFor(async () => expect(within(await rowOf(1000)).getByText(ls.cancelFailed)).toBeInTheDocument(), { timeout: 8000 });
}, 40_000);
