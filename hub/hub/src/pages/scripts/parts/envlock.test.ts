// Vitest: a secret value's Check keeps the env update's lock fields (with its scope), never the value, so core's completion of
// the confirmed update compares the same lock it held.
import { describe, expect, it } from 'vitest';
import { sourceTable } from '../data';
import { envLockVars } from './envlock.pure';

describe('env update: the variables its Check keeps', () => {
  const sent = { compId: 'c1', path: 'default/1/a.ts', scope: 'script', set: { API_TOKEN: 'v-secret' }, ifRevision: 'r1', opId: 'op-1' };
  const lockKey = sourceTable.changes.envUpdate.lockKey;

  it('give the same lock key as the send, scope included', () => {
    expect(lockKey(envLockVars(sent))).toEqual(lockKey(sent));
    expect(lockKey(envLockVars(sent))).toEqual({ path: 'default/1/a.ts', scope: 'script' });
  });

  it('never keep the value', () => {
    expect(JSON.stringify(envLockVars(sent))).not.toContain('v-secret');
  });
});
