// Vitest, the selected emails of Trash: one run at a time. A message's Try again, or the question before a deletion, that
// meets a run still going starts nothing beside it and does not vanish without a word.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { resetChanges } from '@core/changes';
import { bump } from '@core/ctx';
import tableStrings from '@kit/data/DataTable.strings.en.json';
import { MB_WORK } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ said: [] as string[], closed: [] as string[], retry: [] as (() => void)[] }));
vi.mock('@kit/states/Toast', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  showErrorToast: (title: string, _error: unknown, o?: { retry?: { onAction: () => void } }) => {
    log.said.push(title);
    if (o?.retry) log.retry.push(o.retry.onAction);
    return `toast-${log.said.length}`;
  },
  closeToast: (key: string) => { log.closed.push(key); },
}));

const WAIT = { timeout: 10_000 };
/** The conversations cannot be read. */
let broken = false;
/** What their failed read waits for before it answers. */
let held: Promise<void> | undefined;
/** The runs sent, and what lets the first of them end. */
let sent: string[] = [];
let end: () => void = () => {};
beforeEach(() => {
  // A test that never lets its first run end leaves that change under way for the whole file, and core sends no second
  // request of the same change meanwhile: each test starts as a fresh tab does.
  resetChanges();
  log.said.length = 0; log.closed.length = 0; log.retry.length = 0; broken = false; held = undefined; sent = []; end = () => {};
});
afterEach(() => {
  cleanup();
  delete (Element.prototype as { getAnimations?: unknown }).getAnimations;
});

const rules = [
  reply(routes.thread, async () => { await held; return answers.refused(503, 'SERVICE_UNAVAILABLE'); }, { when: () => broken }),
  reply(routes.batch, (r) => {
    const { items, action } = r.body as { items: Record<string, unknown>[]; action: string };
    sent.push(action);
    const answer = answers.ok({ items: items.map((i) => ({ ...i, result: 'ok' })), failed_groups: [] });
    // The first run waits for the test, and changes nothing in the fixture world.
    return sent.length > 1 ? answer : new Promise<typeof answer>((res) => { end = () => res(answer); });
  }),
];
const button = async (name: string) => (await screen.findAllByRole('button', { name }, WAIT)).at(-1)!;
const question = () => screen.queryByRole('alertdialog');
const settle = () => act(async () => { await new Promise((res) => setTimeout(res, 300)); }); // reason: a second run would have been sent, or asked for, by now

/** Trash with its first conversation picked. */
async function pickOne() {
  const r = await renderPage(page, { path: '/mail?box=trash', rules });
  await userEvent.click(await screen.findByRole('button', { name: tableStrings['select.start'] }, WAIT));
  const box = await waitFor(() => {
    const first = screen.queryAllByRole('checkbox').find((c) => c.closest('tr[data-row-id]') !== null);
    expect(first).toBeDefined();
    return first!;
  }, WAIT);
  await userEvent.click(box);
  return r;
}
/** Press `name` while the conversation cannot be read: its message with Try again. */
async function unread(name: string) {
  broken = true;
  await userEvent.click(await button(name));
  await waitFor(() => expect(log.said).toEqual([strings['bulk.failed']]), WAIT);
  broken = false;
}

it.each([strings['bulk.delete_forever'], strings['bulk.restore']])('Try again of "%s" while Restore is running: nothing starts beside it, and the message is said once more', async (name) => {
  await pickOne();
  await unread(name);
  await userEvent.click(await button(strings['bulk.restore']));
  await waitFor(() => expect(sent).toEqual(['restore']), WAIT);
  act(() => { log.retry[0]!(); log.retry[0]!(); });
  await settle();
  expect(question()).toBeNull();
  expect(sent).toEqual(['restore']);
  expect(log.said).toEqual([strings['bulk.failed'], strings['bulk.failed']]);
  // The running one still holds the list's buttons.
  expect(await button(strings['bulk.restore'])).toBeDisabled();
}, 40_000);

it('a message goes with the list it belongs to: its Try again needs that list', async () => {
  await pickOne();
  await unread(strings['bulk.delete_forever']);
  expect(log.closed).toEqual([]);
  cleanup();
  expect(log.closed).toEqual(['toast-1']);
}, 40_000);

it('a read that fails after the list is gone is said without Try again', async () => {
  let answer: () => void = () => {};
  held = new Promise((res) => { answer = res; });
  await pickOne();
  broken = true;
  await userEvent.click(await button(strings['bulk.delete_forever']));
  await settle();
  cleanup();
  expect(log.said).toEqual([]);
  await act(async () => { answer(); });
  await waitFor(() => expect(log.said).toEqual([strings['bulk.failed']]), WAIT);
  expect(log.retry).toHaveLength(0);
}, 40_000);

/** The same folder under another mailbox. */
const otherMailbox = (r: Awaited<ReturnType<typeof pickOne>>) => act(async () => { await r.router.navigate({ href: `/mail?box=trash&mb=${MB_WORK}` } as never); });

it('Try again of Delete forever goes with its list, Try again of Restore stays: only the first leads to a question over that list', async () => {
  const r = await pickOne();
  await unread(strings['bulk.delete_forever']);
  await otherMailbox(r);
  await waitFor(() => expect(log.closed).toEqual(['toast-1']), WAIT);
  cleanup();
  log.said.length = 0; log.closed.length = 0;
  const again = await pickOne();
  await unread(strings['bulk.restore']);
  await otherMailbox(again);
  await settle();
  expect(log.closed).toEqual([]);
}, 40_000);

it('the read before Delete forever fails when another mailbox is on screen: said without Try again', async () => {
  let answer: () => void = () => {};
  held = new Promise((res) => { answer = res; });
  const r = await pickOne();
  broken = true;
  await userEvent.click(await button(strings['bulk.delete_forever']));
  await settle();
  await otherMailbox(r);
  await act(async () => { answer(); });
  await waitFor(() => expect(log.said).toEqual([strings['bulk.failed']]), WAIT);
  expect(log.retry).toHaveLength(0);
}, 40_000);

it('the question leaving after its own yes does not say that it waits for another change', async () => {
  await pickOne();
  await userEvent.click(await button(strings['bulk.delete_forever']));
  const asks = await screen.findByRole('alertdialog', undefined, WAIT);
  // As in a browser: the question is drawn until its closing animation ends (React Aria waits for those of the document).
  let finish: () => void = () => {};
  const finished = new Promise<void>((res) => { finish = res; });
  const timeline = typeof DocumentTimeline === 'undefined' ? null : (Object.create(DocumentTimeline.prototype) as unknown);
  (Element.prototype as unknown as { getAnimations: () => unknown[] }).getAnimations = function (this: Element) {
    return this.hasAttribute('data-exiting') ? [{ playState: 'running', finished, timeline }] : [];
  };
  await userEvent.click(within(asks).getByRole('button', { name: strings['bulk.delete_forever'] }));
  await waitFor(() => expect(sent).toEqual(['delete_forever']), WAIT);
  expect(document.querySelector('[data-exiting]')).not.toBeNull();
  expect(screen.queryByText(strings['bulk.wait'])).toBeNull();
  await act(async () => { finish(); });
  await waitFor(() => expect(document.querySelector('[role="alertdialog"]')).toBeNull(), WAIT);
}, 40_000);

it('a message goes with a switch of account or realm', async () => {
  await pickOne();
  await unread(strings['bulk.delete_forever']);
  act(() => { bump('switch'); });
  expect(log.closed).toEqual(['toast-1']);
  // Pressed all the same (its last moment on screen): nothing is asked for or sent.
  act(() => { log.retry[0]!(); });
  await settle();
  expect(question()).toBeNull();
  expect(log.said).toHaveLength(1);
}, 40_000);

it('a run started from a message while the question is open: the question stays, and its button waits for that run', async () => {
  await pickOne();
  await unread(strings['bulk.restore']);
  await userEvent.click(await button(strings['bulk.delete_forever']));
  const asks = await screen.findByRole('alertdialog', undefined, WAIT);
  const yes = () => within(asks).getByRole('button', { name: strings['bulk.delete_forever'] });
  act(() => { log.retry[0]!(); });
  await waitFor(() => expect(sent).toEqual(['restore']), WAIT);
  // The button says what it waits for.
  expect(await within(asks).findByText(strings['bulk.wait'], undefined, WAIT)).toBeInTheDocument();
  await userEvent.click(yes());
  await settle();
  expect(question()).not.toBeNull();
  expect(sent).toEqual(['restore']);
  await act(async () => { end(); });
  await waitFor(() => expect(within(asks).queryByText(strings['bulk.wait'])).toBeNull(), WAIT);
  await userEvent.click(yes());
  await waitFor(() => expect(sent).toEqual(['restore', 'delete_forever']), WAIT);
  await waitFor(() => expect(question()).toBeNull(), WAIT);
}, 40_000);
