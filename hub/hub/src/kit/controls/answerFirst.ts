// useAnswerFirst: a tab or a switch shows the choice at once, and what the choice changes is drawn right after. A choice that lives in
// the address draws the whole page in one piece before anything can be painted: on a slow computer the pressed tab stood unchanged
// for more than a second. The choice is drawn first by the control alone, then handed on from a background render, which the browser
// starts once that picture stands.
// Only for a choice of what is shown: never for a form's value, which the next press may already send.
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useRef, useState } from 'react';

/** How long a choice that was handed on may take to come back as the value. After that the control shows the value it has: the change was refused
 *  (a question about unsaved changes). */
const COMES_BACK_MS = 400;

/** `[shown, choose]`: what the control draws as chosen, and what a press calls. `on` false: the value and the call as they are. */
export function useAnswerFirst<V>(value: V, onChange: (next: V) => void, on = true): [V, (next: V) => void] {
  const [coming, setComing] = useState<{ readonly to: V } | null>(null);
  const work = useDeferredValue(coming);
  const change = useRef(onChange);
  useLayoutEffect(() => { change.current = onChange; });
  const handedOn = useRef<{ readonly to: V } | null>(null);
  useEffect(() => {
    // A second press before the first was handed on takes its place. Gone before it was handed on: the page was left, nothing changes.
    if (!work || work !== coming) return undefined;
    // Back to the open one before anything was handed on: nothing changed, so nothing is called (a `push` would add a step to Back).
    if (handedOn.current !== work && (handedOn.current || !Object.is(value, work.to))) {
      handedOn.current = work;
      change.current(work.to);
    }
    const end = () => {
      handedOn.current = null;
      setComing((c) => (c === work ? null : c));
    };
    if (Object.is(value, work.to)) { end(); return undefined; }
    const id = setTimeout(end, COMES_BACK_MS);
    return () => clearTimeout(id);
  }, [work, coming, value]);
  const choose = useCallback((next: V) => { if (on) setComing({ to: next }); else change.current(next); }, [on]);
  return [on && coming ? coming.to : value, choose];
}
