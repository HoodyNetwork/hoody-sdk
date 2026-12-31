// The ticks and the list's pages: what is done to the ticked emails is done to the ones in sight, as many as the bar counts.
// A tick on another page stays there, untouched, until that page is in sight again.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN } from './fixtures';
import { WAIT, bar, boxes, inBar, listed, noPane, ticked } from './list.testkit';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => { cleanup(); noPane(); });

/** 60 emails in one folder: a page of 50 and a page of 10. */
const emails = (folder: string) => Array.from({ length: 60 }, (_, i) => ({
  mailbox_id: MB_MAIN, message_id: `n${i}`, thread_id: `nt${i}`, folder, from: 'someone@lab.example.test', from_name: 'Lab', to_address_id: null, tag: null,
  subject: `Email ${i}`, snippet: 'Hello', received_at: 1_700_000_000 - i * 60, size: 100, unread: false, flagged: false, has_attachments: false, verified_hoody_sender: false,
}));
const count = (n: number) => strings[n === 1 ? 'inbox.ticked_one' : 'inbox.ticked_other'].replace('{{count}}', String(n));

async function twoPages(box: string) {
  const sent: { action: string; ids: string[] }[] = [];
  const rules = [
    reply(routes.messages, () => answers.ok({ items: emails(box), next_cursor: null })),
    reply(routes.batch, (q) => {
      const b = q.body as { action: string; items: { mailbox_id: string; message_id: string }[] };
      sent.push({ action: b.action, ids: b.items.map((x) => x.message_id) });
      return answers.ok({ items: b.items.map((x) => ({ ...x, result: 'ok' })), failed_groups: [] });
    }),
  ];
  await renderPage(page, { path: `/mail?group=0&box=${box}`, rules });
  await listed(50);
  await userEvent.click(boxes()[0]!);
  await userEvent.click(boxes()[1]!);
  expect(bar().getByText(count(2))).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: strings['inbox.older'] }));
  await waitFor(() => expect(boxes()).toHaveLength(10), WAIT);
  return sent;
}

describe('ticks on another page', () => {
  it('turning the page: nothing is ticked in sight and the bar offers nothing to do', async () => {
    await twoPages('inbox');
    expect(ticked()).toEqual([]);
    expect(bar().queryByRole('button', { name: strings['bulk.trash'] })).toBeNull();
  });

  it('Trash moves the one the bar counts, and the two on page 1 are still ticked there', async () => {
    const sent = await twoPages('inbox');
    await userEvent.click(boxes()[0]!);
    expect(bar().getByText(count(1))).toBeInTheDocument();
    await userEvent.click(await inBar(strings['bulk.trash']));
    await waitFor(() => expect(sent).toHaveLength(1), WAIT);
    expect(sent[0]!.ids).toEqual(['n50']);
    await userEvent.click(screen.getByRole('button', { name: strings['inbox.newer'] }));
    await waitFor(() => expect(boxes()).toHaveLength(50), WAIT);
    expect(bar().getByText(count(2))).toBeInTheDocument();
  });

  it('Delete for good asks about the one in sight, and deletes only that one', async () => {
    const sent = await twoPages('trash');
    await userEvent.click(boxes()[0]!);
    await userEvent.click(await inBar(strings['bulk.delete_forever']));
    const ask = await screen.findByRole('alertdialog', undefined, WAIT);
    expect(ask).toHaveTextContent(strings['bulk.purgeTitle_one'].replace('{{count}}', '1'));
    await userEvent.click([...ask.querySelectorAll('button')].find((b) => b.textContent?.includes(strings['bulk.delete_forever']))!);
    await waitFor(() => expect(sent).toHaveLength(1), WAIT);
    expect(sent[0]!.ids).toEqual(['n50']);
  });
});
