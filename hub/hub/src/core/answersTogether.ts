// answersTogether.ts: how soon an answer is drawn (the scheduler of TanStack's notifyManager; query.ts sets it).
//
// Contract:
//   - Each answer of a read tells its readers, and they draw. In a large account the Hub reads hundreds of computers one by one, again
//     and again (a Bot list each, every 30 seconds), and one drawing of a page with hundreds of rows takes 20 to 100 ms, on a phone
//     half a second: drawn one by one, the browser does nothing else and no press gets through.
//   - So after a drawing of SLOW_MS or more, what arrives is held and then drawn together. The order of the answers stays, and none is
//     left out. How long it is held depends on who waits for it:
//       somebody does (`asked`): REST times as long as the drawing took, MOST_MS at most. That is short because answers come in chains
//       (the list, what it asks for, the window that waits for that): each link waits anew.
//       nobody does: MOST_MS at least, and IDLE_REST times as long as the drawing took, LONGEST_MS at most. So the browser is free for
//       two thirds of the time, however slow the device is, and the next press finds it free.
//   - Somebody waits for ASKED_MS after each press or key, and after the Hub was opened; from the call of a page until it stands; and
//     for what such a press asked for, whenever its answer comes (query.ts): that holds until this answer is told, however long the
//     drawing before it took, and for what it asks for in turn; and for what is new of a computer that starts, stops, restarts or is
//     being made, also in a poll (server-refresh.ts awaitComputers). The shell says when a person acts (personActs); where no shell
//     says it, somebody always waits.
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
export const IDLE_REST = 2;
export const LONGEST_MS = 2_000;
export const ASKED_MS = 4_000;
/** A page that was called is waited for so long at most: one that does not come is not waited for for good. */
export const CALLED_MS = 30_000;

/** So many reads in the cache are many. A usual account (8 computers) holds about 50 on Home, one with 500 computers 900. */
export const MANY_READS = 150;

const clock = () => performance.now();
/** Until when a person waits for whatever is asked now. */
let actsUntil = Infinity;
/** A page was called that does not stand yet: until when it is waited for. */
let callsUntil = -Infinity;
/** An answer somebody waits for is here and not told yet. */
let owed = false;
/** Such an answer was told: until when what it asks for in turn is waited for too. */
let chainUntil = -Infinity;
/** A person pressed something or typed, or the Hub was opened. */
export function personActs(): void { actsUntil = clock() + ASKED_MS; }
let pressedAt = -Infinity;
/** A press or a key: besides, what nobody waits for begins nothing in the next moment (newVersion.ts). */
export function personPresses(): void { pressedAt = clock(); personActs(); }
/** How long ago the last one was. A clock that begins anew (a test's) knows of none. */
export const sincePress = (): number => { const ms = clock() - pressedAt; return ms < 0 ? Infinity : ms; };
/** Something a person did is done, or the page they called stands, perhaps long after the press: what is read for it now is waited for. */
export function personGoesOn(): void { callsUntil = -Infinity; actsUntil = Math.max(actsUntil, clock() + ASKED_MS); }
/** A person called another page. */
export function personCalls(): void { callsUntil = clock() + CALLED_MS; }
/** An answer somebody waits for is here: until it is told, and not for some time only, nothing is held longer than it may be. */
export function personAnswered(): void { owed = true; }
export const personActed = (): boolean => clock() < Math.max(actsUntil, callsUntil);
export const personWaits = (): boolean => owed || personActed() || clock() < chainUntil;

/** `many`: whether the Hub holds many reads now; asked only after a slow drawing. `asked`: whether somebody waits for what arrives now. */
export function answersTogether(now: () => number = clock, many: () => boolean = () => true, asked: () => boolean = () => true): (tell: () => void) => void {
  let waiting: (() => void)[] = [];
  // The last drawing that answers have to rest from: when it ended and how long it took.
  let last = { end: 0, took: 0 };
  const left = (): number => {
    if (!last.took) return 0;
    const rest = asked() ? Math.min(MOST_MS, last.took * REST) : Math.min(LONGEST_MS, Math.max(MOST_MS, last.took * IDLE_REST));
    const ms = last.end + rest - now();
    // More than the whole rest left: the clock was set back.
    return ms > rest + 1 ? 0 : Math.max(0, ms);
  };
  const run = () => {
    if (!waiting.length) return;
    // A slow drawing came after this timer was set, or nobody waits any more.
    const rest = left();
    if (rest > 0) { setTimeout(run, rest); return; }
    const all = waiting;
    waiting = [];
    // What is asked for while the awaited answer is drawn, and right after it, is its next link.
    const awaited = owed;
    if (awaited) { owed = false; chainUntil = Infinity; }
    const start = now();
    try {
      for (let tell = all.shift(); tell; tell = all.shift()) tell();
    } finally {
      // One that throws keeps none of the others from being told.
      if (all.length) { waiting = [...all, ...waiting]; setTimeout(run, 0); }
      // React draws what was told in a microtask of its own, asked for before this one.
      queueMicrotask(() => {
        if (awaited) chainUntil = clock() + LONGEST_MS;
        const end = now(), took = end - start;
        last = { end, took: took >= SLOW_MS && many() ? took : 0 };
      });
    }
  };
  return (tell) => { waiting.push(tell); setTimeout(run, left()); };
}
