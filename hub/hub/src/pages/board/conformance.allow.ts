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
    'parts/EmptySlot.tsx': 1,
    'parts/Picker.tsx': 1,
    'parts/ProgramView.tsx': 1,
  },
  'std.classicLink': {
    // Put on Board adds a tile through this Board's ?add= link; the classic Board view takes no add, so on a
    // classic Board link the action does not exist (Apps' row, the same reason).
    'BoardAddButton.tsx': 1,
  },
  'std.meter': {
    // No meter: the value of the kit's own Splitter, written onto it while a divider is dragged, so the Board is not drawn
    // again for every move.
    'parts/livePlaces.ts': 1,
  },
  'noarg.allowed': {
    'parts/Tile.tsx': { 'power.dismiss()': 'board lifecycle.ts wrapper: computerLifecycle.dismiss({ id, op }) (hold required by tsc)' },
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'broadcast/Broadcast.tsx': 5,
    'options/Panel.tsx': 1,
    'options/Rows.tsx overlay:board-options-panel': 2, // Scoped to this overlay by its literal overlayId.
    'parts/BrowserForm.tsx': 2,
    'parts/Chips.tsx': 1,
    'parts/EmptySlot.tsx': 2,
    'parts/Picker.tsx': 2,
    'parts/ProgramView.tsx': 1,
    'parts/SshForm.tsx': 2,
    'parts/Strip.tsx': 1,
    'parts/Tile.tsx': 3,
  },
  'layout.cssGap': {
    'broadcast/broadcast.module.css': 1,
    'options/options.module.css': 3,
    'parts/board.module.css': 4, // Page CSS sets grid or flex spacing for its bespoke layout.
  },
  'layout.cssMargin': {
    'parts/board.module.css': 3,
  },
  'layout.cssReach': {
    'broadcast/broadcast.module.css': 3,
    'options/options.module.css': 2,
  },
  'layout.cssType': {
    'parts/board.module.css': 1,
  },
  'layout.explain': {
    'broadcast/Broadcast.tsx': 12,
    'parts/BoardView.tsx overlay:board-change-tile': 4, // Scoped to this overlay by its literal overlayId.
    'parts/DevToolsDialog.tsx overlay:board-devtools': 1, // Scoped to this overlay by its literal overlayId.
    'parts/RestartDialog.tsx overlay:board-restart-terminal': 1, // Scoped to this overlay by its literal overlayId.
    'parts/ShellDialog.tsx overlay:board-shell-dismiss': 1, // Scoped to this overlay by its literal overlayId.
    'parts/TileCard.tsx': 2, // Combined guidance copy across the controls in this region.
  },
  'layout.explainGap': {
    'broadcast/Broadcast.tsx': 3,
    'navCount.ts': 1,
    'options/Panel.tsx': 1,
    'options/Panel.tsx overlay:board-options-panel': 33, // Scoped to this overlay by its literal overlayId.
    'options/Rows.tsx overlay:board-options-panel': 104, // Scoped to this overlay by its literal overlayId.
    'options/ShellRow.tsx overlay:board-options-panel': 8, // Dynamic or helper-composed text in this region is opaque to static counting.
    'parts/ProgramView.tsx overlay:board-pick-another': 14, // Scoped to this overlay by its literal overlayId.
    'parts/RestartDialog.tsx overlay:board-restart-terminal': 1, // Scoped to this overlay by its literal overlayId.
    'view.tsx': 37, // Dynamic or helper-composed text in this region is opaque to static counting. 35 -> 36: a new conversation's box keeps its words through a function of its own. 36 -> 37: "Send again", the button the kit hands to a stopped turn's own part (SignInTurn `again`), no other text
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
  'layout.screens': {
    'page.ts': 1,
    'view.tsx': 1,
  },
  'layout.slot': {
    'broadcast/Broadcast.tsx': 1,
    'options/Panel.tsx': 1,
    'options/Panel.tsx overlay:board-options-panel': 2, // Scoped to this overlay by its literal overlayId.
    'parts/EmptySlot.tsx': 2, // the welcome is the kit EmptyState with Add (a Popover), Open a terminal and the recent picks as its action
    'parts/Picker.tsx': 3,
    'parts/Tile.tsx': 1,
    'parts/TileCard.tsx': 1,
  },
  'layout.state': {
    'broadcast/Broadcast.tsx': 4,
    'options/Panel.tsx overlay:board-options-panel': 2, // Scoped to this overlay by its literal overlayId.
    'parts/BoardView.tsx': 1,
    'parts/EmptySlot.tsx': 1, // the Board's welcome is the kit EmptyState outside a Section
    'parts/Picker.tsx': 18,
    'parts/ProgramView.tsx': 2,
    'parts/SshForm.tsx': 1,
    'parts/TileCard.tsx': 1,
  },
  'layout.text': {
    'broadcast/Broadcast.tsx': 21,
    'options/Preview.tsx overlay:board-options-panel': 8, // Scoped to this overlay by its literal overlayId.
    'options/Rows.tsx overlay:board-options-panel': 1, // Scoped to this overlay by its literal overlayId.
    'parts/BoardView.tsx': 1,
    'parts/Picker.tsx': 3,
    'parts/ProgramView.tsx': 1,
    'parts/Tile.tsx': 2,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'parts/BoardView.tsx': 1,
    'parts/ProgramView.tsx': 1,
  },
  'ui.folderField': {
    'options/model.ts': 3,
  },
  'ui.kitClass': {
    'broadcast/Broadcast.tsx': 1, // Kit component positioned via a page layout class.
    'options/Panel.tsx overlay:board-options-panel': 1, // Scoped to this overlay by its literal overlayId.
    'options/Rows.tsx overlay:board-options-panel': 1, // Scoped to this overlay by its literal overlayId.
    'parts/BoardView.tsx': 1,
    'parts/Picker.tsx': 3,
    'parts/Tile.tsx': 1,
  },
  'ui.pageLook': {
    'broadcast/broadcast.module.css': 18,
    'options/options.module.css': 17,
    'options/Preview.tsx overlay:board-options-panel': 13, // Scoped to this overlay by its literal overlayId.
    'parts/board.module.css': 107, // Page CSS applies theme surface, border, or type tokens to bespoke layout parts.
    'parts/ConvTile.module.css': 2,
  },
  'ui.rawControl': {
    'broadcast/Broadcast.tsx': 1,
    'options/Panel.tsx overlay:board-options-panel': 1, // Scoped to this overlay by its literal overlayId.
    'parts/BoardView.tsx': 2,
    'parts/BrowserForm.tsx': 1,
    'parts/Chips.tsx': 2,
    'parts/EmptySlot.tsx': 1,
    'parts/Frame.tsx': 1,
    'parts/Picker.tsx': 7,
    'parts/SshForm.tsx': 1,
    'parts/Tile.tsx': 2,
  },
  // ui:end
};
