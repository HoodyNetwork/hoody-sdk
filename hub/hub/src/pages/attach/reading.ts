// Files that a window of the add menu reads for a message (From a computer…, Notes…, From a URL…), as its host follows them. A chosen
// file belongs to the chat it was chosen in: a host that names the ones that went into no message (a Bot's chat) is told when a read
// begins and when it is over, also when the window is taken away in the middle of it.
import { useEffect, useMemo, useRef } from 'react';

/** `names` begin to be read; `places`: where each lies on a computer ("<id>:<path>"), where the window knows. The answer is called when that
 *  is over; `gone`: the window was taken away before it was. */
export type OnReading = (names: readonly string[], places?: readonly string[]) => (gone?: boolean) => void;

/** One window's reads, one at a time. */
export function useReading(onReading: OnReading | undefined) {
  const over = useRef<((gone?: boolean) => void) | null>(null);
  const tell = useRef(onReading);
  tell.current = onReading;
  useEffect(() => () => { over.current?.(true); over.current = null; }, []);
  return useMemo(() => {
    const end = (): void => { over.current?.(); over.current = null; };
    return { begin: (names: readonly string[], places?: readonly string[]): void => { end(); over.current = tell.current?.(names, places) ?? null; }, end };
  }, []);
}
