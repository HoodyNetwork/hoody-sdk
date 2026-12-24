// Vitest, the Email list as a message list (kit MessageRows): the subject first with a dot and bold while unread, the
// sender under it, newest first with no groups; an email opened under "Unread" keeps its place; "Mark all read (n)" reads
// every unread email of the folder in the mailboxes the person may change, and nothing else; Archive stands in the open email's header, or on the row pointed at.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, mailSummaryRoute, reply } from '@core';
import messages from '@kit/data/MessageRows.strings.en.json';
import kitStrings from '@kit/strings.en.json';
import { MB_MAIN, MB_SHARED, MB_WORK } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ titles: [] as string[] }));
vi.mock('@kit/states/Toast', async (orig) => ({ ...(await orig<Record<string, unknown>>()), showErrorToast: (title: string) => { log.titles.push(title); return 'toast-1'; } }));

const WAIT = { timeout: 8000 };
beforeEach(() => { log.titles.length = 0; });
afterEach(() => cleanup());

const markAll = (n: number) => messages['messages.markAll'].replace('{{n}}', String(n));
const rows = () => Array.from(document.querySelectorAll<HTMLElement>('tr[data-row-id]'));
const rowOf = (id: string) => rows().find((r) => r.getAttribute('data-row-id') === id);
const look = (r: HTMLElement | undefined) => r?.querySelector('[data-message-title]')?.getAttribute('data-message-title');
const ready = () => waitFor(() => expect(rows().length).toBeGreaterThan(3), WAIT);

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

describe('a row of the list', () => {
  it('leads with the subject, says who under it, and only an unread one is bold with a dot', async () => {
    await renderPage(page, { path: '/mail?group=0' });
    await ready();
    const looks = rows().map(look);
    expect(looks).toContain('unread');
    expect(looks).toContain('read');
    for (const r of rows()) {
      expect(within(r).queryAllByText(strings['col.unreadMark'])).toHaveLength(look(r) === 'unread' ? 1 : 0);
      const text = r.textContent ?? '';
      const title = r.querySelector('[data-message-title]')?.textContent ?? '';
      expect(title).not.toContain('@');
      expect(text.indexOf(title)).toBeLessThan(text.indexOf('@'));
    }
    // Newest first, read and unread together: no Unread and Read groups.
    expect(document.querySelectorAll('tr:not([data-row-id]) button[aria-expanded]')).toHaveLength(0);
  });
});

describe('an email opened under "Unread"', () => {
  it('keeps its place as read; another filter starts again', async () => {
    await renderPage(page, { path: '/mail?group=0&unread=1' });
    await ready();
    const before = rows().map((r) => r.getAttribute('data-row-id'));
    const second = before[1]!;
    await userEvent.click(within(rowOf(second)!).getAllByText(/./)[0]!);
    await waitFor(() => expect(look(rowOf(second))).toBe('read'), WAIT);
    expect(rows().map((r) => r.getAttribute('data-row-id')).slice(0, 3)).toEqual(before.slice(0, 3));
    await userEvent.click(await screen.findByRole('button', { name: kitStrings['listDetail.close'] }, WAIT));
    expect(rows().map((r) => r.getAttribute('data-row-id')).slice(0, 3)).toEqual(before.slice(0, 3));
  });

  it('one that is archived goes', async () => {
    await renderPage(page, { path: '/mail?group=0&unread=1' });
    await ready();
    const id = rows()[1]!.getAttribute('data-row-id')!;
    await userEvent.click(within(rowOf(id)!).getAllByText(/./)[0]!);
    await waitFor(() => expect(look(rowOf(id))).toBe('read'), WAIT);
    await userEvent.click(await screen.findByRole('button', { name: strings['reader.archive'] }, WAIT));
    await waitFor(() => expect(rowOf(id)).toBeUndefined(), WAIT);
  });
});

describe('Mark all read', () => {
  it('says the API’s number, reads every unread email of the folder and mailbox, and goes', async () => {
    const { sent, spy } = batches();
    await renderPage(page, { path: '/mail?group=0', rules: [spy, summary(sent, { [MB_MAIN]: 2, [MB_WORK]: 1 })] });
    await ready();
    await userEvent.click(await screen.findByRole('button', { name: markAll(3) }, WAIT));
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Mark all read/ })).toBeNull(), WAIT);
    expect(sent.every((b) => b.action === 'read')).toBe(true);
    const items = sent.flatMap((b) => b.items);
    expect(items.length).toBeGreaterThan(rows().filter((r) => look(r) === 'unread').length);
    expect(new Set(items.map((i) => `${i.mailbox_id}/${i.message_id}`)).size).toBe(items.length);
    await waitFor(() => expect(rows().map(look)).not.toContain('unread'), WAIT);
  });

  it('a chosen mailbox: its emails only', async () => {
    const { sent, spy } = batches();
    await renderPage(page, { path: `/mail?group=0&mb=${MB_WORK}`, rules: [spy, summary(sent, { [MB_MAIN]: 2, [MB_WORK]: 1 })] });
    await userEvent.click(await screen.findByRole('button', { name: markAll(1) }, WAIT));
    await waitFor(() => expect(sent.length).toBeGreaterThan(0), WAIT);
    expect(new Set(sent.flatMap((b) => b.items).map((i) => i.mailbox_id))).toEqual(new Set([MB_WORK]));
  });

  it('a mailbox shared to read only is not counted and never sent', async () => {
    const { sent, spy } = batches();
    await renderPage(page, { state: 'memberRead', path: '/mail?group=0', rules: [spy, summary(sent, { [MB_MAIN]: 2, [MB_SHARED]: 5 })] });
    await userEvent.click(await screen.findByRole('button', { name: markAll(2) }, WAIT));
    await waitFor(() => expect(sent.length).toBeGreaterThan(0), WAIT);
    expect(sent.flatMap((b) => b.items).map((i) => i.mailbox_id)).not.toContain(MB_SHARED);
  });

  it('while a filter hides some it names the folder, and a folder without a count has no button', async () => {
    const { sent, spy } = batches();
    await renderPage(page, { path: '/mail?group=0&att=1', rules: [spy, summary(sent, { [MB_MAIN]: 2 })] });
    const words = strings['markAll.folder'].replace('{{folder}}', strings['box.inbox']);
    expect(await screen.findByRole('button', { name: messages['messages.markAllOf'].replace('{{label}}', words).replace('{{n}}', '2') }, WAIT)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: new RegExp(strings['box.archive']) }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Mark (all|everything)/ })).toBeNull(), WAIT);
  });

  it('a refused read changes nothing and offers Try again', async () => {
    const { sent, spy } = batches();
    const refused = reply(routes.messages, () => answers.refused(503, 'MAIL_UNAVAILABLE'), { when: (r) => r.query.limit === '100' });
    await renderPage(page, { path: '/mail?group=0', rules: [refused, spy, summary(sent, { [MB_MAIN]: 2 })] });
    await userEvent.click(await screen.findByRole('button', { name: markAll(2) }, WAIT));
    await waitFor(() => expect(log.titles).toEqual([strings['bulk.failed']]), WAIT);
    expect(sent).toEqual([]);
    expect(screen.getByRole('button', { name: markAll(2) })).toBeEnabled();
  });
});

describe('Archive', () => {
  const words = () => rows().filter((x) => within(x).queryByRole('button', { name: strings['bulk.archive'] }));
  const selOf = (r: Awaited<ReturnType<typeof renderPage>>) => (r.router.state.location.search as { sel?: string }).sel;

  it('beside an open email: once, in its header, on no row; it closes the email it moved', async () => {
    const id = `${MB_MAIN}/t0001`;
    const r = await renderPage(page, { path: `/mail?sel=${encodeURIComponent(id)}` });
    await waitFor(() => expect(rowOf(id)).toBeDefined(), WAIT);
    // The narrow rows name every sender with the address too: a name alone can pretend.
    for (const x of rows()) expect(x.textContent).toMatch(/@/);
    // The time ends the title's line, before the sender.
    for (const x of rows()) expect(x.textContent).toMatch(/^[^@]*\d+d ago[^@]*@/);
    const all = await screen.findAllByRole('button', { name: /^Archive/ }, WAIT);
    expect(all).toHaveLength(1);
    expect(all[0]!.closest('header')?.querySelector('[data-hub-title]')).not.toBeNull();
    expect(all[0]!.closest('[data-answers]')).toBeNull();
    expect(words()).toHaveLength(0);
    expect(document.querySelector('[data-point-word]')).toBeNull();
    await userEvent.click(all[0]!);
    await waitFor(() => expect(selOf(r)).toBeUndefined(), WAIT);
    await waitFor(() => expect(rowOf(id)).toBeUndefined(), WAIT);
  });

  it('with no email open: every row keeps the place of the word, which archives that email; a screen reader has it in the menu', async () => {
    const { sent, spy } = batches();
    await renderPage(page, { path: '/mail', rules: [spy] });
    await ready();
    const word = (r: HTMLElement) => r.querySelector<HTMLElement>('[data-point-word][aria-hidden="true"] button');
    for (const r of rows()) {
      expect(word(r)).toHaveTextContent(strings['reader.archive']);
      expect(word(r)).toHaveAttribute('tabindex', '-1');
      expect(within(r).getByRole('button', { name: kitStrings['table.rowActions'] })).toBeInTheDocument();
    }
    expect(words()).toHaveLength(0);
    const id = `${MB_MAIN}/t0001`;
    // jsdom has no pointer on the row, so the word is reached as an element here; the CSS that shows it: DataTable.rowmenu.
    word(rowOf(id)!)!.click();
    await waitFor(() => expect(sent[0]?.action).toBe('archive'), WAIT);
    await waitFor(() => expect(rowOf(id)).toBeUndefined(), WAIT);
  });
});
