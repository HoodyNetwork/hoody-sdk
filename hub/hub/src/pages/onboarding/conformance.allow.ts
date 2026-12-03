import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed. Delete the file when it is empty.
export const allow: PageAllow = {
  'layout.explainGap': {
    // The plan cards' billed line (PlanCard price.note: "Paid monthly from your wallet", "$120 billed yearly") is drawn once
    // per plan on sale, a list of unknown size, as on Billing's Plans view.
    'planChooser.tsx': 1,
  },
  'layout.state': {
    // The plans read's loading, failed and empty states take a card's place in the PlanGrid, as on Billing's Plans view
    // (billing parts/PlansSection.tsx): the chooser sits in the tour's topics place, which holds no Section.
    'planChooser.tsx': 3,
  },
};
