// The one store behind the chat actions' attempt records (close, delete, rename, trim: closeAttempts.ts, deleteAttempts.ts,
// renameAttempts.ts, trimAttempts.ts keep each action's record type and the tab's own store). One record per chat key, outside
// the dialog and the render, so Check again and a menu mounted again find it; every change is published (subscribe/version).
// Every settle is identity-checked: a call made with a record the store no longer holds (settled, dropped or replaced) changes
// nothing, neither that old object nor the current record, and publishes nothing.

/** What every action's record has: its chat key, its phase and, once failed, why. */
export interface AttemptRecord {
  readonly key: string;
  phase: string;
  failure?: string;
}

export interface AttemptStore<A extends AttemptRecord> {
  /** The live record (sending or unknown) for a key. */
  get(key: string): A | undefined;
  set(a: A): void;
  /** Ends the record with a final phase. Only the record itself can end: a late settle of a replaced attempt does nothing. */
  end(a: A, phase: 'done' | 'failed', failure?: A['failure']): void;
  /** Turns the record from sending to unknown (publishes, so a newer note on it shows). */
  lost(a: A): void;
  /** Stop tracking: removes the record while it is this unknown one (nothing is sent). False when it is not (settled, or another). */
  drop(a: A): boolean;
  subscribe(fn: () => void): () => void;
  /** Changes with every publish (a useSyncExternalStore snapshot). */
  version(): number;
}

export function createAttemptStore<A extends AttemptRecord>(): AttemptStore<A> {
  const m = new Map<string, A>();
  const subs = new Set<() => void>();
  let v = 0;
  const publish = () => { v++; for (const f of [...subs]) { try { f(); } catch { /* the subscriber's */ } } };
  const mine = (a: A) => m.get(a.key) === a;
  return {
    get: (k) => m.get(k),
    set: (a) => { m.set(a.key, a); publish(); },
    end: (a, phase, failure) => {
      if (!mine(a)) return;
      m.delete(a.key);
      const r: AttemptRecord = a;
      r.phase = phase;
      if (failure) r.failure = failure;
      publish();
    },
    lost: (a) => { if (mine(a)) { (a as AttemptRecord).phase = 'unknown'; publish(); } },
    drop: (a) => {
      if (!mine(a) || a.phase !== 'unknown') return false;
      m.delete(a.key);
      (a as AttemptRecord).phase = 'dropped';
      publish();
      return true;
    },
    subscribe: (f) => { subs.add(f); return () => { subs.delete(f); }; },
    version: () => v,
  };
}
