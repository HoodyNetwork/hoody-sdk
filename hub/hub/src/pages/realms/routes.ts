// The realms page's routes: every computer of the account (base host, page by page), one computer's fresh realms,
// and a computer's whole realm set. A realm itself has no route: its name lives in the vault (core setRealmAlias).
import { REALM_LIMIT_CODE, accountContainersRoute, computerReadRoute, defineRoute } from '@core';

export const routes = {
  // Core's own route object for the account-wide list (fixture rules match by route object).
  computers: accountContainersRoute,
  computer: computerReadRoute,
  // A new realm past the account's Realm limit is refused (nothing changed). `expected_realm_ids` is the set read right
  // before the send: the API saves only while the stored set is still that one (412 REALM_IDS_CHANGED, nothing saved),
  // and refuses the check on a stored set it cannot read (409 REALM_IDS_UNREADABLE, nothing saved).
  setRealms: defineRoute({ method: 'PUT', path: '/computers/:id', scope: 'base', body: ['realm_ids', 'expected_realm_ids'], codes: [REALM_LIMIT_CODE] }),
} as const;
