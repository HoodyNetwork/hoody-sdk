// A full conversation and what stands beside it (Details or the Feed) need the space of the list of Bots at intermediate
// desktop widths: the pane folds the list away (`list=0` in the address) and gives back only a list it folded itself. The
// header's list control stays independent: somebody who opens the list while the panel stands closes the panel.
//
// The address follows a moment after it was asked for, and the page draws in between (any new location of the page draws it
// anew, a return from another page more than once). A list still open then was not opened by anybody: only one that was seen
// folded first was.
import { useLayoutEffect, useRef } from 'react';

export interface FoldList {
  /** Whether this place folds the list at all (the browser's page). */
  on: boolean;
  /** Something stands beside the conversation. */
  besides: boolean;
  /** The Bot is there, so the panel is drawn. */
  ready: boolean;
  /** The address's `list`: '0' while the list is folded. */
  list: string | undefined;
  setList: (value: string | undefined) => void;
  /** Closes what stands beside the conversation. */
  close: () => void;
  /** Whether the pane has too little width for both. */
  tight: () => boolean;
}

export function useFoldedList({ on, besides, ready, list, setList, close, tight }: FoldList): void {
  // 'asked': the address was told to fold it and does not say so yet. 'folded': it said so.
  const mine = useRef<'asked' | 'folded' | null>(null);
  // The page was kept behind another one (its effects end on the hide and run again when it shows): a link that brings the
  // reader back with the list in it is a new address, not somebody opening the list.
  const wasAway = useRef(false);
  useLayoutEffect(() => () => { wasAway.current = true; }, []);
  useLayoutEffect(() => {
    if (wasAway.current && list !== '0') mine.current = null;
    wasAway.current = false;
    if (!on) return;
    if (mine.current === 'asked' && list === '0') mine.current = 'folded';
    if (!besides) {
      // Closed before the address folded the list: it is given back once it does.
      if (mine.current === 'asked') return;
      if (mine.current === 'folded' && list === '0') setList(undefined);
      mine.current = null;
      return;
    }
    if (mine.current === 'folded' && list !== '0') {
      // Explicitly showing the list while the panel owns its space.
      mine.current = null;
      close();
      return;
    }
    if (ready && list !== '0' && tight()) {
      mine.current = 'asked';
      setList('0');
    }
  }, [on, besides, ready, list, setList, close, tight]);
}
