// The person comes back to a tab: the shell's list of computers is read once more, so the top bar says how a computer stands that
// was stopped or started elsewhere meanwhile. standingWatch.ts sees that only on a page that calls the computer; this is for the
// pages that call none (Billing, Domains).
// - Only the moment the tab becomes visible again counts. Nothing is asked in a hidden tab, nor in one that just stays open.
// - At most one read in RETURN_READ_MS, and none when the list answered to anybody within that time (a page, another watch).
// - No second read beside one that is out, whoever asked for it (the caller's `read` sees to that).
// - While a dialog, drawer or menu is open nothing is asked: a page may give way to "is stopped", and what the person fills in
//   would go with it. The list is looked at again once it closes.
// - A list that never answered is not this watch's: the Bots count asks for it on return (core/bots.ts). The caller's `read` keeps
//   a failure to itself: nobody asked for this read, so nothing on the page may change because of it.
// - A terminal host is always shown (core/chat-attention.web.term.ts), so there this never has a moment to count.
import { useEffect, useRef } from 'react';
import { useVisible } from '@core/shell';
import { useLayerOpen } from './personBusy';

/** The shortest time between two reads for a return, and how old the list must be. */
export const RETURN_READ_MS = 60_000;
/** How often an open dialog, drawer or menu is looked at until it closes. */
export const LAYER_LOOK_MS = 1_000;

export interface ReturnWatchInput {
  /** Whether the list answered before and may be read (an account is signed in). */
  listed: boolean;
  /** When the list last answered (ms since the epoch, 0: never). */
  answeredAt: number;
  /** Reads the list again, unless a read of it is out. Never rejects, and leaves everything as it was when the read fails. */
  read: () => Promise<unknown>;
}

/** Has the shell's list read again when the person comes back to the tab. */
export function useReturnWatch(o: ReturnWatchInput): void {
  const visible = useVisible();
  const layerOpen = useLayerOpen();
  const latest = useRef(o);
  latest.current = o;
  const was = useRef(visible);
  const askedAt = useRef(0);
  useEffect(() => {
    const back = visible && !was.current;
    was.current = visible;
    if (!back) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = (): void => {
      if (layerOpen()) { timer = setTimeout(look, LAYER_LOOK_MS); return; }
      const { listed, answeredAt, read } = latest.current;
      const now = Date.now();
      if (!listed || now - Math.max(answeredAt, askedAt.current) < RETURN_READ_MS) return;
      askedAt.current = now;
      void read();
    };
    look();
    return () => clearTimeout(timer);
  }, [visible, layerOpen]);
}
