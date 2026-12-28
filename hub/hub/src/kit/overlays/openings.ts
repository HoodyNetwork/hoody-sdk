// Which opening of a form kept in the address (`?new=mailbox`) the address shows now. A form's late answer asks this before
// it closes anything. Counted from the address itself, for the whole Hub and not for one hook: the opener and the closer of a
// form are often different components, and an open form may be drawn anew (narrow to wide) without being another opening.
import type { AnyRouter } from '@tanstack/react-router';

interface Book {
  /** The page's path and the parameter's value now. */
  at: string;
  /** Raised each time one of the two changes. */
  n: number;
  /** The number of the latest opening of each path and value. */
  readonly last: Map<string, number>;
}

export interface Openings {
  /** The number of the latest opening of this value on this page; 0 when there was none. */
  numberOf: (param: string, path: string, value: string | undefined) => number;
  /** Whether the opening with this number is the one in the address now. */
  isNow: (param: string, n: number) => boolean;
  /** Calls `fn` when a number changed; returns the stop. */
  subscribe: (fn: () => void) => () => void;
}

const placeOf = (path: string, value: string): string => `${path}\n${value}`;

const byHistory = new WeakMap<object, Openings>();

/** The openings of this router's address: one count for its whole life. */
export function openingsOf(router: AnyRouter): Openings {
  const { history } = router;
  const known = byHistory.get(history);
  if (known) return known;
  const books = new Map<string, Book>();
  const heard = new Set<() => void>();
  const read = () => router.parseLocation(history.location);
  const turn = (b: Book, l: ReturnType<typeof read>, param: string): boolean => {
    const value = (l.search as Record<string, string | undefined>)[param];
    const at = placeOf(l.pathname, value ?? '');
    if (at === b.at) return false;
    b.at = at;
    b.n++;
    if (value) b.last.set(at, b.n);
    return true;
  };
  const bookOf = (param: string): Book => {
    const have = books.get(param);
    if (have) return have;
    const b: Book = { at: '', n: 0, last: new Map() };
    turn(b, read(), param);
    books.set(param, b);
    return b;
  };
  history.subscribe(() => {
    const l = read();
    let moved = false;
    for (const [param, b] of books) moved = turn(b, l, param) || moved;
    if (moved) for (const fn of [...heard]) fn();
  });
  const openings: Openings = {
    numberOf: (param, path, value) => (value ? (bookOf(param).last.get(placeOf(path, value)) ?? 0) : 0),
    isNow: (param, n) => n > 0 && bookOf(param).n === n,
    subscribe: (fn) => {
      heard.add(fn);
      return () => { heard.delete(fn); };
    },
  };
  byHistory.set(history, openings);
  return openings;
}
