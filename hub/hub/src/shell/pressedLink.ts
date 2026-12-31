// The row of the menu, or the area of the phone's lower bar, that was pressed a moment ago, until its page is the open one.
import { useCallback, useLayoutEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import type { PressEvent } from 'react-aria-components';
import { useHiddenNow, useLiveRoute } from '@kit/nav';
import { marked, moveNow, showFirst } from './pressFirst';

export type PressLink = (href: string, event: PressEvent) => void;

/** React Aria runs onPress before it asks the router to follow the link. Paint just the
 *  selection here, leaving the link, browser modifiers and navigation guards in charge. */
export function usePressedLink(path: string, serverCurrent: boolean, onNavigate?: () => void) {
  const liveRoute = useLiveRoute();
  const hidden = useHiddenNow();
  const [pressed, setPressed] = useState<{ href: string } | null>(null);

  // Hand back to the real route before paint, including Billing's same-path tab switches.
  // Not when the route that arrives is the one of the press before: the row pressed last keeps its mark.
  useLayoutEffect(() => { if (!marked()) setPressed(null); }, [path, serverCurrent]);

  const press = useCallback<PressLink>((href, event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || hidden()) return;
    moveNow();
    const from = liveRoute();
    const intent = { href };
    // The link moves once the mark is on screen, and history moves before the new page renders. If it stayed put the navigation
    // was held, cancelled or to the same page; anywhere else, a step back came between. A later press owns its own selection.
    showFirst(() => {
      const now = liveRoute();
      if (now === from || now !== href.split(/[?#]/)[0]) setPressed((latest) => latest === intent ? null : latest);
    });
    flushSync(() => setPressed(intent));
    onNavigate?.();
  }, [hidden, liveRoute, onNavigate]);
  return { pressed: pressed?.href, press };
}
