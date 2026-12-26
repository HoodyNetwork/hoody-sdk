// The reader's place while a task's report opens or folds in the Activity log. Opening adds lines under the ones being read, so
// the scroll stays as it is: the text goes on where the buttons stood. Folding takes lines away: while the card's start is on
// screen it stays there, and in a report read to its end the pressed buttons stay where they are. The terminal, which lays out
// later, has its own (reportPlace.term.ts).
import { flushSync } from 'react-dom';
import { visibleOf } from './activityScroll';

/** Runs `change` in the log's column `col`, which `sc` scrolls, with the place kept, then `done` once the new sizes are laid
 *  out. `foot`: on folding, the row of buttons that was pressed. */
export function holdPlace(col: HTMLElement, sc: HTMLElement, change: () => void, foot: HTMLElement | null, done: () => void): void {
  const top = sc.scrollTop;
  const at = foot?.getBoundingClientRect().top;
  flushSync(change);
  sc.scrollTop = top;
  const view = foot && visibleOf(col);
  const card = foot?.closest('li');
  if (foot && view && card && at !== undefined && card.getBoundingClientRect().top < view.top) sc.scrollTop += foot.getBoundingClientRect().top - at;
  done();
}
