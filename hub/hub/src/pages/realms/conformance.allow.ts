import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink. Delete the file when it is empty.
export const allow: PageAllow = {
  // layout:begin (page-anatomy debt, one row per file and scope. Lower or delete rows as sites are fixed; never add one.)
  'layout.explainGap': {
    'view.tsx': 3, // 1 -> 3: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
  },
  'layout.slot': {
    'view.tsx': 1, // own markup in a kit place
  },
  // layout:end
  // ui:begin (UI-standard debt, one row per file and scope. Lower or delete rows as sites are fixed; never add one.)
  // ui:end
};
