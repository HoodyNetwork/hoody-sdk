// The focus on the way back from an app's own view (Escape in the terminal), taken once: by the button that stands there as the tile
// or the row is first drawn. A button of another kind in its place later (Show becomes Start again) is a new one and takes nothing.
import { useRef, useState } from 'react';

/** `asked`: whether this place is the one to focus, read at its first drawing only. Give the answer the kind of button drawn. */
export function useFocusOnce(asked: boolean): (kind: string) => { autoFocus?: true } {
  const [takes] = useState(asked);
  const first = useRef<string | null>(null);
  const over = useRef(false);
  return (kind) => {
    if (!takes || over.current) return {};
    first.current ??= kind;
    if (first.current !== kind) over.current = true;
    return over.current ? {} : { autoFocus: true };
  };
}
