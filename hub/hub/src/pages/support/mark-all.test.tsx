// Vitest, the Support list as a message list (kit MessageRows): a dot and a bold subject mean an unread reply and
// nothing else, an opened ticket stays where it is, and "Mark all read (n)" reads each unread ticket once, whatever the
// filter shows.
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { alive, bootFixtureCore, capture, type FixtureBootOptions, type FixtureRule } from '@core';
import { bump, setIdentity } from '@core/ctx';
import messages from '@kit/data/MessageRows.strings.en.json';
import { beforeEach, expect, it, vi } from 'vitest';
import fixtures, { T_CLOSED_UNREAD, T_OPEN, T_WAITING, requestLog } from './fixtures';
import type * as Fixtures from './fixtures';
import page from './page';
import strings from './strings.en.json';

const w = vi.hoisted(() => ({ refuse: false, broken: '' }));
vi.mock('./fixtures', async (importOriginal) => {
  const orig = (await importOriginal()) as typeof Fixtures & { default: { default: string; states: Record<string, unknown[]> } };
  const { answers, reply } = await import('@core');
  const { routes } = await import('./routes');
  // The read that marks a ticket read, refused while `refuse` is set.
  const busy = reply(routes.get, () => answers.refused(503, 'SUPPORT_UNAVAILABLE'), { when: (r) => w.refuse && r.query.limit === '1' });
  // One ticket whose read fails by itself.
  const one = reply(routes.get, () => answers.refused(500, 'INTERNAL_ERROR'), { when: (r) => w.broken !== '' && r.query.limit === '1' && r.path.endsWith(w.broken) });
  return { ...orig, default: { ...orig.default, states: { ...orig.default.states, readBusy: [busy, one, ...orig.default.states.default!] } } };
});

const log = vi.hoisted(() => ({ titles: [] as string[], retry: [] as (() => void)[] }));
vi.mock('@kit/states/Toast', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  showErrorToast: (title: string, _error: unknown, o?: { retry?: { onAction: () => void } }) => {
    log.titles.push(title);
    if (o?.retry) log.retry.push(o.retry.onAction);
    return 'toast-1';
  },
}));

const T = { timeout: 10000 };
const markAll = (n: number) => messages['messages.markAll'].replace('{{n}}', String(n));
const row = (id: unknown) => document.querySelector<HTMLElement>(`tr[data-row-id="${String(id)}"]`);
const look = (id: unknown) => row(id)?.querySelector('[data-message-title]')?.getAttribute('data-message-title');
const order = () => Array.from(document.querySelectorAll('tr[data-row-id]')).map((r) => r.getAttribute('data-row-id'));
const marks = () => requestLog.filter((r) => r.route === 'get' && r.query.limit === '1').map((r) => r.path.split('/').pop());

beforeEach(() => {
  requestLog.length = 0;
  w.refuse = false;
  w.broken = '';
  log.titles.length = 0;
  log.retry.length = 0;
});

it('one ticket that fails by itself: the others are read, and the message says not every one was', async () => {
  w.broken = String(T_WAITING.id);
  await renderPage(page, { state: 'readBusy', path: '/support' });
  await userEvent.click(await screen.findByRole('button', { name: markAll(2) }, T));
  await waitFor(() => expect(log.titles).toEqual([strings['markAll.failed']]), T);
  await waitFor(() => expect(look(T_CLOSED_UNREAD.id)).toBe('read'), T);
  expect(look(T_WAITING.id)).toBe('unread');
  expect(await screen.findByRole('button', { name: markAll(1) }, T)).toBeEnabled();
});

it('Try again, however late, reads only the ticket that was not read: the others may hold a newer reply by then', async () => {
  w.broken = String(T_WAITING.id);
  await renderPage(page, { state: 'readBusy', path: '/support' });
  await userEvent.click(await screen.findByRole('button', { name: markAll(2) }, T));
  await waitFor(() => expect(log.retry).toHaveLength(1), T);
  const first = marks().length;
  w.broken = '';
  act(() => log.retry[0]!());
  await waitFor(() => expect(marks().length).toBeGreaterThan(first), T);
  await waitFor(() => expect(look(T_WAITING.id)).toBe('read'), T);
  expect(marks().slice(first)).toEqual([String(T_WAITING.id)]);
});

it('Try again after a switch of realm still reads the ticket: tickets belong to the account', async () => {
  w.broken = String(T_WAITING.id);
  await renderPage(page, { state: 'readBusy', path: '/support' });
  await userEvent.click(await screen.findByRole('button', { name: markAll(2) }, T));
  await waitFor(() => expect(log.retry).toHaveLength(1), T);
  const first = marks().length;
  act(() => { bump('switch'); });
  w.broken = '';
  act(() => log.retry[0]!());
  await waitFor(() => expect(marks().slice(first)).toEqual([String(T_WAITING.id)]), T);
});

it('Try again of one account asks for none of its tickets once another account is signed in', async () => {
  w.broken = String(T_WAITING.id);
  await renderPage(page, { state: 'readBusy', path: '/support' });
  await userEvent.click(await screen.findByRole('button', { name: markAll(2) }, T));
  await waitFor(() => expect(log.retry).toHaveLength(1), T);
  // The stored session and the shown account change together, so a request of the new account would really go out.
  const other = 'b'.repeat(24);
  // The fixture session takes the account it belongs to (transport.ts fixtureShared); the boot's own type does not name it.
  const boot: FixtureBootOptions & { uid: string } = { uid: other, rules: [...(fixtures.states as Readonly<Record<string, readonly FixtureRule[]>>).readBusy!] };
  act(() => {
    bootFixtureCore(boot);
    setIdentity({ id: other, banned: false });
  });
  expect(alive(capture())).toBe(true);
  const first = marks().length;
  w.broken = ''; // the fixture's own handler answers and notes the request, if one goes out
  await act(async () => {
    log.retry[0]!();
    await new Promise((res) => setTimeout(res, 500)); // reason: nothing may be asked for
  });
  expect(marks().slice(first)).toEqual([]);
});

it('only an unread reply is bold with a dot; a ticket that waits for you says so in words', async () => {
  await renderPage(page, { path: '/support' });
  await screen.findByText(String(T_WAITING.subject), undefined, T);
  expect(look(T_WAITING.id)).toBe('unread');
  expect(look(T_CLOSED_UNREAD.id)).toBe('unread');
  expect(look(T_OPEN.id)).toBe('read');
  expect(row(T_WAITING.id)?.textContent).toContain(strings['status.waitingYou']);
});

it('an opened ticket loses its dot and stays where it is', async () => {
  await renderPage(page, { path: '/support' });
  await userEvent.click(await screen.findByText(String(T_WAITING.subject), undefined, T));
  await waitFor(() => expect(look(T_WAITING.id)).toBe('read'), T);
  await waitFor(() => expect(screen.getByRole('button', { name: markAll(1) })).toBeInTheDocument(), T);
  const ids = order();
  expect(ids[0]).toBe(String(T_WAITING.id));
});

it('beside an open ticket every row has two lines: the subject alone, then status and time; the icon carries the category', async () => {
  await renderPage(page, { path: `/support?sel=${String(T_OPEN.id)}` });
  await waitFor(() => expect(row(T_WAITING.id)).not.toBeNull(), T);
  const words = row(T_WAITING.id)?.textContent ?? '';
  expect(row(T_WAITING.id)?.querySelector('[data-message-fit]')?.textContent).toMatch(new RegExp(`^${strings['status.waitingYou']} .+`));
  expect(row(T_WAITING.id)?.querySelector('[data-message-lead] [role="img"][title]')).toHaveAttribute('aria-label', strings['category.computers']);
  expect(row(T_WAITING.id)?.querySelector('[data-message-lead] [title]')).toHaveAttribute('title', strings['category.computers']);
  expect(row(T_WAITING.id)?.querySelector('[data-message-fit]')?.textContent).not.toContain(strings['category.computers']);
  expect(words.split(strings['status.waitingYou'])).toHaveLength(2);
  expect(row(T_WAITING.id)?.querySelector('[data-message-title]')).toHaveAttribute('dir', 'auto');
});

it('Mark all read says how many, reads each unread ticket once under any filter, and goes', async () => {
  await renderPage(page, { path: '/support?status=open' });
  // The closed ticket is not in this list: the button says it means every one.
  const every = messages['messages.markAllOf'].replace('{{label}}', strings['markAll.every']).replace('{{n}}', '2');
  await userEvent.click(await screen.findByRole('button', { name: every }, T));
  await waitFor(() => expect(screen.queryByRole('button', { name: /^Mark (all|every)/ })).toBeNull(), T);
  expect([...marks()].sort()).toEqual([String(T_WAITING.id), String(T_CLOSED_UNREAD.id)].sort());
});

it('a refused read says so with Try again, and the tickets stay unread', async () => {
  w.refuse = true;
  await renderPage(page, { state: 'readBusy', path: '/support' });
  await userEvent.click(await screen.findByRole('button', { name: markAll(2) }, T));
  await waitFor(() => expect(log.titles).toEqual([strings['markAll.failed']]), T);
  // A busy API is not asked for the rest.
  await waitFor(() => expect(screen.getByRole('button', { name: markAll(2) })).toBeEnabled(), T);
  expect(look(T_WAITING.id)).toBe('unread');
});
