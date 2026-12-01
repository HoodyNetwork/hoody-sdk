import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  'literal.debt': {
    'parts/Detail.tsx': 1,
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.cssGap': {
    'parts/Editor.module.css': 2,
  },
  'layout.explain': {
    'parts/Detail.tsx': 1,
    'parts/Editor.tsx': 2,
  },
  'layout.explainGap': {
    'parts/NameCell.tsx': 6,
    'parts/Detail.tsx': 1,
    'parts/Editor.tsx': 2,
    // the detail's ⋯ list comes from headerParts() (parts/RowActions.tsx), a call the menus reader cannot read entry by entry
    'view.tsx': 1,
  },
  'layout.legacy': {
    'parts/Detail.tsx': 3,
    'view.tsx': 1,
  },
  'layout.overlayId': {
    'parts/Editor.tsx': 1,
    'view.tsx': 1,
  },
  'layout.screens': {
    'page.ts': 1,
  },
  'layout.slot': {
    'parts/Detail.tsx': 3, // slot-direct-fail-closed: a value written directly in a slot that takes no text must be one the check can read
    'view.tsx': 8,
  },
  'layout.state': {
    'parts/Detail.tsx': 2,
    'view.tsx': 3,
  },
  'layout.text': {
    'parts/Editor.tsx': 1,
    'parts/OpNote.tsx': 1,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.nativeTitle': {
    'parts/NameCell.tsx': 2,
  },
  'ui.pageLook': {
    'parts/Editor.module.css': 2,
  },
  // ui:end
};
