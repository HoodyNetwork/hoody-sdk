// The arrow keys in the account menu. Its rows stand in two columns with tiles among them, and react-aria's menu takes a next row that
// stands higher on the screen for a list drawn upside down: Down went back up at the foot of the first column, and the second was never
// reached. So here Down and Up follow the reading order, and Left and Right go to what stands beside, in either writing direction.
import type { KeyboardEvent } from 'react';

const STEP: Readonly<Record<string, 1 | -1>> = { ArrowDown: 1, ArrowUp: -1 };
const SIDE: Readonly<Record<string, 1 | -1>> = { ArrowRight: 1, ArrowLeft: -1 };

/** The row to the right (1) or left (-1) of this one, at least partly at its height: the one nearest in height, then the nearest of
 *  those. None there: the focus stays. */
function beside(rows: readonly HTMLElement[], from: HTMLElement, side: 1 | -1): HTMLElement | undefined {
  const a = from.getBoundingClientRect();
  let best: { row: HTMLElement; far: number } | undefined;
  for (const row of rows) {
    const b = row.getBoundingClientRect();
    const across = side === 1 ? b.left - a.right : a.left - b.right;
    if (row === from || across < -1 || b.top >= a.bottom || b.bottom <= a.top) continue;
    const far = Math.abs(b.top + b.height / 2 - a.top - a.height / 2) * 100 + across;
    if (!best || far < best.far) best = { row, far };
  }
  return best?.row;
}

/** For `onKeyDownCapture` around the menu. Any other key, or one with Ctrl, Alt, Shift or Cmd, stays the menu's own. */
export function rowKeys(e: KeyboardEvent<HTMLElement>): void {
  const step = STEP[e.key], side = SIDE[e.key];
  if ((!step && !side) || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
  const rows = [...e.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])')];
  const at = rows.findIndex((row) => row === e.target);
  if (at < 0) return;
  const next = step ? rows[(at + step + rows.length) % rows.length] : beside(rows, rows[at]!, side!);
  e.preventDefault();
  e.stopPropagation();
  next?.focus();
}
