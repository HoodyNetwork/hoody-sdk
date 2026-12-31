// The chat list's coverage line ("Some chats may not be shown") stands under the list and takes its height from the rows'
// scroller, so its arrival could cut the open chat's row off at the bottom. When the line arrives and the open row was wholly
// in view until then, the list scrolls by just what the line took from the row. A row the person had scrolled away from (or
// already half out of view) is left where it is, and nothing moves while the line stays or when it goes.
import { hostEnv } from '@core';
import { useLayoutEffect, useRef } from 'react';

/** The open row and the box that scrolls it (the nearest one around it that scrolls up and down), or null. */
function openRowIn(rowId: string): { row: HTMLElement; box: HTMLElement } | null {
  // Its rows can be ticked, so aria-selected is the tick and aria-current the open row (kit DataTable).
  const row = document.querySelector<HTMLElement>(`#hub-main [data-row-id="${CSS.escape(rowId)}"][aria-current="true"]`);
  for (let el = row?.parentElement ?? null; el && el.id !== 'hub-main'; el = el.parentElement) {
    const y = getComputedStyle(el).overflowY;
    if (y === 'auto' || y === 'scroll') return { row: row!, box: el };
  }
  return null;
}

/** `rowId`: the open chat's row ('' while none is drawn open). `line`: whether the line under the list is drawn. */
export function useOpenRowKept(rowId: string, line: boolean): void {
  // The scroller's height at the last commit without the line.
  const free = useRef(0);
  const was = useRef(line);
  useLayoutEffect(() => {
    const arrived = line && !was.current;
    was.current = line;
    // No document (the terminal build): its list follows the open row by itself.
    if (hostEnv().browserPage !== true || !rowId || (line && !arrived)) return;
    const at = openRowIn(rowId);
    if (!at) return;
    if (!line) { free.current = at.box.clientHeight; return; }
    const top = at.box.getBoundingClientRect().top;
    const end = at.row.getBoundingClientRect().bottom - top;
    const cut = end - at.box.clientHeight;
    // Wholly in view before the line came (a row's border and rounding may stand up to 2 px over), and cut by it now.
    if (cut > 0 && end <= free.current + 2) at.box.scrollTop += Math.ceil(cut);
  });
}
