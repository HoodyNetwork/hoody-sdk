import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  'literal.hubText': {
    'parts/Bits.tsx': [1, 'DrawerFooter submitLabel, always a fixed t() string'],
  },
  'noarg.allowed': {
    'data.ts': { 'locked.dismiss()': 'locked.ts useLockedChange' },
    'parts/AutoApprove.tsx': { 'save.dismiss()': 'bots useChange: locked.ts' },
    'parts/ChatAppsTab.tsx': { 'change.dismiss()': 'bots useChange: locked.ts', 'pause.dismiss()': 'bots useChange: locked.ts' },
    'parts/GateCard.tsx': { 'change.dismiss()': 'bots useChange: locked.ts' },
    'parts/LinkDrawers.tsx': { 'act.dismiss()': 'bots useChange: locked.ts', 'patch.dismiss()': 'bots useChange: locked.ts', 'repoint.dismiss()': 'bots useChange: locked.ts', 'create.dismiss()': 'bots useChange: locked.ts' },
    'parts/LinkTab.tsx': { 'p.patch.dismiss()': 'bots useChange: locked.ts', 'p.panic.dismiss()': 'bots useChange: locked.ts', 'p.rotate.dismiss()': 'bots useChange: locked.ts', 'p.keyChange.dismiss()': 'bots useChange: locked.ts', 'p.revokeAll.dismiss()': 'bots useChange: locked.ts' },
    'parts/MessageTask.tsx': { 'send.dismiss()': 'bots useChange: locked.ts (a locked change keyed by Bot and task: frees only its own hold)' },
    'parts/SettingsDrawer.tsx': { 'save.dismiss()': 'bots useChange: locked.ts' },
    'parts/WorkTab.tsx': { 'stop.dismiss()': 'bots useChange: locked.ts' },
    'view.tsx': { 'start.dismiss()': 'useStartComputer wrapper: frees only the Start this page sent, by its variables' },
  },
  'std.chatName': {
    'strings.en.json': 11,
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'parts/ActivityTab.tsx': 2,
    'parts/ArchiveDrawer.tsx overlay:bots-archive-drawer': 1, // Older/Newer pager, drawn as the Activity log's Older row
    'parts/Bits.tsx': 1,
    'parts/ChatAppsTab.tsx overlay:bots-chat-apps-drawer': 1, // the add flow's Back and Connect pair in its open step's foot
    'parts/ChatPeople.tsx overlay:bots-chat-apps-drawer': 2, // the issued code sits in its step row
    'parts/KeyShare.tsx': 1, // the address and its Copy are one CopyField
    'parts/link/LinkSetup.tsx': 1, // Grouped action controls rendered outside an ActionSpec slot.
    'parts/LinkTab.tsx': 1,
    'parts/WorkTab.tsx': 3,
    'tile.tsx': 1,
    'view.tsx': 1, // Grouped action controls rendered outside an ActionSpec slot.
  },
  'layout.cssGap': {
    'parts/KeyShare.module.css': 1,
    'parts/pane.module.css': 11, // Page CSS sets grid or flex spacing for its bespoke layout.
    'parts/Team.module.css': 1, // Page CSS sets grid or flex spacing for its bespoke layout.
  },
  'layout.cssMargin': {
    'parts/pane.module.css': 6, // pane margins the kit layout does not set yet
    'parts/Team.module.css': 4, // Page CSS aligns elements within its custom layout grid.
  },
  'layout.cssReach': {
    'parts/link.module.css': 2, // Page CSS styles nested slots inside a kit container.
    'parts/pane.module.css': 7, // Page CSS styles nested slots inside a kit container.
  },
  'layout.cssType': {
    'parts/pane.module.css': 1,
  },
  'layout.drawerOl': {
    'parts/ArchiveDrawer.tsx overlay:bots-archive-drawer': 1,
  },
  'layout.explain': {
    'parts/AutoApprove.tsx overlay:bots-autoapprove-confirm': 2,
    'parts/ChatAppsTab.tsx overlay:bots-chat-apps-drawer': 3, // the add flow's connect step (the agent's steps, the paste row, the secret fields' promises and its foot line, 173 characters) and its Options fold (name help and the webhook choice's help, 232 characters)
    'parts/ChatFlow.tsx overlay:bots-chat-apps-drawer': 6, // the rule reads StepList item text and notes and Why answers: the Setup Track owner steps and the add-people StepLists count here
    'parts/ChatPeople.tsx overlay:bots-chat-apps-drawer': 1, // the People section: its three one-line invite steps with the notices under them (200 characters)
    'parts/ChatPeople.tsx overlay:bots-people-add': 1, // the role cards' one-line helps and the first-owner band under them (162 characters)
    'parts/ChatPeople.tsx overlay:bots-people-edit': 1, // the owner lines are Bands attached to the Owner switch
    'parts/ChatPeople.tsx overlay:bots-people-remove': 2,
    'parts/HelperModels.tsx overlay:bots-settings-drawer': 1, // Routing: the three mode cards each carry their one-line help (174 characters read as one region)
    'parts/LinkDrawers.tsx overlay:bots-give-link-drawer': 2, // the name field's help with the address plate's next line (223 characters)
    'parts/LinkDrawers.tsx overlay:bots-link-key-drawer': 5,
    'parts/LinkTab.tsx': 8, // Combined guidance copy across the controls in this region.
    'parts/MessageTask.tsx overlay:bots-message-task-drawer': 3,
    'parts/NewBotDrawer.tsx': 1, // the Public link switch's help says both the address the link gets and who can use it (anyone with the key; its secret appears once)
    'parts/NewBotDrawer.tsx overlay:bots-new-bot-autoapprove': 2,
    'parts/NewBotDrawer.tsx overlay:bots-new-bot-drawer': 5, // one help line per row, the two switches within one budget; left: the drawer's own region (outcome banners, More options)
    'parts/Peers.tsx': 1, // Combined guidance copy across the controls in this region.
    'parts/RailDrawer.tsx': 1, // the helper model and effort pickers' field help in the Helpers settings (178 characters)
    'parts/SettingsDrawer.tsx overlay:bots-settings-autoapprove': 2,
    'parts/SettingsDrawer.tsx overlay:bots-settings-drawer': 3, // Combined guidance copy across the controls in this region.
    'parts/WorkersSettings.tsx overlay:bots-settings-drawer': 1, // "Model for new helpers" says its policy and when a saved change applies (workers.applies): new helpers only, helpers at work keep theirs, the Bot hears of it with its next message (194 characters)
    'view.tsx': 2, // the Activity composer's field help joins the pane's explanation (a kit gap); sibling conditionals on exclusive conditions count once (the longest); 3, not 1: the Bot ⋯ items an agent too old turns off each say why (every off item says why, the kit's menu rule), counted with the region, as on keys
  },
  'layout.explainGap': {
    'parts/ActivityTab.tsx overlay:bots-details-drawer': 1, // Dynamic or helper-composed text in this region is opaque to static counting.
    'parts/ArchiveDrawer.tsx overlay:bots-archive-drawer': 1, // archive rows drawn by the Activity log's LogItem
    'parts/Bits.tsx': 1,
    'parts/ChatAppsTab.tsx': 2, // drawn in a lazy chunk (Bots performance); the rule reads the chunk as its own root and counts what it cannot follow there
    'parts/ChatAppsTab.tsx overlay:bots-chat-apps-drawer': 1, // the add flow's StepList groups are built from the agent's own steps (a filter and a map the rule cannot read)
    'parts/ChatChats.tsx overlay:bots-chats-settings': 3, // drawn in a lazy chunk (Bots performance); the rule reads the chunk as its own root and counts what it cannot follow there
    'parts/ChatFlow.tsx overlay:bots-chat-apps-drawer': 1, // StepList groups and Why are read; the one left is withParts' map over data of unknown size
    'parts/ChatPeople.tsx overlay:bots-people-add': 1, // Add's primaryDisabled reason is chosen by a condition chain the rule does not read
    'parts/ChatPeople.tsx overlay:bots-people-edit': 1,
    'parts/ChatSettings.tsx overlay:bots-chat-settings-bot': 8, // five of them: the reset cell's label, which the rule does not read in the SettingRow reset prop
    'parts/ChatSettings.tsx overlay:bots-chats-settings': 5, // drawn in a lazy chunk (Bots performance); the rule reads the chunk as its own root and counts what it cannot follow there
    'parts/LinkDoor.tsx overlay:bots-link-door-drawer': 1, // Dynamic or helper-composed text in this region is opaque to static counting.
    'parts/LinkDrawers.tsx overlay:bots-give-link-drawer': 1,
    'parts/LinkDrawers.tsx overlay:bots-link-key-drawer': 3, // drawn in a lazy chunk (Bots performance); the rule reads the chunk as its own root and counts what it cannot follow there (the key's QR matrix props)
    'parts/LinkTab.tsx': 10, // explanation gaps the rule does not read yet
    'parts/NewBotDrawer.tsx': 1, // Dynamic or helper-composed text in this region is opaque to static counting.
    'parts/NewBotDrawer.tsx overlay:bots-new-bot-drawer': 13, // Dynamic or helper-composed text in this region is opaque to static counting.
    'parts/Peers.tsx': 1, // the change notices: one per change still shown (a list of the session's changes), each in its own words, which the rule cannot read through the map
    'parts/PeersAllow.tsx overlay:bots-peers-allow-drawer': 1, // the pairing's progress: RuleChecklist rows are the step names (peers.step.*), which the rule does not read in its rules prop
    'parts/RailDrawer.tsx': 10, // the Settings and Chat apps drawers are lazy chunks, read as their own roots; the settings drawer footer's submitDisabled reads the Behaviour text checks, which the rule counts as text; the Setup Verdict and Track (segments, count, next, the sentence call, the steps map), the add flow's Track step why and foot, and SecretInput promises are kit props the rule does not read yet
    'parts/SettingsDrawer.tsx overlay:bots-settings-drawer': 5, // the model chooser's leave and restore props and the helper rows' spread, which the rule cannot read
    'parts/Team.tsx': 4, // Dynamic or helper-composed text in this region is opaque to static counting.
    'parts/WorkersSettings.tsx overlay:bots-settings-drawer': 2, // Dynamic or helper-composed text in this region is opaque to static counting.
    'tile.tsx': 5, // LiveReply's model text and the kit Composer notes/attachments props the rule cannot read (kit gap)
    'view.tsx': 22, // the rule cannot follow a lazy component (as ai/tab.tsx's lazy screens), and New Bot, the pane's drawers, Chat apps and Bot-to-Bot are lazy chunks, each in a Suspense; the ⋯ menu is read entry by entry (anatomy menus: DetailHeader), and its two spreads (BotPane settingsDetails.entries, goes) are unreadable entries; the waiting card's text is read where ActivityTab draws it and where the gate prop is passed; the voice mark on a spoken row is plain text in the row's time span; LiveReply's model text and kit Composer props the rule cannot read (kit gap)
    'widget.tsx': 1,
  },
  'layout.heading': {
    'parts/ActivityTab.tsx': 1, // the archive's heading (the Details rail's groups are kit SubSections)
  },
  'layout.landmark': {
    'parts/ActivityTab.tsx': 2, // Semantic landmark wrapping a bespoke multi-part panel.
    'parts/ChatAppsTab.tsx overlay:bots-chat-apps-drawer': 3,
  },
  'layout.legacy': {
    'parts/BotPane.tsx': 1,
  },
  'layout.localChrome': {
    'parts/ActivityTab.tsx': 2,
    'parts/ChatAppsTab.tsx': 1,
  },
  'layout.looseFaqLink': {
    'view.tsx': 1,
  },
  'layout.marker': {
    'parts/LinkTab.tsx': 1,
  },
  'layout.screens': {
    'page.ts': 1,
  },
  'layout.slot': {
    'parts/BotPane.tsx': 2, // a value written directly in a slot that takes no text must be one the check can read
    'parts/ChatAppsTab.tsx': 2, // a value written directly in a slot that takes no text must be one the check can read
    'parts/ChatAppsTab.tsx overlay:bots-chat-apps-drawer': 1,
    'parts/ChatChats.tsx overlay:bots-chat-apps-drawer': 1, // the chat row's list cell: name with its state pill on line 1, then the meta, request and read lines (a div; the kit list cell has no head-plus-lines part)
    'parts/ChatPeople.tsx overlay:bots-chat-apps-drawer': 1, // the notices condition: a value written directly in a slot that takes no text must be one the check can read
    'parts/ChatSettings.tsx': 1, // the push-events tick boxes (up to a dozen) fold into a Disclosure inside their SettingRow; the field slot has no fold
    'parts/HelperModels.tsx overlay:bots-settings-drawer': 1, // Routing's refusal band is attached to the mode's ChoiceCards (its tiers sit in the chosen card); the slot table has no ChoiceCards attach entry
    'parts/LinkDrawers.tsx overlay:bots-give-link-drawer': 1,
    'parts/LinkDrawers.tsx overlay:bots-link-key-drawer': 2, // Drawer.footer's two branches each pass DrawerFooter (raw div)
    'parts/LinkDrawers.tsx overlay:bots-link-limits-drawer': 1,
    'parts/LinkDrawers.tsx overlay:bots-link-repoint-drawer': 1,
    'parts/LinkTab.tsx': 3, // a value written directly in a slot that takes no text must be one the check can read
    'parts/MessageTask.tsx overlay:bots-message-task-drawer': 1,
    'parts/NewBotDrawer.tsx': 1, // the Public link help holds two lines (the address, then who can use it), each in its own span so each reads whole
    'parts/NewBotDrawer.tsx overlay:bots-new-bot-drawer': 2, // Drawer.footer's two branches each pass DrawerFooter (raw div)
    'parts/Peers.tsx': 1, // the change notices: a list over the session's changes, which the check cannot read
    'parts/Say.tsx': 3, // a value written directly in a slot that takes no text must be one the check can read
    'parts/SettingsDrawer.tsx overlay:bots-settings-drawer': 2, // OutcomeBanner.body's two branches each hold a TextButton
    'view.tsx': 12, // a value written directly in a slot that takes no text must be one the check can read; the web rail's line (a cut sentence, then the chat apps' marks at its end; a kit gap: no cell part cuts a sentence beside whole marks)
    'widget.tsx': 1,
  },
  'layout.state': {
    'parts/ActivityTab.tsx': 3,
    'parts/ArchiveDrawer.tsx overlay:bots-archive-drawer': 3, // loading/failed/empty as the Activity log draws them
    'parts/BotPane.tsx': 3,
    'parts/ChatAppsTab.tsx': 1,
    'parts/ChatPeople.tsx overlay:bots-chat-apps-drawer': 1, // Inline loading, empty, or error state managed inside this view.
    'parts/LinkDrawers.tsx overlay:bots-link-repoint-drawer': 1, // Inline loading, empty, or error state managed inside this view.
    'parts/LinkTab.tsx': 1, // a DataTable's own empty state in a Section that takes a state
    'parts/WorkTab.tsx': 2,
    'tile.tsx': 4,
    'view.tsx': 7,
    'widget.tsx': 4, // +1: the failed Bots read with no rows (ComputerReads) replaces the content; no kit holder with state yet
  },
  'layout.text': {
    'parts/ActivityTab.tsx': 8, // the activity headings and row labels
    'parts/ChatAppsTab.tsx': 1, // the add flow's presses sit in the step feet
    'parts/ChatAppsTab.tsx overlay:bots-chat-apps-drawer': 1, // a chat app's name drawn beside its mark in a span
    'parts/ChatFlow.tsx overlay:bots-chat-apps-drawer': 2, // the owner and invite steps are StepLists
    'parts/KeyShare.tsx': 1, // the address row and the warning are a kit CopyField and Notice
    'parts/LinkTab.tsx': 2, // Inline status or supporting text rendered inside a bespoke layout element.
    'parts/MessageTask.tsx overlay:bots-message-task-drawer': 1,
    'parts/NewBotDrawer.tsx': 4, // three label spans in the review rows, and the Public link help's second line (who can use the link) in its own span
    'parts/TaskCell.tsx': 1, // known debt in the task cell
    'parts/WorkTab.tsx': 2,
    'view.tsx': 1, // the note under a Start band another page holds: its sentence with the kit HeldFromLink
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'parts/BotPane.tsx': 1, // Action available in both the primary view or row and the contextual menu.
    'parts/ChatAppsTab.tsx': 2, // Action available in both the primary view or row and the contextual menu.
    'parts/LinkTab.tsx': 2, // Action available in both the primary view or row and the contextual menu.
  },
  'ui.computerList': {
    'parts/LinkDrawers.tsx overlay:bots-link-repoint-drawer': 1,
    'parts/SettingsDrawer.tsx': 1,
  },
  'ui.kitClass': {
    'parts/ActivityTab.tsx': 2, // Activity tab sites the kit does not cover yet
    'parts/BotPane.tsx': 2,
    'parts/ChatSettings.tsx': 1, // the push-events CheckboxGroup lays its boxes in a grid of columns (checkGrid); the kit group has no column layout prop
    'parts/link/LinkSetup.tsx': 1, // Kit component positioned via a page layout class.
    'parts/LinkTab.tsx': 1, // Kit component positioned via a page layout class.
    'parts/Team.tsx': 2, // Kit component positioned via a page layout class.
    'view.tsx': 1, // the Computer cell's class is on its own span
  },
  'ui.nativeTitle': {
    'parts/Team.tsx': 3, // Native title attribute exposing full truncated text on hover.
  },
  'ui.pageLook': {
    'parts/KeyShare.module.css': 2,
    'parts/link.module.css': 37, // Page CSS applies theme surface, border, or type tokens to bespoke layout parts.
    'parts/pane.module.css': 60, // the web rail's whole-or-nothing phrase box (railWhole); the team cards and rail (their activity strip and status track); the pane body hands its contents --pane-inset 0 as the kit DetailBody does (DetailBody would also drop every tab Section a heading level)
    'parts/Team.module.css': 15, // Page CSS applies theme surface, border, or type tokens to bespoke layout parts.
    'tile.module.css': 1,
  },
  'ui.rawControl': {
    'parts/BotPane.tsx': 1, // Native button or control used for a bespoke interactive card or tile.
    'parts/NewBotDrawer.tsx overlay:bots-new-bot-drawer': 1,
  },
  // ui:end
};
