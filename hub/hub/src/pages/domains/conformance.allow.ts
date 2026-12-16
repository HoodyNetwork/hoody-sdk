import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed. Delete the file when it is empty.
export const allow: PageAllow = {
  'layout.explainGap': {
    // The ComputerPicker rows (computer names and the kit's own state words from useComputerChoice) are labels and data;
    // the rule does not list ComputerPicker's `computers` among the props that carry labels (a kit gap, as on bots and computers).
    'parts/Point.tsx': 1,
  },
};
