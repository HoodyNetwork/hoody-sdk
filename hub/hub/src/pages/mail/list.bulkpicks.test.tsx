// The mail list: a paused account's read and unread say why they are off and its first step
// shows the paused band; a bulk action ends the picks but the failed ones and closes a Reader whose email
// moved; under another mailbox's filter the last one's rows can't be acted on until its list is read; ?m= goes with
// the open row; a +tag goes with its mailbox and the toolbar says how to get one; Sent's delivery read follows the filters; Move to Inbox stops at the write
// limit.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, api, reply } from '@core';
import { MB_MAIN, MB_WORK, world } from './fixtures';
import { WAIT, bar, boxes as rowBoxes, go, idsOf as rowIds, inBar, lineOf as rowOf, lines, listed, noPane, open as openLine, readingPane, search, ticked as checked } from './list.testkit';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ toasts: [] as { title?: string; body?: string }[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return { ...m, showToast: (c: { title?: string; body?: string }) => { log.toasts.push(c); return 'toast-1'; } };
});

beforeEach(() => { log.toasts.length = 0; });
afterEach(() => { cleanup(); noPane(); });
/** The ticks stand on every line: there is nothing to start. */
const startSelecting = (min = 2) => waitFor(() => expect(rowBoxes().length).toBeGreaterThanOrEqual(min), WAIT);
/** A change of several emails that is answered (all of them done) when the test says so. */
function lateBatch() {
  let open!: () => void;
  const gate = new Promise<void>((res) => { open = res; });
  const sent: unknown[] = [];
  const rule = reply(routes.batch, async (q) => {
    sent.push(q.body);
    await gate;
    const { items } = q.body as { items: Record<string, unknown>[] };
    return answers.ok({ items: items.map((x) => ({ ...x, result: 'ok' })), failed_groups: [] });
  });
  return { rule, sent, end: () => act(async () => { open(); await gate; await new Promise((res) => setTimeout(res, 300)); }) }; // reason: the list acts on the answer by then
}

describe('a paused account', () => {
  it('nothing to select for: every bulk action would be off, so the rows have no checkboxes and the band says why', async () => {
    await renderPage(page, { state: 'accountFrozen', path: '/mail' });
    expect((await screen.findAllByText(strings['account.stopped.frozen'], undefined, WAIT)).length).toBeGreaterThan(0);
    await listed();
    expect(rowBoxes()).toHaveLength(0);
    expect(bar().queryByRole('button', { name: strings['bulk.read'] })).toBeNull();
  });

  it('the first step (no mailbox yet) shows the paused band', async () => {
    await renderPage(page, { state: 'empty', path: '/mail', rules: world({ empty: true, frozen: true }) });
    expect(await screen.findByText(strings['empty.mail.title'], undefined, WAIT)).toBeInTheDocument();
    expect(await screen.findByText(strings['account.stopped.frozen'], undefined, WAIT)).toBeInTheDocument();
  });
});

describe('a bulk action ends the picks', () => {
  it('done: nothing stays picked and the bar is the list\'s own again', async () => {
    await renderPage(page, { path: '/mail?group=0' });
    await startSelecting(2);
    await userEvent.click(rowBoxes()[0]!);
    await userEvent.click(rowBoxes()[1]!);
    await userEvent.click(await inBar(strings['bulk.read']));
    await waitFor(() => expect(checked()).toEqual([]), WAIT);
    expect(bar().queryByRole('button', { name: strings['bulk.read'] })).toBeNull();
    expect(bar().getByRole('button', { name: strings['inbox.refresh'] })).toBeInTheDocument();
  });

  it('a row the API did not change stays picked, the others do not', async () => {
    // The first email of the batch is refused; the rest change.
    const refuseFirst = reply(routes.batch, (r) => {
      const items = (r.body as { items: { mailbox_id: string; message_id: string }[] }).items;
      return answers.ok({ statusCode: 200, message: 'OK', data: { items: items.map((x, i) => ({ ...x, result: i === 0 ? 'not_allowed' : 'ok' })), failed_groups: [] } });
    });
    await renderPage(page, { path: '/mail?group=0', rules: [refuseFirst] });
    await startSelecting(2);
    const first = rowBoxes()[0]!;
    const firstRow = rowIds([first])[0];
    await userEvent.click(first);
    await userEvent.click(rowBoxes()[1]!);
    await userEvent.click(await inBar(strings['bulk.read']));
    await waitFor(() => expect(checked()).toHaveLength(1), WAIT);
    expect(rowIds(checked())).toEqual([firstRow]);
  });

  it('the open conversation moved away: its Reader closes', async () => {
    const id = `${MB_MAIN}/t0001`;
    const r = await renderPage(page, { path: '/mail' });
    await readingPane();
    await go(r, `/mail?sel=${encodeURIComponent(id)}`);
    await waitFor(() => expect(document.querySelector('[data-read]')).not.toBeNull(), WAIT);
    await userEvent.click(within(rowOf(id)!).getByRole('checkbox'));
    await userEvent.click(await inBar(strings['bulk.archive']));
    await waitFor(() => expect(search(r).sel).toBeUndefined(), WAIT);
  });

  it('what was picked while it went on stays picked', async () => {
    const run = lateBatch();
    await renderPage(page, { path: '/mail?group=0', rules: [run.rule] });
    await startSelecting(2);
    const [first, second] = rowIds(rowBoxes()) as [string, string];
    await userEvent.click(rowBoxes()[0]!);
    await userEvent.click(await inBar(strings['bulk.read']));
    await waitFor(() => expect(run.sent).toHaveLength(1), WAIT);
    await userEvent.click(within(rowOf(second)!).getByRole('checkbox'));
    expect(rowIds(checked())).toEqual([first, second]);
    await run.end();
    await waitFor(() => expect(rowIds(checked())).toEqual([second]), WAIT);
  });

  it('an email opened while it went on stays open, though the one open before was moved', async () => {
    const run = lateBatch();
    const [a, b] = [`${MB_MAIN}/t0001`, `${MB_MAIN}/t0006`];
    const r = await renderPage(page, { path: '/mail', rules: [run.rule] });
    await readingPane();
    await go(r, `/mail?sel=${encodeURIComponent(a)}`);
    await waitFor(() => expect(document.querySelector('[data-read]')).not.toBeNull(), WAIT);
    await userEvent.click(within(rowOf(a)!).getByRole('checkbox'));
    await userEvent.click(await inBar(strings['bulk.archive']));
    await waitFor(() => expect(run.sent).toHaveLength(1), WAIT);
    await act(async () => { await r.router.navigate({ href: `/mail?sel=${encodeURIComponent(b)}` } as never); });
    await run.end();
    expect(search(r).sel).toBe(b);
  });
});

describe("the reader's own way out, answered late", () => {
  const [a, b] = [`${MB_MAIN}/t0001`, `${MB_MAIN}/t0006`];
  const archiveBoth = strings['reader.archiveMany_other'].replace('{{count}}', '2');
  async function archived() {
    const run = lateBatch();
    const r = await renderPage(page, { path: `/mail?sel=${encodeURIComponent(a)}`, rules: [run.rule] });
    await userEvent.click((await screen.findAllByRole('button', { name: archiveBoth }, WAIT)).at(-1)!);
    await waitFor(() => expect(run.sent).toHaveLength(1), WAIT);
    return { run, r };
  }

  it('closes the email it moved', async () => {
    const { run, r } = await archived();
    expect(search(r).sel).toBe(a);
    await run.end();
    await waitFor(() => expect(search(r).sel).toBeUndefined(), WAIT);
  });

  it('leaves the email open that was opened meanwhile', async () => {
    const { run, r } = await archived();
    await act(async () => { await r.router.navigate({ href: `/mail?sel=${encodeURIComponent(b)}` } as never); });
    await run.end();
    expect(search(r).sel).toBe(b);
  });
});

describe('another mailbox picked in the filter', () => {
  const work = {
    mailbox_id: MB_WORK, message_id: 'm9001', thread_id: 't9001', folder: 'trash', from: 'ops@acme.example.test', from_name: 'Acme Ops', to_address_id: null, tag: null,
    subject: 'Old work notes', snippet: 'Notes from the last sprint.', received_at: Math.floor(Date.now() / 1000) - 3600, size: 4200, unread: false, flagged: false,
    has_attachments: false, verified_hoody_sender: false, send_id: null, trashed_at: Math.floor(Date.now() / 1000) - 600, recipients: null,
  };

  it("until its list is read, the last mailbox's email still on screen can't be deleted for good", async () => {
    let open!: () => void;
    const gate = new Promise<void>((res) => { open = res; });
    const sent: unknown[] = [];
    const rules = [
      reply(routes.messages, async () => { await gate; return answers.ok({ items: [work], next_cursor: null }); }, { when: (q) => q.query.mailbox_id === MB_WORK }),
      // Never answers: it only notes what was sent (the world answers it).
      reply(routes.batch, () => answers.ok({}), { when: (q) => { sent.push(q.body); return false; } }),
    ];
    const r = await renderPage(page, { path: `/mail?box=trash&group=0&mb=${MB_MAIN}`, rules });
    await startSelecting(2);
    await userEvent.click(rowBoxes()[0]!);
    const purge = () => inBar(strings['bulk.delete_forever']);
    expect(await purge()).not.toHaveAttribute('aria-disabled', 'true');

    await act(async () => { await r.router.navigate({ href: `/mail?box=trash&group=0&mb=${MB_WORK}` } as never); });
    // Under the new mailbox's title none of the other's rows stands, and nothing picked there can be acted on.
    await waitFor(() => expect(lines()).toHaveLength(0), WAIT);
    expect(checked()).toEqual([]);
    for (const name of ['bulk.delete_forever', 'bulk.restore'] as const) {
      const b = bar().queryByRole('button', { name: strings[name] });
      if (b) expect(b).toHaveAttribute('aria-disabled', 'true');
    }
    expect(screen.queryByRole('alertdialog')).toBeNull();

    await act(async () => { open(); await gate; });
    await waitFor(() => expect(rowOf(`${MB_WORK}/m9001`)).not.toBeNull(), WAIT);
    expect(checked()).toEqual([]);
    await userEvent.click(rowBoxes()[0]!);
    await waitFor(async () => expect(await purge()).not.toHaveAttribute('aria-disabled', 'true'), WAIT);
    await userEvent.click(await purge());
    await screen.findByRole('alertdialog', undefined, WAIT);
    expect(sent).toEqual([]);
  });

  it("until its list is read, no row of the last mailbox stands there to archive", async () => {
    let open!: () => void;
    const gate = new Promise<void>((res) => { open = res; });
    const inbox = { ...work, folder: 'inbox', trashed_at: null };
    const sent: unknown[] = [];
    const rules = [
      reply(routes.messages, async () => { await gate; return answers.ok({ items: [inbox], next_cursor: null }); }, { when: (q) => q.query.mailbox_id === MB_WORK }),
      reply(routes.batch, () => answers.ok({}), { when: (q) => { sent.push(q.body); return false; } }),
    ];
    const r = await renderPage(page, { path: `/mail?group=0&mb=${MB_MAIN}`, rules });
    await listed(1);
    const archive = () => within(lines()[0]!).getByRole('button', { name: strings['bulk.archive'] });
    expect(archive()).not.toHaveAttribute('aria-disabled', 'true');

    await go(r, `/mail?group=0&mb=${MB_WORK}`);
    await waitFor(() => expect(lines()).toHaveLength(0), WAIT);
    expect(sent).toEqual([]);

    await act(async () => { open(); await gate; });
    await waitFor(() => expect(rowOf(`${MB_WORK}/m9001`)).not.toBeNull(), WAIT);
    await waitFor(() => expect(archive()).not.toHaveAttribute('aria-disabled', 'true'), WAIT);
  });

  it("the picks made there stay when the last list's run ends", async () => {
    const run = lateBatch();
    const inbox = { ...work, folder: 'inbox', trashed_at: null };
    const rules = [run.rule, reply(routes.messages, () => answers.ok({ items: [inbox], next_cursor: null }), { when: (q) => q.query.mailbox_id === MB_WORK })];
    const r = await renderPage(page, { path: `/mail?group=0&mb=${MB_MAIN}`, rules });
    await startSelecting(2);
    await userEvent.click(rowBoxes()[0]!);
    await userEvent.click(await inBar(strings['bulk.read']));
    await waitFor(() => expect(run.sent).toHaveLength(1), WAIT);
    await act(async () => { await r.router.navigate({ href: `/mail?group=0&mb=${MB_WORK}` } as never); });
    const picked = `${MB_WORK}/m9001`;
    await waitFor(() => expect(rowOf(picked)).not.toBeNull(), WAIT);
    await userEvent.click(await waitFor(() => within(rowOf(picked)!).getByRole('checkbox'), WAIT));
    expect(rowIds(checked())).toEqual([picked]);
    await run.end();
    expect(rowIds(checked())).toEqual([picked]);
  });

  it('no question comes over it when the picks of the last list were still being read', async () => {
    let open!: () => void;
    const gate = new Promise<void>((res) => { open = res; });
    const asked: string[] = [];
    const rules = [
      reply(routes.thread, async (q) => { asked.push(q.path); await gate; return answers.ok({ items: [{ ...work, mailbox_id: MB_MAIN }], next_cursor: null }); }),
      reply(routes.messages, () => answers.ok({ items: [work], next_cursor: null }), { when: (q) => q.query.mailbox_id === MB_WORK }),
    ];
    // Conversations: what a row holds is read before the question.
    const r = await renderPage(page, { path: `/mail?box=trash&mb=${MB_MAIN}`, rules });
    await startSelecting(1);
    await userEvent.click(rowBoxes()[0]!);
    await userEvent.click(await inBar(strings['bulk.delete_forever']));
    await waitFor(() => expect(asked).toHaveLength(1), WAIT);
    await act(async () => { await r.router.navigate({ href: `/mail?box=trash&mb=${MB_WORK}` } as never); });
    await act(async () => { open(); await gate; await new Promise((res) => setTimeout(res, 300)); }); // reason: the question would be there by now
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('the question about the picked emails goes with their list: another list never has it', async () => {
    const rules = [reply(routes.messages, () => answers.ok({ items: [work], next_cursor: null }), { when: (q) => q.query.mailbox_id === MB_WORK })];
    const r = await renderPage(page, { path: `/mail?box=trash&group=0&mb=${MB_MAIN}`, rules });
    await startSelecting(2);
    await userEvent.click(rowBoxes()[0]!);
    await userEvent.click(await inBar(strings['bulk.delete_forever']));
    await screen.findByRole('alertdialog', undefined, WAIT);
    await act(async () => { await r.router.navigate({ href: `/mail?box=trash&group=0&mb=${MB_WORK}` } as never); });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), WAIT);
    await waitFor(() => expect(rowOf(`${MB_WORK}/m9001`)).not.toBeNull(), WAIT);
  });
});

describe('?m= goes with the open row', () => {
  const open = `/mail?sel=${encodeURIComponent(`${MB_MAIN}/t0006`)}&m=m0012`;

  it('closing the Reader drops it', async () => {
    const r = await renderPage(page, { path: open });
    await screen.findByRole('button', { name: strings['reader.forward'] /* m0012 is its own Sent email: no Reply */ }, WAIT);
    await userEvent.click(await screen.findByRole('button', { name: /^Back to / }, WAIT));
    await waitFor(() => expect(search(r).sel).toBeUndefined(), WAIT);
    expect(search(r).m).toBeUndefined();
  });

  it('another folder drops it', async () => {
    const r = await renderPage(page, { path: open });
    await screen.findByRole('button', { name: strings['reader.forward'] }, WAIT);
    // As the menu's panel opens a folder.
    await go(r, '/mail?box=archive');
    await waitFor(() => expect(search(r).box).toBe('archive'), WAIT);
    expect(search(r).m).toBeUndefined();
    expect(search(r).sel).toBeUndefined();
  });

  it('opening another row drops it', async () => {
    const r = await renderPage(page, { path: '/mail' });
    await readingPane();
    await go(r, open);
    await screen.findByRole('button', { name: strings['reader.forward'] }, WAIT);
    const other = `${MB_MAIN}/t0001`;
    await waitFor(() => expect(rowOf(other)).not.toBeNull(), WAIT);
    await openLine(rowOf(other)!);
    await waitFor(() => expect(search(r).sel).toBe(other), WAIT);
    expect(search(r).m).toBeUndefined();
  });
});

describe('+tag belongs to a mailbox', () => {
  it('clearing the mailbox clears the tag', async () => {
    const r = await renderPage(page, { path: `/mail?group=0&mb=${MB_MAIN}&tag=github` });
    await listed();
    await act(async () => { await r.router.navigate({ href: '/mail?group=0&tag=github' } as never); });
    await waitFor(() => expect(search(r).tag).toBeUndefined(), WAIT);
  });

  // What the Mailbox filter says meanwhile: list.sentfilter.test.tsx.
  it('several mailboxes and none picked: no Tag filter; one picked: Tag is offered', async () => {
    const r = await renderPage(page, { path: '/mail?group=0' });
    await listed();
    await userEvent.click(await screen.findByRole('button', { name: strings['inbox.filters'] }, WAIT));
    expect((await screen.findAllByText(strings['filter.mailbox'], undefined, WAIT)).length).toBeGreaterThan(0);
    expect(screen.queryByText(strings['filter.tag'])).toBeNull();
    await userEvent.keyboard('{Escape}');
    await act(async () => { await r.router.navigate({ href: `/mail?group=0&mb=${MB_MAIN}` } as never); });
    await userEvent.click(await screen.findByRole('button', { name: strings['inbox.filters'] }, WAIT));
    expect((await screen.findAllByText(strings['filter.tag'], undefined, WAIT)).length).toBeGreaterThan(0);
  });
});

describe('Sent\'s delivery read follows the list\'s filters', () => {
  it('the sends read carries the Mailbox and Delivery filters', async () => {
    const asked: Record<string, string | undefined>[] = [];
    // Never answers: it only notes each sends read the page makes (the world answers it).
    const spy = reply(routes.sends, () => answers.ok({}), { when: (q) => { asked.push(q.query); return false; } });
    await renderPage(page, { path: `/mail?box=sent&mb=${MB_MAIN}&status=bounced`, rules: [spy] });
    await waitFor(() => expect(asked.some((q) => q.mailbox_id === MB_MAIN && q.state === 'bounced')).toBe(true), WAIT);
  });
});

describe('Move to Inbox stops at the write limit', () => {
  it('one refusal for the limit: no more writes, the rest is named, try again in a minute', async () => {
    let tries = 0;
    const limit = reply(routes.messageSet, () => answers.refused(429, 'RATE_LIMITED'), {
      when: (q) => {
        if ((q.body as { folder?: string } | undefined)?.folder !== 'inbox') return false;
        tries += 1;
        return true;
      },
    });
    const r = await renderPage(page, { path: '/mail', rules: [limit] });
    await listed();
    for (const mid of ['m0001', 'm0002', 'm0003']) await api(routes.messageSet, { params: { id: MB_MAIN, mid }, body: { folder: 'archive' } as never });
    await act(async () => { await r.router.navigate({ href: '/mail?group=0&box=archive' } as never); });
    await startSelecting(3);
    for (const i of [0, 1, 2]) await userEvent.click(rowBoxes()[i]!);
    await userEvent.click(await inBar(strings['bulk.inbox']));
    const later = strings['bulk.partialLater'].replace('{{list}}', '');
    await waitFor(() => expect(log.toasts.some((x) => x.body?.includes(later.slice(later.indexOf('.') + 1).trim()))).toBe(true), WAIT);
    const toast = log.toasts.find((x) => x.body !== undefined)!;
    expect(toast.title).toBe(strings['bulk.partial_other'].replace('{{count}}', '3').replace('{{total}}', '3'));
    expect(tries).toBe(1);
    // The three stay picked: Try again is one press.
    expect(checked()).toHaveLength(3);
  });
});
