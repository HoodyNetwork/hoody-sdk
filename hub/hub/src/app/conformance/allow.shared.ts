import type { SharedAllow } from './allow';

// Conformance allow-list rows outside pages/ (kit, ask, shell, core). Page rows
// live in pages/<page>/conformance.allow.ts. Paths are relative to hub/src; rows only shrink.
export const shared: SharedAllow = {
  'literal.hubText': {
    'ask/links.tsx': [4, 'useToPage label and ToPageButton label (LinkButton and Button): every caller passes a t(\'ask.*\') string (useToPage: callers in AskPanel only; ToPageButton: callers in AskPanel and Column)'],
    'kit/controls/FileButton.tsx': [1, 'label: each caller passes its own t() string (a kit part, no data of its own)'],
    'kit/data/DataTable.tsx': [1, 'ToolbarAction label: each caller passes its own t() string (computers view: usage, reload, explain access)'],
    'shell/ComputerRequired.shared.tsx': [1, 'none.way.label: noComputersYet\'s own t(\'cr.showAllRealms\') or t(\'cr.getComputer\'), fixed Hub strings'],
    'kit/data/GroupNotes.tsx': [2, 'GroupNoteAction label (TextButton and the chip Button): each caller passes its own t() string (AI chat list Refresh, Bots Try again and Resume; a kit part, no data of its own)'],
    'kit/data/Ids.tsx': [3, 'CopyButton label (primary, and the ghost withLabel) and CopyRefused withLabel: each caller passes its own t() string (Referrals Copy link, CodeBlock code.copyAll, Reply, ErrorDetails, Tile, KeyShare, Mount, DevTools, HeldField/HeldCopy; a kit part, no data of its own)'],
    'kit/states/Toast.tsx': [1, 'action.label: every showToast caller passes a t() string (Keys, Schedules, Share, gallery; a kit part, no data of its own)'],
    'kit/forms/EnvRows.tsx': [1, 'labels.add: each caller passes its own t() string (computers EnvEditor, programs NewProgram)'],
    'kit/overlays/MenuFooter.tsx': [2, 'primary and secondary label: each caller passes its own t() string (a kit part, no data of its own)'],
    'kit/pickers/ModelBrowser.tsx': [2, 'Back ({label}: always a t() back word) and Set up Claude Code (t(\'dir.setupFor\') over t(\'mc.claude\'))'],
    'kit/pickers/ModelListbox.tsx': [2, 'ModelPager prev/next: the pager words, always the caller\'s t(\'page.prev\')/t(\'page.next\') (ModelBrowser)'],
    'kit/forms/Secret.tsx': [1, 'copyLabel: kit strings only'],
    'kit/controls/UpgradeLink.tsx': [1, 'near/full label: kit upgrade.near/full over each caller\'s own t() string ("Get more room"); a kit part, no data of its own'],
    'kit/states/LoadScreen.tsx': [1, 'the tour panel\'s way back (TourPanel back.label): the caller\'s own t() string (onboarding plans.back, "Back to tour"); a kit part, no data of its own'],
    'kit/gallery/kit2.tsx': [1, 'KEY_J, a capital letter already'],
  },
  'literal.debt': {
    // AskPanel 1 = the header's target chip; the stopped band's Start shows a fixed word.
    'ask/AskPanel.tsx': 1,
    // The row's inline action, drawn as a TextButton and as a Button: `inline.short ?? inline.label` from the caller's row action.
    'kit/data/DataTable.tsx': 2,
    'kit/forms/CodeEditor.tsx': 1,
    'kit/forms/Form.tsx': 1,
    // ListDetailPage 1 = the back button's title, which can be a computer's name: debt until the kit table takes literal titles, then its row goes.
    'kit/layouts/ListDetailPage.tsx': 1,
    'kit/layouts/PageHeader.tsx': 2,
    'kit/overlays/Dialog.tsx': 2,
    'kit/overlays/Drawer.tsx': 3,
    // Model chooser: Button has no literal prop, so data labels count here until it
    // has one. ModelBrowser 5 = Set up {provider} x2, More in {provider}, the next-view opener, the provider card row.
    // Provider rows (search results, All providers) are ListItemButtons, which draw a name as written.
    'kit/pickers/ModelBrowser.tsx': 5,
    // AgentState's one action helper draws every state's Button and TextButton from a label
    // variable; two labels hold data (Start {computer}, Open {computer}), the rest are its own t() words. Debt while Button
    // has no literal prop, as above.
    'kit/agent/states/AgentStates.tsx': 2,
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'ask/AskPanel.tsx': 8,
    'ask/Column.tsx': 5,
    'kit/gallery/aiConversation.tsx': 1,
    'kit/gallery/overlays.tsx': 1,
    'shell/AppShell.tsx': 1,
    'shell/CommandPalette.tsx': 1,
    'shell/LockNotices.tsx': 1,
    'shell/RenameRealms.tsx': 2,
    'shell/chrome.tsx': 1,
    'shell/notify/NotifyHint.tsx': 1,
  },
  'layout.heading': {
    'ask/AskPanel.tsx': 1,
    'kit/agent/ConvHeader.tsx': 1,
    'kit/agent/DetailsPanel.tsx': 1, // Running now and Where it runs are kit SubSections
    'kit/agent/GateCard.tsx': 3,
    'kit/layouts/Layouts.tsx': 5,
    'kit/layouts/ListDetailPage.tsx': 1,
    'kit/layouts/PageHeader.tsx': 1,
    'kit/pickers/ModelBrowser.tsx': 3,
    'kit/pickers/ModelChooser.tsx': 1,
    'kit/pickers/ModelPickBody.tsx': 1,
    'kit/pickers/ProviderDirectory.tsx': 3,
    'kit/states/States.tsx': 2,
    'shell/LockScreen.tsx': 1,
    'shell/ShortcutsSheet.tsx': 1,
    'shell/Switchers.tsx': 2,
    'shell/notices.tsx': 1,
  },
  'layout.landmark': {
    'ask/AskPanel.tsx': 3,
    'kit/forms/SshKeyHelp.tsx': 2,
    'kit/gallery/aiConversation.tsx': 1,
    'kit/gallery/overlays.tsx': 1,
    'kit/pickers/ModelBrowser.tsx': 2,
    'kit/pickers/ModelChooser.tsx': 1,
    'kit/pickers/ProviderDirectory.tsx': 3,
  },
  'layout.legacy': {
    'kit/agent/SessionTab.tsx': 2,
    'kit/gallery/chooser.tsx': 2,
    'kit/gallery/computerPicker.tsx': 1,
    'kit/gallery/dataview.tsx': 2,
    'kit/gallery/hubforms.tsx': 6,
    'kit/gallery/kit2.tsx': 22,
    'kit/gallery/kit3.tsx': 5,
    'kit/gallery/layouts.tsx': 2,
    'kit/gallery/models.tsx': 2,
    'kit/gallery/overlays.tsx': 4,
    'kit/gallery/projectProgramPicker.tsx': 1,
    'kit/gallery/settingGroups.tsx': 2,
    'kit/gallery/table.tsx': 6,
    'kit/gallery/toasts.tsx': 4,
    'kit/gallery/view.tsx': 12,
    'kit/index.ts': 3,
    'shell/ComputerRequired.tsx': 1,
  },
  'layout.localChrome': {
    'ask/AskPanel.tsx': 2,
    'kit/gallery/aiConversation.tsx': 1,
    'kit/gallery/overlays.tsx': 1,
  },
  'layout.overlayId': {
    'ask/Composer.tsx': 1,
    'kit/gallery/overlays.tsx': 10,
    'kit/gallery/settingGroups.tsx': 2,
    'shell/LeaveConfirm.tsx': 1,
    'shell/OtpDialog.tsx': 1,
    'shell/RenameRealms.tsx': 1,
  },
  'layout.prose': {
    'ask/Column.tsx': 1,
  },
  'layout.slot': {
    'shell/ComputerRequired.shared.tsx': 2, // the shared component's own row
    'ask/AskPanel.tsx': 3, // the Computers and Guide controls in empty/error state actions are ToPageButton (LinkButton/Button) the check reads; the rest are wrapper roots and values written directly in a slot the check cannot read
    'ask/DockSession.tsx': 1, // a value written directly in a slot that takes no text must be one the check can read
    'kit/gallery/aiConversation.tsx': 1, // UsageTab in ConversationView.usage is the kit's declared conv-usage part
    'kit/gallery/hubforms.tsx': 1,
    'kit/gallery/kit2.tsx': 18,
    'kit/gallery/kit3.tsx': 1, // a value written directly in a slot that takes no text must be one the check can read
    'kit/gallery/layouts.tsx': 1, // WizardPage.footer takes the kit WizardFooter and its primary/secondary are buttons (left: footNote)
    'kit/gallery/overlays.tsx': 5,
    'kit/gallery/projectProgramPicker.tsx': 1,
    'kit/gallery/settingGroups.tsx': 2,
    'kit/gallery/table.tsx': 7,
    'kit/gallery/view.tsx': 1,
    'shell/LeaveConfirm.tsx': 1,
  },
  'layout.state': {
    'shell/ComputerRequired.shared.tsx': 5, // the shared component's own row
    'ask/AskPanel.tsx': 11,
    'kit/gallery/kit2.tsx': 8,
    'kit/gallery/view.tsx': 6,
    'shell/AskDock.tsx': 1,
    'shell/realmParam.tsx': 1,
    'shell/signOut.tsx overlay:sign-out': 1, // the compact ErrorState of a failed sign-out, inside the confirm dialog
  },
  'layout.text': {
    'ask/AskPanel.tsx': 10,
    'ask/Column.tsx': 26,
    'kit/gallery/aiConversation.tsx': 1,
    'kit/gallery/chooser.tsx': 1,
    'kit/gallery/hubforms.tsx': 2,
    'kit/gallery/kit2.tsx': 7,
    'kit/gallery/kit3.tsx': 9,
    'kit/gallery/layouts.tsx': 7,
    'kit/gallery/models.tsx': 1,
    'kit/gallery/overlays.tsx': 7,
    'kit/gallery/table.tsx': 4,
    'kit/gallery/view.tsx': 1,
    'shell/CommandPalette.tsx': 2,
    'shell/LeaveConfirm.tsx': 1,
    'shell/RenameRealms.tsx': 2,
    'shell/notify/NotifyHint.tsx': 1,
    'shell/signOut.tsx overlay:sign-out': 1, // the status line of a sign-out in progress, inside the confirm dialog
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.computerList': {
    'ask/AskPanel.tsx': 1,
  },
  'ui.kitClass': {
    'ask/AskPanel.tsx': 4,
    'shell/CommandPalette.tsx': 1,
    'shell/LockScreen.tsx': 2,
    'shell/RenameRealms.tsx': 2,
    'shell/Sidebar.tsx': 2,
    'shell/Switchers.tsx': 14,
    'shell/notify/NotifyHint.tsx': 1,
  },
  'ui.nativeTitle': {
    'shell/AskDock.tsx': 1,
  },
  'ui.pageLook': {
    'app/AgentSignIn.module.css': 6,
    'ask/Ask.module.css': 35,
    'shell/CommandPalette.module.css': 31,
    'shell/RenameRealms.module.css': 26,
    'shell/Switchers.module.css': 83,
    'shell/chrome.module.css': 5,
    'shell/notify/NotifyHint.module.css': 5,
    'shell/pageHost.module.css': 5,
  },
  'ui.rawControl': {
    'shell/AppShell.tsx': 2,
    'shell/AskDock.tsx': 1,
    'shell/LockScreen.tsx': 2,
    'shell/OtpDialog.tsx': 1,
    'shell/RenameRealms.tsx': 1,
    'shell/notices.tsx': 1,
  },
  // ui:end
  'std.flag': {
    // Not a flag: 127462 opens the regional-indicator range in VS16_WIDE, a table `bun scripts/term/widths.ts` writes
    // from Bun.stringWidth (width.term.test.ts pins it to a fresh run). Nothing there builds a flag; kit/flag.ts does.
    'term/prim/widths.gen.ts': 1,
  },
};
