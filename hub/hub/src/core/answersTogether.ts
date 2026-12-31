// answersTogether.ts: how soon an answer is drawn (the scheduler of TanStack's notifyManager; query.ts sets it).
//
// Contract:
//   - Each answer of a read tells its readers, and they draw. In a large account the Hub reads hundreds of computers one by one, again
//     and again (a Bot list each, every 30 seconds), and one drawing of a page with hundreds of rows takes 20 to 100 ms: drawn one by
//     one, the browser does nothing else and no press gets through.
//   - So after a drawing of SLOW_MS or more, what arrives is held for REST times as long, MOST_MS at most, and then drawn together. The
//     order of the answers stays, and none is left out.
//   - MOST_MS is short because answers come in chains (the list, what it asks for, the window that waits for that): each link waits anew.
//   - Where a drawing is quick (a usual account), nothing is held: every answer is told in the next task, as TanStack does by itself.
//     Quick is less than half a frame: drawings of 20 ms each, 50 a second, fill the browser as well as slow ones do.
//   - Nor is anything held while the Hub holds few reads (`many`): there are not enough answers to fill the browser, and one slow
//     drawing on a slow computer would only make the next answer late.
//   - It holds the telling only. The cache has each answer at once, and a press or a typed letter draws as before.
//   - Each answer sets a timer of its own, as with TanStack, and the first to fire tells all that wait: one shared timer would stop
//     every answer of the Hub if it were lost (a test that changes the clock takes the timers along).
export const SLOW_MS = 8;
export const REST = 4;
export const MOST_MS = 250;

/** So many reads in the cache are many. A usual account (8 computers) holds about 50 on Home, one with 500 computers 900. */
export const MANY_READS = 150;

/** `many`: whether the Hub holds many reads now; asked only after a slow drawing. */
export function answersTogether(now: () => number = () => performance.now(), many: () => boolean = () => true): (tell: () => void) => void {
  let waiting: (() => void)[] = [];
  let free = 0;
  const left = (): number => {
    const ms = free - now();
    // More than the longest rest left: the clock was set back.
    return ms > MOST_MS + 1 ? 0 : Math.max(0, ms);
  };
  const run = () => {
    if (!waiting.length) return;
    // A slow drawing came after this timer was set.
    const rest = left();
    if (rest > 0) { setTimeout(run, rest); return; }
    const all = waiting;
    waiting = [];
    const start = now();
    try {
      for (let tell = all.shift(); tell; tell = all.shift()) tell();
    } finally {
      // One that throws keeps none of the others from being told.
      if (all.length) { waiting = [...all, ...waiting]; setTimeout(run, 0); }
      // React draws what was told in a microtask of its own, asked for before this one.
      queueMicrotask(() => {
        const end = now(), took = end - start;
        free = took >= SLOW_MS && many() ? end + Math.min(MOST_MS, took * REST) : 0;
      });
    }
  };
  return (tell) => { waiting.push(tell); setTimeout(run, left()); };
}
