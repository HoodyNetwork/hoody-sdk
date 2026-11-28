import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'sandbox/SandboxPanel.tsx': 2,
  },
  'layout.explain': {
    'sandbox/SandboxPanel.tsx': 2, // anatomy-track-regions: the Verdict plate is a region of its own (its sentence, next and count lines)
    'view.tsx': 1,
    'parts/Detail.tsx overlay:programs-confirm': 1,
    'sandbox/NewProgram.tsx overlay:programs-new-program': 10,
    'sandbox/SandboxFields.tsx overlay:programs-new-program': 1,
    'sandbox/SandboxFields.tsx overlay:programs-sandbox-editor': 1,
  },
  'layout.explainGap': {
    'view.tsx': 1,
  },
  'layout.legacy': {
    'parts/NameCell.tsx': 1,
    'view.tsx': 3,
  },
  'layout.screens': {
    'page.ts': 1,
  },
  'layout.slot': {
    'view.tsx': 2, // anatomy-wrapper-root-check: a page-local wrapper in a slot is judged by what it renders
    'parts/Detail.tsx overlay:programs-confirm': 1,
    'sandbox/SandboxEditor.tsx overlay:programs-sandbox-remove': 1,
  },
  'layout.state': {
    'view.tsx': 5,
  },
  'layout.text': {
    'parts/Addresses.tsx': 1,
    'parts/Detail.tsx': 1,
    'parts/OpNote.tsx': 1,
    'sandbox/SandboxPanel.tsx': 2,
    'parts/Detail.tsx overlay:programs-confirm': 3,
    'sandbox/NewProgram.tsx overlay:programs-new-program': 3,
    'sandbox/SandboxEditor.tsx overlay:programs-sandbox-remove': 1,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.folderField': {
    'sandbox/NewProgram.tsx overlay:programs-new-program': 1,
  },
  'ui.pageLook': {
    'parts/Addresses.module.css': 3,
  },
  // ui:end
  'ui.nativeTitle': {
    'parts/NameCell.tsx': 1,
  },
};
