// A ready-made Bot's page opens at its title. The list and this page are one page of the Hub, so the shell leaves the scroll
// alone between them, and the router then carries the list's place over to the new address: a card pressed far down the
// list opened the Bot in the middle of its page. The way back to the list keeps its place (the router's own memory).
import { hostEnv } from '@core';
import { useLiveLocation, useRouteRendered } from '@kit';
import { useLayoutEffect, useRef, type RefObject } from 'react';

/** Put the ref on something inside the page; `id` is the Bot shown. The terminal scrolls by its own rules. */
export function useOpensAtTop(id: string | undefined): RefObject<HTMLDivElement | null> {
  const inside = useRef<HTMLDivElement>(null);
  const live = useLiveLocation();
  const afterRoute = useRouteRendered();
  useLayoutEffect(() => {
    const scroller = id !== undefined && hostEnv().browserPage ? inside.current?.closest<HTMLElement>('main') : null;
    if (!scroller) return;
    const address = () => { const l = live(); return l.pathname + l.searchStr; };
    const opened = address();
    scroller.scrollTop = 0;
    // Once more after the router put the list's place there, and never again: the Add drawer that closes leads back to this
    // same address, and the person stays where they were.
    const stop = afterRoute(() => {
      stop();
      if (address() === opened) scroller.scrollTop = 0;
    });
    return stop;
  }, [id, live, afterRoute]);
  return inside;
}
