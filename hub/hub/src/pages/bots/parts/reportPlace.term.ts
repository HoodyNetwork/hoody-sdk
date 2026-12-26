// The reader's place while a report opens or folds, in the terminal: the scroll box keeps its offset when lines are added under
// it, so the scroll needs no correction. The terminal lays out after the change, and the log can judge whether the reader is at
// its end only once that is done: `done` waits for that layout. The log's sizes are told in the middle of a layout
// (observeLogResize), so it runs right after the one that told.
import { observeLogResize } from './activityScroll';
import type * as Web from './reportPlace';

export const holdPlace: typeof Web.holdPlace = (col, _sc, change, _foot, done) => {
  let told = false;
  const stop = observeLogResize(col, () => {
    if (told) return;
    told = true;
    queueMicrotask(() => {
      stop?.();
      done();
    });
  });
  change();
  if (!stop) done();
};
