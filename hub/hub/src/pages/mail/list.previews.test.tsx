// A conversation in the list: its newest email in the folder gives the preview, the sender's name and the star, also when
// somebody replied since (the conversation then has another subject, sender and time than that email).
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { queryClient } from '@core/query';
import { MB_MAIN, world } from './fixtures';
import { WAIT, lineOf, lines, listed, noPane } from './list.testkit';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => { cleanup(); noPane(); });

describe('a conversation with a reply', () => {
  it('keeps the preview, the name and the star of the last email that came in', async () => {
    await renderPage(page, { state: 'conversations', path: '/mail' });
    await listed();
    const line = () => lineOf(`${MB_MAIN}/t0900`)!;
    await waitFor(() => expect(line()).toHaveTextContent('Acme client'), WAIT);
    expect(line()).toHaveTextContent('test');
    expect(within(line()).getByRole('button', { name: strings['inbox.starOn'] })).toBeInTheDocument();
  });
});

describe('the emails behind the conversations', () => {
  const convo = (i: number, at: number) => ({ mailbox_id: MB_MAIN, thread_id: `c${i}`, subject: `Talk ${i}`, participants: ['a@example.test'], message_count: 2, unread_count: 0, last_at: at, has_attachments: false });
  const mail = (thread: string, id: string, snippet: string, at: number) => ({
    mailbox_id: MB_MAIN, message_id: id, thread_id: thread, folder: 'inbox', from: 'a@example.test', from_name: 'Ann', to_address_id: null, tag: null,
    subject: 'Re: Talk', snippet, received_at: at, size: 100, unread: false, flagged: false, has_attachments: false, verified_hoody_sender: false,
  });

  it('are read as far back as a conversation shown needs, also when it was answered today', async () => {
    const now = 1_700_000_000;
    const rules = [
      reply(routes.threads, () => answers.ok({ items: [convo(1, now), convo(2, now + 50)], next_cursor: null })),
      reply(routes.messages, (r) => ((r.query as Record<string, string | undefined>).cursor
        ? answers.ok({ items: [mail('c2', 'x2', 'An old one, answered today', now - 9000)], next_cursor: null })
        : answers.ok({ items: [mail('c1', 'x1', 'The last one', now)], next_cursor: 'm2' }))),
      ...world(),
    ];
    await renderPage(page, { path: '/mail', rules });
    await waitFor(() => expect(lineOf(`${MB_MAIN}/c2`)).toHaveTextContent('An old one, answered today'), WAIT);
  });

  it('are read again when the conversations say something new', async () => {
    let fresh = false;
    const now = 1_700_000_000;
    const rules = [
      reply(routes.threads, () => answers.ok({ items: [convo(1, fresh ? now + 60 : now)], next_cursor: null })),
      reply(routes.messages, () => answers.ok({ items: fresh ? [mail('c1', 'x2', 'New words', now + 60), mail('c1', 'x1', 'Old words', now)] : [mail('c1', 'x1', 'Old words', now)], next_cursor: null })),
      ...world(),
    ];
    await renderPage(page, { path: '/mail', rules });
    await waitFor(() => expect(lineOf(`${MB_MAIN}/c1`)).toHaveTextContent('Old words'), WAIT);
    fresh = true;
    await act(async () => { await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('threads') }); });
    await waitFor(() => expect(lineOf(`${MB_MAIN}/c1`)).toHaveTextContent('New words'), WAIT);
  });

  it('a new email moves the end of the first page: no line loses its words, and only what is needed is read', async () => {
    let fresh = false;
    const now = 1_700_000_000;
    const asked: (string | undefined)[] = [];
    const [one, two, three, come] = [mail('c1', 'x1', 'First words', now), mail('c2', 'x2', 'Second words', now - 10), mail('c3', 'x3', 'Third words', now - 20), mail('c4', 'x4', 'Just came', now + 60)];
    const rules = [
      reply(routes.threads, () => answers.ok({ items: [...(fresh ? [convo(4, now + 60)] : []), convo(1, now), convo(2, now - 10), convo(3, now - 20)], next_cursor: null })),
      reply(routes.messages, (r) => {
        const cursor = (r.query as Record<string, string | undefined>).cursor;
        asked.push(cursor);
        // A cursor means "after this email". Older mail goes on for many pages.
        if (cursor === undefined) return answers.ok(fresh ? { items: [come, one], next_cursor: 'after1' } : { items: [one, two], next_cursor: 'after2' });
        if (cursor === 'after1') return answers.ok({ items: [two, three], next_cursor: 'old1' });
        if (cursor === 'after2') return answers.ok({ items: [three], next_cursor: 'old1' });
        return answers.ok({ items: [], next_cursor: `old${Number(cursor.slice(3)) + 1}` });
      }),
      ...world(),
    ];
    await renderPage(page, { path: '/mail', rules });
    await waitFor(() => expect(lineOf(`${MB_MAIN}/c3`)).toHaveTextContent('Third words'), WAIT);
    fresh = true;
    asked.length = 0;
    await act(async () => { await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('threads') }); });
    await waitFor(() => expect(lineOf(`${MB_MAIN}/c4`)).toHaveTextContent('Just came'), WAIT);
    await waitFor(() => expect(lineOf(`${MB_MAIN}/c2`)).toHaveTextContent('Second words'), WAIT);
    await new Promise((r) => setTimeout(r, 400));
    expect(lineOf(`${MB_MAIN}/c3`)).toHaveTextContent('Third words');
    expect(asked.filter((c) => c?.startsWith('old')).length).toBeLessThanOrEqual(1);
  });
});

describe('older pages without emails', () => {
  it('Older reads one page and then asks: it never reads on by itself', async () => {
    const calls: (string | undefined)[] = [];
    const row = (i: number) => ({ mailbox_id: MB_MAIN, thread_id: `p${i}`, subject: `Row ${i}`, participants: ['a@example.test'], message_count: 1, unread_count: 0, last_at: 1_700_000_000 - i, has_attachments: false });
    const rule = reply(routes.threads, (r) => {
      const cursor = (r.query as Record<string, string | undefined>).cursor;
      calls.push(cursor);
      const n = cursor ? Number(cursor.slice(1)) : 0;
      if (n === 0) return answers.ok({ items: Array.from({ length: 50 }, (_, i) => row(i)), next_cursor: 'k1' });
      return n < 4 ? answers.ok({ items: [], next_cursor: `k${n + 1}` }) : answers.ok({ items: [row(99)], next_cursor: null });
    });
    await renderPage(page, { path: '/mail', rules: [rule, ...world()] });
    await listed(50);
    await userEvent.click(screen.getByRole('button', { name: strings['inbox.older'] }));
    await userEvent.click(await screen.findByRole('button', { name: strings['list.keepLooking'] }, WAIT));
    await waitFor(() => expect(calls).toEqual([undefined, 'k1', 'k2']), WAIT);
    await new Promise((r) => setTimeout(r, 400));
    expect(calls).toEqual([undefined, 'k1', 'k2']);
    for (const next of ['k3', 'k4']) {
      await userEvent.click(await screen.findByRole('button', { name: strings['list.keepLooking'] }, WAIT));
      await waitFor(() => expect(calls.at(-1)).toBe(next), WAIT);
    }
    await waitFor(() => expect(lines().map((l) => l.textContent).join()).toContain('Row 99'), WAIT);
  });
});

describe('an email that cannot be read', () => {
  it('has the way back to the list, by its button and by Escape', async () => {
    const down = reply(routes.message, () => answers.refused(500, 'SERVER_ERROR'));
    const sel = encodeURIComponent(`${MB_MAIN}/m0002`);
    for (const how of ['button', 'key'] as const) {
      const r = await renderPage(page, { path: `/mail?group=0&sel=${sel}`, rules: [down] });
      await screen.findByRole('button', { name: /^Try again/ }, WAIT);
      if (how === 'button') await userEvent.click(screen.getByRole('button', { name: /^Back to / }));
      else await userEvent.keyboard('{Escape}');
      await waitFor(() => expect((r.router.state.location.search as Record<string, string | undefined>).sel).toBeUndefined(), WAIT);
      cleanup();
    }
  });
});
