// The end of "Loading servers…" in the forms that place a computer (Get a computer, Copy). A read of the servers that never
// answers (the connection went away, the server stays silent) does not leave the form loading for good: after placeWait.ms the
// servers count as not read, and the form offers Try again (Where.tsx ServerReadError). An answer that comes later still shows.
import { useCallback, useEffect, useState } from 'react';
import { placeWait } from '../../data';

/** The page hands an opening drawer the servers it knows once its own wait of placeWait.ms is over: this one ends after it. */
const AFTER_MS = 1_000;

/** `loading`: the form shows that the servers load. `read` reads them again. */
export function useServersLate(loading: boolean, read: (() => unknown) | undefined): { late: boolean; retry: (() => void) | undefined } {
  const [late, setLate] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!loading) return undefined;
    const timer = setTimeout(() => setLate(true), placeWait.ms + AFTER_MS);
    return () => { clearTimeout(timer); setLate(false); };
  }, [loading, tries]);
  // Loading shows again, for as long once more.
  const again = useCallback(() => { setTries((n) => n + 1); void read?.(); }, [read]);
  return { late: loading && late, retry: read && again };
}
