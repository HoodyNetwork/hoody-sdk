// Leaving for another page: through that page's own links.ts and the shell's link. A page this load does not
// serve has no link (no classic Hub to fall back to): its control checks `has` and is left out.
import { hostEnv, isFramed, useCan } from '@core';
import { followPageLink, useGo, usePageLink, type PageLink } from '@kit';
import { PLANS_PATH } from '@kit/plansAddress';
import { links as billing } from '../../billing/links';
import { links as files } from '../../files/links';
import { links as guide } from '../../guide/links';
import { links as home } from '../../home/links';
import { links as keys } from '../../keys/links';
import { links as logs } from '../../logs/links';
import { links as support } from '../../support/links';

/** The exact place (path and query) inside the Hub; nothing for a page this load does not serve. */
function followPagePath(link: PageLink | null, path: string, go: (to: string) => void): void {
  if (!link) return;
  if (link.kind === 'hub') go(path);
  else followPageLink(link, go);
}

export function useOut() {
  const go = useGo();
  const l = {
    billing: usePageLink('billing'),
    files: usePageLink('files'),
    guide: usePageLink('guide'),
    home: usePageLink('home'),
    keys: usePageLink('keys'),
    logs: usePageLink('logs'),
    // The machines for rent: under the plans in the browser, a view of Billing in the terminal.
    market: usePageLink(hostEnv().browserPage === true ? 'plans' : 'billing'),
    plans: usePageLink('plans'),
    support: usePageLink('support'),
  };
  // Buying, upgrading, paying and renewing need the purchase permission (a token may lack it; core/routePerms.ts
  // POST /subserver-subscriptions and its pay/upgrade routes) and an unframed page (a framed one refuses every change,
  // core/api.ts). Without both, the control would open a checkout that is refused, so it is left out.
  const purchase = useCan('financial.subscriptions.purchase') && !isFramed();
  // Extending a bare-metal rental needs its own permission (core/routePerms.ts POST /rentals/:id/extend) and an unframed
  // page, for the same reason.
  const extend = useCan('financial.server_rental.extend_rentals') && !isFramed();
  return {
    /** Whether each place has somewhere to go in this load (a button for one with nowhere is left out). `buy`: billing is
     *  served AND this session may purchase there (Upgrade, See plans, Pay now, Renew); `extend`: billing is served AND this
     *  session may extend a rental. */
    has: { market: l.market !== null, billing: l.billing !== null, buy: l.billing !== null && purchase, extend: l.billing !== null && extend, files: l.files !== null, guide: l.guide !== null, home: l.home !== null, keys: l.keys !== null, logs: l.logs !== null, support: l.support !== null },
    // In the browser Billing's window "Get a server"; the terminal keeps the list of machines.
    market: () => followPagePath(l.market, hostEnv().browserPage === true ? billing.getServer('room', { from: '/computers' }) : billing.servers(), go),
    guide: () => followPagePath(l.guide, guide.guide, go),
    // The free server's claim, code and check: on top of the plans in a browser, on the first page in a terminal.
    home: () => (hostEnv().browserPage === true && l.plans ? followPagePath(l.plans, PLANS_PATH, go) : followPagePath(l.home, home.setup, go)),
    plans: () => followPagePath(l.plans, billing.plans, go),
    billing: () => followPagePath(l.billing, billing.billing, go),
    support: () => followPagePath(l.support, support.list, go),
    /** Change billing term of one paid server (its subscription's whole id), closing back to `from` (a path on this Hub). */
    termSwitch: (id: string, from?: string) => followPagePath(l.billing, billing.termSwitch(id, { from: from ?? null }), go),
    /** Extend rental of one bare-metal rental (its whole id), closing back to `from` (a path on this Hub). */
    extend: (rental: string, from?: string) => followPagePath(l.billing, billing.extend(rental, { from: from ?? null }), go),
    /** Pay now for one owed subscription (its whole id): Billing's own pay checkout over Wallet & usage, closing back to
     *  `from` (a path on this Hub). Billing reads the subscription again and asks before it charges. */
    pay: (sub: string, from?: string) => followPagePath(l.billing, billing.checkout('pay', { sub, view: 'wallet', from: from ?? null }), go),
    /** The paid server in Wallet & usage, where its auto-renew switch is (its subscription's whole id). */
    renewal: (sub: string) => followPagePath(l.billing, billing.walletOf(sub), go),
    /** Add funds, back to `from` after the payment (a path on this Hub). */
    funds: (from: string) => followPagePath(l.billing, billing.funds(from), go),
    /** The SSH key of this computer (core computerSel): the tab sets the key of the computer shown, so the link names it. */
    sshKeys: (sel: string) => followPagePath(l.keys, keys.sshOf(sel), go),
    /** The shared folders of this computer (Files, Storage tab): its core computerSel and whole id, so the link names it alone. */
    sharedFolders: (sel: string, id: string) => followPagePath(l.files, files.storage(sel, id), go),
    logsOf: (handle: string) => followPagePath(l.logs, logs.computer(handle), go),
  };
}
