// The way back from Add funds. A checkout or Renew now with a short wallet shows its price facts with an Add funds row
// (a link to Billing). Billing's payment-return band offers the way back here from core's resume record, so that record
// is written when Add funds is pressed, never by showing a short wallet: a checkout only looked at must not take over
// a later top-up's way back (a Marketplace one, say).
import type { MouseEvent, ReactNode } from 'react';

/** The page address a link writes, with or without the hash router's "#". */
const pageAt = (u: string): string => {
  const url = new URL(u.replace(/^#/, ''), 'http://hub.invalid/');
  return `${url.pathname}${url.search}`;
};

/** The facts of a price with its Add funds row (`href`): `onFunds` runs when that row's link is pressed (clicked, or
 *  Enter on it), before it opens Billing; showing the row runs nothing. Draws no box of its own. */
export function FundsPress({ href, onFunds, children }: { href: string | undefined; onFunds: () => void; children: ReactNode }) {
  if (!href) return <>{children}</>;
  // Capture: the link's own press handling ends the click before it would bubble here.
  const onClickCapture = (e: MouseEvent) => {
    const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (a && pageAt(a.getAttribute('href') ?? '') === pageAt(href)) onFunds();
  };
  return <div style={{ display: 'contents' }} onClickCapture={onClickCapture}>{children}</div>;
}
