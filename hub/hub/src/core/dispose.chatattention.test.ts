// A terminal session's dispose leaves no chat-attention state for the next session in the process: the notes of chats
// left running and the gates the observer found are forgotten with each dispose reason, as on a sign-out.
// The session reset forgets them too, so an account that ended on its own first ('account': another tab, an expiry,
// whose teardown keeps notes) leaves none behind a dispose that finds the account already ended.
import { describe, expect, it } from 'vitest';
import { attentionGates, chatNotes, noteLeftRunning, seedAttentionForTests, type AttentionGates } from './chat-attention';
import { disposeCoreSession, type DisposeReason } from './dispose';
import { endAccount } from './realm';
import { boot, UID } from './test/env';

describe('dispose forgets chat attention', () => {
  for (const reason of ['term-quit', 'term-abort', 'term-error'] as const satisfies readonly DisposeReason[]) {
    it(`${reason}: no note and no found gates survive`, async () => {
      // No account shown: the note lives in memory only (nothing saved to the session store), so what is read after the
      // dispose is what the memory kept.
      boot({ signedIn: false, identity: false });
      noteLeftRunning(UID, { computer: 'c1', realm: 'r1', sid: 's1' });
      seedAttentionForTests({ account: UID, computer: 'c1', gates: [] } as unknown as AttentionGates);
      expect(chatNotes(UID)).toHaveLength(1);
      expect(attentionGates()).not.toBeNull();
      await disposeCoreSession(reason);
      expect(chatNotes(UID)).toEqual([]);
      expect(attentionGates()).toBeNull();
    });
  }

  it('an account ended on its own first, then a dispose: nothing survives into the next session', async () => {
    boot({ signedIn: false, identity: false });
    noteLeftRunning(UID, { computer: 'c1', realm: 'r1', sid: 's1' });
    seedAttentionForTests({ account: UID, computer: 'c1', gates: [] } as unknown as AttentionGates);
    // The account's own end keeps the notes (they are keyed by account) and marks the account ended, so the dispose's
    // own end of the account does not run again.
    expect(endAccount('account')).toBe(true);
    expect(chatNotes(UID)).toHaveLength(1);
    await disposeCoreSession('term-quit');
    expect(chatNotes(UID)).toEqual([]);
    expect(attentionGates()).toBeNull();
    // The next session in the process starts with none, and keeps what it notes itself.
    boot({ signedIn: false, identity: false });
    expect(chatNotes(UID)).toEqual([]);
    noteLeftRunning(UID, { computer: 'c2', realm: 'r1', sid: 's2' });
    expect(chatNotes(UID).map((n) => n.sid)).toEqual(['s2']);
  });
});
