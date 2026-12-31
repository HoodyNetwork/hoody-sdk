// A file on its way to a new tab or the clipboard ends with what the page showed: at a lock, at sign-out, at a change of realm and as the
// page goes. It hangs on the read itself, not on the card it was pressed on: a card can be gone while its file is still being read.
import { capture, holdSecret, hostEnv, lockCount, locksByLeaving, onLockChange, type Ctx } from '@core';

export interface UntilLock {
  readonly signal: AbortSignal;
  /** The read has ended: nothing is listened for any more. */
  readonly done: () => void;
}

function shownNow(): Ctx | null {
  try { return capture(); } catch { return null; }
}

/** How soon the Hub is left for the tab a press opened: leaving it later is for something else. */
const TO_TAB_MS = 2000;

/** `onEnd`: once, as it ends early; never after `done`. `toTab`: the press has just opened a tab for the file. "Lock when I leave the app"
 *  locks the Hub as that tab comes to the front, and the file still arrives there; any other lock ends it, and so does leaving again. */
export function untilLock(onEnd?: () => void, toTab = false): UntilLock {
  const stop = new AbortController(), began = Date.now();
  let locks = lockCount();
  let left: 'not yet' | 'for the tab' | 'over' = toTab ? 'not yet' : 'over';
  const offs: (() => void)[] = [];
  const done = () => { for (const off of offs.splice(0)) off(); };
  const end = () => { if (stop.signal.aborted) return; done(); stop.abort(); onEnd?.(); };
  offs.push(hostEnv().onLifecycle('pagehide', end), onLockChange(() => {
    // An unlock, or only a changed record, is no lock.
    const n = lockCount();
    if (n === locks) return;
    locks = n;
    if (left === 'not yet') left = Date.now() - began <= TO_TAB_MS ? 'for the tab' : 'over';
    // While the person is in that tab the browser may tell of the leaving again (freeze).
    if (left === 'over' || !locksByLeaving()) end();
  }));
  if (toTab) offs.push(hostEnv().onVisibilityChange(() => { if (hostEnv().visible()) left = 'over'; }));
  // Core drops what is held in a context as that ends (kit/forms/wipe.ts listens the same way).
  const ctx = shownNow(), held = ctx ? holdSecret('wipe-signal', ctx) : null;
  if (held) offs.push(held.onDrop(end), () => held.drop());
  return { signal: stop.signal, done };
}
