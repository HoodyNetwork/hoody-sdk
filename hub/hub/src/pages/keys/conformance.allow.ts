import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  'std.deepImport': {
    'parts/SshTab.tsx': true,
  },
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
    'parts/KeyFields.tsx': 1,
    'parts/KeyInspector.tsx': 1,
    'parts/KeysTab.tsx': 1,
    'parts/ShareComputers.tsx': 1,
    'parts/ShareDrawer.tsx': 1,
    'parts/SharedTab.tsx': 1,
    'parts/SshTab.tsx': 2,
  },
  'layout.cssGap': {
    'parts/keys.module.css': 15,
  },
  'layout.explain': {
    'parts/MintPanels.tsx': 1,
    // the inspector ⋯ items' disabled reasons (every off item says why, the kit's menu rule), counted with the region: Copy and Delete sit in separate groups, so a held key's menu shows the same reason under both
    'view.tsx': 1,
    'parts/ShareShown.tsx': 3,
  },
  'layout.explainGap': {
    'parts/CopyKeyDrawer.tsx': 2,
    'parts/HeldField.tsx': 3,
    // RightsPicker's optional-prop text, none passed from KeyFields; the rule reads absent props as unknown.
    'parts/KeyFields.tsx': 1,
    'parts/KeyInspector.tsx': 1,
    'parts/MintPanels.tsx': 2,
    'parts/NewKeyDrawer.tsx': 3,
    'parts/RightsPicker.tsx': 1,
    'parts/ShareComputers.tsx': 2,
    'parts/ShareDrawer.tsx': 2,
    'parts/ShareShown.tsx': 8,
    'view.tsx': 3,
  },
  'layout.heading': {
    'parts/KeyInspector.tsx': 1,
    'parts/SharedTab.tsx': 1,
  },
  'layout.landmark': {
    'parts/KeyInspector.tsx': 1,
    'parts/SshTab.tsx': 1,
  },
  'layout.legacy': {
    'parts/Frame.tsx': 1,
    'parts/KeyInspector.tsx': 1,
    'parts/ShareComputers.tsx': 1,
  },
  'layout.localChrome': {
    'parts/KeyInspector.tsx': 1,
    'parts/SharedTab.tsx': 1,
    'parts/SshTab.tsx': 1,
  },
  'layout.overlayId': {
    'parts/CopyKeyDrawer.tsx': 1,
    'parts/Dismiss.tsx': 1,
    'parts/EditKeyDrawer.tsx': 1,
    'parts/KeysTab.tsx': 1,
    'parts/NewKeyDrawer.tsx': 1,
    'parts/ShareDrawer.tsx': 1,
    'parts/ShareEditDrawer.tsx': 1,
    'parts/SharedTab.tsx': 1,
    'parts/SshTab.tsx': 1,
  },
  'layout.screens': {
    'page.ts': 1,
    'view.tsx': 1,
  },
  'layout.slot': {
    'parts/EditKeyDrawer.tsx': 1,
    // raw <span> that same-file helpers return into DataTable cells
    'parts/KeysTab.tsx': 14, // a value written directly in a slot that takes no text must be one the check can read
    'parts/SharedTab.tsx': 3,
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
    'parts/EditKeyDrawer.tsx': 1,
    'parts/KeyFields.tsx': 1,
    'parts/KeysTab.tsx': 7,
    'parts/RightsPicker.tsx': 1,
    'parts/ShareComputers.tsx': 7,
    'parts/ShareDrawer.tsx': 11,
    'parts/SharedTab.tsx': 1, // the 7 Action-cell notes are the kit RowNote (it wraps in the cell); share.header stays: no Section here, a kit Section is h3 and its 213 chars exceed the 150-char explain budget
    'parts/SshTab.tsx': 2,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.computerList': {
    'parts/ShareComputers.tsx': 1,
  },
  'ui.kitClass': {
    'parts/ShareNote.tsx': 1,
    'parts/CopyKeyDrawer.tsx': 1,
    'parts/RightsPicker.tsx': 1,
    'parts/ShareShown.tsx': 3,
  },
  'ui.nativeTitle': {
    'parts/KeysTab.tsx': 1,
  },
  'ui.pageLook': {
    'parts/keys.module.css': 56,
  },
  'ui.rawControl': {
    'parts/CopyKeyDrawer.tsx': 1,
    'parts/EditKeyDrawer.tsx': 1,
    'parts/KeyFields.tsx': 1,
    'parts/MintPanels.tsx': 1,
    'parts/NewKeyDrawer.tsx': 1,
  },
  // ui:end
};
