// Outstanding conformance exceptions for this page. Paths start in the page folder.
import type { PageAllow } from '@app/conformance/allow';

/** Each count falls as its matching sites are fixed. */
export const allow: PageAllow = {
  'std.textarea': {
    'parts/ExplainDrawer.tsx': 2, // read-only: the exact text and instructions the AI helper is sent (selectable, scrollable)
  },
  dataView: {
    'world.ts': ['matchesFilters'],
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'parts/Bands.tsx': 1,
    'parts/ExplainDrawer.tsx': 1,
    'parts/LogList.tsx': 3,
    'view.tsx': 4,
  },
  'layout.cssGap': {
    'parts/Logs.module.css': 4,
  },
  'layout.explain': {
    'parts/ExplainDrawer.tsx': 2,
  },
  'layout.explainGap': {
    'parts/Bands.tsx': 1,
    'parts/ExplainDrawer.tsx': 5,
    'parts/IpBadge.tsx': 1, // country-name flag label + unknown title; data labels, not prose
    'parts/LogList.tsx': 1,
    'parts/ProgramOutput.tsx': 5,
    'scrub.ts': 4,
    'view.tsx': 1, // lazy chunk: the detector cannot follow kit lazyPanel (same as vms)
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
    'view.tsx': 3,
  },
  'layout.state': {
    'parts/Bands.tsx': 7, // +1: the failed log read (ComputerReads) replaces the content; no kit holder with state yet
    'parts/Inspector.tsx': 2,
    'parts/LogList.tsx': 1,
    'parts/ProgramOutput.tsx': 4,
    'view.tsx': 3,
  },
  'layout.text': {
    'parts/ExplainDrawer.tsx': 4,
    'parts/LogList.tsx': 2,
    'parts/ProgramOutput.tsx': 1,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.kitClass': {
    'view.tsx': 2,
  },
  'ui.nativeTitle': {
    'parts/IpBadge.tsx': 1,
    'parts/LogList.tsx': 1,
  },
  'ui.pageLook': {
    'parts/Logs.module.css': 42, // the strip's heading button starts on the rows' edge (kit Button --words-start)
  },
  'ui.rawControl': {
    'parts/LogList.tsx': 1,
    'parts/ProgramOutput.tsx': 1,
  },
  // ui:end
};
