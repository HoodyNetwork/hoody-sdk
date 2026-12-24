// A conversation that could be read only in part: an older server's answer with no next_cursor that holds as many
// emails as that server answers at most, or a read stopped at the page bound. The reader opens the newest email read,
// says only part could be loaded and moves that email alone; the bulk bar changes nothing. A held message change is
// proved by the open conversation's rows too.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, api, reply } from '@core';
import tableStrings from '@kit/data/DataTable.strings.en.json';
import { OLD_THREAD_MAX, ThreadIncomplete, mailTable, messagesBySource, threadPage } from './data';
import { MB_MAIN } from './fixtures';
import { dataOf, parseMessage, parsePaged, type MessageRow } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ toasts: [] as { title?: string }[], errors: [] as string[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return {
    ...m,
    showToast: (c: { title?: string }) => { log.toasts.push(c); return 'toast-1'; },
    showErrorToast: (title: string) => { log.errors.push(title); return 'toast-1'; },
  };
});

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const S = strings as Record<string, string>;
beforeEach(() => { log.toasts.length = 0; log.errors.length = 0; });
afterEach(() => cleanup());

const pause = (ms: number) => new Promise((res) => setTimeout(res, ms));
const midOf = (path: string) => path.split('/').at(-1)!;
async function footerButton(name: string): Promise<HTMLElement> {
  return (await screen.findAllByRole('button', { name }, WAIT)).at(-1)!;
}

/** A message row as the API lists it, in the long conversation `tbig`. */
const row = (mid: string, i: number, total: number, o: Record<string, unknown> = {}) => ({
  mailbox_id: MB_MAIN, message_id: mid, thread_id: 'tbig', folder: 'inbox', from: 'billing@acme.example.test', from_name: 'Acme client',
  to_address_id: null, tag: null, subject: 'Many', snippet: 'Hello', received_at: NOW - (total - i) * 60, size: 4200, unread: false, flagged: false,
  has_attachments: false, verified_hoody_sender: false, send_id: null, trashed_at: null, recipients: null, ...o,
});
/** One message's detail as the API answers it. */
const detail = (r: Record<string, unknown>) => ({
  ...r, to: ['ada@hoody.email'], cc: [], reply_to: null, rfc_message_id: `<${String(r.message_id)}@example.test>`, in_reply_to: null,
  text: 'Hello', has_html: false, remote_resources: 0, attachments: [],
  verdicts: { spf: 'pass', dkim: 'pass', dmarc: 'pass', spam: 'clean', ai: 'not_run', hook: 'none' }, verdict_reasons: [], sender_flags: [], codes: [], links: [],
  encrypted: false, purge_at: null,
});
const many = (n: number, o: (i: number) => Record<string, unknown> = () => ({})) =>
  Array.from({ length: n }, (_, i) => row(`x${String(i).padStart(4, '0')}`, i, n, o(i)));

/** The reader's rules: the thread answer, each email's detail, moves of one email and of several recorded. */
function readerRules(items: Record<string, unknown>[], thread: () => unknown, sets: string[], batches: unknown[]) {
  return [
    reply(routes.thread, () => answers.ok(thread())),
    reply(routes.message, (q) => answers.ok({ data: detail(items.find((x) => x.message_id === midOf(q.path))!) }), { when: (q) => midOf(q.path).startsWith('x') }),
    reply(routes.messageSet, (q) => { sets.push(midOf(q.path)); return answers.ok({ data: { folder: 'archive' } }); }, { when: (q) => (q.body as { folder?: string } | undefined)?.folder === 'archive' }),
    reply(routes.batch, (q) => { batches.push(q.body); return answers.ok({ items: [], failed_groups: [] }); }),
  ];
}

describe('an older server\'s answer at its limit', () => {
  it('no next_cursor and as many emails as it answers at most: the answer may have been cut', () => {
    const items = many(OLD_THREAD_MAX);
    expect(threadPage({ data: { items } }).cut).toBe(true);
    expect(threadPage({ data: items }).cut).toBe(true);
    // A next_cursor that is there (null or a string) is the paging answer: never cut.
    expect(threadPage({ data: { items, next_cursor: null } }).cut).toBe(false);
    expect(threadPage({ data: { items: many(2) } }).cut).toBe(false);
  });

  it('a bulk action on such a conversation changes nothing: it is not read to its end', async () => {
    const items = many(OLD_THREAD_MAX);
    await renderPage(page, { path: '/mail', rules: [reply(routes.thread, () => answers.ok({ items }))] });
    const r = { key: `${MB_MAIN}/tbig`, mailboxId: MB_MAIN, messageId: 'tbig', threadId: 'tbig', folder: 'inbox' } as MessageRow;
    const e = await messagesBySource([r], 'inbox', true).then(() => null, (x: unknown) => x);
    expect(e).toBeInstanceOf(ThreadIncomplete);
    expect((e as ThreadIncomplete).reason).toBe('long');
  }, 60_000);

  it('the same count with next_cursor null is the whole conversation: the bulk action covers it', async () => {
    const items = many(OLD_THREAD_MAX);
    await renderPage(page, { path: '/mail', rules: [reply(routes.thread, () => answers.ok({ items, next_cursor: null }))] });
    const r = { key: `${MB_MAIN}/tbig`, mailboxId: MB_MAIN, messageId: 'tbig', threadId: 'tbig', folder: 'inbox' } as MessageRow;
    expect((await messagesBySource([r], 'inbox', true)).length).toBe(OLD_THREAD_MAX);
  }, 60_000);

  it('the bulk bar refuses it kindly and sends nothing', async () => {
    const user = userEvent.setup();
    const batches: unknown[] = [];
    let base: Record<string, unknown> = {};
    const thread = reply(routes.thread, () => answers.ok({ items: Array.from({ length: OLD_THREAD_MAX }, (_, i) => ({ ...base, message_id: `m9${String(i).padStart(22, '0')}`, received_at: Number(base.received_at) + i })) }));
    const batch = reply(routes.batch, (q) => { batches.push(q.body); return answers.ok({ items: [] }); });
    await renderPage(page, { path: '/mail', rules: [thread, batch] });
    base = parsePaged(dataOf(await api(routes.messages, { query: { folder: 'inbox' } })), (x) => x as Record<string, unknown>)!.items[0]!;
    await user.click(await screen.findByRole('button', { name: tableStrings['select.start'] }, WAIT));
    const rowBoxes = () => screen.queryAllByRole('checkbox').filter((c) => c.closest('tr[data-row-id]') !== null);
    await waitFor(() => expect(rowBoxes().length).toBeGreaterThan(0), WAIT);
    await user.click(rowBoxes()[0]!);
    await user.click(await screen.findByRole('button', { name: strings['bulk.archive'] }, WAIT));
    await waitFor(() => expect(log.errors).toContain(strings['bulk.threadIncomplete']), WAIT);
    expect(batches).toEqual([]);
  }, 60_000);

  it('the reader opens the newest email read, says only part could be loaded, and Archive moves that email alone', async () => {
    const items = many(OLD_THREAD_MAX);
    const sets: string[] = [];
    const batches: unknown[] = [];
    await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ftbig`, rules: readerRules(items, () => ({ items }), sets, batches) });
    expect(await screen.findByText(S['reader.partial']!, undefined, WAIT)).toBeInTheDocument();
    await userEvent.click(await footerButton(strings['reader.archive']));
    await waitFor(() => expect(sets).toEqual(['x0999']), WAIT);
    await pause(200);
    expect(batches).toEqual([]);
  }, 60_000);
});

describe('the reader\'s notice', () => {
  it('a read stopped at the page bound says only part could be loaded', async () => {
    const items = many(40);
    await renderPage(page, {
      path: `/mail?sel=${MB_MAIN}%2Ftbig`,
      rules: [
        reply(routes.thread, (q) => {
          const n = typeof q.query.cursor === 'string' ? Number(q.query.cursor) : 0;
          return answers.ok({ items: [items[n]], next_cursor: String(n + 1) });
        }),
        reply(routes.message, (q) => answers.ok({ data: detail(items.find((x) => x.message_id === midOf(q.path))!) }), { when: (q) => midOf(q.path).startsWith('x') }),
      ],
    });
    expect(await screen.findByText(S['reader.partial']!, undefined, WAIT)).toBeInTheDocument();
  }, 60_000);

  it('a whole conversation shows no such notice, and Archive takes all of it', async () => {
    const items = many(3);
    const sets: string[] = [];
    const batches: unknown[] = [];
    await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ftbig`, rules: readerRules(items, () => ({ items, next_cursor: null }), sets, batches) });
    // Its button counts what it takes.
    await userEvent.click(await footerButton(strings['reader.archiveMany_other'].replace('{{count}}', '3')));
    await waitFor(() => expect(batches.length).toBe(1), WAIT);
    expect(screen.queryByText(S['reader.partial'] ?? 'reader.partial')).toBeNull();
  });
});

describe('an old Sent conversation link read only in part', () => {
  it('opens the newest Sent email read in place of the link (one email, which moves alone)', async () => {
    const items = many(OLD_THREAD_MAX, (i) => (i === 400 ? { folder: 'sent', subject: 'Sent early' } : i === 900 ? { folder: 'sent', subject: 'Sent late' } : {}));
    const r = await renderPage(page, { path: `/mail?box=sent&sel=${MB_MAIN}%2Ftbig`, rules: readerRules(items, () => ({ items }), [], []) });
    // The link is replaced by the newest Sent email read (x0900), never the earlier one or the "not in that part" state.
    await waitFor(() => expect((r.router.state.location.search as Record<string, unknown>).sel).toBe(`${MB_MAIN}/x0900`), WAIT);
    expect(screen.queryByText(S['reader.partialNone']!)).toBeNull();
  }, 60_000);

  it('with no Sent email in the part read, it says where the email still is (never "no longer available")', async () => {
    const items = many(OLD_THREAD_MAX);
    await renderPage(page, { path: `/mail?box=sent&sel=${MB_MAIN}%2Ftbig`, rules: readerRules(items, () => ({ items }), [], []) });
    expect(await screen.findByText(S['reader.partialNoneBody']!, undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(strings['reader.gone'])).toBeNull();
  }, 60_000);
});

describe('a held message change is proved by the open conversation', () => {
  type Change = { proves?: (identity: unknown, answers: readonly (readonly unknown[])[]) => unknown };
  const change = (k: string): Change => (mailTable.changes as Record<string, Change>)[k]!;
  const m = (o: Record<string, unknown>) => parseMessage(row('x0001', 1, 2, o))!;
  /** Answers with only the conversation read (answers[3]) holding the email, as its pages. */
  const convo = (o: Record<string, unknown>) => [[], [], [], [{ items: [m(o)], next: null, cut: false }]] as const;

  it('Move, Trash, Restore and a report read the conversation\'s pages', () => {
    expect(change('messageSet').proves?.({ mb: MB_MAIN, mid: 'x0001', folder: 'archive' }, convo({ folder: 'archive' }))).toBe('applied');
    expect(change('messageSet').proves?.({ mb: MB_MAIN, mid: 'x0001', folder: 'archive' }, convo({ folder: 'inbox' }))).toBeUndefined();
    expect(change('messageTrash').proves?.({ mb: MB_MAIN, mid: 'x0001' }, convo({ folder: 'trash' }))).toBe('applied');
    expect(change('messageRestore').proves?.({ mb: MB_MAIN, mid: 'x0001' }, convo({ folder: 'inbox' }))).toBe('applied');
    expect(change('report').proves?.({ mb: MB_MAIN, mid: 'x0001', folder: 'spam', from: 'inbox' }, convo({ folder: 'spam' }))).toBe('applied');
  });
});
