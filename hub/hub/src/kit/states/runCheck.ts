// runCheck: one press of a Check again that keeps its button busy until the read settles, however it ends: a value,
// a promise, a synchronous throw or a rejection. The check's own failure is its owner's to say (its outcome, a toast);
// here it only must not leave the button busy forever or surface as an unhandled rejection. Shared by both platforms.
export function runCheck(check: () => unknown, done: () => void): void {
  let r: unknown;
  try {
    r = check();
  } catch {
    done();
    return;
  }
  void Promise.resolve(r).then(done, done);
}
