// What the web Dialog and the terminal Dialog share: the question a dialog asks before it drops typed text (`dirty`). The
// rules are the side panel's (Drawer.tsx): every close asks first, and so does browser Back or leaving the page. While the
// dialog is sending, Back and leaving are refused outright (the text would be lost if the send fails), with no question;
// one that holds a "may have gone through" outcome never asks (nothing can be discarded then). Nothing here touches a
// document.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { useUnsavedLoss } from './unsavedLoss';

type Ask = { kind: 'close' } | { kind: 'nav'; proceed: () => void; reset: () => void };

export interface DirtyAsk {
  /** The question is on screen, in place of the footer's buttons. */
  asking: boolean;
  /** Counts every request for the question: each one mounts it afresh, so it takes focus again. */
  pulse: number;
  /** Mount NavGuard with `onNavBlock` while this holds. */
  guarded: boolean;
  onNavBlock: (proceed: () => void, reset: () => void) => void;
  /** Back or a way out of the page was refused because the dialog is sending: say so until it is done. */
  leaveRefused: boolean;
  /** Close as the person would: asks first while typed text would be lost. */
  request: () => void;
  /** Keep editing. */
  keep: () => void;
  /** Discard: closes, or lets the held navigation go on. */
  discard: () => void;
  /** Take the question away with no answer (the dialog's context ended). */
  withdraw: () => void;
}

/** The unsaved-text question of a Dialog. `dirty`: it holds typed text. `busy`: it is sending. `close`: close at once. */
export function useDirtyAsk({ isOpen, dirty, busy, close }: { isOpen: boolean; dirty: boolean; busy: boolean; close: () => void }): DirtyAsk {
  const [ask, setAskState] = useState<Ask | null>(null);
  const [pulse, setPulse] = useState(0);
  // The question as last set (read outside a render).
  const current = useRef<Ask | null>(null);
  const setAsk = useCallback((next: Ask | null) => {
    current.current = next;
    if (next) setPulse((n) => n + 1);
    setAskState(next);
  }, []);
  const router = useRouter({ warn: false });
  const asks = isOpen && dirty && !busy;
  const asksRef = useRef(asks);
  asksRef.current = asks;
  useUnsavedLoss(asks);
  const holds = isOpen && dirty && busy;
  const holdsRef = useRef(holds);
  holdsRef.current = holds;
  const [leaveRefused, setLeaveRefused] = useState(false);
  if (leaveRefused && !holds) setLeaveRefused(false);
  const openRef = useRef(isOpen);
  openRef.current = isOpen;
  const closeRef = useRef(close);
  closeRef.current = close;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // A leave question that goes with no answer tells the router's guard so (reset): left untold, the step it holds never
  // settles and the app stops following the browser's address.
  const withdraw = useCallback(() => {
    if (current.current?.kind === 'nav') current.current.reset();
    if (current.current) setAsk(null);
  }, [setAsk]);
  useEffect(() => {
    if (asks) return;
    // A send that starts under an open leave question answers it: not now.
    if (current.current?.kind === 'nav' && holdsRef.current) setLeaveRefused(true);
    withdraw();
  }, [asks, withdraw]);
  useEffect(() => () => withdraw(), [withdraw]);
  const onNavBlock = useCallback((proceed: () => void, reset: () => void) => {
    if (holdsRef.current) {
      reset();
      setLeaveRefused(true);
    } else if (asksRef.current) setAsk({ kind: 'nav', proceed, reset });
    else proceed();
  }, [setAsk]);
  const request = () => {
    // A leave question still open is withdrawn first: the close question replaces it.
    if (ask?.kind === 'nav') ask.reset();
    if (asks) setAsk({ kind: 'close' });
    else close();
  };
  const discard = () => {
    const held = ask;
    setAsk(null);
    if (held?.kind !== 'nav') {
      close();
      return;
    }
    // Once the step has resolved, a dialog still open (the page stayed) is closed; one that left with its page gets no call.
    const after = () => {
      if (mounted.current && openRef.current) closeRef.current();
    };
    const stop = router?.subscribe('onResolved', () => {
      stop?.();
      after();
    });
    held.proceed();
    if (!stop) setTimeout(after, 0);
  };
  return { asking: ask !== null && asks, pulse, guarded: Boolean(router) && (asks || holds), onNavBlock, leaveRefused: leaveRefused && holds, request, keep: withdraw, discard, withdraw };
}
