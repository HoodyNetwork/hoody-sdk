import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink. Delete the file when it is empty.
export const allow: PageAllow = {
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.explain': {
    'parts/Setup.tsx overlay:tunnels-setup': 2,
  },
  'layout.looseFaqLink': {
    'view.tsx': 1,
  },
  'layout.slot': {
    'view.tsx': 3,
  },
  'layout.state': {
    'view.tsx': 5,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'view.tsx': 3,
  },
  // ui:end
};
