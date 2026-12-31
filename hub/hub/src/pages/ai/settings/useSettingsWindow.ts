import { useSearchParam, useWindow, type RowActionEntry } from '@kit';
import { useEffect, useRef } from 'react';

/** A link opens the same form as its button once the place can be read. Keep the captured
 *  scope and revision in the dialog through review, even if its list refreshes. */
export function useSettingsWindow(name: string, shown: boolean, ready: boolean, enter: () => void, leave: () => void) {
  const [requested, setRequested] = useWindow(name);
  const entered = useRef(false);
  useEffect(() => {
    if (!requested) {
      if (entered.current && shown) leave();
      entered.current = false;
    } else if (shown) {
      entered.current = true;
    } else if (entered.current) {
      setRequested(false);
    } else if (ready) {
      enter();
    }
  }, [requested, shown, ready, enter, leave, setRequested]);
  return () => { if (ready) setRequested(true); };
}

/** Only the listed dialog launchers can be reached by address. Never dispatch a table
 *  command such as Activate, Turn off or Toggle from a link. A selection must be unique. */
export function useRowWindows<R>(
  prefix: string, windows: readonly string[], rows: readonly R[], key: (row: R) => string | null,
  actions: (row: R) => readonly RowActionEntry[], shown: boolean, leave: () => void,
) {
  const [win, setWin] = useSearchParam('win');
  const id = windows.find((action) => typeof win === 'string' && win.startsWith(`${prefix}-${action}.`));
  const selected = id && win ? win.slice(prefix.length + id.length + 2) : null;
  const entered = useRef<string | null>(null);
  useEffect(() => {
    if (entered.current !== null) {
      if (win !== entered.current) {
        entered.current = null;
        if (shown) leave();
      } else if (!shown) {
        setWin(undefined, { replace: true, keepScroll: true });
      }
      return;
    }
    if (!id || !selected || !win) return;
    if (shown) {
      entered.current = win;
      return;
    }
    const matches = rows.filter((row) => key(row) === selected);
    if (matches.length !== 1) return;
    const item = actions(matches[0]!).find((entry) => entry !== '-' && entry.id === id);
    if (item && item !== '-' && !item.isDisabled) item.onAction();
  }, [win, id, selected, rows, key, actions, shown, leave, setWin]);

  const counts = new Map<string, number>();
  for (const row of rows) {
    const name = key(row);
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return (row: R): readonly RowActionEntry[] => {
    const selectedKey = key(row);
    if (!selectedKey || counts.get(selectedKey) !== 1) return actions(row);
    return actions(row).map((item) => item === '-' || !windows.includes(item.id) ? item : {
      ...item, onAction: () => {
        if (item.isDisabled) return;
        item.onAction();
        setWin(`${prefix}-${item.id}.${selectedKey}`, { keepScroll: true });
      },
    });
  };
}
