// Vitest, the Support page: what a read the person did not ask for (the minute re-read, a reply's own refresh) must
// never do, and where a thread opens.
// - Unsent words in the reply box stay when a re-read finds the ticket closed for good under them.
// - Nothing marks a thread read while the New ticket drawer covers it.
// - History read with Show older stays when a new message arrives, or after one's own reply.
// - Back on a ticket with a close that may have gone through, the thread does not jump past that banner.
// - A search over a paged list counts its matches, never "1 loaded, more to load".
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import { resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { ATTEMPT_PREFIX, readChanges, writeChanges } from '@core/change-store';
import kit from '@kit/strings.en.json';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearCloseWaits } from './data';
import { T_CLOSED, T_LONG, T_OPEN, T_WAITING, requestLog } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const T = { timeout: 15000 };
const MINUTE = 61_000;
const PENDING = strings['close.pendingTitle'];
const hex = (n: number) => n.toString(16).padStart(24, '0');
const iso = (ms: number) => new Date(ms).toISOString();
const msg = (seq: number, from: 'you' | 'support', body: string) => ({ id: hex(0x99000000 + seq), seq, from, body, created_at: iso(Date.UTC(2026, 10, 1) + seq * 60_000) });
const latestGets = (id: string) => requestLog.filter((r) => r.route === 'get' && r.path.includes(id) && !r.query.before_seq).length;

beforeEach(() => {
  clearCloseWaits();
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  requestLog.length = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('an unsent reply stays when a re-read finds the ticket closed for good under it', { timeout: 60000 }, async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const id = String(T_CLOSED.id);
  let reopenable = true;
  const rules = [
    reply(routes.get, (r) => {
      requestLog.push({ route: 'get', path: r.path, query: { ...(r.query as Record<string, string>) } });
      return answers.ok({ data: { ticket: { ...T_CLOSED, reopenable }, messages: [msg(2, 'support', 'Open Domains in the left menu.'), msg(1, 'you', 'Where do I add my own domain?')], has_older: false } });
    }, { when: (r) => r.path.includes(id) }),
  ];
  await renderPage(page, { path: `/support?sel=${id}`, rules });
  const box = await screen.findByRole('textbox', { name: strings['reply.label'] }, T);
  await userEvent.type(box, 'My unsent reply text');
  expect(screen.getByDisplayValue('My unsent reply text')).toBeInTheDocument();
  reopenable = false;
  await act(async () => void (await vi.advanceTimersByTimeAsync(MINUTE)));
  await act(async () => void (await vi.advanceTimersByTimeAsync(500)));
  // Still there to send elsewhere or copy.
  expect(screen.queryByDisplayValue('My unsent reply text')).not.toBeNull();
});

it('the thread under the New ticket drawer is not read again (a read marks it read)', { timeout: 60000 }, async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const id = String(T_WAITING.id);
  await renderPage(page, { path: `/support?sel=${id}&new=1` });
  await screen.findByRole('dialog', undefined, T);
  await screen.findByText('Thanks. We restarted the host; please try starting it again.', { exact: false }, T);
  await act(async () => void (await vi.advanceTimersByTimeAsync(500)));
  const before = latestGets(id);
  await act(async () => void (await vi.advanceTimersByTimeAsync(MINUTE)));
  await act(async () => void (await vi.advanceTimersByTimeAsync(MINUTE)));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(latestGets(id) - before).toBe(0);
});

it('a new incoming message keeps the history read with Show older', { timeout: 60000 }, async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const id = String(T_LONG.id);
  const all = Array.from({ length: 60 }, (_, i) => msg(i + 1, i % 2 ? 'support' : 'you', `Message number ${i + 1} of the long thread.`));
  const rules = [
    reply(routes.get, (r) => {
      requestLog.push({ route: 'get', path: r.path, query: { ...(r.query as Record<string, string>) } });
      const before = r.query.before_seq ? Number(r.query.before_seq) : Infinity;
      const older = all.filter((m) => m.seq < before).sort((a, b) => b.seq - a.seq);
      return answers.ok({ data: { ticket: T_LONG, messages: older.slice(0, 50), has_older: older.length > 50 } });
    }, { when: (r) => r.path.includes(id) }),
  ];
  await renderPage(page, { path: `/support?sel=${id}`, rules });
  await screen.findByText('Message number 60 of the long thread.', undefined, T);
  await userEvent.click(screen.getByRole('button', { name: strings['action.showOlder'] }));
  await screen.findByText('Message number 1 of the long thread.', undefined, T);
  all.push(msg(61, 'support', 'Message number 61 of the long thread.'));
  await act(async () => void (await vi.advanceTimersByTimeAsync(MINUTE)));
  await act(async () => void (await vi.advanceTimersByTimeAsync(500)));
  await act(async () => void (await vi.advanceTimersByTimeAsync(500)));
  expect(screen.queryByText('Message number 1 of the long thread.')).not.toBeNull();
});

it('after one\'s own reply, the history read with Show older stays', { timeout: 60000 }, async () => {
  const id = String(T_LONG.id);
  await renderPage(page, { path: `/support?sel=${id}` });
  await screen.findByText('Message number 60 of the long thread.', undefined, T);
  await userEvent.click(screen.getByRole('button', { name: strings['action.showOlder'] }));
  await screen.findByText('Message number 1 of the long thread.', undefined, T);
  await userEvent.type(screen.getByRole('textbox', { name: strings['reply.label'] }), 'One more line.');
  await userEvent.click(screen.getByRole('button', { name: strings['action.send'] }));
  await screen.findByText('One more line.', undefined, T);
  await new Promise((r) => setTimeout(r, 300));
  expect(screen.queryByText('Message number 1 of the long thread.')).not.toBeNull();
});

it('a search over a paged list counts its matches, never "1 loaded"', { timeout: 30000 }, async () => {
  await renderPage(page, { state: 'paged' });
  await screen.findByText(String(T_OPEN.subject), undefined, T);
  let boxes = screen.queryAllByRole('searchbox');
  if (boxes.length === 0) {
    const b = screen.queryAllByRole('button').find((x) => /search/i.test(x.getAttribute('aria-label') ?? x.textContent ?? ''));
    if (b) await userEvent.click(b);
    boxes = await screen.findAllByRole('searchbox', undefined, T);
  }
  await userEvent.type(boxes[0]!, 'Invoice');
  await waitFor(() => expect(screen.queryByText(String(T_WAITING.subject))).toBeNull(), T);
  await new Promise((r) => setTimeout(r, 300));
  const said = document.body.textContent ?? '';
  expect(said, said.slice(0, 600)).not.toMatch(/(^|[^0-9])1 loaded/);
});

it('back on a long ticket with a close that may have gone through, the thread does not jump past its banner', { timeout: 60000 }, async () => {
  const seen: string[] = [];
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { value: function (this: HTMLElement) { seen.push(this.textContent ?? ''); }, configurable: true, writable: true });
  const id = String(T_LONG.id);
  const r = await renderPage(page, { state: 'closeLostOpen', path: `/support?sel=${id}` });
  await screen.findByText('Message number 60 of the long thread.', undefined, T);
  await userEvent.click(screen.getByRole('button', { name: kit['action.more'] }));
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['action.close'] }));
  await userEvent.click(await screen.findByRole('button', { name: strings['close.confirm'] }));
  await screen.findByText(PENDING, undefined, T);
  // Leave the ticket and come back (the thread is keyed per ticket: it mounts again).
  await act(async () => void (await r.router.navigate({ to: '/support', search: { sel: String(T_OPEN.id) } } as never)));
  await screen.findByText('The invoice for October lists Germany', { exact: false }, T);
  await new Promise((res) => setTimeout(res, 300));
  seen.length = 0;
  await act(async () => void (await r.router.navigate({ to: '/support', search: { sel: id } } as never)));
  await screen.findByText(PENDING, undefined, T);
  await new Promise((res) => setTimeout(res, 400));
  expect(seen.filter((t) => t.includes('Message number 60 of the long thread.'))).toEqual([]);
  // @ts-expect-error the stand-in goes
  delete HTMLElement.prototype.scrollIntoView;
});
