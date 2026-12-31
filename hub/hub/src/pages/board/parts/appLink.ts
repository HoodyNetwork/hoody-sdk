// An app's link (links.ts app): taken from the address above the Board's readiness gate, as Add links are (addLinks.ts), and
// kept for the Board to settle (BoardView.tsx). The address drops it at once, so neither Back nor a reload, nor another window opened
// while it waits, comes to it again. One waits at a time: a newer one takes its place.
import { showToast, useGo, useHiddenNow, useLocationEntry, useSearchParam } from '@kit';
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { links, pressedAppName, takePressedApp } from '../links';
import { TAKEN_KEEP } from './addLinks';
import type { OpeningApp } from './AppOpening';
import { holdPresses } from './pressHold';
import { useT } from './text';

/** `pressed`: when it was pressed in this Hub, 0 for an address alone (links.pure.ts pressedApp). `name`: the app's, '' when the
 *  press did not say it. */
export interface AppRequest { readonly computer: string; readonly key: string; readonly pressed: number; readonly name: string }
export interface AppLink {
  readonly waiting: AppRequest | null;
  readonly settle: () => void;
  /** The apps that open in a tile of their own now (AppOpening.tsx). Kept here, above the readiness gate, so a Board that goes
   *  back to its skeleton for a moment still shows them. */
  readonly openings: readonly OpeningApp[];
  readonly setOpenings: Dispatch<SetStateAction<readonly OpeningApp[]>>;
}

export function useAppLink(): AppLink {
  const t = useT();
  const go = useGo();
  const hiddenNow = useHiddenNow();
  const [app] = useSearchParam('app');
  const [computer] = useSearchParam('cid');
  const entry = useLocationEntry();
  // The links taken, by history entry, as useAddLinks keeps them: a kept Board can be drawn a step behind, on a location it
  // already read, and takes nothing more then. With no entry key only the last one is kept, until the address holds none.
  const taken = useRef<readonly string[]>([]);
  const [waiting, setWaiting] = useState<AppRequest | null>(null);
  const waits = useRef(false);
  useEffect(() => { waits.current = waiting !== null; }, [waiting]);
  useEffect(() => {
    if (app === undefined) { if (!entry) taken.current = []; return; }
    const link = JSON.stringify([entry, app, computer]);
    if (taken.current.includes(link)) return;
    taken.current = entry ? [...taken.current, link].slice(-TAKEN_KEEP) : [link];
    const key = String(app), on = String(computer);
    const name = pressedAppName(on, key);
    holdPresses();
    setWaiting({ computer: on, key, pressed: takePressedApp(on, key), name });
    go(links.board, { replace: true });
    // Only a new link counts; the values are read with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry, app, computer]);
  useEffect(() => () => {
    // A kept Board hiding keeps its link waiting: nothing to say then.
    if (waits.current && !hiddenNow()) showToast({ title: t('add.left', { count: 1 }), tone: 'info' });
    // Said once, when the Board goes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [openings, setOpenings] = useState<readonly OpeningApp[]>([]);
  return { waiting, settle: () => setWaiting(null), openings, setOpenings };
}
