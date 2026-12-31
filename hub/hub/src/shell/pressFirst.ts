// A pressed row of the menu marks itself, and that mark is on screen before its page is drawn. The link moves in the very event of the
// press, and a page change draws the whole frame: without a pause the browser shows the mark only together with the new page.

interface Waiting {
  go?: () => void;
  readonly then: () => void;
  readonly stop: () => void;
}
let waiting: Waiting | null = null;

/** Makes the move that still waits for its mark, if there is one: nothing pressed is lost, and moves keep their order. */
export function moveNow(): void {
  const was = waiting;
  waiting = null;
  if (!was) return;
  was.stop();
  was.go?.();
  requestAnimationFrame(was.then);
}

/** The next move of a link waits until the frame now being made is on screen. `then` runs a frame after it. */
export function showFirst(then: () => void): void {
  moveNow();
  // A tab nobody sees makes no frame.
  let timer = window.setTimeout(moveNow, 100);
  const frame = requestAnimationFrame(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(moveNow, 0);
  });
  waiting = { then, stop: () => { cancelAnimationFrame(frame); window.clearTimeout(timer); } };
}

/** A row was just marked and its move waits. */
export const marked = (): boolean => waiting !== null;

/** Every link of the Hub moves through here (app/pageRouter.tsx): at once, unless its row was just marked. */
export function moveMarked(go: () => void): void {
  if (waiting && !waiting.go) waiting.go = go;
  else {
    moveNow();
    go();
  }
}
