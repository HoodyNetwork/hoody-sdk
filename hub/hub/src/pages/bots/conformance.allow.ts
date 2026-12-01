import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  'std.breakpoint': {
    'parts/pane.module.css': 1,
  },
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
    'parts/LinkTab.tsx': 1,
    'parts/WorkTab.tsx': 3,
    'tile.tsx': 1,
  },
  'layout.cssGap': {
    'parts/KeyShare.module.css': 1,
    'parts/pane.module.css': 15,
  },
  'layout.cssMargin': {
    'parts/pane.module.css': 8, // pane margins the kit layout does not set yet
  },
  'layout.cssReach': {
    'parts/pane.module.css': 5,
  },
  'layout.cssType': {
    'parts/pane.module.css': 2,
  },
  'layout.drawerOl': {
    'parts/ArchiveDrawer.tsx overlay:bots-archive-drawer': 1,
  },
  'layout.explain': {
    'parts/AutoApprove.tsx overlay:bots-autoapprove-confirm': 2,
    'parts/ChatAppsTab.tsx overlay:bots-chat-apps-drawer': 3, // the add flow's connect step (the agent's steps, the paste row and the secret fields' promises, 173 characters) and its Options fold (name help and the webhook choice's help, 232 characters)
    'parts/ChatFlow.tsx overlay:bots-chat-apps-drawer': 6, // the rule reads StepList item text and notes and Why answers: the Setup Track owner steps and the add-people StepLists count here
    'parts/ChatPeople.tsx overlay:bots-chat-apps-drawer': 1, // the People section: its three one-line invite steps with the notices under them (206 characters)
    'parts/ChatPeople.tsx overlay:bots-people-add': 2, // the first-owner line is a Band attached to the Owner switch
    'parts/ChatPeople.tsx overlay:bots-people-edit': 1, // the owner lines are Bands attached to the Owner switch
    'parts/ChatPeople.tsx overlay:bots-people-remove': 2,
    'parts/LinkDrawers.tsx overlay:bots-give-link-drawer': 1, // the name field's help with the address plate's next line (223 characters)
    'parts/LinkDrawers.tsx overlay:bots-link-key-drawer': 5,
    'parts/LinkTab.tsx': 4,
    'parts/MessageTask.tsx overlay:bots-message-task-drawer': 3,
    'parts/NewBotDrawer.tsx overlay:bots-new-bot-autoapprove': 2,
    'parts/NewBotDrawer.tsx overlay:bots-new-bot-drawer': 3, // one help line per row, the two switches within one budget; left: the drawer's own region (outcome banners, More options)
    'parts/RailDrawer.tsx': 1, // the helper model and effort pickers' field help in the Helpers settings (178 characters)
    'parts/SettingsDrawer.tsx overlay:bots-settings-autoapprove': 2,
    'view.tsx': 3, // the Activity composer's field help joins the pane's explanation (a kit gap); sibling conditionals on exclusive conditions count once (the longest); 3, not 1: the Bot ⋯ items an agent too old turns off each say why (every off item says why, the kit's menu rule), counted with the region, as on keys
  },
  'layout.explainGap': {
    'parts/RailLine.tsx': 1, // the web rail line is drawn by a table column's cell, which the rule cannot follow to its render
    'parts/ArchiveDrawer.tsx overlay:bots-archive-drawer': 1, // archive rows drawn by the Activity log's LogItem
    'parts/Bits.tsx': 1,
    'parts/ChatAppsTab.tsx overlay:bots-chat-apps-drawer': 1, // the add flow's StepList groups are built from the agent's own steps (a filter and a map the rule cannot read)
    'parts/ChatChats.tsx overlay:bots-chats-settings': 1,
    'parts/ChatFlow.tsx overlay:bots-chat-apps-drawer': 1, // StepList groups and Why are read; the one left is withParts' map over data of unknown size
    'parts/ChatPeople.tsx overlay:bots-people-add': 1,
    'parts/ChatPeople.tsx overlay:bots-people-edit': 1,
    'parts/ChatSettings.tsx overlay:bots-chat-settings-bot': 9, // five of them: the reset cell's label, which the rule does not read in the SettingRow reset prop
    'parts/LinkDrawers.tsx overlay:bots-give-link-drawer': 1,
    'parts/LinkTab.tsx': 5, // explanation gaps the rule does not read yet
    'parts/NewBotDrawer.tsx overlay:bots-new-bot-drawer': 7,
    'parts/RailDrawer.tsx': 7, // the settings drawer footer's submitDisabled reads the Behaviour text checks, which the rule counts as text; the Setup Verdict and Track (segments, count, next, the sentence call, the steps map), the add flow's Track step why and foot, and SecretInput promises are kit props the rule does not read yet
    'parts/SettingsDrawer.tsx overlay:bots-settings-drawer': 2, // the model chooser's leave and restore props and the helper rows' spread, which the rule cannot read
    'tile.tsx': 4, // LiveReply's model text and the kit Composer notes/attachments props the rule cannot read (kit gap)
    'view.tsx': 10, // 10, not 9: the ⋯ menu is read entry by entry (anatomy menus: DetailHeader), and its two spreads (BotPane settingsDetails.entries, goes) are unreadable entries where the old rule saw one prop; the waiting card's text is read where ActivityTab draws it and where the gate prop is passed; the voice mark on a spoken row is plain text in the row's time span; LiveReply's model text and kit Composer props the rule cannot read (kit gap)
    'widget.tsx': 1,
  },
  'layout.heading': {
    'parts/ActivityTab.tsx': 4,
  },
  'layout.landmark': {
    'parts/ActivityTab.tsx': 4,
    'parts/ChatAppsTab.tsx overlay:bots-chat-apps-drawer': 3,
    'parts/RailDrawer.tsx': 1,
  },
  'layout.legacy': {
    'parts/BotPane.tsx': 1,
  },
  'layout.localChrome': {
    'parts/ActivityTab.tsx': 3,
    'parts/ChatAppsTab.tsx': 1,
    'parts/RailDrawer.tsx': 1,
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
    'parts/BotPane.tsx': 3, // a value written directly in a slot that takes no text must be one the check can read
    'parts/ChatAppsTab.tsx': 2, // a value written directly in a slot that takes no text must be one the check can read
    'parts/ChatAppsTab.tsx overlay:bots-chat-apps-drawer': 1,
    'parts/ChatFlow.tsx overlay:bots-chat-apps-drawer': 1, // a value written directly in a slot that takes no text must be one the check can read
    'parts/ChatPeople.tsx overlay:bots-chat-apps-drawer': 1, // the notices condition: a value written directly in a slot that takes no text must be one the check can read
    'parts/LinkDrawers.tsx overlay:bots-give-link-drawer': 1,
    'parts/LinkDrawers.tsx overlay:bots-link-key-drawer': 2, // Drawer.footer's two branches each pass DrawerFooter (raw div)
    'parts/LinkDrawers.tsx overlay:bots-link-limits-drawer': 1,
    'parts/LinkDrawers.tsx overlay:bots-link-repoint-drawer': 1,
    'parts/LinkTab.tsx': 1, // a value written directly in a slot that takes no text must be one the check can read
    'parts/MessageTask.tsx overlay:bots-message-task-drawer': 1,
    'parts/NewBotDrawer.tsx overlay:bots-new-bot-drawer': 2, // Drawer.footer's two branches each pass DrawerFooter (raw div)
    'parts/Say.tsx': 3, // a value written directly in a slot that takes no text must be one the check can read
    'parts/SettingsDrawer.tsx overlay:bots-settings-drawer': 2, // OutcomeBanner.body's two branches each hold a TextButton
    // The list draws no lead status-dot column (a row's state is its pill).
    // A page-local wrapper in a slot is judged by what it renders.
    'view.tsx': 15, // "N more stopped computers" in the empty state's secondary slot is the kit PageLinkTo; a value written directly in a slot that takes no text must be one the check can read; the web rail's line (a cut sentence, then the chat apps' marks at its end) and the status cell's hidden words for it (a kit gap: no cell part cuts a sentence beside whole marks)
    'widget.tsx': 1,
  },
  'layout.state': {
    'parts/ActivityTab.tsx': 3,
    'parts/ArchiveDrawer.tsx overlay:bots-archive-drawer': 3, // loading/failed/empty as the Activity log draws them
    'parts/BotPane.tsx': 3,
    'parts/ChatAppsTab.tsx': 1,
    'parts/LinkTab.tsx': 1, // a DataTable's own empty state in a Section that takes a state
    'parts/WorkTab.tsx': 2,
    'tile.tsx': 4,
    'view.tsx': 7,
    'widget.tsx': 3,
  },
  'layout.text': {
    'parts/TaskCell.tsx': 1, // known debt in the task cell
    'parts/ActivityTab.tsx': 6, // the voice mark on a spoken row is plain text inside the existing time span
    'parts/BotPane.tsx': 1, // "This Bot runs on <name>" holds the kit ComputerLink
    'parts/ChatAppsTab.tsx': 1, // the add flow's presses sit in the step feet
    'parts/ChatAppsTab.tsx overlay:bots-chat-apps-drawer': 1, // a chat app's name drawn beside its mark in a span
    'parts/ChatFlow.tsx overlay:bots-chat-apps-drawer': 2, // the owner and invite steps are StepLists
    'parts/GateCard.tsx': 1,
    'parts/KeyShare.tsx': 1, // the address row and the warning are a kit CopyField and Notice
    'parts/LinkTab.tsx': 1,
    'parts/MessageTask.tsx overlay:bots-message-task-drawer': 1,
    'parts/WorkTab.tsx': 2,
    'view.tsx': 2, // the note under a Start band another page holds: its sentence with the kit HeldFromLink
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.computerList': {
    'parts/LinkDrawers.tsx overlay:bots-link-repoint-drawer': 1,
    'parts/SettingsDrawer.tsx': 1,
  },
  'ui.kitClass': {
    'parts/ActivityTab.tsx': 2, // Activity tab sites the kit does not cover yet
    'parts/BotPane.tsx': 2,
    'parts/ChatFlow.tsx overlay:bots-chat-apps-drawer': 3, // Chat apps drawer sites the kit does not cover yet
    'parts/KeyShare.tsx': 3,
    'view.tsx': 1, // the Computer cell's class is on its own span
  },
  'ui.pageLook': {
    'parts/KeyShare.module.css': 3,
    'parts/pane.module.css': 66, // the web rail's whole-or-nothing phrase box (railWhole)
    'tile.module.css': 1,
  },
  'ui.rawControl': {
    // Escape in the model chooser is its Back. The React onKeyDown on the chooser's
    // wrapper runs after the chooser's own Escapes and before the Drawer's dismiss; the kit has no hook for it yet.
    'parts/NewBotDrawer.tsx overlay:bots-new-bot-drawer': 1,
  },
  // ui:end
};
