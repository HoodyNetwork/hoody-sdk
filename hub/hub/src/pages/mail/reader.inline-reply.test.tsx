// The reader reads as one conversation, oldest first: a reply is written under its last email (no side panel), and once
// it went it is the conversation's last email at once, with the answers after it, never shown twice, its send's state
// still said once the read has it. Picking another email while the reply holds words asks first. A sent email reads
// "me to …". The moves under the conversation say what they take: the emails in this folder (counted), or the open
// email alone when it is not the last (a line names it). One email alone counts nothing in its header. The form keeps
// its email open while it is written, and gives focus back to the answers when it closes.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, api, newKey, reply } from '@core';
import overlayStrings from '@kit/overlays/strings.en.json';
import { MB_MAIN, world } from './fixtures';
import { dataOf } from './logic';
import { mailMenu } from './list.testkit';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());

const replyTo = (who: string) => strings['reader.replyTo'].replace('{{who}}', who);
const meTo = (who: string) => strings['reader.meTo'].replace('{{who}}', who);
/** The line naming the open email, up to its date. */
const selected = (who: string) => strings['reader.selected'].replace('{{who}}', who).replace(/\{\{date\}\}$/, '');
/** The line naming the email the answers are for, when the moves take more than it, up to its date. */
const answering = (who: string) => strings['reader.answering'].replace('{{who}}', who).replace(/\{\{date\}\}$/, '');
const many = (key: 'reader.archiveMany_other' | 'reader.trashMany_other', n: number) => strings[key].replace('{{count}}', String(n));
const items = async () => within(await screen.findByRole('list', { name: strings['reader.thread'] }, WAIT)).getAllByRole('listitem');

// A cold first render of the page (and a send's round trips) can take longer than the default under a loaded run.
describe('a reply written under the conversation', { timeout: 30_000 }, () => {
  it('opens under the last email, not in a side panel, with focus in the message', async () => {
    const user = userEvent.setup();
    await renderPage(page, { state: 'conversations', path: `/mail?sel=${MB_MAIN}%2Ft0910` });
    await user.click(await screen.findByRole('button', { name: replyTo('reports@lab.example.test') }, WAIT));
    const box = await screen.findByRole('textbox', { name: new RegExp(`^${strings['compose.body']}`) }, WAIT);
    // In the page's flow, after the conversation: no dialog, and the form follows the conversation's list.
    expect(screen.queryByRole('dialog')).toBeNull();
    const list = screen.getByRole('list', { name: strings['reader.thread'] });
    expect(list.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // While it is written, the answers under the conversation give way to it.
    expect(screen.queryByRole('button', { name: replyTo('reports@lab.example.test') })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(box), WAIT);
  });

  it('once sent, the reply is the conversation\'s last email at once, the answers follow it, and it shows once', async () => {
    const user = userEvent.setup();
    await renderPage(page, { state: 'conversations', path: `/mail?sel=${MB_MAIN}%2Ft0910` });
    const before = (await items()).length;
    await user.click(await screen.findByRole('button', { name: replyTo('reports@lab.example.test') }, WAIT));
    const words = 'Thanks, 10:00 works for me. See you on Thursday.';
    await user.type(await screen.findByRole('textbox', { name: new RegExp(`^${strings['compose.body']}`) }, WAIT), words);
    await user.click(await screen.findByRole('button', { name: strings['compose.send'] }, WAIT));
    // The form is gone and the answers stand again, after the conversation.
    await waitFor(() => expect(screen.queryByRole('textbox', { name: new RegExp(`^${strings['compose.body']}`) })).toBeNull(), WAIT);
    await screen.findByRole('button', { name: /^Reply to / }, WAIT);
    // The last email of the conversation is the reply: who it went to and what was typed, in sight.
    await waitFor(async () => {
      const all = await items();
      const last = all[all.length - 1]!;
      expect(last.textContent).toContain(words);
      expect(last.textContent).toContain(meTo('reports@lab.example.test'));
    }, WAIT);
    // When the conversation's own read has it, it is still one email: never the typed copy beside the read one.
    await waitFor(async () => expect((await items()).length).toBe(before + 1), WAIT);
    const list = screen.getByRole('list', { name: strings['reader.thread'] });
    expect(within(list).getAllByText(words)).toHaveLength(1);
  });

  it('picking another email while the reply holds words asks first; Keep editing keeps them', async () => {
    const user = userEvent.setup();
    const r = await renderPage(page, { state: 'conversations', path: `/mail?sel=${MB_MAIN}%2Ft0910` });
    await user.click(await screen.findByRole('button', { name: replyTo('reports@lab.example.test') }, WAIT));
    const box = await screen.findByRole('textbox', { name: new RegExp(`^${strings['compose.body']}`) }, WAIT);
    await user.type(box, 'Half a thought');
    // An earlier email's folded row: opening it would end the reply.
    const first = (await items())[0]!;
    await user.click(within(first).getByRole('button'));
    expect(await screen.findByText(strings['compose.discardReply'], undefined, WAIT)).toBeInTheDocument();
    expect(r.router.state.location.search).not.toHaveProperty('m');
    await user.click(screen.getByRole('button', { name: overlayStrings.keepEditing }));
    expect((screen.getByRole('textbox', { name: new RegExp(`^${strings['compose.body']}`) }) as HTMLTextAreaElement).value).toBe('Half a thought');
  });
});

describe('the conversation reads as one column', { timeout: 30_000 }, () => {
  it('a one-word email and the person\'s own reply: both whole, the reply last as "me to …", the answers after it', async () => {
    await renderPage(page, { state: 'conversations', path: `/mail?sel=${MB_MAIN}%2Ft0900` });
    await waitFor(async () => {
      const all = await items();
      expect(all).toHaveLength(2);
      expect(all[1]!.textContent).toContain(meTo('billing@acme.example.test'));
      expect(all[1]!.textContent).toContain('Got it, thanks. I will look at it this afternoon.');
    }, WAIT);
    // The answers follow the conversation, and say which email they are for (the open one is not the last): the line
    // names it, and its moves say they take that email alone.
    const list = screen.getByRole('list', { name: strings['reader.thread'] });
    const reply = await screen.findByRole('button', { name: replyTo('billing@acme.example.test') }, WAIT);
    expect(list.compareDocumentPosition(reply) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText((text) => text.startsWith(selected('Acme client')))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['reader.archiveSelected'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['reader.trashSelected'] })).toBeInTheDocument();
    // The reply goes to the sender: no separate Reply-To line.
    expect(screen.queryByText(replyTo('billing@acme.example.test'))).toBeNull();
    // The sender check stays on the open email.
    expect(screen.getByText(strings['flag.first_contact'])).toBeInTheDocument();
  });

  it('the conversation\'s newest email open: its moves count the emails they take, with no line above them', async () => {
    await renderPage(page, { state: 'conversations', path: `/mail?sel=${MB_MAIN}%2Ft0910` });
    // Four of its emails are in the Inbox: Archive and Trash take all four.
    expect(await screen.findByRole('button', { name: many('reader.archiveMany_other', 4) }, WAIT)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: many('reader.trashMany_other', 4) })).toBeInTheDocument();
    expect(screen.queryByText((text) => text.startsWith(selected('Lab')))).toBeNull();
  });

  it('a long conversation keeps its newest email in sight, with a reveal only when emails stand hidden before it', async () => {
    // The open email second, then 21 or 22 more: 20 are drawn after the open one, then the newest. With 21 nothing is
    // hidden between them (no reveal); with 22, one is.
    const row = (n: number, at: number) => ({
      mailbox_id: MB_MAIN, message_id: n === 1 ? 'm0001' : `m${String(8000 + n)}`, thread_id: 't0001', folder: 'inbox', from: 'news@example.test', from_name: `Sender ${n}`,
      to_address_id: null, tag: null, subject: 'Long one', snippet: `Part ${n}`, received_at: at, size: 1000, unread: false, flagged: false,
      has_attachments: false, verified_hoody_sender: false, send_id: null, trashed_at: null, recipients: { addresses: ['ada@hoody.email'], total: 1, bcc_only: false },
    });
    const longThread = (total: number) => reply(routes.thread, () => answers.ok({ items: Array.from({ length: total }, (_, i) => row(i, 1_700_000_000 + i * 60)), next_cursor: null }));
    const later = { name: new RegExp(`^${strings['reader.later']}`) };
    await renderPage(page, { rules: [longThread(23), ...world()], path: `/mail?sel=${MB_MAIN}%2Ft0001&m=m0001` });
    await waitFor(async () => expect((await items()).at(-1)!.textContent).toContain('Sender 22'), WAIT);
    expect(screen.queryByRole('button', later)).toBeNull();
    cleanup();
    await renderPage(page, { rules: [longThread(24), ...world()], path: `/mail?sel=${MB_MAIN}%2Ft0001&m=m0001` });
    const reveal = await screen.findByRole('button', later, WAIT);
    expect(reveal.textContent).toContain(strings['reader.count_one'].replace('{{count}}', '1'));
    expect((await items()).at(-1)!.textContent).toContain('Sender 23');
  });

  it('one email alone: its header counts nothing', async () => {
    await renderPage(page, { state: 'conversations', path: `/mail?sel=${MB_MAIN}%2Ft0920` });
    await screen.findByRole('button', { name: /^Reply to / }, WAIT);
    expect(screen.queryByText(strings['reader.count_one'].replace('{{count}}', '1'))).toBeNull();
  });
});

describe('a reply sent from here keeps its state', { timeout: 30_000 }, () => {
  it('queued stays said beside its date once the conversation\'s read has it; More holds no second answer while writing', async () => {
    const user = userEvent.setup();
    await renderPage(page, { state: 'conversations', path: `/mail?sel=${MB_MAIN}%2Ft0910` });
    const before = (await items()).length;
    await user.click(await screen.findByRole('button', { name: replyTo('reports@lab.example.test') }, WAIT));
    // While it is written, More offers neither Reply all nor Forward (the answers wait, as the byline Reply does).
    await mailMenu();
    await screen.findByRole('menuitem', { name: strings['reader.eml'] }, WAIT);
    expect(screen.queryByRole('menuitem', { name: strings['reader.forward'] })).toBeNull();
    await user.keyboard('{Escape}');
    await user.type(await screen.findByRole('textbox', { name: new RegExp(`^${strings['compose.body']}`) }, WAIT), 'See you Thursday.');
    await user.click(await screen.findByRole('button', { name: strings['compose.send'] }, WAIT));
    // The read has it (one more email, not two), and the send's state is still said on it.
    await waitFor(async () => expect((await items()).length).toBe(before + 1), WAIT);
    await waitFor(async () => {
      const all = await items();
      expect(all[all.length - 1]!.textContent).toContain(strings['send.state.queued']);
    }, WAIT);
    // The open email is no longer the last: the line says the answers are for it, while its moves still take the four
    // Inbox emails (and say so).
    expect(screen.getByText((text) => text.startsWith(answering('Lab')))).toBeInTheDocument();
    expect(screen.queryByText((text) => text.startsWith(selected('Lab')))).toBeNull();
    expect(screen.getByRole('button', { name: many('reader.archiveMany_other', 4) })).toBeInTheDocument();
  });
});

describe('a reply that went says "Sent" for a moment', { timeout: 30_000 }, () => {
  it('from when the page first saw it sent, not again when its card mounts anew later', async () => {
    const user = userEvent.setup();
    // Every send reads back as sent.
    const went = reply(routes.sendOne, (r) => answers.ok({
      id: r.path.split('/').pop(), mailbox_id: MB_MAIN, kind: 'reply', state: 'sent', block_reason: null, recipient_count: 1, size_bytes: 100,
      created_at: Math.floor(Date.now() / 1000), updated_at: Math.floor(Date.now() / 1000), recipients: [],
    }));
    await renderPage(page, { state: 'conversations', rules: [went], path: `/mail?sel=${MB_MAIN}%2Ft0910` });
    await user.click(await screen.findByRole('button', { name: replyTo('reports@lab.example.test') }, WAIT));
    await user.type(await screen.findByRole('textbox', { name: new RegExp(`^${strings['compose.body']}`) }, WAIT), 'See you Thursday.');
    await user.click(await screen.findByRole('button', { name: strings['compose.send'] }, WAIT));
    const lastItem = async () => (await items()).at(-1)!;
    await waitFor(async () => expect(within(await lastItem()).getByText(strings['send.state.sent'])).toBeInTheDocument(), WAIT);
    // Later than the moment: an earlier email opened (the conversation's cards mount anew) says nothing more.
    const real = Date.now.bind(Date);
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => real() + 31_000);
    try {
      await user.click(within((await items())[0]!).getByRole('button'));
      await waitFor(async () => expect((await lastItem()).textContent).toContain('See you Thursday.'), WAIT);
      await waitFor(async () => expect(screen.getByRole('list', { name: strings['reader.thread'] }).querySelector('[aria-current="true"]')).not.toBeNull(), WAIT);
      expect(within(await lastItem()).queryByText(strings['send.state.sent'])).toBeNull();
    } finally {
      clock.mockRestore();
    }
  });
});

describe('the form under the conversation keeps its place', { timeout: 30_000 }, () => {
  it('a newer email arriving in the folder while a reply is written does not take the open email\'s place', async () => {
    const user = userEvent.setup();
    const r = await renderPage(page, { state: 'conversations', path: `/mail?sel=${MB_MAIN}%2Ft0910` });
    const before = (await items()).length;
    await user.click(await screen.findByRole('button', { name: replyTo('reports@lab.example.test') }, WAIT));
    await user.type(await screen.findByRole('textbox', { name: new RegExp(`^${strings['compose.body']}`) }, WAIT), 'Half a thought');
    // A newer email of this conversation lands in the Inbox (the fake API's own reply, filed there), and the page reads
    // the conversation again: without the pin, it would become the open email and the form would go with its words.
    await api(routes.reply, { params: { id: MB_MAIN, mid: 'm0917' }, body: { text: 'Later news' } as never, idem: newKey() });
    const read = dataOf(await api(routes.thread, { params: { id: MB_MAIN, tid: 't0910' } })) as { items: { message_id: string; snippet: string }[] };
    const mid = read.items.find((x) => x.snippet === 'Later news')!.message_id;
    await api(routes.messageSet, { params: { id: MB_MAIN, mid }, body: { folder: 'inbox' } as never });
    await act(async () => { await r.queryClient.invalidateQueries(); });
    await waitFor(async () => expect((await items()).length).toBe(before + 1), WAIT);
    const box = screen.getByRole('textbox', { name: new RegExp(`^${strings['compose.body']}`) }) as HTMLTextAreaElement;
    expect(box.value).toBe('Half a thought');
    expect(screen.queryByText(strings['compose.discardReply'])).toBeNull();
    // The email it answers (Lab's) is still the open one: its own words, not the newer email's.
    const openCard = () => document.querySelector('[role="listitem"][aria-current="true"]')?.textContent ?? '';
    expect(openCard()).toContain('Small change');
    expect(openCard()).not.toContain('Later news');
    // Once sent, it stays the open one, with the answers back under the conversation.
    await user.type(box, ', and see you Thursday.');
    await user.click(screen.getByRole('button', { name: strings['compose.send'] }));
    await waitFor(() => expect(screen.queryByRole('textbox', { name: new RegExp(`^${strings['compose.body']}`) })).toBeNull(), WAIT);
    await screen.findByRole('button', { name: replyTo('reports@lab.example.test') }, WAIT);
    expect(openCard()).toContain('Small change');
    expect(openCard()).not.toContain('Later news');
  });

  it('a press where Send stood, just after the form closed, moves nothing; a press after that moves the emails', async () => {
    const user = userEvent.setup();
    const r = await renderPage(page, { state: 'conversations', path: `/mail?sel=${MB_MAIN}%2Ft0910` });
    await user.click(await screen.findByRole('button', { name: replyTo('reports@lab.example.test') }, WAIT));
    await user.type(await screen.findByRole('textbox', { name: new RegExp(`^${strings['compose.body']}`) }, WAIT), 'See you Thursday.');
    // The clock stands still from the send, so "just after" does not depend on how loaded the run is.
    const t0 = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(t0);
    try {
      await user.click(await screen.findByRole('button', { name: strings['compose.send'] }, WAIT));
      await waitFor(() => expect(screen.queryByRole('textbox', { name: new RegExp(`^${strings['compose.body']}`) })).toBeNull(), WAIT);
      const archive = await screen.findByRole('button', { name: many('reader.archiveMany_other', 4) }, WAIT);
      fireEvent.click(archive);
      await new Promise((ok) => setTimeout(ok, 300));
      expect(r.router.state.location.search).toHaveProperty('sel');
      expect(screen.queryByText(strings['reader.movedMany.archive_other'].replace('{{count}}', '4'))).toBeNull();
      // Later than the settle time: the same press moves the four Inbox emails, and the reader closes.
      clock.mockReturnValue(t0 + 700);
      fireEvent.click(screen.getByRole('button', { name: many('reader.archiveMany_other', 4) }));
      await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('sel'), WAIT);
    } finally {
      clock.mockRestore();
    }
  });

  it('an email in Spam: a press on Block sender just after the form closed blocks nobody; a press after that does', async () => {
    const user = userEvent.setup();
    const blocked: unknown[] = [];
    const rule = reply(routes.senderRuleAdd, (q) => { blocked.push(q.body); return answers.refused(500, 'SERVER_ERROR'); });
    await renderPage(page, { path: `/mail?group=0&box=spam&sel=${MB_MAIN}/m0018`, rules: [rule] });
    const block = () => screen.findByRole('button', { name: strings['reader.blockSender'] }, WAIT);
    await block();
    await user.click(await screen.findByRole('button', { name: /^Reply to / }, WAIT));
    await screen.findByRole('textbox', { name: new RegExp(`^${strings['compose.body']}`) }, WAIT);
    const t0 = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(t0);
    try {
      await user.keyboard('{Escape}');
      fireEvent.click(await block());
      await new Promise((ok) => setTimeout(ok, 300));
      expect(blocked).toEqual([]);
      clock.mockReturnValue(t0 + 700);
      fireEvent.click(await block());
      await waitFor(() => expect(blocked).toHaveLength(1), WAIT);
    } finally {
      clock.mockRestore();
    }
  });

  it('closing an empty form gives focus back to the answers', async () => {
    const user = userEvent.setup();
    await renderPage(page, { state: 'conversations', path: `/mail?sel=${MB_MAIN}%2Ft0910` });
    await user.click(await screen.findByRole('button', { name: replyTo('reports@lab.example.test') }, WAIT));
    await screen.findByRole('textbox', { name: new RegExp(`^${strings['compose.body']}`) }, WAIT);
    await user.keyboard('{Escape}');
    const back = await screen.findByRole('button', { name: replyTo('reports@lab.example.test') }, WAIT);
    await waitFor(() => expect(document.activeElement).toBe(back), WAIT);
  });
});
