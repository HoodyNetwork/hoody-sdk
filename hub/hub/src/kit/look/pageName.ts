// Who says a canvas page's name. CanvasPage writes it as a hidden h1; a page head (PageLead) inside it writes it for everyone to
// see, and then the hidden one goes: a screen reader hears the name once. Without a head (the Board's focus mode) it is back.
import { createContext, useContext, useLayoutEffect, useMemo, useState } from 'react';

/** Says "a visible name is here", and gives back how to take that back. */
export const PageNameContext = createContext<(() => () => void) | null>(null);

/** For the page: whether a visible head names it, and the value for its context. */
export function usePageNamed(): [boolean, () => () => void] {
  const [heads, setHeads] = useState(0);
  const claim = useMemo(() => () => {
    setHeads((n) => n + 1);
    return () => setHeads((n) => n - 1);
  }, []);
  return [heads > 0, claim];
}

/** For a page head: it names the page while it is drawn. */
export function useNamesPage(): void {
  const claim = useContext(PageNameContext);
  useLayoutEffect(() => claim?.(), [claim]);
}
