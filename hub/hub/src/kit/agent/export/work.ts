// The SDK and worker drain the same operations the page can pause between.
export function finishWork<T>(work: Generator<void, T>): T {
  let next = work.next();
  while (!next.done) next = work.next();
  return next.value;
}
