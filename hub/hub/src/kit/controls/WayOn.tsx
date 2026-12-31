// The way on from a limit that stops something half done (a copy, an email, a form): the place that lifts exactly this
// limit, opened beside it in a new tab. What the person typed stays on screen, untouched, and when they come back the
// limit is read again (`onBack`), so the thing goes on by itself once there is room. Use a plain LinkButton where
// nothing is half done.
import { useEffect, useRef } from 'react';
import { useStrings } from '../strings';
import { LinkButton } from './Button';
import { Link } from './Link';
import linkStrings from './Link.strings.en.json';

/** Runs `back` each time the person returns to this tab, while the caller is on screen. */
export function useOnReturn(back: (() => unknown) | undefined): void {
  const run = useRef(back);
  useEffect(() => { run.current = back; });
  useEffect(() => {
    const on = () => { if (document.visibilityState === 'visible') void run.current?.(); };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
}

export interface WayOnProps {
  /** The exact place that lifts the limit. */
  href: string;
  /** Reads the limit again; run on every return to this tab. */
  onBack?: (() => unknown) | undefined;
  /** Inside a sentence: a link in place of the button. */
  inline?: boolean;
  /** The words. */
  children: string;
}

/** The way on from a limit, beside what it stopped. */
export function WayOn({ href, onBack, inline = false, children }: WayOnProps) {
  const t = useStrings(linkStrings);
  useOnReturn(onBack);
  const beside = { href, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${children} ${t('ext.newTab')}` } as const;
  return inline ? <Link {...beside}>{children}</Link> : <LinkButton size="sm" iconEnd="external" {...beside}>{children}</LinkButton>;
}
