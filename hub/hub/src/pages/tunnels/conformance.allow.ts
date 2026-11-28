import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink. Delete the file when it is empty.
export const allow: PageAllow = {
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'parts/Detail.tsx': 1,
  },
  'layout.cssGap': {
    'parts/Tunnels.module.css': 1,
  },
  'layout.cssReach': {
    'parts/Tunnels.module.css': 1,
  },
  'layout.explain': {
    'parts/Setup.tsx overlay:tunnels-setup': 2,
  },
  'layout.legacy': {
    'view.tsx': 1,
  },
  'layout.looseFaqLink': {
    'view.tsx': 1,
  },
  'layout.screens': {
    'page.ts': 1,
  },
  'layout.slot': {
    'view.tsx': 10, // the 2 sites are ListDetailPage list/detail given by page(list, withSummary, detail) helper parameters, provable only after a kit pane-width measure
  },
  'layout.state': {
    'view.tsx': 9,
  },
  'layout.text': {
    'view.tsx': 4,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'view.tsx': 3,
  },
  'ui.kitClass': {
    'view.tsx': 1,
  },
  'ui.pageLook': {
    'parts/Tunnels.module.css': 3,
  },
  // ui:end
};
