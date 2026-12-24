// Vitest, "Mark all read" in Email when it takes several batches (here two emails each) and one does not go through: the
// person learns how many are read by now, how many are not, and how many nobody knows about. And one row's own Archive
// leaves the picked rows picked.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, mailSummaryRoute, reply } from '@core';
import { bump } from '@core/ctx';
import tableStrings from '@kit/data/DataTable.strings.en.json';
import messages from '@kit/data/MessageRows.strings.en.json';
import { MB_MAIN } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

vi.mock('./logic', async (orig) => ({ ...(await orig<Record<string, unknown>>()), BATCH_MAX: 2 }));
const log = vi.hoisted(() => ({ toasts: [] as { title?: string; body?: string }[], closed: [] as string[], retry: [] as (() => void)[] }));
vi.mock('@kit/states/Toast', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  showToast: (c: { title?: string; body?: string }) => { log.toasts.push(c); return 'toast-1'; },
  showErrorToast: (title: string, _error: unknown, o?: { retry?: { onAction: () => void } }) => {
    log.toasts.push({ title });
    if (o?.retry) log.retry.push(o.retry.onAction);
    return 'toast-2';
  },
  closeToast: (key: string) => { log.closed.push(key); },
}));

const WAIT = { timeout: 10_000 };
beforeEach(() => { log.toasts.length = 0; log.closed.length = 0; log.retry.length = 0; });
afterEach(() => cleanup());

const summary = reply(mailSummaryRoute, () => answers.ok({ statusCode: 200, message: 'OK', data: { mailboxes: [{ id: MB_MAIN, address: 'ada@hoody.email', unread: { inbox: 9, held: 0, spam: 0 } }], unread_total: 9, sending_state: 'ok', forwarding_paused: false, domains_failing: 0 } }));
const sizes: number[] = [];
/** The second batch answers `second`; the others are the fixture world's. */
const batches = (second: () => ReturnType<typeof answers.refused>) => {
  sizes.length = 0;
  return reply(routes.batch, second, { when: (r) => sizes.push((r.body as { items: unknown[] }).items.length) === 2 });
};
const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
/** The numbers of the "Emails changed: …" line, once it is there. */
async function line() {
  const start = strings['bulk.stopped'].split('{{')[0]!;
  await waitFor(() => expect(log.toasts.some((x) => x.title?.startsWith(start))).toBe(true), WAIT);
  const toast = log.toasts.find((x) => x.title?.startsWith(start))!;
  const [done, left] = (toast.title!.match(/\d+/g) ?? []).map(Number);
  return { toast, done: done!, left: left! };
}
const press = async () => userEvent.click(await screen.findByRole('button', { name: messages['messages.markAll'].replace('{{n}}', '9') }, WAIT));

it('a refused batch: two are read, the rest is not, and no more is sent', async () => {
  await renderPage(page, { path: `/mail?group=0&mb=${MB_MAIN}`, rules: [batches(() => answers.refused(429, 'RATE_LIMITED')), summary] });
  await press();
  const { toast, done, left } = await line();
  expect(done).toBe(2);
  expect(left).toBeGreaterThan(0);
  expect(toast.body).toBeUndefined();
  expect(sizes).toEqual([2, 2]);
});

it('a batch whose answer never came: its emails are counted as not confirmed', async () => {
  await renderPage(page, { path: `/mail?group=0&mb=${MB_MAIN}`, rules: [batches(() => answers.pending5xx(502)), summary] });
  await press();
  const { toast, done } = await line();
  expect(done).toBe(2);
  expect(toast.body).toBe(fill(strings['bulk.stoppedOpen'], { n: '2' }));
  expect(sizes).toEqual([2, 2]);
});

it('none of the first batch was changed and the second is refused: the line counts every email, not only the first two', async () => {
  const none = reply(routes.batch, (r) => answers.ok({ items: (r.body as { items: { mailbox_id: string; message_id: string }[] }).items.map((i) => ({ ...i, result: 'failed' })), failed_groups: [] }));
  await renderPage(page, { path: `/mail?group=0&mb=${MB_MAIN}`, rules: [batches(() => answers.refused(429, 'RATE_LIMITED')), none, summary] });
  await press();
  const { done, left } = await line();
  expect(done).toBe(0);
  expect(left).toBeGreaterThan(2);
  expect(sizes).toEqual([2, 2]);
});

it('the unread emails cannot be read: the message says so, and a switch of account or realm takes it away', async () => {
  const unreadable = reply(routes.messages, () => answers.refused(503, 'SERVICE_UNAVAILABLE'), { when: (r) => r.query.unread === 'true' && r.query.limit === '100' });
  await renderPage(page, { path: `/mail?group=0&mb=${MB_MAIN}`, rules: [unreadable, summary] });
  await press();
  await waitFor(() => expect(log.toasts).toEqual([{ title: strings['bulk.failed'] }]), WAIT);
  expect(log.closed).toEqual([]);
  act(() => { bump('switch'); });
  expect(log.closed).toEqual(['toast-2']);
  act(() => { bump('switch'); });
  expect(log.closed).toEqual(['toast-2']);
});

it('Try again pressed twice runs once', async () => {
  let reads = 0;
  const unreadable = reply(routes.messages, () => { reads += 1; return answers.refused(503, 'SERVICE_UNAVAILABLE'); }, { when: (r) => r.query.unread === 'true' && r.query.limit === '100' });
  await renderPage(page, { path: `/mail?group=0&mb=${MB_MAIN}`, rules: [unreadable, summary] });
  await press();
  await waitFor(() => expect(log.retry).toHaveLength(1), WAIT);
  const once = reads;
  act(() => { log.retry[0]!(); log.retry[0]!(); });
  await waitFor(() => expect(log.retry.length).toBeGreaterThan(1), WAIT);
  await act(async () => { await new Promise((res) => setTimeout(res, 300)); }); // reason: a second run would have answered by now
  expect(log.retry).toHaveLength(2);
  expect(reads).toBe(once * 2);
});

it('the button pressed twice in one moment, before it is drawn busy, runs once', async () => {
  const unreadable = reply(routes.messages, () => answers.refused(503, 'SERVICE_UNAVAILABLE'), { when: (r) => r.query.unread === 'true' && r.query.limit === '100' });
  await renderPage(page, { path: `/mail?group=0&mb=${MB_MAIN}`, rules: [unreadable, summary] });
  const button = await screen.findByRole('button', { name: messages['messages.markAll'].replace('{{n}}', '9') }, WAIT);
  // One act: nothing is drawn between the two presses.
  act(() => { button.click(); button.click(); });
  await waitFor(() => expect(log.retry).toHaveLength(1), WAIT);
  await act(async () => { await new Promise((res) => setTimeout(res, 300)); }); // reason: a second run would have answered by now
  expect(log.toasts).toEqual([{ title: strings['bulk.failed'] }]);
});

it("one row's own Archive leaves the picked rows picked", async () => {
  await renderPage(page, { path: '/mail?group=0' });
  await userEvent.click(await screen.findByRole('button', { name: tableStrings['select.start'] }, WAIT));
  const boxes = () => screen.queryAllByRole('checkbox').filter((c) => c.closest('tr[data-row-id]') !== null);
  const picked = () => boxes().filter((c) => (c as HTMLInputElement).checked || c.getAttribute('aria-checked') === 'true').map((c) => c.closest('tr')!.getAttribute('data-row-id'));
  await waitFor(() => expect(boxes().length).toBeGreaterThan(3), WAIT);
  await userEvent.click(boxes()[0]!);
  await userEvent.click(boxes()[1]!);
  const before = picked();
  expect(before).toHaveLength(2);
  const third = boxes()[2]!.closest<HTMLElement>('tr')!;
  const id = third.getAttribute('data-row-id')!;
  third.focus();
  await userEvent.keyboard('e');
  await waitFor(() => expect(document.querySelector(`tr[data-row-id="${CSS.escape(id)}"]`)).toBeNull(), WAIT);
  expect(picked()).toEqual(before);
});
