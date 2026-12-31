// STAND-IN for the live kit's WayOn (kit/controls/WayOn.tsx), which this copy's kit does not have yet: the place that
// lifts a limit, opened in a new tab, so what is half written stays; on the return the limit is read again. When this page
// goes into the live tree, import WayOn from '@kit' and delete this file and the word "newTab".
import { hostEnv } from '@core';
import { LinkButton, useStrings } from '@kit';
import { useEffect, useRef } from 'react';
import strings from '../strings.en.json';

export function WayOn({ href, onBack, children }: { href: string; onBack: () => unknown; children: string }) {
  const t = useStrings(strings);
  const run = useRef(onBack);
  useEffect(() => { run.current = onBack; });
  useEffect(() => {
    // A terminal opens the place beside itself and is never hidden: there is no return to hear of.
    if (hostEnv().browserPage !== true) return undefined;
    const on = () => { if (document.visibilityState === 'visible') void run.current(); };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return <LinkButton size="sm" iconEnd="external" href={href} target="_blank" rel="noopener noreferrer" aria-label={`${children} ${t('newTab')}`}>{children}</LinkButton>;
}
