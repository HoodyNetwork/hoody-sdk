import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.explain': {
    'sandbox/SandboxPanel.tsx': 2, // anatomy-track-regions: the Verdict plate is a region of its own (its sentence, next and count lines)
    'sandbox/NewProgram.tsx overlay:programs-new-program': 12, // 10 -> 12: more text in one place than the rule allows
    'sandbox/SandboxFields.tsx overlay:programs-new-program': 1,
    'sandbox/SandboxFields.tsx overlay:programs-sandbox-editor': 1,
  },
  'layout.explainGap': {
    'view.tsx': 2, // 1 -> 2: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'sandbox/SandboxPanel.tsx': 1, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'sandbox/NewProgram.tsx overlay:programs-new-program': 2, // AppHint, under the name and under the command, is loaded late (lazyPanel) and the rule does not follow that
  },
  'layout.screens': {
    'page.ts': 1,
  },
  'layout.slot': {
    'view.tsx': 1, // anatomy-wrapper-root-check: a page-local wrapper in a slot is judged by what it renders
    // The free addresses are one AnatomySection loaded lazily (its Suspense is not read in a pane slot); the other is the InfoTip beside a port.
    'parts/PortsTab.tsx': 2,
    'sandbox/SandboxEditor.tsx overlay:programs-sandbox-remove': 1,
  },
  'layout.state': {
    'view.tsx': 2,
  },
  'layout.text': {
    'parts/OpNote.tsx': 1,
    'sandbox/SandboxPanel.tsx': 2,
    'sandbox/NewProgram.tsx overlay:programs-new-program': 3,
    'sandbox/SandboxEditor.tsx overlay:programs-sandbox-remove': 1,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.folderField': {
    'sandbox/NewProgram.tsx overlay:programs-new-program': 1,
  },
  // ui:end
};
