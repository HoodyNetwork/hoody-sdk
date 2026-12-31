// The same composer and computer notices also run outside the page router.
import { createContext, useContext, useEffect, useRef } from 'react';

interface WindowRoute {
  name?: string;
  set: (name: string | undefined) => void;
}

export const BotWindows = createContext<WindowRoute | null>(null);

/** A location can close a confirmation with Back. Only the original press can arm it:
 * a URL carries neither a hold identity nor a file the person chose. */
export function useConfirmationAddress(name: string, armed: boolean, cancel: () => void) {
  const route = useContext(BotWindows);
  const visible = armed && (!route || route.name === name);
  const wasVisible = useRef(false);
  useEffect(() => {
    if (wasVisible.current && !visible) {
      if (armed) cancel();
      else if (route?.name === name) route.set(undefined);
    }
    wasVisible.current = visible;
  }, [armed, cancel, name, route, visible]);
  // A successful action may unmount its notice before the effect can remove the address.
  const finish = () => {
    wasVisible.current = false;
    if (route?.name === name) route.set(undefined);
  };
  return { visible, open: () => route?.set(name), finish };
}
