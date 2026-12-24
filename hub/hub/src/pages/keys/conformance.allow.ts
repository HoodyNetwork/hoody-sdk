import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  'std.pageLink': {
    'parts/KeysTab.tsx': 1,
    'parts/MintPanels.tsx': 1,
    'parts/SshTab.tsx': 1,
  },
  'literal.debt': {
    // KeyInspector 1 = the lineage TextButton showing a key's own name (x.name): the kit literal check cannot read it yet.
    'parts/KeyInspector.tsx': 1,
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'parts/KeyInspector.tsx': 1,
    'parts/SshTab.tsx': 2,
  },
  'layout.cssGap': {
    'parts/keys.module.css': 7,
  },
  'layout.explain': {
    'parts/MintPanels.tsx': 1,
    // the inspector ⋯ items' disabled reasons (every off item says why, the kit's menu rule), counted with the region: Copy and Delete sit in separate groups, so a held key's menu shows the same reason under both
    'view.tsx': 1,
    'parts/ShareShown.tsx': 3,
  },
  'layout.explainGap': {
    'parts/CopyKeyDrawer.tsx overlay:keys-copy-drawer': 2,
    'parts/HeldField.tsx': 3,
    // RightsPicker's optional-prop text, none passed from KeyFields; the rule reads absent props as unknown.
    'parts/KeyFields.tsx overlay:keys-edit-drawer': 1,
    'parts/KeyInspector.tsx': 1,
    'parts/MintPanels.tsx': 2,
    'parts/NewKeyDrawer.tsx overlay:keys-new-drawer': 3,
    'parts/ShareComputers.tsx': 2,
    'parts/ShareDrawer.tsx overlay:keys-share-drawer': 2,
    'parts/ShareShown.tsx': 8,
    'view.tsx': 3,
  },
  'layout.landmark': {
    'parts/SshTab.tsx': 1,
  },
  'layout.localChrome': {
    'parts/SshTab.tsx': 1,
  },
  'layout.screens': {
    'view.tsx': 1,
  },
  'layout.slot': {
    'parts/EditKeyDrawer.tsx overlay:keys-edit-drawer': 1,
    // raw <span> that same-file helpers return into DataTable cells, plus the realm scope Row in toolbarNote
    'parts/KeysTab.tsx': 4, // a value written directly in a slot that takes no text must be one the check can read
    'parts/SharedTab.tsx': 1,
    // ErrorState.secondary holds a <Link> (an actions slot)
    'parts/SshTab.tsx': 3, // a value written directly in a slot that takes no text must be one the check can read
  },
  'layout.state': {
    'parts/KeysTab.tsx': 3,
    'parts/SharedTab.tsx': 3,
    'parts/SshTab.tsx': 6,
    'view.tsx': 1,
  },
  'layout.text': {
    'parts/ShareDrawer.tsx': 3,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.pageLook': {
    'parts/keys.module.css': 20, // the key's details take the kit pane's own inset and band width (as DetailBody), so they start under the key's name
  },
  'ui.rawControl': {
    'parts/CopyKeyDrawer.tsx': 1,
    'parts/EditKeyDrawer.tsx overlay:keys-edit-drawer': 1,
    'parts/KeyFields.tsx': 1,
    'parts/MintPanels.tsx': 1,
    'parts/NewKeyDrawer.tsx': 1,
  },
  // ui:end
};
