import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  'literal.debt': {
    'parts/Bands.tsx': 1,
  },
  'std.textarea': {
    'parts/ExplainDrawer.tsx': 2, // read-only: the exact text and instructions the AI helper is sent (selectable, scrollable)
  },
  dataView: {
    'world.ts': ['matchesFilters'],
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'parts/Bands.tsx': 2,
    'parts/ExplainDrawer.tsx': 1,
    'parts/LogList.tsx': 3,
    'parts/ProgramOutput.tsx': 1,
    'view.tsx': 4,
  },
  'layout.cssGap': {
    'parts/Logs.module.css': 5,
  },
  'layout.explain': {
    'parts/ExplainDrawer.tsx': 2,
  },
  'layout.explainGap': {
    'parts/Bands.tsx': 1,
    'parts/ExplainDrawer.tsx': 7,
    'parts/IpBadge.tsx': 2, // country-name flag label + unknown title; data labels, not prose
    'parts/LogList.tsx': 2,
    'parts/ProgramOutput.tsx': 5,
    'scrub.ts': 4,
  },
  'layout.inlineSpacing': {
    'parts/LogList.tsx': 2,
  },
  'layout.manifest': {
    'page.ts': 1,
  },
  'layout.overlayId': {
    'parts/Dialogs.tsx': 2,
    'parts/ExplainDrawer.tsx': 1,
  },
  'layout.screens': {
    'page.ts': 1,
    'view.tsx': 1,
  },
  'layout.slot': {
    'parts/ExplainDrawer.tsx': 1,
    'view.tsx': 3,
  },
  'layout.state': {
    'parts/Bands.tsx': 6,
    'parts/Inspector.tsx': 2,
    'parts/LogList.tsx': 1,
    'parts/ProgramOutput.tsx': 4,
    'view.tsx': 3,
  },
  'layout.text': {
    'parts/Bands.tsx': 2,
    'parts/Dialogs.tsx': 1,
    'parts/ExplainDrawer.tsx': 6,
    'parts/LogList.tsx': 4,
    'parts/ProgramOutput.tsx': 2,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.kitClass': {
    'view.tsx': 2,
  },
  'ui.nativeTitle': {
    'parts/IpBadge.tsx': 1,
    'parts/LogList.tsx': 3,
  },
  'ui.pageLook': {
    'parts/Logs.module.css': 68,
  },
  'ui.rawControl': {
    'parts/Bands.tsx': 1,
    'parts/LogList.tsx': 1,
    'parts/ProgramOutput.tsx': 1,
  },
  // ui:end
};
