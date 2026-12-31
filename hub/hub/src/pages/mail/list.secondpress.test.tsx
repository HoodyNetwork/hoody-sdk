// A press that comes twice changes one email once: never the same one again, and never the next one, which stands under
// the pointer once the first has left.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, renderPage, screen, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN } from './fixtures';
import { WAIT, inBar, inMailBar, lines, listed, mailMenu, noPane, readingPane } from './list.testkit';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => { cleanup(); noPane(); });

const midOf = (path: string) => path.split('?')[0]!.split('/').at(-1)!;
const row = (i: number) => ({
  mailbox_id: MB_MAIN, message_id: `n${i}`, thread_id: `nt${i}`, folder: 'inbox', from: 'someone@lab.example.test', from_name: 'Lab', to_address_id: null, tag: null,
  subject: `Email ${i}`, snippet: 'Hello', received_at: 1_700_000_000 - i * 60, size: 100, unread: false, flagged: false, has_attachments: false, verified_hoody_sender: false,
  send_id: null, trashed_at: null, recipients: null,
});
const detail = (i: number) => ({
  ...row(i), to: ['ada@hoody.email'], cc: [], reply_to: null, rfc_message_id: `<n${i}@example.test>`, in_reply_to: null, text: `Words of email ${i}`, has_html: false, remote_resources: 0, attachments: [],
  verdicts: { spf: 'pass', dkim: 'pass', dmarc: 'pass', spam: 'clean', ai: 'not_run', hook: 'none' }, verdict_reasons: [], sender_flags: [], codes: [], links: [], encrypted: false, purge_at: null,
});

/** Three emails: one that is moved is kept in `sent` and leaves the list. `first`: the newest one there is (0, or 1 until one comes). */
async function three(path = '/mail?group=0', first = { at: 0 }, trashed: Promise<void> = Promise.resolve()) {
  const sent: string[] = [];
  const rules = [
    reply(routes.messages, () => answers.ok({ items: [0, 1, 2].filter((i) => i >= first.at && !sent.includes(`n${i}`)).map(row), next_cursor: null })),
    reply(routes.message, (q) => answers.ok({ data: detail(Number(midOf(q.path).slice(1))) })),
    reply(routes.messageTrash, async (q) => { sent.push(midOf(q.path)); await trashed; return answers.ok({ data: { folder: 'trash' } }); }),
    reply(routes.batch, (q) => {
      const b = q.body as { items: { mailbox_id: string; message_id: string }[] };
      sent.push(...b.items.map((x) => x.message_id));
      return answers.ok({ items: b.items.map((x) => ({ ...x, result: 'ok' })), failed_groups: [] });
    }),
  ];
  await renderPage(page, { path, rules });
  return sent;
}
const later = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const trash = () => inMailBar(strings['reader.trash']);

describe('a press that comes twice', { timeout: 30_000 }, () => {
  it('Archive on a line: the next line, now in its place, stays; a press after a moment archives it', async () => {
    const sent = await three();
    await listed(3);
    const archive = () => within(lines()[0]!).getByRole('button', { name: strings['bulk.archive'] });
    fireEvent.click(archive());
    await waitFor(() => { expect(lines()).toHaveLength(2); expect(archive()).toBeEnabled(); }, { ...WAIT, interval: 5 });
    fireEvent.click(archive());
    await later(700);
    expect(sent).toEqual(['n0']);
    fireEvent.click(archive());
    await waitFor(() => expect(sent).toEqual(['n0', 'n1']), WAIT);
  });

  it('a new email comes in above: a press just then does not archive it', async () => {
    const first = { at: 1 };
    const sent = await three('/mail?group=0', first);
    await listed(2);
    expect(lines()[0]).toHaveTextContent('Email 1');
    first.at = 0;
    fireEvent.click(await inBar(strings['inbox.refresh']));
    await waitFor(() => expect(lines()[0]).toHaveTextContent('Email 0'), { ...WAIT, interval: 5 });
    fireEvent.click(within(lines()[0]!).getByRole('button', { name: strings['bulk.archive'] }));
    await later(700);
    expect(sent).toEqual([]);
  });

  it('Trash of an open email, pressed twice at once, is sent once', async () => {
    const sent = await three(`/mail?group=0&sel=${MB_MAIN}/n1`);
    const button = await trash();
    fireEvent.click(button);
    fireEvent.click(button);
    await later(700);
    expect(sent).toEqual(['n1']);
  });

  it('an email opened from its line: the second press, now on its bar, does nothing; a press after a moment does', async () => {
    const sent = await three();
    await listed(3);
    // Read once before, so it stands there at once.
    fireEvent.click(lines()[0]!.querySelector('[data-email]')!);
    await trash();
    fireEvent.click(await screen.findByRole('button', { name: /^Back to / }, WAIT));
    await listed(3);
    fireEvent.click(lines()[0]!.querySelector('[data-email]')!);
    await waitFor(() => expect(document.querySelector('[data-read]')).toBeTruthy(), { ...WAIT, interval: 5 });
    fireEvent.click(await trash());
    await later(700);
    expect(sent).toEqual([]);
    fireEvent.click(await trash());
    await waitFor(() => expect(sent).toEqual(['n0']), WAIT);
  });

  it('while a change waits for its answer, Report waits too: its window would go with the email', async () => {
    let done = () => {};
    const sent = await three(`/mail?group=0&sel=${MB_MAIN}/n1`, { at: 0 }, new Promise<void>((r) => { done = r; }));
    fireEvent.click(await trash());
    await waitFor(() => expect(sent).toEqual(['n1']), WAIT);
    await mailMenu();
    expect(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['reader.report']}`) }, WAIT)).toHaveAttribute('aria-disabled', 'true');
    done();
    await later(50);
  });

  it('beside the list the next email comes up by itself: the second press leaves it, a press after a moment takes it', async () => {
    const sent = await three();
    await readingPane();
    await trash();
    await later(700);
    const first = await trash();
    fireEvent.click(first);
    // The next email's own bar, as soon as it stands there.
    await waitFor(() => {
      const next = document.querySelector<HTMLElement>('[data-read]');
      const button = next && within(next).queryByRole('button', { name: strings['reader.trash'] });
      expect(sent).toEqual(['n0']);
      expect(button).toBeTruthy();
      expect(button).not.toBe(first);
    }, { ...WAIT, interval: 5 });
    fireEvent.click(await trash());
    await later(700);
    expect(sent).toEqual(['n0']);
    fireEvent.click(await trash());
    await waitFor(() => expect(sent).toEqual(['n0', 'n1']), WAIT);
  });
});
