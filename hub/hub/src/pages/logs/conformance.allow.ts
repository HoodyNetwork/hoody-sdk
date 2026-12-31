// Outstanding conformance exceptions for this page. Paths start in the page folder.
import type { PageAllow } from '@app/conformance/allow';

/** Each count falls as its matching sites are fixed. */
export const allow: PageAllow = {
  'std.deepImport': {
    'parts/Thing.tsx': true, // Rows and ThingRow, the row a thing has on every page: not exported from the kit's barrel
  },
  'literal.hubText': {
    'parts/Bands.tsx': [1, 'signIn.label: the kit\'s own Sign in word (useSignInAction), a fixed Hub string'],
  },
  'std.textarea': {
    'parts/ExplainDrawer.tsx': 3, // read-only: the text the AI helper reads, the same as it is sent, and the instructions (selectable, scrollable)
  },
  dataView: {
    'world.ts': ['matchesFilters'],
  },
  'ui.actionTwice': {
    'view.tsx': 1, // the reset button stands beside the menu item when one filter is on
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
    'parts/Bands.tsx': 2, // 1 -> 2: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/ExplainDrawer.tsx': 5,
    'parts/IpBadge.tsx': 1, // country-name flag label + unknown title; data labels, not prose
    'parts/LogList.tsx': 1,
    'parts/ProgramOutput.tsx': 5,
    'scrub.ts': 4,
    'view.tsx': 2, // lazy chunk: the detector cannot follow kit lazyPanel (same as vms); 1 -> 2: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
  },
  'layout.overlayId': {
    'parts/ExplainDrawer.tsx': 1,
  },
  'layout.screens': {
    'page.ts': 1,
    'view.tsx': 1,
  },
  'layout.slot': {
    'view.tsx': 4, // 3 -> 4: own markup in a kit place
  },
  'layout.state': {
    'parts/Bands.tsx': 7, // +1: the failed log read (ComputerReads) replaces the content; no kit holder with state yet
    'parts/Inspector.tsx': 2,
    'parts/LogList.tsx': 1,
    'parts/ProgramOutput.tsx': 4,
    'view.tsx': 3,
  },
  'layout.text': {
    'parts/ExplainDrawer.tsx': 6, // 4 -> 6: text in an own element of the page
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
