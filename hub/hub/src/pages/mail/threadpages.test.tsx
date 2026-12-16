// A conversation read page by page: a bulk action covers every page of it, the reader opens on its newest email in
// the folder shown (on the last page), and a conversation that could not be read to its end changes nothing and says
// so kindly.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, api, reply } from '@core';
import tableStrings from '@kit/data/DataTable.strings.en.json';
import { THREAD_PAGES_MAX, ThreadIncomplete, messagesBySource } from './data';
import { MB_MAIN } from './fixtures';
import { dataOf, parseMessage, parsePaged, type MessageRow } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());

// The titles of the error toasts shown.
const log = vi.hoisted(() => ({ errors: [] as string[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return { ...m, showErrorToast: (title: string) => { log.errors.push(title); return 'toast-1'; } };
});

type Raw = Record<string, unknown>;
/** An email of the fixture as the API writes it, the base of a long conversation. */
let base: Raw = {};
const TID = 'tbig0000000000000000001';
/** Email `i` of the long conversation (older first). */
const mail = (i: number, folder = 'inbox'): Raw => ({
  ...base, message_id: `m9${String(i).padStart(22, '0')}`, thread_id: TID, folder, subject: `Long ${i}`, received_at: Number(base.received_at) + i,
});

/** The long conversation's answer, `size` emails a page; `fail` answers that page number with a server error; `endless`
 *  never ends (every page says there is more). */
function threadRule(total: number, size: number, opts: { fail?: number; endless?: boolean; seen?: (string | undefined)[] } = {}) {
  return reply(routes.thread, (r) => {
    const cursor = typeof r.query.cursor === 'string' ? r.query.cursor : undefined;
    opts.seen?.push(cursor);
    const start = cursor ? Number(cursor) : 0;
    const n = start / size;
    if (opts.fail !== undefined && n === opts.fail) return answers.refused(500, 'SERVER_ERROR');
    const items = Array.from({ length: Math.max(0, Math.min(size, total - start)) }, (_, k) => mail(start + k, start + k === total - 2 ? 'archive' : 'inbox'));
    const more = opts.endless || start + size < total;
    return answers.ok({ items: opts.endless ? [mail(start)] : items, next_cursor: more ? String(start + size) : null });
  });
}

async function setup(rule: ReturnType<typeof reply>, path = '/mail') {
  const r = await renderPage(page, { path, rules: [rule] });
  const list = parsePaged(dataOf(await api(routes.messages, { query: { folder: 'inbox' } })), (x) => x as Raw)!;
  base = list.items[0]!;
  return r;
}
const row = (): MessageRow => ({ key: `${MB_MAIN}/${TID}`, mailboxId: MB_MAIN, messageId: TID, threadId: TID, folder: 'inbox' } as MessageRow);

describe('a conversation in several pages', () => {
  it('a bulk action covers the emails of every page, in the folder shown', async () => {
    const seen: (string | undefined)[] = [];
    await setup(threadRule(7, 2, { seen }));
    const found = await messagesBySource([row()], 'inbox', true);
    // Seven emails in four pages; one of them is in Archive.
    expect(found.map((x) => x.ref.mid)).toEqual([0, 1, 2, 3, 4, 6].map((i) => String(mail(i).message_id)));
    expect(seen).toEqual([undefined, '2', '4', '6']);
    expect(found.every((x) => x.row.threadId === TID)).toBe(true);
  });

  it('a later page that fails: the conversation is incomplete, nothing is resolved', async () => {
    await setup(threadRule(7, 2, { fail: 2 }));
    const e = await messagesBySource([row()], 'inbox', true).then(() => null, (x: unknown) => x);
    expect(e).toBeInstanceOf(ThreadIncomplete);
    expect((e as ThreadIncomplete).reason).toBe('page');
  });

  it('a conversation longer than the pages read is incomplete', async () => {
    const seen: (string | undefined)[] = [];
    await setup(threadRule(0, 1, { endless: true, seen }));
    const e = await messagesBySource([row()], 'inbox', true).then(() => null, (x: unknown) => x);
    expect(e).toBeInstanceOf(ThreadIncomplete);
    expect((e as ThreadIncomplete).reason).toBe('long');
    expect(seen.length).toBe(THREAD_PAGES_MAX);
  });

  it('an older server answering the whole conversation as a bare list is read as one page', async () => {
    await setup(reply(routes.thread, () => answers.ok([mail(0), mail(1)])));
    const found = await messagesBySource([row()], 'inbox', true);
    expect(found.length).toBe(2);
  });

  it('the bulk bar refuses an incomplete conversation kindly and changes nothing', async () => {
    const user = userEvent.setup();
    const batches: unknown[] = [];
    const batch = reply(routes.batch, (r) => {
      batches.push(r.body);
      return answers.ok({ items: [] });
    });
    await renderPage(page, { path: '/mail', rules: [threadRule(7, 2, { fail: 1 }), batch] });
    const list = parsePaged(dataOf(await api(routes.messages, { query: { folder: 'inbox' } })), (x) => x as Raw)!;
    base = list.items[0]!;
    await user.click(await screen.findByRole('button', { name: tableStrings['select.start'] }, WAIT));
    const rowBoxes = () => screen.queryAllByRole('checkbox').filter((c) => c.closest('tr[data-row-id]') !== null);
    await waitFor(() => expect(rowBoxes().length).toBeGreaterThan(0), WAIT);
    await user.click(rowBoxes()[0]!);
    await user.click(await screen.findByRole('button', { name: strings['bulk.archive'] }, WAIT));
    await waitFor(() => expect(log.errors).toContain(strings['bulk.threadIncomplete']), WAIT);
    expect(batches).toEqual([]);
  });

  it('the reader opens on the newest email in the folder shown, from the last page', async () => {
    await setup(threadRule(5, 2), `/mail?sel=${MB_MAIN}%2F${TID}`);
    // Email 3 is in Archive; the newest Inbox email is email 4, on the third page.
    expect(await screen.findByRole('heading', { name: 'Long 4' }, WAIT)).toBeInTheDocument();
    expect(parseMessage(mail(4))?.subject).toBe('Long 4');
  });
});

describe('an older server answering without next_cursor', () => {
  // The bulk bar on an answer without next_cursor: one read, the action runs, no "not every email" refusal.
  for (const [name, body] of [['a bare list', () => [mail(0), mail(1)]], ['items with no next_cursor', () => ({ items: [mail(0), mail(1)] })]] as const) {
    it(`an answer as ${name}: the bulk action runs after exactly one conversation read`, async () => {
      const user = userEvent.setup();
      log.errors.length = 0;
      let reads = 0;
      const batches: unknown[] = [];
      const thread = reply(routes.thread, () => {
        reads += 1;
        return answers.ok(body());
      });
      const batch = reply(routes.batch, (r) => {
        batches.push(r.body);
        return answers.ok({ items: [] });
      });
      await renderPage(page, { path: '/mail', rules: [thread, batch] });
      const list = parsePaged(dataOf(await api(routes.messages, { query: { folder: 'inbox' } })), (x) => x as Raw)!;
      base = list.items[0]!;
      await user.click(await screen.findByRole('button', { name: tableStrings['select.start'] }, WAIT));
      const rowBoxes = () => screen.queryAllByRole('checkbox').filter((c) => c.closest('tr[data-row-id]') !== null);
      await waitFor(() => expect(rowBoxes().length).toBeGreaterThan(0), WAIT);
      await user.click(rowBoxes()[0]!);
      await user.click(await screen.findByRole('button', { name: strings['bulk.archive'] }, WAIT));
      await waitFor(() => expect(batches.length).toBe(1), WAIT);
      expect(reads).toBe(1);
      expect(log.errors).not.toContain(strings['bulk.threadIncomplete']);
    });
  }
});
