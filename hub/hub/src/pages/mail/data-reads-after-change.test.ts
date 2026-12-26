// What each change reads again: every change
// that moves a count or the storage the usage read shows reads usage again, a change that retires addresses on a name
// reads the addresses again, Empty trash reads the mailboxes' storage, and resuming a forwarding address reads the rules
// whose pill says it is paused.
import { describe, expect, it } from 'vitest';
import { mailTable } from './data';

const reads = (k: string): readonly string[] => (mailTable.changes as Record<string, { reads?: readonly string[] }>)[k]?.reads ?? [];

describe('reads after a change', () => {
  it.each(['addressBurn', 'mailboxRemove', 'mailboxRestore', 'domainAdd', 'domainRemove', 'subdomainSet', 'subdomainRemove', 'hookAdd', 'hookRemove', 'destinationAdd', 'destinationRemove', 'trashEmpty'])(
    '%s reads usage again', (k) => {
      expect(reads(k)).toContain('usage');
    },
  );

  it.each(['domainRemove', 'subdomainSet', 'subdomainRemove'])('%s reads the addresses again', (k) => {
    expect(reads(k)).toContain('addresses');
  });

  it('Empty trash reads the mailboxes again (their storage)', () => {
    expect(reads('trashEmpty')).toEqual(expect.arrayContaining(['messages', 'mailbox', 'mailboxes', 'usage']));
  });

  it('resuming a forwarding address reads the forwarding rules again', () => {
    expect(reads('destinationResume')).toEqual(expect.arrayContaining(['destinations', 'fwdRules']));
  });
});

// A change whose answer got lost is settled by its own reads: its proof gets their answers in the order they are named.
describe('deleting or restoring a mailbox, its answer lost', () => {
  const ID = '7b0000000000000000000002';
  const proved = (k: 'mailboxRemove' | 'mailboxRestore', state: string): unknown => {
    const box = { id: ID, state };
    const answers: Record<string, readonly unknown[]> = { mailbox: [box], mailboxes: [{ items: [box], next: null }], usage: [{}] };
    const { proves } = (mailTable.changes as unknown as Record<string, { proves: (identity: unknown, answers: readonly (readonly unknown[])[]) => unknown }>)[k]!;
    return proves({ id: ID }, reads(k).map((r) => answers[r]!));
  };

  it('is known to have gone through once the mailbox shows it', () => {
    expect(proved('mailboxRemove', 'deleting')).toBe('applied');
    expect(proved('mailboxRestore', 'active')).toBe('applied');
  });

  it('stays unknown while the mailbox shows what it was', () => {
    expect(proved('mailboxRemove', 'active')).toBeUndefined();
    expect(proved('mailboxRestore', 'deleting')).toBeUndefined();
  });
});
