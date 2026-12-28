// Whose history entry this is. A tab keeps its entries over a sign-out, so the next person's Back leads into the addresses of
// the one before (a folder, a computer, a Bot in the hash). Each entry the Hub makes carries a short mark of its account in
// its own history state. On an entry with another account's mark only the page stays of the address, as at a change of the
// account in another tab (hubLifecycle.otherAccount), before the router reads it.
// An entry without a mark (an older Hub made it, or the person typed the address) gets the mark of the account shown.
import type { ParsedHistoryState } from '@tanstack/history';
import { readPage } from '@core/session';

const MARK = 'hubFor';

/** A short mark of the account shown (not its id); null without an account. */
export function accountMark(): string | null {
  let uid: string | null | undefined;
  try {
    uid = readPage()?.uid;
  } catch {
    return null; // storage refused: no session either
  }
  if (!uid) return null;
  let h = 0x811c9dc5;
  for (let i = 0; i < uid.length; i++) h = Math.imul(h ^ uid.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/** An entry's state as the router may see it. The router compares states: with the mark in it, the link of the page that is
 *  open would make a second entry at each press. */
export function withoutMark(state: unknown): ParsedHistoryState | undefined {
  if (typeof state !== 'object' || state === null) return undefined;
  const { [MARK]: _mark, ...rest } = state as Record<string, unknown>;
  return rest as unknown as ParsedHistoryState;
}

/**
 * Settles the entry the browser stands on, now and with each `settle` (a step to another entry), and marks each entry this
 * page writes until `stop`. Called before the router's history is made, which writes through the two functions set here.
 * The account is the one shown now: a sign-in in another tab doesn't make this page's entries the next person's.
 */
export function ownEntries(): { settle: () => void; stop: () => void } {
  const mark = accountMark();
  if (mark === null) return { settle: () => undefined, stop: () => undefined };

  // Written by the prototype's `replaceState`, as in kit/nav.web.tsx, so the router isn't told of a step. The router's place
  // number and keys stay: Back and Forward count on them.
  const settle = () => {
    const state = window.history.state as Record<string, unknown> | null;
    if (state?.[MARK] === mark) return;
    if (state?.[MARK] === undefined) {
      History.prototype.replaceState.call(window.history, { ...state, [MARK]: mark }, '');
      return;
    }
    const { pathname, search, hash } = window.location;
    const page = hash.replace(/^#\/*/, '').split(/[/?#]/)[0] ?? '';
    const kept = Object.fromEntries(['__TSR_index', '__TSR_key', 'key'].filter((k) => k in state).map((k) => [k, state[k]]));
    History.prototype.replaceState.call(window.history, { ...kept, [MARK]: mark }, '', pathname + search + (page ? `#/${page}` : ''));
  };
  settle();

  const { pushState, replaceState } = window.history;
  const marked = (write: typeof pushState): typeof pushState => (state: unknown, title, url) => {
    write.call(window.history, { ...(state as object | null), [MARK]: mark }, title, url);
  };
  window.history.pushState = marked(pushState);
  window.history.replaceState = marked(replaceState);
  return { settle, stop: () => { Object.assign(window.history, { pushState, replaceState }); } };
}
