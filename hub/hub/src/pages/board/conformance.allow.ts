import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  'literal.hubText': {
    'parts/Tile.tsx': [1, 'HeldCard openSender page: heldFrom.name is a fixed t(\'tile.sender*\') string (computerLinks.ts)'],
    'parts/BrowserForm.tsx': [1, 'Start {{name}}: name is t(\'tile.name\') for the browser being started (browser-N), a fixed Hub string'],
    'BoardAddButton.tsx': [1, 'named form Put {{what}} on Board: its one caller (guide Sections.tsx More programs) passes t(\'program.code|sqlite\'), fixed Hub strings'],
  },
  'literal.debt': {
    'options/Panel.tsx': 1,
    'parts/BoardView.tsx': 1,
    'parts/EmptySlot.tsx': 1,
    'parts/Picker.tsx': 1,
    'parts/ProgramView.tsx': 1,
  },
  'std.classicLink': {
    // Put on Board adds a tile through this Board's ?add= link; the classic Board view takes no add, so on a
    // classic Board link the action does not exist (Apps' row, the same reason).
    'BoardAddButton.tsx': 1,
  },
  'noarg.allowed': {
    'parts/Tile.tsx': { 'power.dismiss()': 'board lifecycle.ts wrapper: computerLifecycle.dismiss({ id, op }) (hold required by tsc)' },
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'broadcast/Broadcast.tsx': 5,
    'options/Panel.tsx': 1,
    'options/Rows.tsx': 2,
    'options/ShellRow.tsx': 1,
    'parts/BrowserForm.tsx': 2,
    'parts/Chips.tsx': 1,
    'parts/EmptySlot.tsx': 2,
    'parts/Picker.tsx': 2,
    'parts/ProgramView.tsx': 1,
    'parts/SshForm.tsx': 2,
    // Boards ▾ and New Board are the kit Tabs' own row slots (before/after), so the Boards zone
    // needs no wrapper of its own; the end group stays.
    'parts/Strip.tsx': 1,
    'parts/Tile.tsx': 3,
  },
  'layout.cssGap': {
    'broadcast/broadcast.module.css': 1,
    'options/options.module.css': 3,
    'parts/board.module.css': 3,
  },
  'layout.cssMargin': {
    'parts/board.module.css': 3,
  },
  'layout.cssReach': {
    'broadcast/broadcast.module.css': 3,
    'options/options.module.css': 2,
  },
  'layout.explain': {
    'broadcast/Broadcast.tsx': 13,
    'parts/BoardView.tsx': 4,
    'parts/BrowserForm.tsx': 2,
    'parts/DevToolsDialog.tsx': 1,
    'parts/RestartDialog.tsx': 1,
    'parts/ShellDialog.tsx': 1,
    // Every tile placeholder card is this one kit EmptyState: a canvas tile has no Section; actions arrive via Tile cardActions.
    'parts/TileCard.tsx': 1,
  },
  'layout.explainGap': {
    'broadcast/Broadcast.tsx': 5,
    'navCount.ts': 1,
    'options/Panel.tsx': 29,
    'options/Rows.tsx': 104, // FieldRow → kit SettingRow (the rule reads label/help/reset back to the catalogue's dynamic keys)
    'parts/ProgramView.tsx': 15,
    'parts/RestartDialog.tsx': 1,
    'view.tsx': 33,
  },
  'layout.landmark': {
    'parts/Picker.tsx': 1,
  },
  'layout.legacy': {
    'parts/Picker.tsx': 1,
    'parts/Strip.tsx': 1,
  },
  'layout.localChrome': {
    'parts/Picker.tsx': 1,
  },
  'layout.marker': {
    'parts/ConvTile.tsx': 1, // the conversation body is its tile's key owner (data-hub-keys="frame", shell keygate)
    'parts/Strip.tsx': 1,
  },
  'layout.overlayId': {
    'broadcast/Broadcast.tsx': 1,
    'options/Panel.tsx': 1,
    'parts/BoardView.tsx': 2, // the Delete Board confirm was removed (Close Board needs none)
    'parts/DevToolsDialog.tsx': 2,
    'parts/ProgramView.tsx': 1,
    'parts/RestartDialog.tsx': 2,
    'parts/ShellDialog.tsx': 3,
    'parts/Tile.tsx': 1,
  },
  'layout.screens': {
    'page.ts': 1,
    'view.tsx': 1,
  },
  'layout.slot': {
    'broadcast/Broadcast.tsx': 1,
    'options/Panel.tsx': 3,
    'parts/EmptySlot.tsx': 3, // the welcome is the kit EmptyState with Add (a Popover), Open a terminal and the recent picks as its action
    'parts/Picker.tsx': 4,
    'parts/Tile.tsx': 1,
    // Every tile placeholder card is this one kit EmptyState: a canvas tile has no Section; actions arrive via Tile cardActions.
    'parts/TileCard.tsx': 1,
  },
  'layout.state': {
    'broadcast/Broadcast.tsx': 4,
    'options/Panel.tsx': 2,
    'parts/BoardView.tsx': 1,
    'parts/EmptySlot.tsx': 1, // the Board's welcome is the kit EmptyState outside a Section
    'parts/Picker.tsx': 18,
    'parts/ProgramView.tsx': 2,
    'parts/SshForm.tsx': 1,
    // Every tile placeholder card is this one kit EmptyState: a canvas tile has no Section; actions arrive via Tile cardActions.
    'parts/TileCard.tsx': 1,
  },
  'layout.text': {
    'broadcast/Broadcast.tsx': 21,
    'options/Preview.tsx': 8,
    'options/Rows.tsx': 1,
    'options/ShellRow.tsx': 1,
    'parts/BoardView.tsx': 1,
    'parts/Picker.tsx': 3,
    'parts/ProgramView.tsx': 1,
    'parts/Tile.tsx': 2,
  },
  'layout.cssType': {
    'parts/board.module.css': 1,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'options/Panel.tsx': 1,
    'parts/BoardView.tsx': 1,
    'parts/ProgramView.tsx': 1,
  },
  'ui.folderField': {
    'options/model.ts': 3,
  },
  'ui.kitClass': {
    'options/Panel.tsx': 1,
    'options/Rows.tsx': 1,
    'parts/BoardView.tsx': 1,
    'parts/Picker.tsx': 3,
    'parts/Tile.tsx': 1,
  },
  'ui.nativeTitle': {
    'broadcast/Broadcast.tsx': 2,
    'parts/Picker.tsx': 1,
    'parts/Tile.tsx': 1,
  },
  'ui.pageLook': {
    'broadcast/broadcast.module.css': 18,
    'options/Preview.tsx': 13,
    'options/options.module.css': 18,
    // A chat tile lays its own card surface over the Board's program ground; the kit has no tile surface
    'parts/ConvTile.module.css': 2,
    // The strip row draws the kit bar's folder line across the controls.
    // .realmSlot is the width cap on the tile's realm chip (placement only)
    'parts/board.module.css': 101,
  },
  'ui.rawControl': {
    'broadcast/Broadcast.tsx': 1,
    'options/Panel.tsx': 1,
    'parts/BoardView.tsx': 2,
    'parts/BrowserForm.tsx': 1,
    'parts/Chips.tsx': 2,
    'parts/EmptySlot.tsx': 1,
    'parts/Frame.tsx': 1,
    'parts/Picker.tsx': 7,
    'parts/SshForm.tsx': 1,
    'parts/Tile.tsx': 2,
  },
  'ui.rawUrl': {
    'broadcast/Broadcast.tsx': 1,
  },
  // ui:end
};
