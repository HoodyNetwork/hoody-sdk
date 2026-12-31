// The letter keys of a thing in a list: each action with a `key` runs from the row, line or tile that has the focus. A table does this by
// itself (DataTable); a list or tile drawn another way gives the same actions to rowKeys, so a letter does the same in every form.
import { jumpTakes } from '../jumpWait';
import { runMenuAction } from '../overlays/Menu.model';
import type { RowAction, RowActionEntry } from './DataTableActions';

/** What is read of a key press: React's own event, or the one a kit control hands on (it stops there unless told to go on). */
interface KeyPress {
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  repeat: boolean;
  target: EventTarget;
  currentTarget: EventTarget;
  preventDefault: () => void;
  continuePropagation?: () => void;
}

/** Runs the action of this key. True when the key is one of the actions' own, also while that action is off: passed on, the page's shortcut
 *  of the same letter would act on something else. A key held down is one press: its repeats run nothing. */
export function runRowKey(e: Pick<KeyPress, 'key' | 'repeat'>, entries: readonly RowActionEntry[]): boolean {
  const keyed = entries.filter((a): a is RowAction => a !== '-' && a.key === e.key);
  const hit = keyed.find((a) => !a.isDisabled);
  if (hit && !e.repeat) void runMenuAction(hit);
  return keyed.length > 0;
}

/** onKeyDown for the element that takes the focus for the whole thing (the line, or the link over a tile). A key pressed in something
 *  inside it, one with Ctrl, Alt or Meta, and the letter after `g` (it names a page to go to) are left alone. */
export function rowKeys(entries: () => readonly RowActionEntry[]): (e: KeyPress) => void {
  return (e) => {
    const own = e.target === e.currentTarget && !e.altKey && !e.ctrlKey && !e.metaKey && !jumpTakes(e.key);
    if (own && runRowKey(e, entries())) e.preventDefault();
    else e.continuePropagation?.();
  };
}
