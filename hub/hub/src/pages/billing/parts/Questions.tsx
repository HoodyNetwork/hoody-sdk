import { useSearchParam } from '@kit';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';

/** One question's place in the address. Closing takes the place of the entry that showed it, so the browser's Back never
 *  lands on a question that was cancelled. */
function useAddress(name: string): [boolean, (open: boolean) => void] {
  const [win, setWin] = useSearchParam('win');
  const set = useCallback((open: boolean) => (open ? setWin(name) : setWin(undefined, { gone: true, replace: true })), [name, setWin]);
  return [win === name, set];
}

// A question can live in the page banner or inside a drawer. Keep their
// addresses distinct even when both are showing the same pending payment.
function useQuestions() {
  return {
    'billing-resend-checkout': useAddress('resend-checkout'),
    'billing-resend-held': useAddress('resend-held'),
    'billing-resend-funds': useAddress('resend-funds'),
    reserve: useAddress('new-reservation'),
    forget: useAddress('forget-payment'),
    forgetFunds: useAddress('forget-funds'),
    resend: useAddress('resend-payment'),
  };
}

type Routes = ReturnType<typeof useQuestions>;
const Questions = createContext<Routes | null>(null);

/** The control that showed each question last. Kept as long as the Hub is open, not as long as the page is: someone who
 *  leaves the page with a question open and comes back (the browser's Back) finds the page without it. A link opened
 *  afresh still shows its question. */
const asked = new Map<string, object>();

export function BillingQuestions({ children }: { children: ReactNode }) {
  const routes = useQuestions();
  return <Questions.Provider value={routes}>{children}</Questions.Provider>;
}

/** The address only requests a review. Capture the actual record once, at
 * the press or when a direct visit finds the same action available. */
export function useQuestion<T>(name: string, enabled: boolean, prepare: () => T) {
  const route = useContext(Questions)?.[name as keyof Routes];
  const named = !!route;
  const [local, setLocal] = useState(false);
  const [requested, request]: ReturnType<typeof useAddress> = route ?? [local, setLocal];
  const [shown, setShown] = useState<{ v: T } | null>(null);
  const [me] = useState(() => ({}));
  useEffect(() => {
    if (!requested) setShown(null);
  }, [requested]);
  useEffect(() => {
    if (!requested) return;
    if (shown) {
      if (named) asked.set(name, me);
      return;
    }
    // The control that asked has left the page with its question open (nothing more can be sent there), and the address
    // still names it. One that comes later never asks by itself: that question is over, and a new press asks anew.
    const by = named ? asked.get(name) : undefined;
    if (by && by !== me) request(false);
    else if (enabled) setShown({ v: prepare() });
  }, [requested, enabled, shown, prepare, named, name, me, request]);
  const setOpen = (open: boolean) => {
    if (open && !enabled) return;
    if (open) setShown({ v: prepare() });
    request(open);
  };
  return { open: requested && !!shown, shown, setOpen };
}
