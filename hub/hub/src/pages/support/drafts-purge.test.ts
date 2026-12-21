// Vitest: a sign-out forgets the text of a held Support send (draftOf), as it already forgot the released drafts and the
// close waits. It did not: the ticket or reply text of an unknown send stayed in memory after sign-out, which a
// long-lived runtime (the terminal, the one-file Hub) keeps for the next account.
import { heldAttempts, resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { ATTEMPT_PREFIX, readChanges, writeChanges } from '@core/change-store';
import { runAuthPurge } from '@core/realm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';

const net = vi.hoisted(() => ({ answer: null as unknown }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, api: () => Promise.resolve(net.answer) };
});

const { draftOf, replyLock, sendCreate, sendReply, CREATE_LOCK } = await import('./data');

const A = 'a'.repeat(24);

beforeEach(() => {
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  // A success body without its ticket proves nothing: the send stays held with its draft (answers.test.ts).
  net.answer = { data: {} };
});

describe('sign-out drops the drafts of held sends', () => {
  it('a held reply and a held new ticket: their text is gone after the purge', async () => {
    const r = await sendReply(A, 'Private reply text');
    const c = await sendCreate({ subject: 'Invoice', category: 'billing', body: 'Private ticket text' });
    expect(r.verdict).toBe('unknown');
    expect(c.verdict).toBe('unknown');
    expect(heldAttempts(replyLock(A))).toHaveLength(1);
    expect(heldAttempts(CREATE_LOCK)).toHaveLength(1);
    expect(draftOf(r.hold!)?.body).toBe('Private reply text');
    expect(draftOf(c.hold!)?.body).toBe('Private ticket text');
    runAuthPurge();
    expect(draftOf(r.hold!)).toBeUndefined();
    expect(draftOf(c.hold!)).toBeUndefined();
  });
});
