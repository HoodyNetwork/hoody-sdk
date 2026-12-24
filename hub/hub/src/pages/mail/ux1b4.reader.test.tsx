// The reader: the report's "Also block" keeps the Block rules, and mail with no
// sender address has nobody to block; a conversation's Move to Inbox stops at the write limit
// and an unsure stop toasts no count beside its own toast; Block from Spam moves nothing and says
// who is blocked; an old Sent conversation link whose read failed can be tried again; a
// conversation read at the API's cap moves the open email alone; no Report in Trash, and a report the API did
// not record says the email moved to Spam.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, api, reply } from '@core';
import { MB_MAIN, MB_WORK } from './fixtures';
import { dataOf, parseMessage } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ toasts: [] as { title?: string; body?: string }[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return { ...m, showToast: (c: { title?: string; body?: string }) => { log.toasts.push(c); return 'toast-1'; } };
});

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
beforeEach(() => { log.toasts.length = 0; });
afterEach(() => cleanup());

const msg = async (mb: string, mid: string) => parseMessage(dataOf(await api(routes.message, { params: { id: mb, mid } })));
const titles = () => log.toasts.map((x) => x.title);
const pause = (ms: number) => new Promise((res) => setTimeout(res, ms));
// The open email's header, found by its Reply button, or by its subject: the person's own mail (from one of their
// addresses) has no Reply once their addresses are read.
async function readerMenu(user: ReturnType<typeof userEvent.setup>, subject?: string): Promise<void> {
  if (subject !== undefined) await screen.findByRole('heading', { name: subject }, WAIT);
  // The pane's own header: the nearest one outside the conversation (each email has its own inside it). Its menu shows
  // once the open email is read.
  const more = await waitFor(async () => {
    const list = await screen.findByRole('list', { name: strings['reader.thread'] }, WAIT);
    let head: Element | undefined;
    for (let p = list.parentElement; p && !head; p = p.parentElement) head = [...p.querySelectorAll('header')].find((h) => !list.contains(h));
    return within(head as HTMLElement).getAllByRole('button', { name: /more|actions|⋯/i })[0]!;
  }, WAIT);
  await user.click(more);
}
async function footerButton(name: string): Promise<HTMLElement> {
  return (await screen.findAllByRole('button', { name }, WAIT)).at(-1)!;
}
async function go(r: Awaited<ReturnType<typeof renderPage>>, href: string): Promise<void> {
  await act(async () => { await r.router.navigate({ href } as never); });
}
async function reportDialog(user: ReturnType<typeof userEvent.setup>, subject?: string): Promise<HTMLElement> {
  await readerMenu(user, subject);
  await user.click(await screen.findByRole('menuitem', { name: strings['reader.report'] }, WAIT));
  return (await screen.findByText(strings['report.body'], undefined, WAIT)).closest('[role="alertdialog"], [role="dialog"]') as HTMLElement;
}

/** A message row as the API lists it. */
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
const midOf = (path: string) => path.split('/').at(-1)!;

describe('"Also block" keeps the Block rules', () => {
  const alias = { id: '0a0000000000000000000099', mailbox_id: MB_WORK, address: 'atlas@ada.hoody.email', domain: 'subdomain', platform_domain_id: '6d0000000000000000000001', domain_id: null, kind: 'alias', generated: false, note: null, state: 'active', expires_at: null, created_at: NOW - 86_400 };
  it('m0005 comes from an alias of this account: the report dialog\'s "Also block" is off', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?group=0&sel=${MB_WORK}/m0005`, rules: [reply(routes.addresses, () => answers.ok({ items: [alias], next_cursor: null }))] });
    const d = await reportDialog(user, 'Sign-in code');
    expect(within(d).getByRole('checkbox', { name: strings['report.alsoBlock'].replace('{{address}}', 'atlas@ada.hoody.email') })).toBeDisabled();
  });

  it('an email with no sender address offers no Block', async () => {
    const user = userEvent.setup();
    const m = detail(row('m0001', 0, 1, { thread_id: 't0001', from: '', from_name: null }));
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001`, rules: [reply(routes.message, () => answers.ok({ data: m }), { when: (q) => midOf(q.path) === 'm0001' })] });
    await readerMenu(user);
    await screen.findByRole('menuitem', { name: strings['reader.eml'] }, WAIT);
    await pause(200);
    expect(screen.queryByRole('menuitem', { name: strings['reader.blockSender'] })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: strings['reader.blockDomain'] })).toBeNull();
  });
});

describe('a conversation\'s Move to Inbox', () => {
  /** t0001 (m0002, then m0001) moved to Archive, its reader open there. */
  async function archived(rules: ReturnType<typeof reply>[]) {
    const r = await renderPage(page, { path: '/mail', rules });
    await screen.findAllByRole('row', undefined, WAIT);
    for (const mid of ['m0001', 'm0002']) await api(routes.messageSet, { params: { id: MB_MAIN, mid }, body: { folder: 'archive' } as never });
    await go(r, `/mail?box=archive&sel=${MB_MAIN}%2Ft0001`);
    return r;
  }
  const toInbox = (q: { body?: unknown }) => (q.body as { folder?: string } | undefined)?.folder === 'inbox';
  /** The way out's button, which counts the two emails it takes. */
  const toInboxBoth = strings['reader.toInboxMany_other'].replace('{{count}}', '2');

  it('the write limit stops it: no more writes, the rest counts as not moved, try again in a minute', async () => {
    let tries = 0;
    await archived([reply(routes.messageSet, () => answers.refused(429, 'RATE_LIMITED'), { when: (q) => toInbox(q) && ++tries > 0 })]);
    await userEvent.click(await footerButton(toInboxBoth));
    await waitFor(() => expect(log.toasts.some((x) => x.body !== undefined)).toBe(true), WAIT);
    const toast = log.toasts.find((x) => x.body !== undefined)!;
    expect(toast.title).toBe(strings['bulk.partial_other'].replace('{{count}}', '2').replace('{{total}}', '2'));
    expect(toast.body).toBe(strings['bulk.partialLater'].replace('{{list}}', 'Your invoice for October'));
    await pause(300);
    expect(tries).toBe(1);
  });

  it('an answer that never came after one email moved: no count toasted beside its own toast', async () => {
    let n = 0;
    await archived([reply(routes.messageSet, () => answers.pending5xx(), { when: (q) => toInbox(q) && ++n === 2 })]);
    await userEvent.click(await footerButton(toInboxBoth));
    await waitFor(() => expect(n).toBe(2), WAIT);
    await pause(400);
    expect((await msg(MB_MAIN, 'm0002'))?.folder).toBe('inbox');
    expect(titles()).not.toContain(strings['reader.movedMany.inbox_one'].replace('{{count}}', '1'));
    expect(titles().some((x) => x?.startsWith(strings['bulk.partial_one'].split('{{')[0]!))).toBe(false);
  });
});

describe('Block from Spam', () => {
  it('m0018 is in Spam: Block sender moves nothing, says who is blocked and keeps the reader open', async () => {
    const moves: unknown[] = [];
    const user = userEvent.setup();
    const r = await renderPage(page, {
      path: `/mail?group=0&box=spam&sel=${MB_MAIN}/m0018`,
      rules: [reply(routes.messageSet, () => answers.ok({}), { when: (q) => { if ((q.body as { folder?: string } | undefined)?.folder) moves.push(q.body); return false; } })],
    });
    await readerMenu(user);
    await user.click(await screen.findByRole('menuitem', { name: strings['reader.blockSender'] }, WAIT));
    await waitFor(() => expect(titles()).toContain(strings['reader.blocked'].replace('{{who}}', 'reports@lab.example.test')), WAIT);
    expect(moves).toEqual([]);
    expect(titles()).not.toContain(strings['reader.moved.spam']);
    expect((r.router.state.location.search as Record<string, unknown>).sel).toBe(`${MB_MAIN}/m0018`);
  });
});

describe('an old Sent conversation link whose read failed', () => {
  it('a server error is not "no longer available": the page offers Try again', async () => {
    await renderPage(page, { path: `/mail?box=sent&sel=${MB_MAIN}%2Ft0006`, rules: [reply(routes.thread, () => answers.refused(500, 'SERVER_ERROR'))] });
    expect(await screen.findByRole('button', { name: /try again/i }, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(strings['reader.gone'])).toBeNull();
  });

  it('a conversation that is gone (404) still says so', async () => {
    await renderPage(page, { path: `/mail?box=sent&sel=${MB_MAIN}%2Ft0006`, rules: [reply(routes.thread, () => answers.refused(404, 'NOT_FOUND'))] });
    expect(await screen.findByText(strings['reader.gone'], undefined, WAIT)).toBeInTheDocument();
  });
});

describe('a conversation read only in part', () => {
  it('more pages than the reader reads: Archive moves the open email alone', async () => {
    // Every page has one more email and a cursor for the next: the reader stops at its page bound.
    const items = Array.from({ length: 40 }, (_, i) => row(`x${String(i).padStart(4, '0')}`, i, 40));
    const batches: unknown[] = [];
    const sets: string[] = [];
    await renderPage(page, {
      path: `/mail?sel=${MB_MAIN}%2Ftbig`,
      rules: [
        reply(routes.thread, (q) => {
          const n = typeof q.query.cursor === 'string' ? Number(q.query.cursor) : 0;
          return answers.ok({ items: [items[n]], next_cursor: String(n + 1) });
        }),
        reply(routes.message, (q) => answers.ok({ data: detail(items.find((x) => x.message_id === midOf(q.path))!) }), { when: (q) => midOf(q.path).startsWith('x') }),
        reply(routes.messageSet, (q) => { sets.push(q.path.split('/').at(-1)!); return answers.ok({ data: { folder: 'archive' } }); }, { when: (q) => (q.body as { folder?: string } | undefined)?.folder === 'archive' }),
        reply(routes.batch, (q) => { batches.push(q.body); return answers.ok({ items: [], failed_groups: [] }); }),
      ],
    });
    await userEvent.click(await footerButton(strings['reader.archive']));
    // Twenty pages were read: the newest email read is the twentieth.
    await waitFor(() => expect(sets).toEqual(['x0019']), WAIT);
    await pause(200);
    expect(batches).toEqual([]);
    expect(titles()).toContain(strings['reader.moved.archive']);
  }, 60_000);
});

describe('Report in Trash, and what a report says', () => {
  it('a Trash email offers no Report', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?group=0&box=trash&sel=${MB_MAIN}/m0014` });
    await readerMenu(user);
    await screen.findByRole('menuitem', { name: strings['reader.purge'] }, WAIT);
    expect(screen.queryByRole('menuitem', { name: strings['reader.report'] })).toBeNull();
  });

  it('a report the API did not record (reported: false) says the email moved to Spam, not "Reported"', async () => {
    const user = userEvent.setup();
    const r = await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001` });
    const d = await reportDialog(user);
    await user.click(within(d).getByRole('button', { name: strings['report.send'] }));
    await waitFor(() => expect(titles()).toContain(strings['reader.moved.spam']), WAIT);
    expect(titles()).not.toContain(strings['report.done']);
    await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('sel'), WAIT);
  });

  it('a recorded report (reported: true) says "Reported"', async () => {
    const user = userEvent.setup();
    await renderPage(page, {
      path: `/mail?group=0&sel=${MB_MAIN}/m0001`,
      rules: [reply(routes.report, () => answers.ok({ statusCode: 200, message: 'OK', data: { mailbox_id: MB_MAIN, message_id: 'm0001', folder: 'spam', reported: true } }))],
    });
    const d = await reportDialog(user);
    await user.click(within(d).getByRole('button', { name: strings['report.send'] }));
    await waitFor(() => expect(titles()).toContain(strings['report.done']), WAIT);
  });
});
