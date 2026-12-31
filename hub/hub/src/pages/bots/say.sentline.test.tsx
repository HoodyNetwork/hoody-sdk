// A message the Bot took stands (Say onSent: the page's line says that the Bot works, or the message that it waits) only while
// that is true; the box itself says nothing of it ("Sent. The Bot is working on it." is gone). It goes on the first of: a read of
// the Bot made after the send answered that shows the message's turn over, or a thread row that names the message as answered
// (message_ids: the Bot's answer, an error, a provider failure or the step limit of its turn). One that waits goes as its turn
// begins. A message that may have been sent keeps its banner. What was not sent says so, with Try again.
import { CoreQueryProvider } from '@core';
import K from '@kit/forms/forms.strings.en.json';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import type { BotView, LogKind, LogRow, SayAnswer, SayCheck } from './data';
import { logOf, viewOf } from './data';
import { Say, answeredIn, type SentNow } from './parts/Say';
import S from './strings.en.json';

const say = vi.hoisted(() => ({ held: false, answer: null as unknown, found: null as unknown, outcome: 'done', sends: 0 }));
vi.mock('./voice/TalkHost', () => ({
  useTalkSlots: () => ({ mic: null, talk: null, band: null, captions: null, notes: [] }),
}));
vi.mock('./data', async (real) => ({
  ...(await real<typeof Data>()),
  useSay: () => ({
    send: async () => {
      say.sends++;
      return say.outcome === 'done' ? { outcome: 'done', data: say.answer } : { outcome: say.outcome, error: new Error('refused') };
    },
    held: say.held,
    // A found message frees its hold, as useSay.check does; no other answer does.
    check: async () => {
      if (!say.found) return { t: 'unknown' };
      say.held = false;
      return say.found;
    },
    checking: false,
    stopTracking: vi.fn(),
    sending: false,
  }),
}));

const KEY = 'c1~r1~chief';
const view = (over: Partial<BotView> = {}) => ({ name: 'Chief', gate: null, turnRunning: false, turnId: null, queued: 0, ...over }) as unknown as BotView;
const posted: SayAnswer = { messageId: 'm1', state: 'posted', turnId: 't1' };
/** A read of the Bot from before the send, and one made after it answered. */
const BEFORE = 1;
const after = () => Date.now() + 60_000;

interface At {
  rows?: readonly LogRow[];
  viewAt: number;
}
/** What the page was last told of the message. */
let told: SentNow | null = null;
const stands = (state: SentNow['state'] = 'posted') => expect(told?.state).toBe(state);
const gone = () => expect(told).toBeNull();
const el = (bot: BotView, at: At) => <CoreQueryProvider><Say bot={bot} botKey={KEY} rows={at.rows} viewAt={at.viewAt} onSent={(x) => { told = x; }} /></CoreQueryProvider>;
const type = async (text: string) => {
  await userEvent.type(screen.getByRole('textbox', { name: S['say.label'] }), text);
  await userEvent.click(screen.getByRole('button', { name: S['say.send'] }));
};
/** Sends "HI"; returns the rerender. */
async function sendHi(bot: BotView, at: At) {
  const r = render(el(bot, at));
  await type('HI');
  return (b: BotView, a: At) => r.rerender(el(b, a));
}
/** A thread row; `ids` are the messages its turn answered (message_ids), `sid` the session it is about. */
const row = (seq: number, kind: LogKind, ids?: string[], sid?: string) => ({ seq, kind, messageIds: ids, sessionId: sid ?? null }) as LogRow;
/** The thread before the send: an older turn that answered m0. */
const OLD = [row(3, 'user'), row(4, 'bot', ['m0'], 's-bot')];

beforeEach(() => {
  say.held = false;
  say.answer = posted;
  say.found = null;
  say.outcome = 'done';
  say.sends = 0;
  told = null;
});

describe('a message the Bot took', () => {
  it('the page is told its words and what stood in the thread before it; the box says nothing of it', async () => {
    await sendHi(view(), { rows: OLD, viewAt: BEFORE });
    await waitFor(() => stands());
    expect(told).toMatchObject({ text: 'HI', after: 4 });
    expect(document.body.textContent).not.toMatch(/working/i);
  });

  it('stands on a read made after the answer that does not say whether a turn runs; a read that says none runs ends it', async () => {
    const again = await sendHi(view(), { rows: OLD, viewAt: BEFORE });
    await waitFor(() => stands());
    // Missing, then malformed, then half: unknown, never "the turn ended".
    again(viewOf({ name: 'Chief' }, KEY), { rows: OLD, viewAt: after() });
    stands();
    again(viewOf({ name: 'Chief', turn_running: 'no', queued: '0' }, KEY), { rows: OLD, viewAt: after() });
    stands();
    again(viewOf({ name: 'Chief', turn_running: false }, KEY), { rows: OLD, viewAt: after() });
    stands();
    again(viewOf({ name: 'Chief', turn_running: false, queued: 0 }, KEY), { rows: OLD, viewAt: after() });
    gone();
  });

  it('goes once the Bot has answered it in the thread, before any new read of the Bot (a quick answer)', async () => {
    const again = await sendHi(view(), { rows: OLD, viewAt: BEFORE });
    await waitFor(() => stands());
    again(view(), { rows: [...OLD, row(5, 'user'), row(6, 'bot', ['m1'], 's-bot')], viewAt: BEFORE });
    gone();
  });

  it('goes on the row that ends its turn: the answer, an error, a provider failure or the step limit, each naming the message', async () => {
    for (const kind of ['bot', 'error', 'provider', 'note'] as const) expect(answeredIn([...OLD, row(6, kind, ['m9', 'm1'])], 'm1')).toBe(true);
    expect(answeredIn(OLD, 'm1')).toBe(false);
    expect(answeredIn(undefined, 'm1')).toBe(false);
    const again = await sendHi(view(), { rows: OLD, viewAt: BEFORE });
    await waitFor(() => stands());
    again(view(), { rows: [...OLD, row(5, 'user'), row(6, 'error', ['m1'], 's-bot')], viewAt: BEFORE });
    gone();
  });

  it("stands while a helper is stopped or closes during the Bot's turn: those rows end the helper's work, not this turn", async () => {
    const again = await sendHi(view({ turnRunning: true, turnId: 't1' }), { rows: OLD, viewAt: BEFORE });
    await waitFor(() => stands());
    const helper = [...OLD, row(5, 'user'), row(6, 'stop', undefined, 's-helper'), row(7, 'gone', undefined, 's-helper'), row(8, 'stop', undefined, 's-helper')];
    again(view({ turnRunning: true, turnId: 't1' }), { rows: helper, viewAt: BEFORE });
    stands();
    again(view({ turnRunning: true, turnId: 't1' }), { rows: [...helper, row(9, 'bot', ['m1'], 's-bot')], viewAt: BEFORE });
    gone();
  });

  it('stands when the answer of the turn before it reaches the thread only after the send', async () => {
    const again = await sendHi(view({ turnRunning: true, turnId: 't1' }), { rows: OLD, viewAt: BEFORE });
    await waitFor(() => stands());
    // Written before Send, read after it: it answered m8, not this message.
    again(view({ turnRunning: true, turnId: 't1' }), { rows: [...OLD, row(5, 'user'), row(6, 'bot', ['m8'], 's-bot'), row(7, 'user')], viewAt: BEFORE });
    stands();
  });

  it('goes on a read of the Bot made after the answer that shows no turn running, though it was never seen working', async () => {
    const again = await sendHi(view(), { rows: OLD, viewAt: BEFORE });
    await waitFor(() => stands());
    again(view(), { rows: OLD, viewAt: after() });
    gone();
  });

  it('stands on an idle read from before the send, and while its own turn runs; goes when another turn runs', async () => {
    const again = await sendHi(view(), { rows: OLD, viewAt: BEFORE });
    await waitFor(() => stands());
    again(view({ turnId: 't0' }), { rows: OLD, viewAt: BEFORE });
    stands();
    again(view({ turnRunning: true, turnId: 't1' }), { rows: OLD, viewAt: after() });
    stands();
    again(view({ turnRunning: true, turnId: 't2' }), { rows: OLD, viewAt: after() });
    gone();
  });

  it('the first message to a new Bot goes as soon as the answer shows in the empty thread it was sent into', async () => {
    const again = await sendHi(view(), { rows: [], viewAt: BEFORE });
    await waitFor(() => stands());
    again(view(), { rows: [row(1, 'user')], viewAt: BEFORE }); // its own message: not an answer
    stands();
    again(view(), { rows: [row(1, 'user'), row(2, 'bot', ['m1'], 's-bot')], viewAt: BEFORE });
    gone();
  });

  it('a thread first read after the send ends it at once when it holds the answer; older answers alone do not (Load older too)', async () => {
    const again = await sendHi(view(), { rows: undefined, viewAt: BEFORE });
    await waitFor(() => stands());
    again(view(), { rows: [row(8, 'note'), row(9, 'note')], viewAt: BEFORE });
    again(view(), { rows: [row(3, 'bot', ['m0']), row(8, 'note'), row(9, 'note')], viewAt: BEFORE }); // Load older
    stands();
    again(view(), { rows: [row(3, 'bot', ['m0']), row(8, 'note'), row(9, 'note'), row(10, 'user'), row(11, 'bot', ['m1'])], viewAt: BEFORE });
    gone();
  });

  it('a message found by Check again after the Bot answered and went idle goes on the next read of the Bot', async () => {
    say.held = true;
    say.found = { t: 'found', answer: posted } satisfies SayCheck;
    const r = render(el(view(), { rows: OLD, viewAt: BEFORE }));
    await userEvent.click(screen.getByRole('button', { name: K['outcome.check'] }));
    await waitFor(() => stands());
    r.rerender(el(view(), { rows: OLD, viewAt: after() }));
    gone();
  });

  it('a message found by Check again whose answer the thread already holds goes at once', async () => {
    say.held = true;
    say.found = { t: 'found', answer: posted } satisfies SayCheck;
    const answeredRows = [...OLD, row(5, 'user'), row(6, 'bot', ['m1'], 's-bot')];
    const r = render(el(view(), { rows: answeredRows, viewAt: BEFORE }));
    await userEvent.click(screen.getByRole('button', { name: K['outcome.check'] }));
    r.rerender(el(view(), { rows: answeredRows, viewAt: BEFORE }));
    gone();
    expect(screen.queryByText(S['say.maybe'])).toBeNull();
  });

  it('a queued message waits through the turn before it, and waits no more as its own begins', async () => {
    say.answer = { messageId: 'm1', state: 'queued', turnId: null } satisfies SayAnswer;
    const busy = view({ turnRunning: true, turnId: 't0', queued: 1 });
    const again = await sendHi(busy, { rows: OLD, viewAt: BEFORE });
    await waitFor(() => stands('queued'));
    again(busy, { rows: [...OLD, row(5, 'bot', ['m7'], 's-bot')], viewAt: after() }); // the answer of the turn before it
    stands('queued');
    again(view({ turnRunning: true, turnId: 't1' }), { rows: [...OLD, row(5, 'bot', ['m7'], 's-bot')], viewAt: after() }); // its own turn
    gone();
  });

  it('a queued message goes on the row that answers it, also while a read still shows a queue', async () => {
    say.answer = { messageId: 'm1', state: 'queued', turnId: null } satisfies SayAnswer;
    const busy = view({ turnRunning: true, turnId: 't2', queued: 1 });
    const again = await sendHi(busy, { rows: OLD, viewAt: BEFORE });
    await waitFor(() => stands('queued'));
    again(busy, { rows: [...OLD, row(5, 'bot', ['m7'], 's-bot'), row(6, 'bot', ['m1'], 's-bot')], viewAt: after() });
    gone();
  });

  it('a message that may have been sent keeps its banner whatever the thread and the Bot show', async () => {
    say.held = true;
    const r = render(el(view(), { rows: OLD, viewAt: BEFORE }));
    r.rerender(el(view(), { rows: [...OLD, row(9, 'bot', ['m1'], 's-bot')], viewAt: after() }));
    expect(screen.getByText(S['say.maybe'])).toBeInTheDocument();
    gone();
  });
});

describe('a message that was not sent', () => {
  it('says so where its words still are, and Try again sends them', async () => {
    say.outcome = 'failed';
    render(el(view(), { rows: OLD, viewAt: BEFORE }));
    await type('HI');
    expect(await screen.findByText(S['say.failed'])).toBeInTheDocument();
    gone();
    expect(screen.getByRole('textbox', { name: S['say.label'] })).toHaveValue('HI');
    say.outcome = 'done';
    await userEvent.click(screen.getByRole('button', { name: S['action.tryAgain'] }));
    await waitFor(() => stands());
    expect(say.sends).toBe(2);
    expect(screen.queryByText(S['say.failed'])).toBeNull();
    expect(screen.getByRole('textbox', { name: S['say.label'] })).toHaveValue('');
  });

  it('while a card waits there is no Try again: a message answers the card, and only Send says so first', async () => {
    say.outcome = 'failed';
    render(el(view({ gate: { id: 'g', generation: 1, type: 'confirm' } as unknown as BotView['gate'] }), { rows: OLD, viewAt: BEFORE }));
    await type('HI');
    expect(await screen.findByText(S['say.failed'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: S['action.tryAgain'] })).toBeNull();
  });
});

describe('message_ids on thread rows', () => {
  it('keeps the string ids a row names and nothing else', () => {
    const rows = logOf({ items: [
      { seq: 1, role: 'bot', text: 'a', message_ids: ['m1', 5, null, 'm2'] },
      { seq: 2, role: 'bot', text: 'b', message_ids: 'm1' },
      { seq: 3, role: 'bot', text: 'c' },
    ] }).rows;
    expect(rows.map((r) => r.messageIds)).toEqual([['m1', 'm2'], undefined, undefined]);
  });
});
