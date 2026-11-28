import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink. Delete the file when it is empty.
export const allow: PageAllow = {
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.legacy': {
    'view.tsx': 2,
  },
  'layout.overlayId': {
    'view.tsx': 1,
  },
  'layout.screens': {
    'page.ts': 1,
  },
  'layout.state': {
    'view.tsx': 3,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'view.tsx': 1,
  },
  // ui:end
};
