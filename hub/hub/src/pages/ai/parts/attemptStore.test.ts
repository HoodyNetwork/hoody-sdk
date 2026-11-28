// The chat actions' one attempt store: every settle is identity-checked, so a late answer for a
// record the store no longer holds changes neither that old object nor the current record and publishes nothing; the
// four action stores are this store.
import { describe, expect, it, vi } from 'vitest';
import { createAttemptStore, type AttemptRecord } from './attemptStore';
import { createCloseAttempts } from './closeAttempts';
import { createDeleteAttempts } from './deleteAttempts';
import { createRenameAttempts } from './renameAttempts';
import { createTrimAttempts } from './trimAttempts';

const rec = (key: string): AttemptRecord => ({ key, phase: 'sending' });

describe('the attempt store', () => {
  it('ending a replaced record changes nothing: the current one, the old object and the version stay', () => {
    const s = createAttemptStore<AttemptRecord>();
    const old = rec('k');
    s.set(old);
    s.lost(old);
    expect(s.drop(old)).toBe(true);
    const cur = rec('k');
    s.set(cur);
    const fn = vi.fn();
    s.subscribe(fn);
    const v = s.version();
    s.end(old, 'failed', 'refused');
    s.lost(old);
    expect(s.get('k')).toBe(cur);
    expect(cur.phase).toBe('sending');
    expect(old).toEqual({ key: 'k', phase: 'dropped' });
    expect(s.version()).toBe(v);
    expect(fn).not.toHaveBeenCalled();
  });
  it('the record itself settles: sending → unknown → failed, published each time, then gone', () => {
    const s = createAttemptStore<AttemptRecord>();
    const a = rec('k');
    s.set(a);
    const v0 = s.version();
    s.lost(a);
    expect(a.phase).toBe('unknown');
    s.end(a, 'failed', 'gone');
    expect(a).toEqual({ key: 'k', phase: 'failed', failure: 'gone' });
    expect(s.get('k')).toBeUndefined();
    expect(s.version()).toBe(v0 + 2);
  });
  it('drop (rename\'s Stop tracking) only takes this unknown record', () => {
    const s = createAttemptStore<AttemptRecord>();
    const a = rec('k');
    s.set(a);
    expect(s.drop(a)).toBe(false);
    s.lost(a);
    expect(s.drop(rec('k'))).toBe(false);
    expect(s.drop(a)).toBe(true);
    expect(s.get('k')).toBeUndefined();
  });
  it('close, delete, rename and trim keep the same identity-checked end', () => {
    for (const make of [createCloseAttempts, createDeleteAttempts, createRenameAttempts, createTrimAttempts]) {
      const s = make() as unknown as ReturnType<typeof createAttemptStore<AttemptRecord>>;
      const a = rec('k'), b = rec('k');
      s.set(a);
      s.set(b);
      s.end(a, 'done');
      expect(s.get('k')).toBe(b);
      expect(a.phase).toBe('sending');
    }
  });
});
