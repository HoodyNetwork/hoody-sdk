import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change.
// Delete the file when it is empty.
export const allow: PageAllow = {
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.explain': {
    'Connect.tsx': 3, // Combined guidance copy across the controls in this region.
    'view.tsx': 1, // Combined guidance copy across the controls in this region.
  },
  'layout.explainGap': {
    'Connect.tsx': 1, // Dynamic or helper-composed text in this region is opaque to static counting.
  },
  // layout:end
};
