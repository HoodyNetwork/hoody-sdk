// Vitest: the one request that marks the whole Inbox read is asked for first, every time. It names nothing and covers
// whatever the account holds when it arrives, so a list of plain notices read a while ago says nothing about what is unread
// now: a "Password changed" that came in since would go with them. (Up to 20 unread notices that are all in sight are marked
// one by one instead, with no question: feed.page.test.tsx and box-proofs.test.tsx.)
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | A list of plain notices only: the press asks; nothing is sent before the yes | 'plain notices' |
// | 2 | Try again after a refusal asks too, in the Inbox and in the Home widget | 'Try again' |
// | 3 | The question says what goes with it, and names no Archive (the Inbox keeps what is read) | 'the words' |
// | 4 | After a done one, new unread notices bring the button back, and a second press works like the first | 'a second time' |
// | 5 | Few unread, one of them never in sight (another page, a collapsed group): the press asks, nothing is sent | 'never in sight' |
// | 6 | The rows stay, read, while the two lists answer one after the other | 'keep their rows' |
import { answers, bootFixtureCore, queryClient, reply } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import overlayStrings from '@kit/overlays/strings.en.json';
import kitStrings from '@kit/strings.en.json';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from './data';
import { resetFixtureServer } from './fixtures';
import { markAllName } from './inbox.testkit';
import page from './page';
import strings from './strings.en.json';

const T = { timeout: 15_000 };
const w = vi.hoisted(() => ({ unread: [] as string[], read: [] as string[], today: [] as string[], /** News from Hoody. */ news: [] as string[], sends: 0, ones: 0, /** This single mark gets no answer (0: every one does). */ lost: 0, /** The mark of this notice is refused, but only when the test calls `answerLate`. */ late: '', answerLate: null as (() => void) | null, refuse: false, noArchive: false }));
/** One more than the Inbox marks one by one. */
const MANY = 21;
const ids = (from: number, n: number) => Array.from({ length: n }, (_, i) => `5a${String(from + i).padStart(22, '0')}`);
/** Plain system notices: none needs the person, none is about security. */
const row = (id: string, read: boolean) => ({ id, title: `n ${id}`, message: 'm', severity: 'info', type: 'system', created_at: w.today.includes(id) ? new Date().toISOString() : '2026-01-01T00:00:00Z', is_read: read, ...(w.news.includes(id) ? { is_global: true } : {}) });
const server = [
  reply(routes.markRead, () => new Promise((res) => { w.answerLate = () => res(answers.refused(429, 'RATE_LIMITED')); }), { when: (r) => w.late !== '' && r.path.includes(w.late) }),
  reply(routes.markRead, () => answers.pending5xx(502), { when: () => w.lost > 0 && w.ones + 1 === w.lost }),
  reply(routes.markRead, () => ((w.ones += 1), { status: 200, body: { ok: true } as never })),
  reply(routes.list, (req) => {
    if (w.noArchive && req.query.unread_only !== 'true') return answers.refused(503, 'SERVICE_UNAVAILABLE');
    const rows = req.query.unread_only === 'true' ? w.unread.map((id) => row(id, false)) : w.read.map((id) => row(id, true));
    return { status: 200, body: { data: rows, pagination: { total: rows.length, totalPages: 1 } } as never };
  }),
  reply(routes.markAllRead, () => {
    w.sends += 1;
    if (w.refuse) return answers.refused(409, 'ACK_FAILED');
    w.read = [...w.unread, ...w.read];
    w.unread = [];
    return { status: 200, body: { ok: true } as never };
  }),
];

beforeEach(() => {
  bootFixtureCore();
  resetFixtureServer();
  w.unread = ids(1, MANY);
  w.read = [];
  w.today = [];
  w.news = [];
  w.sends = 0;
  w.ones = 0;
  w.lost = 0;
  w.late = '';
  w.answerLate = null;
  w.refuse = false;
  w.noArchive = false;
});

const pressAll = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }, T));
const question = () => screen.findByRole('alertdialog', { name: strings['readAllAsk.title'] }, T);
/** A mark without an answer opens its notice, and the cards leave while one is open: it is closed again. */
const closeNotice = async () => userEvent.click(await screen.findByRole('button', { name: kitStrings['listDetail.close'] }, T));
const answer = async (name: string) => userEvent.click(within(await question()).getByRole('button', { name }));

/** The Inbox page and the Home widget offer the same operation. */
const places = [
  { place: 'the Inbox', open: () => renderPage(page, { path: '/notifications', rules: server }), button: markAllName(), failed: strings['ack.allFailed'] },
  { place: 'the Home widget', open: () => renderPage({ ...page, load: () => import('./widget') }, { rules: server }), button: strings.readAll, failed: strings['widget.markFailed'] },
];

describe.each(places)('$place', ({ open, button, failed }) => {
  it('plain notices: the press asks, Cancel sends nothing, the yes sends one request', async () => {
    await open();
    await pressAll(button);
    await question();
    expect(w.sends).toBe(0);
    await answer(overlayStrings.cancel);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), T);
    expect(w.sends).toBe(0);
    await pressAll(button);
    await answer(strings.readAll);
    await waitFor(() => expect(w.sends).toBe(1), T);
  }, 40_000);

  it('Try again after a refusal asks again; only its yes sends', async () => {
    w.refuse = true;
    await open();
    await pressAll(button);
    await answer(strings.readAll);
    expect(await screen.findByText(failed, undefined, T)).toBeInTheDocument();
    expect(w.sends).toBe(1);
    // What the account holds has changed meanwhile, and no list was read since.
    w.unread = ['5a00000000000000000000ff', ...w.unread];
    w.refuse = false;
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    await question();
    expect(w.sends).toBe(1);
    await answer(strings.readAll);
    await waitFor(() => expect(w.sends).toBe(2), T);
  }, 40_000);
});

describe('the Home widget', () => {
  it('asks for a few notices too: its request is the one for the whole Inbox', async () => {
    w.unread = ids(1, 2);
    await places[1]!.open();
    await pressAll(strings.readAll);
    await question();
    expect(w.sends).toBe(0);
  });
});

describe('the question', () => {
  it('the words: what goes with it and that it is final, and no Archive', async () => {
    await renderPage(page, { path: '/notifications', rules: server });
    await pressAll(markAllName(MANY));
    const text = (await question()).textContent ?? '';
    expect(text).toContain(strings['readAllAsk.body']);
    expect(text).not.toMatch(/archive|\{\{/i);
  });
});

const rowIds = () => Array.from(document.querySelectorAll('tr[data-row-id]')).map((r) => r.getAttribute('data-row-id'));

describe('few unread, one of them never in sight', () => {
  it('on another page of the list: the press asks, and nothing is marked before the yes', async () => {
    // Thirty newer notices, all read, fill page one.
    w.read = ids(201, 30);
    w.today = w.read;
    w.unread = ids(1, 1);
    await renderPage(page, { path: '/notifications', rules: server });
    await waitFor(() => expect(rowIds()).toHaveLength(25), T);
    expect(rowIds()).not.toContain(w.unread[0]);
    await pressAll(markAllName(1));
    await question();
    expect([w.ones, w.sends]).toEqual([0, 0]);
  });

  it('in a collapsed group: the press asks; with the group open again it marks the ones shown', async () => {
    w.today = ids(1, 1);
    w.unread = ids(1, 2);
    await renderPage(page, { path: '/notifications', rules: server });
    await waitFor(() => expect(rowIds()).toHaveLength(2), T);
    const earlier = () => Array.from(document.querySelectorAll<HTMLElement>('tr:not([data-row-id]) button[aria-expanded]')).at(-1)!;
    await userEvent.click(earlier());
    await waitFor(() => expect(rowIds()).toHaveLength(1), T);
    await pressAll(markAllName(2));
    await question();
    expect([w.ones, w.sends]).toEqual([0, 0]);
    await answer(overlayStrings.cancel);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), T);
    await userEvent.click(earlier());
    await waitFor(() => expect(rowIds()).toHaveLength(2), T);
    await pressAll(markAllName(2));
    await waitFor(() => expect(w.ones).toBe(2), T);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(w.sends).toBe(0);
  }, 40_000);
});

describe('the Inbox', () => {
  it('the last of a few gets no answer: the page says how many are read and that one is not confirmed, never that all are', async () => {
    w.unread = ids(1, 3);
    w.lost = 3;
    await renderPage(page, { path: '/notifications', rules: server });
    await waitFor(() => expect(rowIds()).toHaveLength(3), T);
    await pressAll(markAllName(3));
    const line = strings['readAllStopped.unsure'].replace('{{n}}', '1');
    expect(await screen.findByText((text) => text.includes(line), undefined, T)).toBeInTheDocument();
    expect(screen.queryByText(strings.allRead)).toBeNull();
    // The list read last still names all three, two of them marked: the button counts the one that is left, not the
    // whole Inbox. Its mark may have gone through, so there is nothing to press, and the line stays.
    const button = await screen.findByRole('button', { name: markAllName(1) }, T);
    await waitFor(() => expect(button).toHaveAttribute('aria-disabled', 'true'), T);
    expect(screen.getByText((text) => text.includes(line))).toBeInTheDocument();
    // The card above the list counts as the button does, its kinds too.
    await closeNotice();
    const card = within(await screen.findByRole('list', { name: strings['cards.label'] }, T)).getByRole('heading', { name: strings['cards.unread'].replace('{{n}}', '1') });
    expect(card.closest('li')?.textContent?.match(/\d+/g)).toEqual(['1', '1']);
  }, 40_000);

  it('one just opened, its own mark still without an answer: the others are read, and the page does not say that all are', async () => {
    w.unread = ids(1, 3);
    w.late = w.unread[0]!;
    await renderPage(page, { path: '/notifications', rules: server });
    await waitFor(() => expect(rowIds()).toHaveLength(3), T);
    await userEvent.click(screen.getByText(`n ${w.late}`));
    await pressAll(markAllName());
    await waitFor(() => expect(w.ones).toBe(2), T);
    // The run has recorded both of its marks, so it is over; the first mark still has no answer.
    const readRow = (id: string) => document.querySelector(`tr[data-row-id="${id}"] [data-message-title]`)?.getAttribute('data-message-title');
    await waitFor(() => expect(w.unread.slice(1).map(readRow)).toEqual(['read', 'read']), T);
    expect(screen.queryByText(strings.allRead)).toBeNull();
    // Now it is refused: that one is not read, and its own line says so.
    expect(w.answerLate).not.toBeNull();
    act(() => w.answerLate!());
    expect(await screen.findByText(strings['ack.failedMeta'], undefined, T)).toBeInTheDocument();
    expect(screen.queryByText(strings.allRead)).toBeNull();
    expect(w.sends).toBe(0);
  }, 40_000);

  it('the first of two unread news just read, still in the list read last: no card offers it as the latest one', async () => {
    w.unread = ids(1, 2);
    w.news = w.unread;
    w.lost = 2;
    await renderPage(page, { path: '/notifications', rules: server });
    await waitFor(() => expect(rowIds()).toHaveLength(2), T);
    // The first is marked, the second gets no answer: one is left.
    await pressAll(markAllName(2));
    await screen.findByRole('button', { name: markAllName(1) }, T);
    await closeNotice();
    const cards = within(await screen.findByRole('list', { name: strings['cards.label'] }, T));
    expect(cards.getByRole('heading', { name: strings['cards.where'] })).toBeInTheDocument();
    // The other one is unread and leads the list itself, so it needs no card either.
    expect(cards.queryByRole('heading', { name: strings['kind.news'] })).toBeNull();
  }, 40_000);

  it('the notices marked by the one request keep their rows, read, also when the read list does not answer', async () => {
    await renderPage(page, { path: '/notifications', rules: server });
    await waitFor(() => expect(rowIds()).toHaveLength(MANY), T);
    const before = rowIds();
    await pressAll(markAllName(MANY));
    await question();
    w.noArchive = true;
    await answer(strings.readAll);
    await waitFor(() => expect(document.querySelector('tr[data-row-id] [data-message-title="unread"]')).toBeNull(), T);
    await waitFor(() => expect(screen.queryByRole('button', { name: markAllName() })).toBeNull(), T);
    expect(rowIds()).toEqual(before);
  }, 40_000);

  it('a second time: new unread notices bring the button back after a done one, and it asks and sends again', async () => {
    await renderPage(page, { path: '/notifications', rules: server });
    await pressAll(markAllName(MANY));
    await answer(strings.readAll);
    expect(await screen.findByText(strings.allRead, undefined, T)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name: markAllName() })).toBeNull(), T);
    // The line leaves by itself; nothing is unread, so there is no button.
    await waitFor(() => expect(screen.queryByText(strings.allRead)).toBeNull(), T);
    expect(screen.queryByRole('button', { name: markAllName() })).toBeNull();
    w.unread = ids(101, MANY);
    await act(async () => {
      await queryClient.invalidateQueries();
    });
    await pressAll(markAllName(MANY));
    await answer(strings.readAll);
    await waitFor(() => expect(w.sends).toBe(2), T);
    expect(await screen.findByText(strings.allRead, undefined, T)).toBeInTheDocument();
  }, 60_000);
});
