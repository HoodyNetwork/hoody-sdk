// The filter "Unread" and the emails opened under it. The server answers that filter, so an email opened from the list
// is gone from its next answer: here it keeps its place, as read, until the person asks for another list (a filter, a
// folder, Refresh) or the email leaves the folder (`forget`).
import { keepOpened } from '@kit';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const NONE: ReadonlySet<string> = new Set();

/**
 * `rows` with the rows opened from this same list back on their places. `on`: whether the list leaves read rows out;
 * `list` names what was asked for (another one starts with nothing opened); `openId` the open row. `idOf` and `asRead`
 * must keep their identity while the list stays the same.
 */
export function useOpenedRows<T>(rows: readonly T[] | undefined, o: { on: boolean; list: string; openId: string | undefined; idOf: (row: T) => string; asRead: (row: T) => T }): {
  rows: readonly T[] | undefined;
  /** This row left the folder (or is unread again): it goes with the server's next answer. */
  forget: (id: string) => void;
  /** Start again with nothing opened but the row that is open now. */
  reset: () => void;
} {
  const { on, list, openId, idOf, asRead } = o;
  const [opened, setOpened] = useState<{ list: string; ids: ReadonlySet<string> }>({ list, ids: NONE });
  const ids = opened.list === list ? opened.ids : NONE;
  // The rows as last shown: where a row that is gone stood.
  const shown = useRef<{ list: string; rows: readonly T[] }>({ list, rows: [] });
  useEffect(() => {
    if (!on || openId === undefined) return;
    setOpened((x) => (x.list === list && x.ids.has(openId) ? x : { list, ids: new Set([...(x.list === list ? x.ids : []), openId]) }));
  }, [on, list, openId]);
  const out = useMemo(() => (on && rows && shown.current.list === list ? keepOpened(shown.current.rows, rows, ids, idOf, asRead) : rows), [on, rows, list, ids, idOf, asRead]);
  useEffect(() => {
    if (out) shown.current = { list, rows: out };
  }, [out, list]);
  const forget = useCallback((id: string) => setOpened((x) => (x.ids.has(id) ? { list: x.list, ids: new Set([...x.ids].filter((i) => i !== id)) } : x)), []);
  const reset = useCallback(() => setOpened({ list, ids: on && openId !== undefined ? new Set([openId]) : NONE }), [list, on, openId]);
  return { rows: out, forget, reset };
}
