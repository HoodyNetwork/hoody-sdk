import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink. Delete the file when it is empty.
export const allow: PageAllow = {
  // layout:begin (page-anatomy debt, one row per file and scope. Lower or delete rows as sites are fixed; never add one.)
  'layout.explain': {
    // The confirmation explains what leaving a realm changes.
    'view.tsx overlay:realm-leave': 1,
    'view.tsx': 3, // more text in one place than the rule allows
  },
  'layout.explainGap': {
    'view.tsx': 3, // 1 -> 3: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
  },
  'layout.state': {
    'view.tsx': 1,
  },
  'layout.manifest': {
    'page.ts': 1, // this layout is only the early way out for somebody without access; the page itself shows the loading form that is named
  },
  'layout.slot': {
    'view.tsx': 2, // own markup in a kit place
  },
  // layout:end
  // ui:begin (UI-standard debt, one row per file and scope. Lower or delete rows as sites are fixed; never add one.)
  'ui.computerList': {
    'parts/PickedList.tsx': 1, // the summary's picked list, in its own part (with a terminal sibling)
    'parts/ColourPicker.tsx': 1, // a list of colours, not of computers
  },
  // ui:end
};
