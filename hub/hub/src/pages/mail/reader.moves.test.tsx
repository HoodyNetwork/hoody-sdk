// The reader: it archives, moves back to the Inbox and marks unread; a conversation opens on the
// email of the folder it came from, says which emails have files or are unread, and reads all of them; a
// move closes the reader and says where the email went, and a gone email has Back; a paused account says so,
// not "this key"; one DMARC pill, no Block on the person's own mail, a domain block asks first, and Held's
// way out is Move to Inbox.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { api } from '@core';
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
beforeEach(() => { log.toasts.length = 0; });
afterEach(() => cleanup());

const msg = async (mb: string, mid: string) => parseMessage(dataOf(await api(routes.message, { params: { id: mb, mid } })));
const titles = () => log.toasts.map((x) => x.title);
/** The open reader's own action menu: the ⋯ in the reader's header, beside Reply. */
async function readerMenu(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
  // The pane's own header: the nearest one outside the conversation (each email has its own inside it).
  const list = await screen.findByRole('list', { name: strings['reader.thread'] }, WAIT);
  let head: Element | undefined;
  for (let p = list.parentElement; p && !head; p = p.parentElement) head = [...p.querySelectorAll('header')].find((h) => !list.contains(h));
  await user.click(within(head as HTMLElement).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
}
/** A button of the open reader's footer (the moves, Forward and Reply all sit under the email). */
async function footerButton(name: string): Promise<HTMLElement> {
  return (await screen.findAllByRole('button', { name }, WAIT)).at(-1)!;
}
async function go(r: Awaited<ReturnType<typeof renderPage>>, href: string): Promise<void> {
  await act(async () => { await r.router.navigate({ href } as never); });
}

describe('Archive, Move to Inbox and Mark unread in the reader', () => {
  it('an inbox email offers Archive and Mark unread; Archive moves it, says so and closes the reader', async () => {
    const user = userEvent.setup();
    const r = await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001` });
    await readerMenu(user);
    expect(await screen.findByRole('menuitem', { name: strings['reader.markUnread'] }, WAIT)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(await footerButton(strings['reader.archive']));
    await waitFor(async () => expect((await msg(MB_MAIN, 'm0001'))?.folder).toBe('archive'), WAIT);
    await waitFor(() => expect(titles()).toContain(strings['reader.moved.archive']), WAIT);
    await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('sel'), WAIT);
  });

  it('an archived email offers Move to Inbox, which moves it back', async () => {
    const user = userEvent.setup();
    const r = await renderPage(page, { path: '/mail' });
    await screen.findAllByRole('row', undefined, WAIT);
    await api(routes.messageSet, { params: { id: MB_MAIN, mid: 'm0003' }, body: { folder: 'archive' } as never });
    await go(r, `/mail?group=0&box=archive&sel=${MB_MAIN}/m0003`);
    await user.click(await footerButton(strings['reader.toInbox']));
    await waitFor(async () => expect((await msg(MB_MAIN, 'm0003'))?.folder).toBe('inbox'), WAIT);
    await waitFor(() => expect(titles()).toContain(strings['reader.moved.inbox']), WAIT);
  });

  it('Mark unread marks the open email unread and closes the reader', async () => {
    const user = userEvent.setup();
    const r = await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0002` });
    await readerMenu(user);
    await user.click(await screen.findByRole('menuitem', { name: strings['reader.markUnread'] }, WAIT));
    await waitFor(async () => expect((await msg(MB_MAIN, 'm0002'))?.unread).toBe(true), WAIT);
    await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('sel'), WAIT);
  });
});

describe('a conversation in the reader', () => {
  it('opened from Trash, it opens the deleted email, not a newer one in the Inbox', async () => {
    // t0007: m0013 (Inbox, newer) and m0014 (Trash, older).
    await renderPage(page, { path: `/mail?box=trash&sel=${MB_MAIN}%2Ft0007` });
    expect(await screen.findByText(strings['reader.trashUntil'], undefined, WAIT)).toBeInTheDocument();
  });

  it('its rows say which email has files', async () => {
    // t0001: m0001 (open, newest) and m0002 (older, with a file): the conversation line is open by itself.
    await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0001` });
    expect(await screen.findByRole('button', { name: new RegExp(strings['col.attMark']) }, WAIT)).toBeInTheDocument();
  });

  it('opening it marks its other unread emails in the folder read', async () => {
    const r = await renderPage(page, { path: '/mail' });
    await screen.findAllByRole('row', undefined, WAIT);
    await api(routes.messageSet, { params: { id: MB_MAIN, mid: 'm0002' }, body: { read: false } as never });
    expect((await msg(MB_MAIN, 'm0002'))?.unread).toBe(true);
    await go(r, `/mail?sel=${MB_MAIN}%2Ft0001`);
    await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    await waitFor(async () => expect((await msg(MB_MAIN, 'm0002'))?.unread).toBe(false), WAIT);
  });
});

describe('a move closes the reader and says where the email went', () => {
  it('Move to Trash: "Moved to Trash." and the reader closes', async () => {
    const user = userEvent.setup();
    const r = await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001` });
    await user.click(await footerButton(strings['reader.trash']));
    await waitFor(() => expect(titles()).toContain(strings['reader.moved.trash']), WAIT);
    await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('sel'), WAIT);
  });

  it('an email that is gone has Back', async () => {
    const user = userEvent.setup();
    const r = await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m9999` });
    await screen.findByText(strings['reader.gone'], undefined, WAIT);
    await user.click(screen.getByRole('button', { name: strings['reader.back'] }));
    await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('sel'), WAIT);
  });
});

describe('a paused account', () => {
  it('Reply says the account is paused, not that the key cannot send', async () => {
    await renderPage(page, { state: 'accountFrozen', path: `/mail?group=0&sel=${MB_MAIN}/m0001` });
    const reply = await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    await waitFor(() => expect(reply).toHaveAccessibleDescription(strings['account.stopped.why.frozen']), WAIT);
  });
});

describe('sender checks and blocking', () => {
  it('a DMARC failure the sender checks flag shows one warning above the email (its pill stays under Details)', async () => {
    // m0003: DMARC failed, flagged dmarc_fail.
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0003` });
    await screen.findByText(strings['flag.dmarc_fail'], undefined, WAIT);
    const pill = strings['verdict.dmarc'].replace('{{result}}', strings['verdict.result.fail']);
    expect(screen.getAllByText(pill)).toHaveLength(1);
  });

  it('no Block on sent mail or on mail from the person\'s own address', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?group=0&box=sent&sel=${MB_MAIN}/m0012` });
    // The person's own email has no Reply: the reader's own header is the last one with a More actions button.
    const ownMenu = async () => {
      await screen.findAllByRole('button', { name: strings['reader.forward'] }, WAIT);
      const heads = [...document.querySelectorAll('header')].filter((h) => within(h as HTMLElement).queryAllByRole('button', { name: /more|actions|⋯/i }).length > 0);
      await user.click(within(heads.at(-1) as HTMLElement).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
    };
    await ownMenu();
    await screen.findByRole('menuitem', { name: strings['reader.eml'] }, WAIT);
    expect(screen.queryByRole('menuitem', { name: strings['reader.blockSender'] })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: strings['reader.blockDomain'] })).toBeNull();
    cleanup();
    // m0003 is from ada@hoody.email, the person's own mailbox.
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0003` });
    await ownMenu();
    await screen.findByRole('menuitem', { name: strings['reader.eml'] }, WAIT);
    expect(screen.queryByRole('menuitem', { name: strings['reader.blockSender'] })).toBeNull();
  });

  it('Block their domain asks first, naming the domain', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001` });
    await readerMenu(user);
    await user.click(await screen.findByRole('menuitem', { name: strings['reader.blockDomain'] }, WAIT));
    const title = strings['reader.blockDomainTitle'].replace('{{domain}}', 'acme.example.test');
    const d = await screen.findByRole('alertdialog', { name: title }, WAIT).catch(() => screen.findByRole('dialog', { name: title }, WAIT));
    expect(within(d).getByRole('button', { name: strings['reader.blockDomainGo'] })).toBeInTheDocument();
  });

  it("a held email's way out is Move to Inbox, not Not spam", async () => {
    await renderPage(page, { path: `/mail?group=0&box=held&sel=${MB_WORK}/m0020` });
    expect(await footerButton(strings['reader.toInbox'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['reader.notSpam'] })).toBeNull();
  });
});
