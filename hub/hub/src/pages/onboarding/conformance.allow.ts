import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed. Delete the file when it is empty.
export const allow: PageAllow = {
  'layout.cssReach': {
    // The picture of the two servers has a file for the dark theme (the theme's mark stands on the root), and the invite
    // code's title under the offers takes the size of the offers' names (PlanCard .name) instead of the kit heading's.
    'arrival.module.css': 2,
  },
  'layout.cssType': {
    // That title's size.
    'arrival.module.css': 1,
  },
  'layout.explainGap': {
    // The plan cards' billed line (PlanCard price.note: "Paid monthly from your wallet", "$120 billed yearly") is drawn once
    // per plan on sale, a list of unknown size, as on Billing's Plans view.
    'planChooser.tsx': 1,
    // The two paid offers' price and billed line (PlanCard price and actionNote), once per card: the same kit card.
    'Offers.tsx': 4,
    // The same two cards, drawn by the card of an account with no server: once for Computers (with Servers and Projects)
    // and once for Bots, which the rule reads first inside the drawer that adds a ready-made Bot (the same 8 as before).
    'GetServer.tsx': 4,
    'GetServer.tsx overlay:bots-ready-add': 4,
    'Learning.tsx': 8, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'arrival.tsx': 13, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'view.tsx': 4, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
  },
  'layout.explain': {
    // The rule adds up lines that never stand together: the closed Free plan's, the invite code's and the waiting list's.
    // One account sees at most 126 characters of the card's own lines (in line: the offers' line and that the place is
    // kept), and at most 228 where Computers says how the wait goes in place of the offers' line.
    // The rule reads them first inside the drawer that adds a ready-made Bot (the same 3 as before).
    'GetServer.tsx overlay:bots-ready-add': 3,
    'arrival.tsx': 15, // more text in one place than the rule allows
  },
  'layout.state': {
    // The plans read's loading, failed and empty states take a card's place in the PlanGrid, as on Billing's Plans view
    // (billing parts/PlansSection.tsx): the chooser sits in the tour's topics place, which holds no Section.
    'planChooser.tsx': 3,
  },
  'ui.pageLook': {
    // The picture's two files (light, dark), as a background so that only the one in use is loaded; the thin line on both
    // sides of "or" (OrLine.tsx), for which the kit has no part.
    'arrival.module.css': 3,
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.slot': {
    'askCard.tsx': 1, // own markup in a kit place
  },
  // layout:end
};
