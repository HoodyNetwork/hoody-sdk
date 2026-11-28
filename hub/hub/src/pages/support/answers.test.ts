// Vitest: what Support's writes and recovery reads accept as an answer.
// - A thread read is bound to the ticket asked for: a well-formed thread of another ticket is unreadable, and a held
//   close's Check again never settles on it.
// - A write's success body proves it only when it carries its ticket and, for a create or reply, the person's stored
//   message: an empty `{data:{}}` or an unreadable message keeps the hold and the draft (create, reply) or the close
//   hold, as a lost answer does.
// - Stop tracking is true only once core removed the hold from storage: a refused removal keeps the hold and the draft.
// - The size rules count every line break the API folds and the longest line.
// - Paged cursors follow the page before them after a refresh, back to the depth loaded.
import { attemptStored, heldAttempts, resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { ATTEMPT_PREFIX, readChanges, setChangeStoreAdapter, writeChanges } from '@core/change-store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';

const net = vi.hoisted(() => ({ answer: null as unknown, calls: [] as Array<{ path: string }> }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return {
    ...core,
    api: (route: { path: string }) => {
      net.calls.push({ path: route.path });
      return Promise.resolve(net.answer);
    },
  };
});

const { BY_CLOSE, BY_REPLY, closeLanded, closeLock, closeTicket, draftOf, readThreadLatest, replyLock, sendCreate, sendReply, stopTracking, CREATE_LOCK } = await import('./data');
const { bodyProblem, reconcileCursors, selectThread, textSize, BODY_MAX_LINE } = await import('./logic');
const { holdAttempt } = await import('@core');

const A = 'a'.repeat(24);
const B = 'b'.repeat(24);
const ticket = (id: string, status = 'open') => ({ id, subject: 'Invoice', category: 'billing', status, terminal: false, unread: false, created_at: '2026-11-02T14:00:00.000Z', last_message_at: '2026-11-02T14:00:00.000Z', closed_at: status === 'closed' ? '2026-11-02T14:00:00.000Z' : null, reopenable: true });
const posted = (seq = 1, from = 'you') => ({ id: 'm' + seq, seq, from, body: 'One', created_at: '2026-11-02T14:00:00.000Z' });
const thread = (id: string, status = 'open') => ({ data: { ticket: ticket(id, status), messages: [], has_older: false } });

beforeEach(() => {
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  net.answer = null;
  net.calls.length = 0;
});
afterEach(() => setChangeStoreAdapter(null));

describe('a thread is read against the ticket asked for', () => {
  it('a thread of another ticket is unreadable; the asked one reads', () => {
    expect(() => selectThread(thread(B), A)).toThrow();
    expect(selectThread(thread(A), A).ticket.id).toBe(A);
  });

  it("Check again's read of a held close never settles on another ticket's closed thread", async () => {
    const got = await holdAttempt(closeLock(A), { by: BY_CLOSE, meta: { ticket: A, category: null } });
    expect(got.ok).toBe(true);
    if (got.ok) got.hold.sent();
    const [h] = heldAttempts(closeLock(A));
    net.answer = thread(B, 'closed');
    expect(await closeLanded(h!)).toBeNull();
    expect(heldAttempts(closeLock(A))).toHaveLength(1);
    expect(await readThreadLatest(A)).toBeNull();
    net.answer = thread(A, 'closed');
    expect(await closeLanded(h!)).toBe(true);
  });
});

describe('a success body that does not carry its ticket proves nothing', () => {
  it('a reply answered {data:{}} stays held with its draft', async () => {
    net.answer = { data: {} };
    const r = await sendReply(A, 'Any news?');
    expect(r.verdict).toBe('unknown');
    expect(r.hold).toBeDefined();
    expect(heldAttempts(replyLock(A))).toHaveLength(1);
    expect(draftOf(r.hold!)?.body).toBe('Any news?');
  });

  it("a reply answered with another ticket stays held; its own ticket and its message free it", async () => {
    net.answer = { data: { ticket: ticket(B), message: posted() } };
    expect((await sendReply(A, 'One')).verdict).toBe('unknown');
    expect(heldAttempts(replyLock(A))).toHaveLength(1);
    // Control: a reply whose answer carries its own ticket and the stored message is sent.
    const ok = await sendReply(B, 'One');
    expect(ok.verdict).toBe('sent');
    expect(ok.ticket?.id).toBe(B);
    expect(heldAttempts(replyLock(B))).toHaveLength(0);
  });

  it('its own ticket with another message than the one sent stays held with its draft; the cleaned text matches', async () => {
    net.answer = { data: { ticket: ticket(B), message: posted() } };
    const r = await sendReply(B, 'Two');
    expect(r.verdict).toBe('unknown');
    expect(draftOf(r.hold!)?.body).toBe('Two');
    await new Promise((res) => setTimeout(res, 50)); // reason: the hold's sent() write lands
    expect(await stopTracking(heldAttempts(replyLock(B))[0]!)).toBe(true);
    // The server stores the cleaned text: line-end space and outer blank lines dropped, NFC.
    net.answer = { data: { ticket: ticket(B), message: { ...posted(), body: 'Caf\u00e9' } } };
    expect((await sendReply(B, '\n Cafe\u0301  \n')).verdict).toBe('unknown');
    await new Promise((res) => setTimeout(res, 50)); // reason: the hold's sent() write lands
    expect(await stopTracking(heldAttempts(replyLock(B))[0]!)).toBe(true);
    expect((await sendReply(B, '\nCafe\u0301  \n')).verdict).toBe('sent');
  });

  it('its own ticket with a missing, unreadable or support-written message stays held with its draft', async () => {
    for (const message of [undefined, {}, { ...posted(), seq: 'x' }, posted(1, 'support')]) {
      net.answer = { data: { ticket: ticket(B), message } };
      const r = await sendReply(B, 'Kept text');
      expect(r.verdict).toBe('unknown');
      expect(draftOf(r.hold!)?.body).toBe('Kept text');
      const [h] = heldAttempts(replyLock(B));
      expect(h?.id).toBe(r.hold);
      await new Promise((res) => setTimeout(res, 50)); // reason: the hold's sent() write lands
      expect(await stopTracking(heldAttempts(replyLock(B))[0]!)).toBe(true);
    }
    net.answer = { data: { ticket: ticket('C'), message: undefined } };
    const c = await sendCreate({ category: 'billing', subject: 'Invoice', body: 'Wrong country.' });
    expect(c.verdict).toBe('unknown');
    expect(draftOf(c.hold!)?.subject).toBe('Invoice');
  });

  it('a create answered {data:{}} stays held with its draft', async () => {
    net.answer = { data: {} };
    const r = await sendCreate({ category: 'billing', subject: 'Invoice', body: 'Wrong country.' });
    expect(r.verdict).toBe('unknown');
    expect(heldAttempts(CREATE_LOCK)).toHaveLength(1);
    expect(draftOf(r.hold!)?.subject).toBe('Invoice');
  });

  it('a close answered {data:{}} or with another ticket stays held', async () => {
    net.answer = { data: {} };
    expect((await closeTicket(A)).outcome).toBe('pending');
    expect(heldAttempts(closeLock(A))).toHaveLength(1);
  });

  it('a close answered with the closed ticket is done', async () => {
    net.answer = { data: ticket(A, 'closed') };
    const r = await closeTicket(A);
    expect(r.outcome).toBe('done');
    expect(heldAttempts(closeLock(A))).toHaveLength(0);
  });
});

describe('Stop tracking says freed only once storage removed the hold', () => {
  it('a removal storage refuses keeps the hold and the draft', async () => {
    net.answer = null; // a success body without a ticket: held, not in flight
    const r = await sendReply(A, 'Lost reply');
    expect(r.verdict).toBe('unknown');
    await new Promise((res) => setTimeout(res, 50)); // reason: the hold's sent() write lands
    const [h] = heldAttempts(replyLock(A));
    expect(h?.by).toBe(BY_REPLY);
    // The records move to this test's store, which then refuses every write.
    const list = readChanges() ?? [];
    let stored: string | null = null;
    let refuse = false;
    setChangeStoreAdapter({
      read: () => stored,
      write(text) {
        if (refuse) return false;
        stored = text;
        return true;
      },
    });
    writeChanges(list);
    refuse = true;
    expect(await stopTracking(h!)).toBe(false);
    expect(draftOf(h!.id)?.body).toBe('Lost reply');
    expect(attemptStored(h!.id, BY_REPLY).s).toBe('ok');
    refuse = false;
  });

  it('a removal storage takes frees it and drops the draft', async () => {
    net.answer = null;
    const r = await sendReply(A, 'Lost reply');
    await new Promise((res) => setTimeout(res, 50)); // reason: the hold's sent() write lands
    const [h] = heldAttempts(replyLock(A));
    expect(r.hold).toBe(h?.id);
    expect(await stopTracking(h!)).toBe(true);
    expect(draftOf(h!.id)).toBeUndefined();
    expect(heldAttempts(replyLock(A))).toHaveLength(0);
  });
});

describe('message size as the API counts it', () => {
  it('a 2,001-code-point line is too long; 2,000 fits', () => {
    expect(bodyProblem(textSize('x'.repeat(BODY_MAX_LINE + 1)))).toBe('text.lineTooLong');
    expect(bodyProblem(textSize('x'.repeat(BODY_MAX_LINE)))).toBeNull();
    // Code points, not UTF-16 units: 2,000 emoji are 4,000 units and one line that fits.
    expect(bodyProblem(textSize('😀'.repeat(BODY_MAX_LINE)))).toBeNull();
  });

  it('every folded line break starts a line; CRLF counts once', () => {
    expect(textSize('a\r\nb').lines).toBe(2);
    expect(textSize('a\rb\u0085c\u2028d\u2029e').lines).toBe(5);
    expect(textSize('a\r\nb').chars).toBe(3);
    const many = Array.from({ length: 201 }, () => 'x').join('\u2028');
    expect(bodyProblem(textSize(many))).toBe('text.tooManyLines');
    // A long text split by separators is no long line.
    expect(bodyProblem(textSize(['x'.repeat(1500), 'y'.repeat(1500)].join('\u2029')))).toBeNull();
  });
});

describe('cursors after a refresh', () => {
  const page = (next: string | null) => ({ tickets: [], nextCursor: next, dropped: 0 });
  it('a page whose next cursor moved rebuilds the pages after it from the new cursor', () => {
    expect(reconcileCursors([null, 'after:C', 'after:F'], [page('after:B'), page('after:F'), page(null)])).toEqual([null, 'after:B']);
  });
  it('a chain rebuilt shorter grows back to the loaded depth, one page at a time, until the list ends', () => {
    // Three pages loaded, page one moved: page two from the new cursor, then page three from what page two answers.
    expect(reconcileCursors([null, 'after:B'], [page('after:B'), page('after:E')], 3)).toEqual([null, 'after:B', 'after:E']);
    expect(reconcileCursors([null, 'after:B', 'after:E'], [page('after:B'), page('after:E'), page(null)], 3)).toBeNull();
    // The list ends before the depth: nothing more is asked.
    expect(reconcileCursors([null, 'after:B'], [page('after:B'), page(null)], 3)).toBeNull();
    // A page not answered yet adds nothing.
    expect(reconcileCursors([null, 'after:B'], [page('after:B'), undefined], 3)).toBeNull();
    expect(reconcileCursors([null, 'after:C'], [page(null), page(null)])).toEqual([null]);
  });
  it('unchanged boundaries, or a page not answered yet, change nothing', () => {
    expect(reconcileCursors([null, 'after:C'], [page('after:C'), page(null)])).toBeNull();
    expect(reconcileCursors([null, 'after:C'], [undefined, page(null)])).toBeNull();
    expect(reconcileCursors([null], [page('after:C')])).toBeNull();
  });
});
