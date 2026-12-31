// The windows money moves through (windows.tsx) come when the page stands, all in one file, or at once when the address opens one.
// A press that comes before them is answered on its own button, which is busy until they are there.
//   const opens = useOpensWindow();
//   <Button busy={opens.busy} onPress={() => opens.go(openHref(…))}>
import { lazyPanel, useGo, useSearch } from '@kit';
import { useEffect, useState } from 'react';

const loadWindows = () => import('./windows');
export const CheckoutDrawer = lazyPanel(loadWindows, 'CheckoutDrawer');
export const ExtendDialog = lazyPanel(loadWindows, 'ExtendDialog');
export const FundsDrawer = lazyPanel(loadWindows, 'FundsDrawer');
export const GetServer = lazyPanel(loadWindows, 'GetServer');
export const TermSwitchDialog = lazyPanel(loadWindows, 'TermSwitchDialog');
const WINDOWS = [CheckoutDrawer, ExtendDialog, FundsDrawer, GetServer, TermSwitchDialog];

let there = false;
/** Resolves once every window can be drawn. A failed load is tried again by the next call. */
export const windowsLoad = (): Promise<void> => Promise.all(WINDOWS.map((x) => x.preload())).then(() => { there = true; });

/** For a button that opens one of the windows. `busy`: it was pressed and the window's code is still on its way; no longer once
 *  that failed (the page says so in a drawer) or once the person went back from the window's address. */
export function useOpensWindow(): { busy: boolean; go: (href: string) => void } {
  const go = useGo();
  const q = useSearch();
  const [busy, setBusy] = useState(false);
  const asked = !!q.get || !!q.checkout || q.sheet === 'funds';
  useEffect(() => { if (!asked) setBusy(false); }, [asked]);
  useEffect(() => {
    if (!busy) return undefined;
    let mounted = true;
    const end = () => { if (mounted) setBusy(false); };
    windowsLoad().then(end, end);
    return () => { mounted = false; };
  }, [busy]);
  return { busy, go: (href) => { if (!there) setBusy(true); go(href); } };
}
