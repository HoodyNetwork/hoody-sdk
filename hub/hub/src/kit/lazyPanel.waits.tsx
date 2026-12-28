// What a panel says while its code is on its way over a slow line: a small "Loading…" under the top bar. It is no dialog: it
// takes no focus and no press, so the panel opens as if it had not been there.
// It never flashes: code that comes within SAID_AFTER_MS is not announced at all, and words that were shown stay STAYS_MS, beside
// the panel, which does not wait for them.
import { type ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import s from './lazyPanel.waits.module.css';
import { Spinner } from './states/Spinner';
import { useStrings } from './strings';
import strings from './strings.en.json';

export const SAID_AFTER_MS = 150;
export const STAYS_MS = 300;

export function PanelWaits({ waiting }: { /** The code is still on its way. */ waiting: boolean }): ReactNode {
  const t = useStrings(strings);
  const [saidAt, setSaidAt] = useState<number | null>(null);
  useEffect(() => {
    if (waiting === (saidAt !== null)) return undefined;
    const timer = saidAt === null
      ? setTimeout(() => setSaidAt(performance.now()), SAID_AFTER_MS)
      : setTimeout(() => setSaidAt(null), Math.max(0, saidAt + STAYS_MS - performance.now()));
    return () => clearTimeout(timer);
  }, [waiting, saidAt]);
  const said = saidAt !== null;
  if (!waiting && !said) return null;
  // The live region is there from the start and gets its words later: one that comes with its words is often not read out.
  return createPortal(
    <div role="status" className={said ? s.waits : undefined} data-panel-waits="">
      {said && <><Spinner /><span>{t('state.loading')}</span></>}
    </div>,
    document.body,
  );
}
