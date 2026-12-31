// Where an old address of the plans goes. Plans is a page of its own ('/plans'); it was a view of Billing, and mails, the website,
// notices and bookmarks still say '/billing?view=plans' or name no view at all. The router asks here before a page is loaded.
// A file of its own, so that the start of the Hub loads nothing of Billing for it.

export const PLANS_PATH = '/plans';

/** Without a view, these name the plans: one of them, one of the person's servers, "Get a server", a billing term. */
const ABOUT_PLANS = ['plan', 'sub', 'get', 'term'] as const;
/** Without anything else, these anchors stand on the plans. */
const ANCHORS = new Set(['plans', 'machines', 'faq-freeServer', 'faq-planFree']);

/** The plans' address for an address of Billing, with every value and the anchor kept; null: it stays where it is.
 *  `machinesApart`: the terminal, where the machines for rent are a view of Billing; on the web they stand under the plans. */
export function plansAddress(address: string, machinesApart = false): string | null {
  const at = new URL(address, 'http://hub');
  if (at.pathname.replace(/\/+$/, '') !== '/billing') return null;
  const q = at.searchParams, view = q.get('view'), checkout = q.get('checkout');
  const machines = view === 'servers' || (!view && (checkout === 'rent' || checkout === 'reserve'));
  const plans = view === 'plans' || (!view && (checkout ? checkout === 'buy' || checkout === 'upgrade'
    : !q.has('sheet') && !q.has('extend') && !q.has('termSwitch') && (ABOUT_PLANS.some((k) => q.has(k)) || ANCHORS.has(at.hash.slice(1)))));
  if (!plans && !(machines && !machinesApart)) return null;
  q.delete('view');
  // The reservations were a list beside the machines (`tab=reservations`, one of them `rsel`); over the plans they are the window of orders
  // (pages/billing/parts/orders: `order=all` or one id). Notices and documents still say the old address.
  if (machines && q.get('tab') === 'reservations') {
    q.set('order', q.get('rsel') || 'all');
    q.delete('tab');
    q.delete('rsel');
  }
  const rest = q.toString();
  return `${PLANS_PATH}${rest ? `?${rest}` : ''}${at.hash}`;
}
