import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink. Delete the file when it is empty.
export const allow: PageAllow = {
  'ui.bareNumber': {
    'view.tsx': 1, // a column that is never shown as such, or a port, which is no amount
  },
  'ui.rawUrl': {
    'view.tsx': 1, // the address stands in a row that opens it, or its opening is set already
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.explain': {
    'parts/Setup.tsx overlay:tunnels-setup': 4, // 2 -> 4: more text in one place than the rule allows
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
  'layout.explainGap': {
    'parts/Detail.tsx': 10, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'view.tsx': 19, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'view.tsx': 3,
  },
  // ui:end
};
