import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  'std.classicLink': {
    // Exactly one control: "Show the welcome again" in AskSection (homeInHub). No classic URL reopens the Welcome
    // (the classic Guide does it with in-page state); on a classic-only Home the action would mislead.
    'parts/Sections.tsx': 1,
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.cssGap': {
    'parts/guide.module.css': 1,
  },
  'layout.landmark': {
    'parts/FactsRail.tsx': 1,
    'parts/SectionNav.tsx': 1,
  },
  'layout.localChrome': {
    'parts/FactsRail.tsx': 1,
    'parts/SectionNav.tsx': 1,
    'parts/Sections.tsx': 1,
  },
  'layout.slot': {
    'parts/DoorPanel.tsx': 1,
  },
  'layout.state': {
    'parts/FactsRail.tsx': 1,
    'parts/Sections.tsx': 2,
  },
  'layout.text': {
    'parts/BuildSections.tsx': 8,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.kitClass': {
    'parts/DoorPanel.tsx': 1,
  },
  'ui.pageLook': {
    'parts/guide.module.css': 7,
  },
  // ui:end
};
