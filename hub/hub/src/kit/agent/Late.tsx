// Late: what is worth a word only when it lasts ("Sending…" under a message that is on its way). Over sooner, it was never there, and
// nothing around it moved.
import { useEffect, useState, type ReactNode } from 'react';

export const LATE_MS = 1500;

export function Late({ after = LATE_MS, children }: { after?: number; children: ReactNode }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setOn(true), after);
    return () => clearTimeout(id);
  }, [after]);
  return on ? <>{children}</> : null;
}
