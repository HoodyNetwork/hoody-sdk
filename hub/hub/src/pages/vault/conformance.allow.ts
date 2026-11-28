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
    'parts/EditDrawer.tsx overlay:vault-edit': 1,
    'view.tsx': 1,
  },
  'layout.screens': {
    'page.ts': 1,
  },
  'layout.slot': {
    'view.tsx': 3,
  },
  'layout.state': {
    'view.tsx': 2,
  },
  'layout.text': {
    'view.tsx': 3,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'view.tsx': 1, // openImport is offered by the empty state (no entries) and by More (has entries); the two branches never render together, and the lint sees exclusivity only in a ternary/if
  },
  // ui:end
};
