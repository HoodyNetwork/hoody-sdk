// Vitest, the Email list on the web: one line per email, newest first with no groups, strong while unread; an email
// opened under "Unread" keeps its place; "Mark all read (n)" in the list's "..." reads every unread email of the folder in
// the mailboxes the person may change, and nothing else; Archive stands on every line and in the opened email's bar.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, mailSummaryRoute, reply } from '@core';
import messages from '@kit/data/MessageRows.strings.en.json';
import { MB_MAIN, MB_SHARED, MB_WORK } from './fixtures';
import { WAIT, back, go, idOf, inMailBar, lineOf, lines, listed, menu, menuItem as markItem, noPane, open, search } from './list.testkit';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ titles: [] as string[] }));
vi.mock('@kit/states/Toast', async (orig) => ({ ...(await orig<Record<string, unknown>>()), showErrorToast: (title: string) => { log.titles.push(title); return 'toast-1'; } }));

beforeEach(() => { log.titles.length = 0; });
afterEach(() => { cleanup(); noPane(); });

const markAll = (n: number) => messages['messages.markAll'].replace('{{n}}', String(n));
const unread = (l: Element | null) => l?.hasAttribute('data-unread');
const ready = () => listed(4);

interface Sent {
  action: string;
  items: { mailbox_id: string; message_id: string }[];
}
/** Notes every batch the page sends; the fixture world answers it. */
function batches() {
  const sent: Sent[] = [];
  const spy = reply(routes.batch, () => answers.ok({}), { when: (r) => { sent.push(r.body as Sent); return false; } });
  return { sent, spy };
}
/** The API's count: `n` per mailbox until the first batch went, then none. */
const summary = (sent: readonly Sent[], per: Record<string, number>) => reply(mailSummaryRoute, () => {
  const mailboxes = Object.entries(per).map(([id, n]) => ({ id, address: `${id}@hoody.email`, unread: { inbox: sent.length > 0 ? 0 : n, held: 0, spam: 0 } }));
  return answers.ok({ statusCode: 200, message: 'OK', data: { mailboxes, unread_total: mailboxes.reduce((k, m) => k + m.unread.inbox, 0), sending_state: 'ok', forwarding_paused: false, domains_failing: 0 } });
});

describe('a line of the list', () => {
  it('says who, then the subject, and only an unread one says Unread', async () => {
    await renderPage(page, { path: '/mail?group=0' });
    await ready();
    expect(lines().some((l) => unread(l))).toBe(true);
    expect(lines().some((l) => !unread(l))).toBe(true);
    for (const l of lines()) {
      expect(within(l).queryAllByText(strings['col.unreadMark'])).toHaveLength(unread(l) ? 1 : 0);
      const [who, subject] = [...l.querySelectorAll('[data-email] bdi')];
      expect(who!.textContent).not.toBe('');
      expect(who!.compareDocumentPosition(subject!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('a name that looks like an address is not believed: the real address stands there', async () => {
    const fake = { mailbox_id: MB_MAIN, message_id: 'm9100', thread_id: 't9100', folder: 'inbox', from: 'someone@lab.example.test', from_name: 'billing@bank.example.test', to_address_id: null, tag: null, subject: 'Your account', snippet: 'Hello', received_at: 1_700_000_000, size: 100, unread: true, flagged: false, has_attachments: false, verified_hoody_sender: false, send_id: null, trashed_at: null, recipients: null };
    await renderPage(page, { path: '/mail?group=0', rules: [reply(routes.messages, () => answers.ok({ items: [fake], next_cursor: null }))] });
    await listed(1);
    expect(lines()[0]!.querySelector('[data-email] bdi')).toHaveTextContent('someone@lab.example.test');
  });
});

describe('an email opened under "Unread"', () => {
  it('keeps its place as read', async () => {
    await renderPage(page, { path: '/mail?group=0&unread=1' });
    await ready();
    const before = lines().map(idOf);
    await open(lines()[1]!);
    await waitFor(() => expect(document.querySelector('[data-read]')).not.toBeNull(), WAIT);
    await inMailBar(strings['reader.markUnread']);
    await back();
    await ready();
    await waitFor(() => expect(unread(lineOf(before[1]!))).toBe(false), WAIT);
    expect(lines().map(idOf).slice(0, 3)).toEqual(before.slice(0, 3));
  });

  it('one that is archived goes', async () => {
    await renderPage(page, { path: '/mail?group=0&unread=1' });
    await ready();
    const id = idOf(lines()[1]!);
    await open(lines()[1]!);
    await inMailBar(strings['reader.archive']);
    // For a moment after it opens, an email's moves take no press (Reader.tsx MOVE_SETTLE_MS): a double press on the line is no Archive.
    await act(async () => { await new Promise((r) => setTimeout(r, 700)); });
    await userEvent.click(await inMailBar(strings['reader.archive']));
    await ready();
    await waitFor(() => expect(lineOf(id)).toBeNull(), WAIT);
  });
});

describe('Mark all read', () => {
  it('says the API’s number, reads every unread email of the folder and mailbox, and goes', async () => {
    const { sent, spy } = batches();
    await renderPage(page, { path: '/mail?group=0', rules: [spy, summary(sent, { [MB_MAIN]: 2, [MB_WORK]: 1 })] });
    await ready();
    const before = lines().filter((l) => unread(l)).length;
    await userEvent.click(await markItem(markAll(3)));
    await waitFor(() => expect(lines().some((l) => unread(l))).toBe(false), WAIT);
    expect(sent.every((b) => b.action === 'read')).toBe(true);
    const items = sent.flatMap((b) => b.items);
    expect(items.length).toBeGreaterThanOrEqual(before);
    expect(new Set(items.map((i) => `${i.mailbox_id}/${i.message_id}`)).size).toBe(items.length);
    await menu();
    expect(screen.queryByRole('menuitem', { name: /^Mark all read/ })).toBeNull();
  });

  it('a chosen mailbox: its emails only', async () => {
    const { sent, spy } = batches();
    await renderPage(page, { path: `/mail?group=0&mb=${MB_WORK}`, rules: [spy, summary(sent, { [MB_MAIN]: 2, [MB_WORK]: 1 })] });
    await userEvent.click(await markItem(markAll(1)));
    await waitFor(() => expect(sent.length).toBeGreaterThan(0), WAIT);
    expect(new Set(sent.flatMap((b) => b.items).map((i) => i.mailbox_id))).toEqual(new Set([MB_WORK]));
  });

  it('a mailbox shared to read only is not counted and never sent', async () => {
    const { sent, spy } = batches();
    await renderPage(page, { state: 'memberRead', path: '/mail?group=0', rules: [spy, summary(sent, { [MB_MAIN]: 2, [MB_SHARED]: 5 })] });
    await userEvent.click(await markItem(markAll(2)));
    await waitFor(() => expect(sent.length).toBeGreaterThan(0), WAIT);
    expect(sent.flatMap((b) => b.items).map((i) => i.mailbox_id)).not.toContain(MB_SHARED);
  });

  it('while a filter hides some it names the folder, and a folder without a count does not offer it', async () => {
    const { sent, spy } = batches();
    const r = await renderPage(page, { path: '/mail?group=0&att=1', rules: [spy, summary(sent, { [MB_MAIN]: 2 })] });
    const words = strings['markAll.folder'].replace('{{folder}}', strings['box.inbox']);
    expect(await markItem(messages['messages.markAllOf'].replace('{{label}}', words).replace('{{n}}', '2'))).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await go(r, '/mail?group=0&box=archive');
    await menu();
    expect(screen.queryByRole('menuitem', { name: /^Mark (all|everything)/ })).toBeNull();
  });

  it('a refused read changes nothing and says so', async () => {
    const { sent, spy } = batches();
    const refused = reply(routes.messages, () => answers.refused(503, 'MAIL_UNAVAILABLE'), { when: (r) => r.query.limit === '100' });
    await renderPage(page, { path: '/mail?group=0', rules: [refused, spy, summary(sent, { [MB_MAIN]: 2 })] });
    await userEvent.click(await markItem(markAll(2)));
    await waitFor(() => expect(log.titles).toEqual([strings['bulk.failed']]), WAIT);
    expect(sent).toEqual([]);
    expect(await markItem(markAll(2))).not.toHaveAttribute('aria-disabled', 'true');
  });
});

describe('Archive', () => {
  const id = `${MB_MAIN}/t0001`;

  it('in the opened email: once, in its bar; the email closes and leaves the list', async () => {
    const r = await renderPage(page, { path: `/mail?sel=${encodeURIComponent(id)}` });
    const archive = await inMailBar(strings['reader.archiveMany_other'].replace('{{count}}', '2')).catch(() => inMailBar(strings['reader.archive']));
    expect(screen.getAllByRole('button', { name: /^Archive/ })).toEqual([archive]);
    await userEvent.click(archive);
    await waitFor(() => expect(search(r).sel).toBeUndefined(), WAIT);
    await listed();
    await waitFor(() => expect(lineOf(id)).toBeNull(), WAIT);
  });

  it('on every line: it archives that email, without opening it', async () => {
    const { sent, spy } = batches();
    const r = await renderPage(page, { path: '/mail', rules: [spy] });
    await ready();
    for (const l of lines()) expect(within(l).getByRole('button', { name: strings['bulk.archive'] })).toBeInTheDocument();
    await userEvent.click(within(lineOf(id)!).getByRole('button', { name: strings['bulk.archive'] }));
    await waitFor(() => expect(sent[0]?.action).toBe('archive'), WAIT);
    await waitFor(() => expect(lineOf(id)).toBeNull(), WAIT);
    expect(search(r).sel).toBeUndefined();
  });
});
