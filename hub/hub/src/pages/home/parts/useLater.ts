import { useEffect, useState } from 'react';

/** True once the lists stand and the browser has nothing to do: what the first look does not need is loaded then. */
export function useLater(ready: boolean): boolean {
  const [later, setLater] = useState(false);
  useEffect(() => {
    if (!ready || later) return undefined;
    if (typeof requestIdleCallback !== 'function') { const id = setTimeout(() => setLater(true), 300); return () => clearTimeout(id); }
    const id = requestIdleCallback(() => setLater(true), { timeout: 2_000 });
    return () => cancelIdleCallback(id);
  }, [ready, later]);
  return later;
}
