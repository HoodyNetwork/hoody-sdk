// Vitest: a send or create whose answer never came is decided by Check again from its own key (found: it went; not
// found: it did not, and the same key sends it once), and bulk actions in the conversation view act on the
// conversations' messages, never on the conversation ids. Also the list's Older, the reader's actions and its
// Report dialog, pictures without an image proxy, and the forward From list.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, api, newKey, reply } from '@core';
import { messagesBySource, messagesOf, proofOf } from './data';
import { MB_MAIN, MB_WORK } from './fixtures';
import { dataOf, parseBatchResult, parseMessage, parsePaged, parseThread } from './logic';
import { go, idOf, inBar, inMailBar, lines, listed, mailMenu, replyButton } from './list.testkit';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

/** Sends a change the way core would, with this key, and ignores the answer (a lost one is the point). */
async function sendWithKey(route: Parameters<typeof api>[0], input: Parameters<typeof api>[1]): Promise<void> {
  try {
    await api(route, { ...input, recovers: true });
  } catch {
    // the answer never came: what Check again is for
  }
}

// Keys of the shape the API's idempotent routes take (any other key is refused before it is sent).
const KEY_CREATE_LOST = newKey();
const KEY_CREATE_MADE = newKey();
const KEY_LANDED = newKey();
const KEY_LOST = newKey();

const sendBody = { to: ['bob@example.test'], cc: [], bcc: [], subject: 'Hello', text: 'Hi Bob' };

describe('Check again by the held key', () => {
  it('a send that went out though its answer was lost is found: applied', async () => {
    await renderPage(page, { state: 'sendLanded' });
    await sendWithKey(routes.send, { params: { id: MB_MAIN }, body: sendBody as never, idem: KEY_LANDED });
    expect(await proofOf('send', { key: KEY_LANDED, identity: { mb: MB_MAIN, draft: 'd1' } })!()).toBe('applied');
    cleanup();
  });

  it('a send with a key the mailbox never saw is not found: not applied (the same key may send it once)', async () => {
    await renderPage(page, { state: 'sendUnknown' });
    await sendWithKey(routes.send, { params: { id: MB_MAIN }, body: sendBody as never, idem: KEY_LOST });
    expect(await proofOf('send', { key: KEY_LOST, identity: { mb: MB_MAIN, draft: 'd2' } })!()).toBe('not_applied');
    cleanup();
  });

  it('without its key or its mailbox a send has no proof read', async () => {
    expect(proofOf('send', { key: null, identity: { mb: MB_MAIN } })).toBeNull();
    expect(proofOf('reply', { key: 'k', identity: { draft: 'd' } })).toBeNull();
  });

  it('a create whose answer was lost and that was not made is not applied; one that was made is applied', async () => {
    // In the All realms view a miss is final; through one realm's host it proves nothing (the receipt may be another realm's).
    await renderPage(page, { state: 'createUnknown', realm: 'all' });
    await sendWithKey(routes.mailboxAdd, { body: { local_part: 'zed', domain: 'base' } as never, idem: KEY_CREATE_LOST });
    expect(await proofOf('mailboxAdd', { key: KEY_CREATE_LOST, identity: {} })!()).toBe('not_applied');
    cleanup();
    await renderPage(page, { state: 'createUnknown' });
    await sendWithKey(routes.mailboxAdd, { body: { local_part: 'zed', domain: 'base' } as never, idem: KEY_CREATE_LOST });
    expect(await proofOf('mailboxAdd', { key: KEY_CREATE_LOST, identity: {} })!()).toBeUndefined();
    cleanup();
    await renderPage(page, {});
    await sendWithKey(routes.mailboxAdd, { body: { local_part: 'zed', domain: 'base' } as never, idem: KEY_CREATE_MADE });
    expect(await proofOf('mailboxAdd', { key: KEY_CREATE_MADE, identity: {} })!()).toBe('applied');
    cleanup();
  });

  it('in the page: a lost send shows its band, and Check again that finds it clears the band', async () => {
    const user = userEvent.setup();
    const r = await renderPage(page, { state: 'sendLanded', path: '/mail?new=1' });
    const to = await screen.findByRole('textbox', { name: strings['compose.to'] }, { timeout: 5000 });
    await user.type(to, 'bob@example.test{Enter}');
    await user.type(screen.getByRole('textbox', { name: strings['compose.subject'] }), 'Hello');
    await user.type(screen.getByRole('textbox', { name: strings['compose.body'] }), 'Hi Bob');
    const send = screen.getByRole('button', { name: strings['compose.send'] });
    await waitFor(() => expect(send.getAttribute('aria-disabled')).not.toBe('true'), { timeout: 5000 });
    await user.click(send);
    await waitFor(() => expect(screen.getAllByText(strings['held.send']).length).toBeGreaterThan(0), { timeout: 5000 });
    // The band in the writing window itself.
    const written = { name: strings['compose.title'] };
    await user.click(within(screen.getByRole('region', written)).getByRole('button', { name: strings['held.check'] }));
    await waitFor(() => expect(screen.queryAllByText(strings['held.send'])).toHaveLength(0), { timeout: 5000 });
    // The proved verdict closed that draft; it never closes the next one (the menu's Compose opens this address).
    await waitFor(() => expect(screen.queryByRole('region', written)).toBeNull(), { timeout: 5000 });
    await go(r, '/mail?new=1');
    await screen.findByRole('textbox', { name: strings['compose.to'] }, { timeout: 5000 });
    await new Promise((ok) => setTimeout(ok, 300));
    expect(screen.getByRole('region', written)).toBeInTheDocument();
    cleanup();
  });

  it('with today\'s sends all used, Send stays off and says why', async () => {
    const user = userEvent.setup();
    await renderPage(page, { state: 'sendsCapped', path: '/mail?new=1' });
    const to = await screen.findByRole('textbox', { name: strings['compose.to'] }, { timeout: 5000 });
    await user.type(to, 'bob@example.test{Enter}');
    await waitFor(() => expect(within(screen.getByRole('region', { name: strings['compose.title'] })).getAllByText(strings['compose.capFull']).length).toBeGreaterThan(0), { timeout: 5000 });
    expect(screen.getByRole('button', { name: strings['compose.send'] }).getAttribute('aria-disabled')).toBe('true');
    cleanup();
  });
});

describe('bulk actions in the conversation view', () => {
  it('act on the messages of each conversation, in the folder shown; conversation ids are not messages', async () => {
    await renderPage(page, {});
    const threads = parsePaged(dataOf(await api(routes.threads, { query: { folder: 'inbox' } })), parseThread)!;
    const rows = threads.items.slice(0, 3);
    expect(rows.length).toBeGreaterThan(0);
    const refs = await messagesOf(rows, 'inbox', true);
    expect(refs.length).toBeGreaterThanOrEqual(rows.length);
    expect(refs.every((r) => !rows.some((x) => x.threadId === r.mid))).toBe(true);
    // The old way (a conversation id where a message id goes): every item comes back not changed.
    const wrong = parseBatchResult(dataOf(await api(routes.batch, { body: { action: 'read', items: rows.map((r) => ({ mailbox_id: r.mailboxId, message_id: r.threadId })) } as never })))!;
    expect(wrong.every((x) => x.result !== 'ok')).toBe(true);
    const right = parseBatchResult(dataOf(await api(routes.batch, { body: { action: 'archive', items: refs.map((r) => ({ mailbox_id: r.mb, message_id: r.mid })) } as never })))!;
    expect(right.length).toBe(refs.length);
    expect(right.every((x) => x.result === 'ok')).toBe(true);
    // Those conversations are gone from the inbox.
    const after = parsePaged(dataOf(await api(routes.threads, { query: { folder: 'inbox' } })), parseThread)!;
    expect(after.items.some((x) => rows.some((r) => r.threadId === x.threadId && r.mailboxId === x.mailboxId))).toBe(false);
    cleanup();
  });

  it('a conversation that is gone gives nothing; a message row is itself', async () => {
    await renderPage(page, {});
    const gone = { mailboxId: MB_MAIN, threadId: 'tffff', messageId: 'tffff' } as never;
    expect(await messagesOf([gone], 'inbox', true)).toEqual([]);
    expect(await messagesOf([{ mailboxId: MB_MAIN, messageId: 'm0001', threadId: 't0001', folder: 'inbox' } as never], 'inbox', false)).toEqual([{ mb: MB_MAIN, mid: 'm0001' }]);
    cleanup();
  });

  it('each message keeps the conversation it came from (a failure is named by the row the person picked)', async () => {
    await renderPage(page, {});
    const threads = parsePaged(dataOf(await api(routes.threads, { query: { folder: 'inbox' } })), parseThread)!;
    const rows = threads.items.slice(0, 3);
    const found = await messagesBySource(rows, 'inbox', true);
    expect(found.length).toBeGreaterThanOrEqual(rows.length);
    for (const x of found) {
      expect(rows).toContain(x.row);
      expect(x.ref.mb).toBe(x.row.mailboxId);
    }
    cleanup();
  });
});

const WAIT = { timeout: 5000 };
const folderOf = async (mb: string, mid: string) => parseMessage(dataOf(await api(routes.message, { params: { id: mb, mid } })))?.folder;
/** The opened email's own menu, once the email is read. */
async function readerMenu(): Promise<void> {
  await screen.findByRole('button', { name: strings['reader.forward'] }, WAIT);
  await mailMenu();
}

describe('the mail list: Older', () => {
  const older = () => inBar(strings['inbox.older']);
  it('reads the emails after the first ones', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/mail?group=0' });
    await listed();
    const before = lines().map(idOf);
    await user.click(await older());
    // Older ones stand there: below the first ones on a page that was not full, else on a page of their own.
    await waitFor(() => expect(lines().map(idOf).some((id) => !before.includes(id))).toBe(true), WAIT);
    cleanup();
  });

  it('older emails that cannot be read say so with Try again, and the first ones stay', async () => {
    const user = userEvent.setup();
    await renderPage(page, { state: 'laterPageFails', path: '/mail?group=0' });
    await listed();
    const before = lines().map(idOf);
    await user.click(await older());
    expect(await screen.findByText(strings['list.moreFailed'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['list.moreAgain'] })).toBeInTheDocument();
    expect(lines().map(idOf)).toEqual(before);
    cleanup();
  });

  it('a cursor the server no longer knows (the mailbox set changed) starts the list again from page 1, with no error', async () => {
    const user = userEvent.setup();
    await renderPage(page, { state: 'cursorGone', path: '/mail?group=0' });
    await listed();
    const before = lines().map(idOf);
    await user.click(await older());
    await new Promise((ok) => setTimeout(ok, 500));
    await waitFor(async () => expect((await older()).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    expect(screen.queryByText(strings['list.moreFailed'])).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(lines().map(idOf)).toEqual(before);
    cleanup();
  });
});

describe('the reader', () => {
  it('pictures: the first view of an HTML message asks for none; pictures only after Show pictures is pressed', async () => {
    const asked: unknown[] = [];
    const view = reply(routes.view, (r) => {
      asked.push((r.body as { images?: unknown } | undefined)?.images);
      return answers.ok({ url: `${globalThis.location?.origin ?? 'http://localhost'}/api/v1/mail/public/view?t=fxtest${r.n}`, expires_at: Math.floor(Date.now() / 1000) + 60 });
    });
    await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0001`, rules: [view] });
    const show = await screen.findByRole('button', { name: strings['images.show'] }, WAIT);
    await waitFor(() => expect(asked.length).toBeGreaterThan(0), WAIT);
    expect(asked.every((x) => x === 'none')).toBe(true);
    await userEvent.click(show);
    await waitFor(() => expect(asked.at(-1)).toBe('proxy'), WAIT);
    expect(asked.slice(0, asked.indexOf('proxy')).every((x) => x === 'none')).toBe(true);
    cleanup();
  });

  it('pictures: offered with an image proxy, never without one', async () => {
    await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0001` });
    expect(await screen.findByRole('button', { name: strings['images.show'] }, WAIT)).toBeInTheDocument();
    cleanup();
    await renderPage(page, { state: 'noImageProxy', path: `/mail?sel=${MB_MAIN}%2Ft0001` });
    await replyButton();
    expect(screen.queryByRole('button', { name: strings['images.show'] })).toBeNull();
    cleanup();
  });

  it('Spam moves an inbox email to Spam', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001` });
    await replyButton();
    expect(screen.queryByRole('button', { name: strings['reader.notSpam'] })).toBeNull();
    await user.click(await inMailBar(strings['reader.spam']));
    await waitFor(async () => expect(await folderOf(MB_MAIN, 'm0001')).toBe('spam'), WAIT);
    cleanup();
  });

  it('Not spam moves a spam email back to the inbox', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?group=0&box=spam&sel=${MB_MAIN}/m0018` });
    await readerMenu();
    await screen.findByRole('menuitem', { name: strings['reader.eml'] }, WAIT);
    expect(screen.queryByRole('menuitem', { name: strings['reader.spam'] })).toBeNull();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: strings['reader.spam'] })).toBeNull();
    // Not spam is the Spam folder's way out, in the bar above the email.
    await user.click(await inMailBar(strings['reader.notSpam']));
    await waitFor(async () => expect(await folderOf(MB_MAIN, 'm0018')).toBe('inbox'), WAIT);
    cleanup();
  });

  it('a held email offers Move to Inbox and Allow sender, never Spam', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?group=0&box=held&sel=${MB_WORK}/m0020` });
    await readerMenu();
    expect(await screen.findByRole('menuitem', { name: strings['reader.allowSender'] }, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: strings['reader.spam'] })).toBeNull();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: strings['reader.spam'] })).toBeNull();
    // Letting it in is Held's way out, in the bar above the email.
    await user.click(await inMailBar(strings['inbox.letIn']));
    await waitFor(async () => expect(await folderOf(MB_WORK, 'm0020')).toBe('inbox'), WAIT);
    cleanup();
  });

  it('Report: the four kinds, sent with the one picked; the email moves to Spam', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001` });
    await readerMenu();
    await user.click(await screen.findByRole('menuitem', { name: strings['reader.report'] }, WAIT));
    const d = await screen.findByRole('alertdialog', { name: strings['report.title'] }, WAIT).catch(() => screen.findByRole('dialog', { name: strings['report.title'] }, WAIT));
    for (const k of ['spam', 'phishing', 'malware', 'other'] as const) expect(within(d).getByRole('radio', { name: strings[`report.kinds.${k}`] })).toBeInTheDocument();
    await user.click(within(d).getByRole('radio', { name: strings['report.kinds.phishing'] }));
    await user.click(within(d).getByRole('button', { name: strings['report.send'] }));
    await waitFor(async () => expect(await folderOf(MB_MAIN, 'm0001')).toBe('spam'), WAIT);
    cleanup();
  });
});

describe('forward', () => {
  it('From lists the mailbox and its active aliases only', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?fwd=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('region', { name: strings['compose.forwardTitle'] }, WAIT);
    // The From picker shows once the mailbox's aliases are read (one address to send from shows none).
    await user.click(await within(d).findByRole('button', { name: new RegExp(strings['compose.from']) }, WAIT));
    expect(await screen.findByRole('option', { name: /^signups@/ }, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /^invoices@/ })).toBeNull();
    cleanup();
  });
});
