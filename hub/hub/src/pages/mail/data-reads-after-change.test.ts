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
