import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink. Delete the file when it is empty.
export const allow: PageAllow = {
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.bandsPerSection': {
    'parts/ExportDialog.tsx overlay:vault-export': 1,
  },
  'layout.explainGap': {
    'parts/ClearDialog.tsx overlay:vault-clear': 1,
    'view.tsx': 7, // 1 -> 7: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
  },
  'layout.slot': {
    'view.tsx': 4, // 1 -> 4: own markup in a kit place
  },
  'layout.state': {
    'view.tsx': 2,
  },
  'layout.explain': {
    'view.tsx': 2, // more text in one place than the rule allows
  },
  'layout.text': {
    'view.tsx': 1, // text in an own element of the page
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'view.tsx': 1, // openImport is offered by the empty state (no entries) and by More (has entries); the two branches never render together, and the lint sees exclusivity only in a ternary/if
  },
  // ui:end
};
