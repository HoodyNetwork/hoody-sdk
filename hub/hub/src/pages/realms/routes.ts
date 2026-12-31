// The realms page's routes: every computer of the account (base host, page by page), one computer's fresh realms,
// and a computer's whole realm set. A realm itself has no route: its name lives in the vault (core setRealmAlias).
import { REALM_LIMIT_CODE, defineRoute } from '@core';

export const routes = {
  // The account-wide list as a route object of this page's own: sample rules match by route object, and the lists other pages
  // sample for theirs (without realms, or before a move made here) would answer first in the whole Hub.
  computers: defineRoute<{ data?: { computers?: unknown[] } }>({ method: 'GET', path: '/computers', scope: 'base', query: ['page', 'limit'] }),
  // One computer read before and after a change of its realms: its own route object for the same reason. Another page's sample
  // answers with the realms it had at the start, and a computer just added read "Sent, not there now".
  computer: defineRoute({ method: 'GET', path: '/computers/:id', scope: 'base' }),
  // What carries each realm (computers, projects, servers, keys), and the keys themselves.
  usage: defineRoute({ method: 'GET', path: '/realms', scope: 'base', query: ['include_usage'] }),
  keys: defineRoute({ method: 'GET', path: '/auth/tokens', scope: 'base', baseOnly: true }),
  // A new realm past the account's Realm limit is refused (nothing changed). `expected_realm_ids` is the set read right
  // before the send: the API saves only while the stored set is still that one (412 REALM_IDS_CHANGED, nothing saved),
  // and refuses the check on a stored set it cannot read (409 REALM_IDS_UNREADABLE, nothing saved).
  setRealms: defineRoute({ method: 'PUT', path: '/computers/:id', scope: 'base', body: ['realm_ids', 'expected_realm_ids'], codes: [REALM_LIMIT_CODE] }),
} as const;
