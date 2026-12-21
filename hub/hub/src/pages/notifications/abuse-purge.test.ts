// Vitest: a sign-out forgets the text of a held abuse-notice reply (draftOf) and the remembered failed stops. It did
// not: the reply text of an unknown send stayed in memory after sign-out, which a long-lived runtime (the terminal, the
// one-file Hub) keeps for the next account.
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

const { draftOf, replyLock, resetDraftsForTests, sendReply } = await import('./abuse');

const NOTICE = 'c'.repeat(24);

beforeEach(() => {
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  resetDraftsForTests();
  // A success body without the stored owner message proves nothing: the reply stays held with its text.
  net.answer = { data: {} };
});

describe('sign-out drops the text of a held reply', () => {
  it('held reply: its text is gone after the purge', async () => {
    expect((await sendReply(NOTICE, 'Private reply text')).verdict).toBe('unknown');
    const [h] = heldAttempts(replyLock(NOTICE));
    expect(h).toBeDefined();
    expect(draftOf(h!.id)).toBe('Private reply text');
    runAuthPurge();
    expect(draftOf(h!.id)).toBeUndefined();
  });
});
