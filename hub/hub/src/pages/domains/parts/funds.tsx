// The way back from Add funds. A checkout or Renew now with a short wallet shows its price facts with an Add funds row
// (a link to Billing). Billing's payment-return band offers the way back here from core's resume record, so that record
// is written when Add funds is pressed and the person really leaves for Billing, never by showing a short wallet and
// never by a press they took back at the leave question: a checkout only looked at, or stayed on, must not take over an
// earlier top-up's way back (a Marketplace one, say).
import { useLiveLocation } from '@kit';
import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react';

/** The page address a link writes, with or without the hash router's "#", its search written one way. */
const pageAt = (u: string): string => {
  const url = new URL(u.replace(/^#/, ''), 'http://hub.invalid/');
  return `${url.pathname}?${url.searchParams.toString()}`;
};

/** The facts of a price with its Add funds row (`href`): `onFunds` runs once that row's link was pressed (clicked, or
 *  Enter on it) and has opened Billing, as this screen goes; showing the row, or staying after all, runs nothing. Draws
 *  no box of its own. */
export function FundsPress({ href, onFunds, children }: { href: string | undefined; onFunds: () => void; children: ReactNode }) {
  const live = useLiveLocation();
  const pressed = useRef<{ at: string; onFunds: () => void } | null>(null);
  useEffect(() => () => {
    const p = pressed.current;
    const now = live();
    if (p && pageAt(`${now.pathname}${now.searchStr}`) === p.at) p.onFunds();
  }, [live]);
  if (!href) return <>{children}</>;
  // Capture: the link's own press handling ends the click before it would bubble here.
  const onClickCapture = (e: MouseEvent) => {
    const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (a && pageAt(a.getAttribute('href') ?? '') === pageAt(href)) pressed.current = { at: pageAt(href), onFunds };
  };
  return <div style={{ display: 'contents' }} onClickCapture={onClickCapture}>{children}</div>;
}

/** True where Add funds can open beside a checkout whose owner's details are already typed (a new browser tab), so
 *  they stay on screen: they are kept nowhere else. */
export const fundsBeside = (): boolean => true;
