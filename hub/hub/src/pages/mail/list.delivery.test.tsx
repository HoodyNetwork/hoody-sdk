// The mail list: Sent's Delivery column reads the sends 100 a page and reads on while a row shown has its
// send on no page read yet, so older rows keep their pill, under a Delivery filter too; a +tag goes with
// the mailbox it was picked in, and the "pick one mailbox" note shows in the conversation view too.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { WORLD_NOW, answers, reply, type FixtureRequest } from '@core';
import tableStrings from '@kit/data/DataTable.strings.en.json';
import { MB_MAIN, MB_WORK } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());
const NOW = Math.floor(WORLD_NOW / 1000);
const id24 = (prefix: string, n: number) => prefix + n.toString(16).padStart(24 - prefix.length, '0');
const rowOf = (id: string) => document.querySelector<HTMLElement>(`tr[data-row-id="${CSS.escape(id)}"]`);
const search = (r: Awaited<ReturnType<typeof renderPage>>) => r.router.state.location.search as Record<string, string | undefined>;

/** The world's Sent emails (fixtures.ts makeMessages: index i is in Sent when i >= 6, i % 11 === 0 and neither spam nor
 *  trash), their send ids and times. */
const SENT = Array.from({ length: 120 }, (_, i) => i).filter((i) => i >= 6 && i % 17 !== 0 && i % 13 !== 0 && i % 11 === 0);
/** 130 newer sends first (other mail, none of them in this list), then one Bounced send per Sent email: on the
 *  API's default page of 50 none of the list's sends is read; at 100 a page, they are on page 2. */
const SENDS = [
  ...Array.from({ length: 130 }, (_, n) => ({ id: id24('5f', n + 1), mailbox_id: MB_MAIN, kind: 'compose', state: 'bounced', recipient_count: 1, size_bytes: 100, created_at: NOW, updated_at: NOW })),
  ...SENT.map((i) => ({ id: id24('5e', i + 1), mailbox_id: i % 5 === 4 ? MB_WORK : MB_MAIN, kind: 'compose', state: 'bounced', recipient_count: 1, size_bytes: 100, created_at: NOW - i * 47 * 60, updated_at: NOW - i * 47 * 60 })),
];
function sendsRule(asked: Record<string, string | undefined>[]) {
  return reply(routes.sends, (r: FixtureRequest) => {
    asked.push(r.query);
    const list = SENDS.filter((s) => (!r.query.mailbox_id || s.mailbox_id === r.query.mailbox_id) && (!r.query.state || s.state === r.query.state));
    const size = Math.min(100, Number(r.query.limit ?? 50));
    const start = Number(r.query.cursor ?? 0);
    return answers.ok({ statusCode: 200, message: 'OK', data: { items: list.slice(start, start + size), next_cursor: start + size < list.length ? String(start + size) : null } });
  });
}
/** The oldest Sent email (MB_MAIN) and an early one. */
const OLDEST = `${MB_MAIN}/m${String(SENT[SENT.length - 1]! + 1).padStart(4, '0')}`;
const EARLY = `${MB_MAIN}/m${String(SENT[0]! + 1).padStart(4, '0')}`;

describe('Sent\'s Delivery column reads on as far as the rows shown', () => {
  it('asks for 100 a page and reads a further page: an older row still shows its delivery', async () => {
    const asked: Record<string, string | undefined>[] = [];
    await renderPage(page, { path: '/mail?box=sent', rules: [sendsRule(asked)] });
    await waitFor(() => expect(rowOf(OLDEST)).not.toBeNull(), WAIT);
    await waitFor(() => expect(within(rowOf(OLDEST)!).queryByText(strings['send.state.bounced'])).not.toBeNull(), WAIT);
    expect(within(rowOf(EARLY)!).getByText(strings['send.state.bounced'])).toBeInTheDocument();
    expect(asked.every((q) => q.limit === '100')).toBe(true);
    expect(asked.some((q) => q.cursor === '100')).toBe(true);
  });

  it('under a Delivery filter the further page carries the filter too', async () => {
    const asked: Record<string, string | undefined>[] = [];
    await renderPage(page, { path: `/mail?box=sent&mb=${MB_MAIN}&status=bounced`, rules: [sendsRule(asked)] });
    await waitFor(() => expect(rowOf(OLDEST)).not.toBeNull(), WAIT);
    await waitFor(() => expect(within(rowOf(OLDEST)!).queryByText(strings['send.state.bounced'])).not.toBeNull(), WAIT);
    expect(asked.some((q) => q.cursor === '100' && q.state === 'bounced' && q.mailbox_id === MB_MAIN && q.limit === '100')).toBe(true);
  });

  it('reads no further page when the sends end', async () => {
    const asked: Record<string, string | undefined>[] = [];
    // No sends at all and no next page: the rows' sends are on none, and nothing more is read.
    await renderPage(page, { path: '/mail?box=sent', rules: [reply(routes.sends, (r: FixtureRequest) => {
      asked.push(r.query);
      return answers.ok({ statusCode: 200, message: 'OK', data: { items: [], next_cursor: null } });
    })] });
    await waitFor(() => expect(rowOf(OLDEST)).not.toBeNull(), WAIT);
    await waitFor(() => expect(asked.length).toBeGreaterThan(0), WAIT);
    expect(asked.every((q) => q.cursor === undefined)).toBe(true);
  });
});

describe('a +tag belongs to the mailbox it was picked in', () => {
  it('another mailbox picked straight away clears the tag', async () => {
    const r = await renderPage(page, { path: `/mail?group=0&mb=${MB_MAIN}&tag=github` });
    await screen.findAllByRole('row', undefined, WAIT);
    expect(search(r).tag).toBe('github');
    await act(async () => { await r.router.navigate({ href: `/mail?group=0&mb=${MB_WORK}&tag=github` } as never); });
    await waitFor(() => expect(search(r).tag).toBeUndefined(), WAIT);
    expect(search(r).mb).toBe(MB_WORK);
  });

  it('the same mailbox keeps it', async () => {
    const r = await renderPage(page, { path: `/mail?group=0&mb=${MB_MAIN}&tag=github` });
    await screen.findAllByRole('row', undefined, WAIT);
    await act(async () => { await r.router.navigate({ href: `/mail?group=0&mb=${MB_MAIN}&tag=github&unread=1` } as never); });
    await waitFor(() => expect(search(r).unread).toBe('1'), WAIT);
    expect(search(r).tag).toBe('github');
  });

  it('the conversation view (the default) says to pick one mailbox too, and offers +tag once one is picked', async () => {
    const r = await renderPage(page, { path: '/mail' });
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(tableStrings['filters.title']) }, WAIT));
    const mailbox = await screen.findByRole('button', { name: new RegExp(`^${strings['filter.mailbox']}`) }, WAIT);
    expect(screen.queryByText(strings['filter.tag'])).toBeNull();
    await userEvent.click(mailbox);
    expect(await screen.findByText(strings['filter.tagPickBox'], undefined, WAIT)).toBeInTheDocument();
    // One Escape closes the menu, one the Filters.
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByText(strings['filter.tagPickBox'])).toBeNull(), WAIT);
    await userEvent.keyboard('{Escape}');
    await act(async () => { await r.router.navigate({ href: `/mail?mb=${MB_MAIN}` } as never); });
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(tableStrings['filters.title']) }, WAIT));
    expect(await screen.findByText(strings['filter.tag'], undefined, WAIT)).toBeInTheDocument();
  });
});
