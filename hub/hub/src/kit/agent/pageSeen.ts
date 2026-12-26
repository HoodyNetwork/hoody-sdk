// pageSeen: whether the page is in sight (the host env's word: a terminal session always is). What only moves for the eye, a clock
// that ticks or pixels that walk, stops while it is not.
import { useEffect, useState } from 'react';
import { hostEnv } from '@core';

/** Whether the page is in sight, followed only while `on`. */
export function usePageSeen(on = true): boolean {
  const [seen, setSeen] = useState(() => hostEnv().visible());
  useEffect(() => {
    if (!on) return undefined;
    const look = () => setSeen(hostEnv().visible());
    look();
    return hostEnv().onVisibilityChange(look);
  }, [on]);
  return seen;
}
