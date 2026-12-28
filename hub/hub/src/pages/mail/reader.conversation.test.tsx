// The reader: a conversation's rows are read again after it marks them and its marks
// go in batches the API takes; a paused account marks nothing; a move in a
// conversation takes all of its emails in this folder; "In this conversation" opens when another email
// has files; Report and a block from Trash say what they did; the footer holds the way out,
// Move to Trash, Forward and Reply all; a server with no image proxy says so; paused or
// unplanned sending turns the answers off; an old Sent conversation link opens its Sent email;
// Restore says "restored"; no Block on mail from one's own alias; a blocked send's reason in words; a failed send
// whose outcome is unknown is never called unsent.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, api, reply } from '@core';
import { MB_MAIN, MB_SHARED, MB_WORK, world } from './fixtures';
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
const count = (key: string, n: number) => key.replace('{{count}}', String(n));
// The open email's header, found by its Reply button, or by its subject: the person's own mail (from one of their
// addresses) has no Reply once their addresses are read.
async function readerMenu(user: ReturnType<typeof userEvent.setup>, subject?: string): Promise<void> {
  if (subject !== undefined) await screen.findByRole('heading', { name: subject }, WAIT);
  // The menu shows once the open email is read.
  const more = await waitFor(async () => within(await readerHeader()).getAllByRole('button', { name: /more|actions|⋯/i })[0]!, WAIT);
  await user.click(more);
}
/** The pane's own header: the nearest one outside the conversation (each email has its own inside it). */
async function readerHeader(): Promise<HTMLElement> {
  const list = await screen.findByRole('list', { name: strings['reader.thread'] }, WAIT);
  let head: Element | undefined;
  for (let p = list.parentElement; p && !head; p = p.parentElement) head = [...p.querySelectorAll('header')].find((h) => !list.contains(h));
  return head as HTMLElement;
}
/** A button of the open reader's footer (after any of the list's own). */
async function footerButton(name: string): Promise<HTMLElement> {
  return (await screen.findAllByRole('button', { name }, WAIT)).at(-1)!;
}
async function go(r: Awaited<ReturnType<typeof renderPage>>, href: string): Promise<void> {
  await act(async () => { await r.router.navigate({ href } as never); });
}
const pause = (ms: number) => new Promise((res) => setTimeout(res, ms));

describe('the conversation is read again after its marks, in batches the API takes', () => {
  it("an email the open conversation marked read loses its Unread pill", async () => {
    const r = await renderPage(page, { path: '/mail' });
    await screen.findAllByRole('row', undefined, WAIT);
    await api(routes.messageSet, { params: { id: MB_MAIN, mid: 'm0002' }, body: { read: false } as never });
    await go(r, `/mail?sel=${MB_MAIN}%2Ft0001`);
    await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    await waitFor(async () => expect((await msg(MB_MAIN, 'm0002'))?.unread).toBe(false), WAIT);
    await waitFor(() => expect(within(screen.getByRole('list', { name: strings['reader.thread'] })).queryByText(strings['col.unreadMark'])).toBeNull(), WAIT);
  });

  it('more than 500 unread emails are marked in batches of at most 500', async () => {
    const sizes: number[] = [];
    const items = Array.from({ length: 503 }, (_, i) => ({
      mailbox_id: MB_MAIN, message_id: `x${String(i).padStart(4, '0')}`, thread_id: 'tbig', folder: 'inbox', from: 'billing@acme.example.test', from_name: 'Acme client',
      to_address_id: null, tag: null, subject: 'Many', snippet: 'Hello', received_at: NOW - (503 - i) * 60, size: 4200, unread: true, flagged: false,
      has_attachments: false, verified_hoody_sender: false, send_id: null, trashed_at: null, recipients: null,
    }));
    await renderPage(page, {
      path: `/mail?sel=${MB_MAIN}%2Ftbig`,
      rules: [
        reply(routes.thread, () => answers.ok({ items })),
        reply(routes.batch, (q) => {
          const b = q.body as { items: { mailbox_id: string; message_id: string }[] };
          sizes.push(b.items.length);
          return answers.ok({ items: b.items.map((x) => ({ ...x, result: 'ok' })), failed_groups: [] });
        }),
      ],
    });
    await waitFor(() => expect(sizes).toEqual([500, 2]), WAIT);
  });
});

describe('a paused account marks nothing', () => {
  it('opening an unread email or a conversation sends no mark, and Mark unread is not offered', async () => {
    const sets: unknown[] = [];
    const batches: unknown[] = [];
    const user = userEvent.setup();
    const r = await renderPage(page, {
      state: 'accountFrozen',
      path: '/mail',
      rules: [
        reply(routes.messageSet, (q) => { sets.push(q.body); return answers.ok({}); }),
        reply(routes.batch, (q) => { batches.push(q.body); return answers.ok({ items: [], failed_groups: [] }); }),
      ],
    });
    await screen.findAllByRole('row', undefined, WAIT);
    // m0001 is unread, and t0001 holds it with m0002.
    await go(r, `/mail?sel=${MB_MAIN}%2Ft0001`);
    await readerMenu(user);
    await screen.findByRole('menuitem', { name: strings['reader.eml'] }, WAIT);
    expect(screen.queryByRole('menuitem', { name: strings['reader.markUnread'] })).toBeNull();
    await pause(400);
    expect(sets).toEqual([]);
    expect(batches).toEqual([]);
  });
});

describe('a move in a conversation takes every email of it in this folder', () => {
  it('Archive moves both emails of t0001, counts them and closes the reader', async () => {
    const r = await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0001` });
    // Its button says how many it takes.
    await userEvent.click(await footerButton(count(strings['reader.archiveMany_other'], 2)));
    await waitFor(async () => expect((await msg(MB_MAIN, 'm0001'))?.folder).toBe('archive'), WAIT);
    expect((await msg(MB_MAIN, 'm0002'))?.folder).toBe('archive');
    await waitFor(() => expect(titles()).toContain(count(strings['reader.movedMany.archive_other'], 2)), WAIT);
    await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('sel'), WAIT);
  });

  it('Move to Trash moves both and says so', async () => {
    await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0001` });
    await userEvent.click(await footerButton(count(strings['reader.trashMany_other'], 2)));
    await waitFor(() => expect(titles()).toContain(count(strings['reader.movedMany.trash_other'], 2)), WAIT);
    expect((await msg(MB_MAIN, 'm0001'))?.folder).toBe('trash');
    expect((await msg(MB_MAIN, 'm0002'))?.folder).toBe('trash');
  });

  it('an older email that was picked moves alone', async () => {
    await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0001&m=m0002` });
    await screen.findByRole('list', { name: strings['reader.thread'] }, WAIT);
    await waitFor(() => expect(document.querySelector('[role="listitem"][aria-current="true"]')).not.toBeNull(), WAIT);
    // Its button says it takes the selected email alone.
    await userEvent.click(await footerButton(strings['reader.archiveSelected']));
    await waitFor(() => expect(titles()).toContain(strings['reader.moved.archive']), WAIT);
    expect((await msg(MB_MAIN, 'm0002'))?.folder).toBe('archive');
    expect((await msg(MB_MAIN, 'm0001'))?.folder).toBe('inbox');
  });
});

describe('another email with files shows in the conversation', () => {
  it('t0001 opens on m0001; m0002 has the file, so the conversation lists it with its attachment mark', async () => {
    await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0001` });
    await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    expect(within(await readerHeader()).getByText(count(strings['reader.count_other'], 2))).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: new RegExp(strings['col.attMark']) }, WAIT)).toBeInTheDocument();
  });
});

describe('Report and a block from Trash say what they did', () => {
  it('a report that went says the email is in Spam and closes the reader', async () => {
    // The API recorded it (one it did not record says the move it was; reader.block.test.tsx).
    const r = await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0001`, rules: [reply(routes.report, () => answers.ok({ data: { mailbox_id: MB_MAIN, message_id: 'm0001', folder: 'spam', reported: true } }))] });
    const user = userEvent.setup();
    await readerMenu(user);
    await user.click(await screen.findByRole('menuitem', { name: new RegExp(strings['report.title']) }, WAIT));
    const d = (await screen.findByText(strings['report.body'], undefined, WAIT)).closest('[role="alertdialog"], [role="dialog"]') as HTMLElement;
    await user.click(within(d).getByRole('button', { name: strings['report.send'] }));
    await waitFor(() => expect(titles()).toContain(strings['report.done']), WAIT);
    await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('sel'), WAIT);
  });

  it('Block sender from Trash says who is blocked', async () => {
    // m0014 is in Trash, from team@hoody.email.
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?group=0&box=trash&sel=${MB_MAIN}/m0014` });
    await readerMenu(user);
    await user.click(await screen.findByRole('menuitem', { name: strings['reader.blockSender'] }, WAIT));
    await waitFor(() => expect(titles()).toContain(strings['reader.blocked'].replace('{{who}}', 'team@hoody.email')), WAIT);
  });
});

describe('the footer holds the way out, Move to Trash, Forward and Reply all', () => {
  it('an Inbox email: Archive, Move to Trash, Forward and Reply all under it; moves are not in ⋯', async () => {
    const user = userEvent.setup();
    // m0001 also went to a colleague, so Reply all is offered.
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001`, rules: world({ ccFirst: true }) });
    for (const k of ['reader.archive', 'reader.trash', 'reader.forward', 'reader.replyAll'] as const) expect(await footerButton(strings[k])).toBeInTheDocument();
    await readerMenu(user);
    await screen.findByRole('menuitem', { name: strings['reader.eml'] }, WAIT);
    for (const k of ['reader.archive', 'reader.trash'] as const) expect(screen.queryByRole('menuitem', { name: strings[k] })).toBeNull();
    expect(screen.getByRole('menuitem', { name: strings['reader.forward'] })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: strings['reader.replyAll'] })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: strings['reader.headers'] })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: strings['reader.blockSender'] })).toBeInTheDocument();
  });

  it('a Trash email: Restore in the footer (no Move to Trash); Delete for good stays in ⋯', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?group=0&box=trash&sel=${MB_MAIN}/m0014` });
    expect(await footerButton(strings['reader.restore'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['reader.trash'] })).toBeNull();
    await readerMenu(user);
    expect(await screen.findByRole('menuitem', { name: strings['reader.purge'] }, WAIT)).toBeInTheDocument();
  });
});

describe('Restore says the email is restored, not where', () => {
  it('"Email restored." and the reader closes', async () => {
    const r = await renderPage(page, { path: `/mail?group=0&box=trash&sel=${MB_MAIN}/m0014` });
    await userEvent.click(await footerButton(strings['reader.restore']));
    await waitFor(() => expect(titles()).toContain(strings['reader.moved.restored']), WAIT);
    expect(titles()).not.toContain(strings['reader.moved.inbox']);
    await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('sel'), WAIT);
  });
});

describe('a server with no image proxy says so', () => {
  it('the band shows for an email with pictures from the internet', async () => {
    await renderPage(page, { state: 'noImageProxy', path: `/mail?sel=${MB_MAIN}%2Ft0001` });
    expect(await screen.findByText(strings['images.proxyOff'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['images.show'] })).toBeNull();
  });
});

describe('paused or unplanned sending turns the answers off, with the reason', () => {
  for (const [state, key] of [['suspended', 'compose.offHeld'], ['notEntitled', 'compose.offPlan']] as const) {
    it(`${state}: Reply, Reply all and Forward say "${strings[key]}"`, async () => {
      // The state's world, with m0001 also gone to a colleague so Reply all is offered.
      await renderPage(page, { rules: world({ [state]: true, ccFirst: true }), path: `/mail?group=0&sel=${MB_MAIN}/m0001` });
      const replyBtn = await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
      await waitFor(() => expect(replyBtn).toHaveAccessibleDescription(strings[key]), WAIT);
      expect(await footerButton(strings['reader.replyAll'])).toHaveAccessibleDescription(strings[key]);
      expect(await footerButton(strings['reader.forward'])).toHaveAccessibleDescription(strings[key]);
    });
  }
  // Receive only on the no-server plan: the receive-only words (the free server), on an owned email and on one of a
  // mailbox shared with the person alike.
  for (const [what, opts, mb] of [['owned', { noServer: true, ccFirst: true }, MB_MAIN], ['shared', { noServer: true, editor: true, sharedMessage: true, ccFirst: true }, MB_SHARED]] as const) {
    it(`receive only, ${what} email: Reply, Reply all and Forward are off and say receive only`, async () => {
      await renderPage(page, { rules: world(opts), path: `/mail?group=0&sel=${mb}/m0001` });
      const replyBtn = await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
      await waitFor(() => expect(replyBtn).toHaveAccessibleDescription(strings['freeServer.receiveOnly']), WAIT);
      expect(replyBtn.getAttribute('aria-disabled')).toBe('true');
      expect(await footerButton(strings['reader.replyAll'])).toHaveAccessibleDescription(strings['freeServer.receiveOnly']);
      expect(await footerButton(strings['reader.forward'])).toHaveAccessibleDescription(strings['freeServer.receiveOnly']);
    });
  }
});

describe('an old link to a Sent conversation opens its Sent email', () => {
  it('sel=<mb>/t0006 in Sent becomes the conversation\'s Sent email m0012', async () => {
    const r = await renderPage(page, { path: `/mail?box=sent&sel=${MB_MAIN}%2Ft0006` });
    await waitFor(() => expect((r.router.state.location.search as Record<string, unknown>).sel).toBe(`${MB_MAIN}/m0012`), WAIT);
    // Its own Sent email: Forward, no Reply.
    expect(await screen.findByRole('button', { name: strings['reader.forward'] }, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(strings['reader.gone'])).toBeNull();
  });
});

describe('no Block on mail from one of the account\'s own addresses', () => {
  const alias = { id: '0a0000000000000000000099', mailbox_id: MB_WORK, address: 'atlas@ada.hoody.email', domain: 'subdomain', platform_domain_id: '6d0000000000000000000001', domain_id: null, kind: 'alias', generated: false, note: null, state: 'active', expires_at: null, created_at: NOW - 86_400 };
  it('m0005 comes from atlas@ada.hoody.email: Block shows while it is someone else\'s, not once it is an alias here', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?group=0&sel=${MB_WORK}/m0005` });
    await readerMenu(user, 'Sign-in code');
    expect(await screen.findByRole('menuitem', { name: strings['reader.blockSender'] }, WAIT)).toBeInTheDocument();
    cleanup();
    await renderPage(page, { path: `/mail?group=0&sel=${MB_WORK}/m0005`, rules: [reply(routes.addresses, () => answers.ok({ items: [alias], next_cursor: null }))] });
    await readerMenu(user, 'Sign-in code');
    await screen.findByRole('menuitem', { name: strings['reader.eml'] }, WAIT);
    await pause(200);
    expect(screen.queryByRole('menuitem', { name: strings['reader.blockSender'] })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: strings['reader.blockDomain'] })).toBeNull();
  });
});

describe('a blocked send says why in words, never the API\'s code', () => {
  // m0012's own send, answered for that id alone.
  const SENT = '5e000000000000000000000c';
  for (const [reason, key] of [['presend_hook:spam_words', 'delivery.blockedBy.presend_hook'], ['ai_filter:rules', 'delivery.blockedBy.ai_filter'], ['policy:', 'delivery.blockedBy.policy']] as const) {
    it(reason, async () => {
      const send = { id: SENT, mailbox_id: MB_MAIN, kind: 'compose', state: 'blocked', block_reason: reason, recipient_count: 1, size_bytes: 4500, created_at: NOW - 3600, updated_at: NOW - 3600, recipients: [] };
      await renderPage(page, { path: `/mail?group=0&box=sent&sel=${MB_MAIN}%2Fm0012`, rules: [reply(routes.sendOne, () => answers.ok(send), { when: (q) => q.path.endsWith(`/${SENT}`) })] });
      expect(await screen.findByText(strings[key], undefined, WAIT)).toBeInTheDocument();
      expect(screen.queryByText(new RegExp(reason))).toBeNull();
    });
  }
});

describe('a failed send says whether it is safe to send again', () => {
  // m0012's own send, answered for that id alone.
  const SENT = '5e000000000000000000000c';
  const failed = (unconfirmed: boolean) => ({ id: SENT, mailbox_id: MB_MAIN, kind: 'compose', state: 'failed', unconfirmed, block_reason: null, recipient_count: 1, size_bytes: 4500, created_at: NOW - 3600, updated_at: NOW - 3600, recipients: [] });
  const open = (unconfirmed: boolean) => renderPage(page, { path: `/mail?group=0&box=sent&sel=${MB_MAIN}%2Fm0012`, rules: [reply(routes.sendOne, () => answers.ok(failed(unconfirmed)), { when: (q) => q.path.endsWith(`/${SENT}`) })] });

  it('its outcome unknown: it may have gone, so it is never called unsent', async () => {
    await open(true);
    expect(await screen.findByText(strings['delivery.what.unconfirmed'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(strings['delivery.what.failed'])).toBeNull();
    // Its state at the top says the same.
    expect(screen.getAllByText(strings['send.state.unconfirmed']).length).toBeGreaterThan(0);
    expect(screen.queryByText(strings['send.state.failed'])).toBeNull();
  });

  it('known not to have gone: it can be sent again', async () => {
    await open(false);
    expect(await screen.findByText(strings['delivery.what.failed'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(strings['delivery.what.unconfirmed'])).toBeNull();
    expect(screen.getAllByText(strings['send.state.failed']).length).toBeGreaterThan(0);
    expect(screen.queryByText(strings['send.state.unconfirmed'])).toBeNull();
  });
});
