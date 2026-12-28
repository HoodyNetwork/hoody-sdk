// The mail list: a paused account's read and unread say why they are off and its first step
// shows the paused band; a bulk action ends the picks but the failed ones and closes a Reader whose email
// moved; under another mailbox's filter the last one's rows can't be acted on until its list is read; ?m= goes with
// the open row; a +tag goes with its mailbox and the toolbar says how to get one; Sent's delivery read follows the filters; Move to Inbox stops at the write
// limit.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, api, reply } from '@core';
import kitStrings from '@kit/strings.en.json';
import tableStrings from '@kit/data/DataTable.strings.en.json';
import { MB_MAIN, MB_WORK, world } from './fixtures';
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
/** The picked rows' checkboxes (never the header's select-all). */
const rowBoxes = () => screen.queryAllByRole('checkbox').filter((c) => c.closest('tr[data-row-id]') !== null);
const checked = () => rowBoxes().filter((c) => (c as HTMLInputElement).checked || c.getAttribute('aria-checked') === 'true');
async function startSelecting(min = 2) {
  await userEvent.click(await screen.findByRole('button', { name: tableStrings['select.start'] }, WAIT));
  await waitFor(() => expect(rowBoxes().length).toBeGreaterThanOrEqual(min), WAIT);
}
const rowOf = (id: string) => document.querySelector<HTMLElement>(`tr[data-row-id="${CSS.escape(id)}"]`);
const search = (r: Awaited<ReturnType<typeof renderPage>>) => r.router.state.location.search as Record<string, string | undefined>;
const rowIds = (boxes: readonly HTMLElement[]) => boxes.map((c) => c.closest('tr')!.getAttribute('data-row-id')!);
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
    await screen.findAllByRole('row', undefined, WAIT);
    expect(screen.queryAllByRole('checkbox').filter((c) => c.closest('tr[data-row-id]') !== null)).toHaveLength(0);
    expect(screen.queryByRole('button', { name: strings['bulk.read'] })).toBeNull();
  });

  it('the first step (no mailbox yet) shows the paused band', async () => {
    await renderPage(page, { state: 'empty', path: '/mail', rules: world({ empty: true, frozen: true }) });
    expect(await screen.findByText(strings['empty.mail.title'], undefined, WAIT)).toBeInTheDocument();
    expect(await screen.findByText(strings['account.stopped.frozen'], undefined, WAIT)).toBeInTheDocument();
  });
});

describe('a bulk action ends the picks', () => {
  it('done: nothing stays picked and the list leaves selecting mode', async () => {
    await renderPage(page, { path: '/mail?group=0' });
    await startSelecting(2);
    await userEvent.click(rowBoxes()[0]!);
    await userEvent.click(rowBoxes()[1]!);
    await userEvent.click(await screen.findByRole('button', { name: strings['bulk.read'] }, WAIT));
    await waitFor(() => expect(checked()).toEqual([]), WAIT);
    expect(screen.queryByRole('button', { name: strings['bulk.read'] })).toBeNull();
    expect(rowBoxes()).toEqual([]);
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
    const firstRow = first.closest('tr')!.getAttribute('data-row-id');
    await userEvent.click(first);
    await userEvent.click(rowBoxes()[1]!);
    await userEvent.click(await screen.findByRole('button', { name: strings['bulk.read'] }, WAIT));
    await waitFor(() => expect(checked()).toHaveLength(1), WAIT);
    expect(checked()[0]!.closest('tr')!.getAttribute('data-row-id')).toBe(firstRow);
  });

  it('the open conversation moved away: its Reader closes', async () => {
    const id = `${MB_MAIN}/t0001`;
    const r = await renderPage(page, { path: `/mail?sel=${encodeURIComponent(id)}` });
    await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${tableStrings['select.start']}`) }, WAIT));
    await waitFor(() => expect(within(rowOf(id)!).queryAllByRole('checkbox').length).toBe(1), WAIT);
    await userEvent.click(within(rowOf(id)!).getByRole('checkbox'));
    // The bulk bar's Archive comes before the open Reader's own Archive (its footer) in the page.
    await userEvent.click((await screen.findAllByRole('button', { name: strings['bulk.archive'] }, WAIT))[0]!);
    await waitFor(() => expect(search(r).sel).toBeUndefined(), WAIT);
  });

  it('what was picked while it went on stays picked', async () => {
    const run = lateBatch();
    await renderPage(page, { path: '/mail?group=0', rules: [run.rule] });
    await startSelecting(2);
    const [first, second] = rowIds(rowBoxes()) as [string, string];
    await userEvent.click(rowBoxes()[0]!);
    await userEvent.click(await screen.findByRole('button', { name: strings['bulk.read'] }, WAIT));
    await waitFor(() => expect(run.sent).toHaveLength(1), WAIT);
    await userEvent.click(within(rowOf(second)!).getByRole('checkbox'));
    expect(rowIds(checked())).toEqual([first, second]);
    await run.end();
    await waitFor(() => expect(rowIds(checked())).toEqual([second]), WAIT);
  });

  it('an email opened while it went on stays open, though the one open before was moved', async () => {
    const run = lateBatch();
    const [a, b] = [`${MB_MAIN}/t0001`, `${MB_MAIN}/t0006`];
    const r = await renderPage(page, { path: `/mail?sel=${encodeURIComponent(a)}`, rules: [run.rule] });
    await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${tableStrings['select.start']}`) }, WAIT));
    await waitFor(() => expect(within(rowOf(a)!).queryAllByRole('checkbox').length).toBe(1), WAIT);
    await userEvent.click(within(rowOf(a)!).getByRole('checkbox'));
    await userEvent.click((await screen.findAllByRole('button', { name: strings['bulk.archive'] }, WAIT))[0]!);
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
    const purge = () => screen.findByRole('button', { name: strings['bulk.delete_forever'] }, WAIT);
    expect(await purge()).not.toHaveAttribute('aria-disabled', 'true');

    await act(async () => { await r.router.navigate({ href: `/mail?box=trash&group=0&mb=${MB_WORK}` } as never); });
    // The other mailbox's rows stay while its list is read, and one more of them can even be picked.
    await userEvent.click(rowBoxes()[1]!);
    expect(checked()).toHaveLength(2);
    await waitFor(async () => expect(await purge()).toHaveAttribute('aria-disabled', 'true'), WAIT);
    expect(await purge()).toHaveAccessibleDescription(strings['bulk.listOld']);
    expect(screen.getByRole('button', { name: strings['bulk.restore'] })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(await purge());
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

  it("until its list is read, a row's own Archive waits too", async () => {
    let open!: () => void;
    const gate = new Promise<void>((res) => { open = res; });
    const inbox = { ...work, folder: 'inbox', trashed_at: null };
    const sent: unknown[] = [];
    const rules = [
      reply(routes.messages, async () => { await gate; return answers.ok({ items: [inbox], next_cursor: null }); }, { when: (q) => q.query.mailbox_id === MB_WORK }),
      reply(routes.batch, () => answers.ok({}), { when: (q) => { sent.push(q.body); return false; } }),
    ];
    const r = await renderPage(page, { path: `/mail?group=0&mb=${MB_MAIN}`, rules });
    await waitFor(() => expect(document.querySelectorAll('tr[data-row-id]').length).toBeGreaterThan(0), WAIT);
    const archive = async () => {
      await userEvent.click(within(document.querySelector<HTMLElement>('tr[data-row-id]')!).getByRole('button', { name: kitStrings['table.rowActions'] }));
      return screen.findByRole('menuitem', { name: new RegExp(strings['reader.archive']) }, WAIT);
    };
    expect(await archive()).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menuitem')).toBeNull(), WAIT);

    await act(async () => { await r.router.navigate({ href: `/mail?group=0&mb=${MB_WORK}` } as never); });
    const off = await archive();
    expect(off).toHaveAttribute('aria-disabled', 'true');
    expect(off).toHaveAccessibleDescription(strings['bulk.listOld']);
    await userEvent.click(off);
    expect(sent).toEqual([]);
    await userEvent.keyboard('{Escape}');

    await act(async () => { open(); await gate; });
    await waitFor(() => expect(rowOf(`${MB_WORK}/m9001`)).not.toBeNull(), WAIT);
    await waitFor(() => expect(screen.queryByRole('menuitem')).toBeNull(), WAIT);
    expect(await archive()).not.toHaveAttribute('aria-disabled', 'true');
  });

  it("the picks made there stay when the last list's run ends", async () => {
    const run = lateBatch();
    const inbox = { ...work, folder: 'inbox', trashed_at: null };
    const rules = [run.rule, reply(routes.messages, () => answers.ok({ items: [inbox], next_cursor: null }), { when: (q) => q.query.mailbox_id === MB_WORK })];
    const r = await renderPage(page, { path: `/mail?group=0&mb=${MB_MAIN}`, rules });
    await startSelecting(2);
    await userEvent.click(rowBoxes()[0]!);
    await userEvent.click(await screen.findByRole('button', { name: strings['bulk.read'] }, WAIT));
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
    await userEvent.click(await screen.findByRole('button', { name: strings['bulk.delete_forever'] }, WAIT));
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
    await userEvent.click(await screen.findByRole('button', { name: strings['bulk.delete_forever'] }, WAIT));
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
    await userEvent.click(await screen.findByRole('button', { name: kitStrings['listDetail.close'] }, WAIT));
    await waitFor(() => expect(search(r).sel).toBeUndefined(), WAIT);
    expect(search(r).m).toBeUndefined();
  });

  it('another folder drops it', async () => {
    const r = await renderPage(page, { path: open });
    await screen.findByRole('button', { name: strings['reader.forward'] }, WAIT);
    await userEvent.click(screen.getByRole('tab', { name: new RegExp(strings['box.archive']) }));
    await waitFor(() => expect(search(r).box).toBe('archive'), WAIT);
    expect(search(r).m).toBeUndefined();
    expect(search(r).sel).toBeUndefined();
  });

  it('opening another row drops it', async () => {
    const r = await renderPage(page, { path: open });
    await screen.findByRole('button', { name: strings['reader.forward'] }, WAIT);
    const other = `${MB_MAIN}/t0001`;
    await waitFor(() => expect(rowOf(other)).not.toBeNull(), WAIT);
    await userEvent.click(within(rowOf(other)!).getAllByText(/./)[0]!);
    await waitFor(() => expect(search(r).sel).toBe(other), WAIT);
    expect(search(r).m).toBeUndefined();
  });
});

describe('+tag belongs to a mailbox', () => {
  it('clearing the mailbox clears the tag', async () => {
    const r = await renderPage(page, { path: `/mail?group=0&mb=${MB_MAIN}&tag=github` });
    await screen.findAllByRole('row', undefined, WAIT);
    await act(async () => { await r.router.navigate({ href: '/mail?group=0&tag=github' } as never); });
    await waitFor(() => expect(search(r).tag).toBeUndefined(), WAIT);
  });

  // What the Mailbox filter says meanwhile: list.sentfilter.test.tsx.
  it('several mailboxes and none picked: no Tag filter; one picked: Tag is offered', async () => {
    const r = await renderPage(page, { path: '/mail?group=0' });
    await screen.findAllByRole('row', undefined, WAIT);
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(tableStrings['filters.title']) }, WAIT));
    expect(await screen.findByText(strings['filter.mailbox'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(strings['filter.tag'])).toBeNull();
    await userEvent.keyboard('{Escape}');
    await act(async () => { await r.router.navigate({ href: `/mail?group=0&mb=${MB_MAIN}` } as never); });
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(tableStrings['filters.title']) }, WAIT));
    expect(await screen.findByText(strings['filter.tag'], undefined, WAIT)).toBeInTheDocument();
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
    await screen.findAllByRole('row', undefined, WAIT);
    for (const mid of ['m0001', 'm0002', 'm0003']) await api(routes.messageSet, { params: { id: MB_MAIN, mid }, body: { folder: 'archive' } as never });
    await act(async () => { await r.router.navigate({ href: '/mail?group=0&box=archive' } as never); });
    await startSelecting(3);
    for (const i of [0, 1, 2]) await userEvent.click(rowBoxes()[i]!);
    await userEvent.click(await screen.findByRole('button', { name: strings['bulk.inbox'] }, WAIT));
    const later = strings['bulk.partialLater'].replace('{{list}}', '');
    await waitFor(() => expect(log.toasts.some((x) => x.body?.includes(later.slice(later.indexOf('.') + 1).trim()))).toBe(true), WAIT);
    const toast = log.toasts.find((x) => x.body !== undefined)!;
    expect(toast.title).toBe(strings['bulk.partial_other'].replace('{{count}}', '3').replace('{{total}}', '3'));
    expect(tries).toBe(1);
    // The three stay picked: Try again is one press.
    expect(checked()).toHaveLength(3);
  });
});
