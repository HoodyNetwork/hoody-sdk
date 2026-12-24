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
  },
};
