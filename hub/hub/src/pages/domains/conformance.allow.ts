import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed. Delete the file when it is empty.
export const allow: PageAllow = {
  'layout.explainGap': {
    // The drawer's subtitle is the address's state as one sentence, picked by noteOf (addresses/words.tsx) from the `note.*` strings.
    'addresses/Edit.tsx overlay:addresses-edit': 2,
    // Why no address can be created now, as one sentence picked by createOffText (addresses/words.tsx): under the button, or in
    // the full plan's band.
    'addresses/Create.tsx overlay:addresses-create': 2,
    'parts/Checkout.tsx overlay:domains-checkout': 12, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/Checkout.tsx overlay:domains-quote': 3, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/Collection.tsx': 1, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/Point.tsx': 1, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/Prices.tsx': 1, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/Renewal.tsx overlay:domains-renew': 1, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'view.tsx': 5, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
  },
  'ui.pageLook': {
    'parts/Domains.module.css': 14, // own font, colour or fill set by the page
    'parts/PointLine.module.css': 17, // the path, the steps and the figures of one domain; they move into the kit next
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.cssGap': {
    'parts/Domains.module.css': 2, // own distances
    'parts/PointLine.module.css': 7, // own distances
  },
  'layout.cssMargin': {
    'parts/PointLine.module.css': 1, // the line of the path runs on to the next sign
  },
  'layout.explain': {
    'parts/Checkout.tsx overlay:domains-checkout': 5, // more text in one place than the rule allows
    'parts/Find.tsx': 1, // more text in one place than the rule allows
  },
  'layout.slot': {
    'parts/Checkout.tsx': 1, // own markup in a kit place
    'parts/ContactForm.tsx': 3, // own markup in a kit place
    'parts/Find.tsx': 3, // own markup in a kit place
    'parts/Prices.tsx': 5, // own markup in a kit place
    'parts/Renewal.tsx': 1, // own markup in a kit place
  },
  // layout:end
};
