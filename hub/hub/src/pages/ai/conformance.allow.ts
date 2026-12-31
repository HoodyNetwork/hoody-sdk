import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  'literal.hubText': {
    // The one starter band of Hooks Ask and New workflow: its button words (Send again, Check again, Stop tracking, Open) are the
    // caller's own t('…') strings passed in `words` / `ready.open` (HookAsk.tsx, auto/workflows/NewAsk.tsx), never data.
    'settings/rules/StarterBand.tsx': [4, 'button labels are the callers\' t(\'start.again\' | \'check\' | \'stop\' | ready open) strings, passed through words: Hub text only'],
  },
  'literal.debt': {
    // Done step of a model chooser's trip: "Go back to {origin}" names the chooser.
    'parts/Connect.tsx': 1,
    'parts/Summary.tsx': 1,
  },
  'noarg.allowed': {
    'agents/Tools.tsx': { 'run.dismiss()': 'core useRunner with a lock: frees only the hold its band shows (vars + that hold token), never core\'s no-argument dismiss' },
    'folders/Commit.tsx': { 'held.dismiss()': 'core useRunner with a lock: frees only the hold its band shows (vars + that hold token), never core\'s no-argument dismiss' },
    'knowledge/memory/Create.tsx': { 'runner.dismiss()': 'core useRunner with a lock: frees only the hold its band shows (vars + that hold token), never core\'s no-argument dismiss' },
    'knowledge/skills/Hub.tsx': { 'run.dismiss()': 'core useRunner with a lock: frees only the hold its band shows (vars + that hold token), never core\'s no-argument dismiss' },
    'knowledge/skills/Import.tsx': { 'run.dismiss()': 'core useRunner with a lock: frees only the hold its band shows (vars + that hold token), never core\'s no-argument dismiss' },
    'knowledge/skills/Detail.tsx': { 'runner.dismiss()': 'core useRunner with a lock: frees only the hold its band shows (vars + that hold token), never core\'s no-argument dismiss' },
    'knowledge/skills/NewSkill.tsx': {
      'create.dismiss()': 'core useRunner with a lock: frees only the hold its band shows (vars + that hold token), never core\'s no-argument dismiss',
      'write.dismiss()': 'core useRunner with a lock: frees only the hold its band shows (vars + that hold token), never core\'s no-argument dismiss',
    },
    'knowledge/skills/Trust.tsx': { 'runner.dismiss()': 'core useRunner with a lock: frees only the hold its band shows (vars + that hold token), never core\'s no-argument dismiss' },
    'settings/rules/Features.tsx': { 'run.dismiss()': 'core useRunner with a lock: frees only the hold its band shows (vars + that hold token), never core\'s no-argument dismiss' },
    'settings/connections/Accounts.tsx': {
      'runner.dismiss()': 'core useRunner with a lock: frees only the hold its band shows (vars + that hold token), never core\'s no-argument dismiss',
      'login.dismiss()': 'core useRunner with a lock: frees only the hold its band shows (vars + that hold token), never core\'s no-argument dismiss',
    },
  },
  // layout:begin (page-anatomy debt, one row per file and scope. Lower or delete rows as sites are fixed; never add one.)
  'layout.actionRow': {
    'folders/Repository.tsx': 1,
    'knowledge/memory/Admin.tsx': 1,
    'new/NewChat.tsx': 2,
    'parts/ChatList.tsx': 1,
  },
  'layout.bandsPerSection': {
    'auto/workflows/RunForm.tsx overlay:ai-workflow-run': 1,
    'knowledge/memory/Detail.tsx overlay:ai-memory-edit': 1, // Scoped to this overlay by its literal overlayId.
    'models/claude/Transfer.tsx overlay:claude-copy-files': 1,
    'models/claude/Transfer.tsx overlay:claude-copy-login': 1,
    'settings/connections/Mcp.tsx overlay:ai.mcp.details': 1,
    'settings/connections/Mcp.tsx overlay:ai.mcp.server': 1,
    'settings/rules/HookEdit.tsx overlay:ai-hook-edit': 1,
    'settings/rules/Trust.tsx overlay:ai-hook-trust': 1,
  },
  'layout.cssGap': {
    'agents/agents.module.css': 1,
    'agents/Source.module.css': 1,
    'auto/todos/List.module.css': 1,
    'auto/workflows/Source.module.css': 1,
    'folders/FolderPage.module.css': 1,
    'folders/Repository.module.css': 2,
    'knowledge/memory/Memory.module.css': 2,
    'new/NewChat.module.css': 1,
    'parts/parts.module.css': 1,
  },
  'layout.cssType': {
    'parts/Pane.module.css': 1,
    'parts/parts.module.css': 1,
  },
  'layout.explain': {
    'agents/AgentsView.tsx': 2, // the view's own words; the file editor's state lines sit above its fold
    'agents/Source.tsx overlay:ai-agent-source-abandon': 2, // Scoped to this overlay by its literal overlayId.
    'agents/Source.tsx overlay:ai-agent-source-forget': 1, // Scoped to this overlay by its literal overlayId.
    'auto/loops/Edit.tsx overlay:ai-loops-pause': 1,
    'auto/loops/List.tsx': 1,
    'auto/todos/Thread.tsx': 2, // the lines beside the actions belong to different states of a to-do (what a run does, what a stopped or finished one is); all are counted, never all shown together
    'auto/workflows/Source.tsx': 4, // the Source disclosure and confirm text; sibling conditionals on exclusive conditions count once (the longest)
    'folders/Branches.tsx overlay:ai-folders-worktree-add': 1, // the Add worktree dialog's body and its three fields' help lines, 206 characters (budget 150)
    'folders/Commit.tsx': 1,
    'folders/Repository.tsx': 1,
    'knowledge/instructions/InstructionsView.tsx overlay:ai-instructions-abandon': 3,
    'knowledge/skills/Trust.tsx overlay:ai-skill-trust': 4, // two for what trusting does, counted at both places that draw it: the skill's page and beside a message (Beside.tsx)
    'parts/Default.tsx overlay:ai-default-model-impact': 2, // Scoped to this overlay by its literal overlayId.
    'safety.tsx': 1, // the Pause row's help (the kit's pause description, usePauseDescription) counts as authored text
    'settings/connections/Accounts.tsx': 3, // the section's own words: subtitle, place help, the table's empty state
    'settings/connections/Accounts.tsx overlay:ai-github-add': 2, // the add drawer's own words
    'settings/connections/Accounts.tsx overlay:ai-github-logout': 3, // the log-out confirm's words
    'settings/rules/Features.tsx': 1, // the rows' help in a SettingGroup
    'settings/rules/Hooks.tsx overlay:ai-hooks-switch': 2, // the disable-all confirm's body, keyed to its overlay
    'settings/rules/Rules.tsx overlay:ai-rule-edit': 2, // the rule dialog's field hints, keyed to its overlay
    'parts/AutoReviewDialog.tsx overlay:ai-chat-auto-review': 2, // more text in one place than the rule allows
    'parts/DeleteDialog.tsx overlay:ai-chat-delete': 3, // more text in one place than the rule allows
    'tab.tsx': 4, // New chat's sign-in line (app/AgentSignIn): every sentence it may say is counted, one shows at a time; 3 -> 4: "can't confirm its sign-in" is 20 characters longer than "isn't signed in"
  },
  'layout.explainGap': {
    'agents/AgentsView.tsx': 2, // the agent detail's gaps, and the Tools save bar's FormFooter props and its portal into the page's footer
    'agents/Model.tsx overlay:ai.agent.model': 1, // Dynamic or helper-composed text in this region is opaque to static counting.
    'agents/Overview.tsx': 1, // the Worth a look lines in their own SubSection: at most three sentences, each only when it applies, from an array of conditional spreads the rule cannot read
    'agents/Tools.tsx': 5, // each tools group is a kit Disclosure, so its tool list's gap is counted in the fold's region; the page's own four are a call, a join, a map and a spread the rule cannot measure
    'auto/loops/Edit.tsx overlay:ai-loops-delete': 1,
    'auto/loops/Edit.tsx overlay:ai-loops-extend': 2,
    'auto/loops/Edit.tsx overlay:ai-loops-pause': 1,
    'auto/loops/Edit.tsx overlay:ai-loops-run': 1, // Run now on a loop paused after errors asks first: the same spread of its open state as the other confirms here
    'auto/loops/Edit.tsx overlay:ai-loops-restart': 2, // the Start again confirm body is one joined sentence list, as the end-time confirm (the same kit gap)
    'auto/todos/Actions.tsx overlay:ai-todos-approve': 2, // 1 -> 2: a stored step's confirm body is one joined sentence list (what the step does, its price, that a yes runs it now), as the loop's Start again (the same kit gap)
    'auto/todos/Actions.tsx overlay:ai-todos-cancel-run': 1,
    'auto/todos/Actions.tsx overlay:ai-todos-run': 1,
    'auto/todos/List.tsx': 21, // twenty sit in the shared place frame (place/Place.tsx: its tabs, members and state) that the rule cannot read; one is the map over the to-dos that left "Needs you" before what was pressed on them was settled: each says its title and what came of it
    'auto/todos/Thread.tsx': 8, // maps over a to-do's messages, requests and actions, and properties the rule does not follow; the words in them are the to-do's own, as many as it has
    'auto/workflows/List.tsx': 1,
    'auto/workflows/RunResult.tsx': 1, // the run's named outputs, as many as the workflow names: the only words in the map are the one word "Empty", in the place of an output with nothing to show
    'auto/workflows/Source.tsx': 1, // the TheirsView diff rows
    'autoFixtures.ts': 1,
    'folders/FolderPage.tsx': 1,
    'folders/PRs.tsx': 7,
    'folders/PRs.tsx overlay:ai-prs-create': 4, // Scoped to this overlay by its literal overlayId.
    'folders/Repository.tsx': 1,
    'knowledge/memory/Detail.tsx': 2,
    'knowledge/memory/Memory.tsx': 2,
    'knowledge/skills/Import.tsx overlay:ai-skill-import': 2, // the list of found skills, counted at both places that draw this panel: the Skills page and beside a message (Beside.tsx)
    'models/claude/Transfer.tsx': 1, // the rule counts a spread or member component it cannot read
    'new/AgentPicker.tsx': 1, // the picker body is the Popover's render function (its close), read as a spread
    'parts/Advanced.tsx': 5, // the rule counts a spread or member component it cannot read
    'parts/Claude.tsx': 2, // ClaudeCopies (a member component the rule cannot resolve) wraps each section, Claude Code's and Antigravity's
    'parts/CloseDialog.tsx overlay:ai-chat-close': 2,
    'parts/Connect.tsx overlay:ai-connect-drawer': 5, // Scoped to this overlay by its literal overlayId.
    'parts/Default.tsx': 3, // the name of a model (modelLabel, and planNameOf for a Claude model) and the model's id for its speed marks (SpeedBars spec): data
    'parts/Default.tsx overlay:ai-default-model-picker': 6, // Scoped to this overlay by its literal overlayId; `accounts` is given only while Claude is not in the list, a condition the rule cannot read
    'parts/DeleteDialog.tsx overlay:ai-chat-delete': 1,
    'parts/GptStep.tsx': 1,
    'parts/Pane.tsx': 7, // All computers with no row names each computer's gap above the empty state (GroupNotes notes, a list built by flatMap the rule cannot read)
    'parts/PlanEnded.tsx': 1, // the one part per failure (Ended) gets every prop in one spread, which the rule cannot read
    'parts/raw.tsx': 1, // the raw view's one explain gap
    'parts/RenameDialog.tsx overlay:ai-chat-rename': 2,
    'safety.tsx': 2, // the rule reads usePauseDescription as the kit's pause description; the rest are the page's own lines
    'settings/connections/Accounts.tsx': 1, // the log-out lines mapped under the table
    'settings/connections/Mcp.tsx': 5,
    'settings/connections/Mcp.tsx overlay:ai.mcp.server': 1,
    'settings/rules/Features.tsx': 1,
    'settings/rules/HookEdit.tsx overlay:ai-hook-edit': 1, // measured with the page's place provider read through (Place.tsx)
    'settings/rules/Hooks.tsx': 4,
    'settings/rules/Rules.tsx': 3, // Stop tracking's confirm counts on the page root (safety.tsx); the card's state words are one gap
    'settings/rules/Where.tsx': 1, // the section's choose-a-folder words in state=, the same gap as Rules.tsx
    'parts/Summary.tsx': 1, // the plan's sign-in (kit PlanSignIn): its spread of what is known about the sign-in, a call the rule does not measure
    // 30 -> 31: New chat's sign-in is handed the step it is at from the shared hook usePlanStep, which the rule cannot follow, and how hard the model
    // thinks (the `think` props: the levels, the chosen one and what a pick does); no text in either
    // 31 -> 32: whose chat it is (the `owner` prop, parts/ChatBot.tsx): one short link or tag
    // 32 -> 34: the panel a skill opens in beside the message, in a chat and in New chat (parts/slashSkills.tsx): loaded when first opened, which the rule cannot follow
    'tab.tsx': 34, // the AI tab's own gaps (Conversation's main/source/owner/composer/usage/activityExtra/session/top props, Pane, Summary, the tab's routed views, New chat's model list and the open chat's sign-in); the header's capability line is read as text (anatomy literalText ConversationView.capability)
  },
  'layout.heading': {
    'agents/Source.tsx': 1,
    'auto/workflows/Source.tsx': 1,
    'parts/Main.tsx': 1,
    'parts/Pane.tsx': 1,
  },
  'layout.landmark': {
    'agents/Overview.tsx': 1,
    'folders/FolderPage.tsx': 3,
    'folders/Repository.tsx': 1,
    'parts/Main.tsx': 1,
  },
  'layout.legacy': {
    'auto/todos/Thread.tsx': 4,
    'folders/FolderPage.tsx': 1,
    'knowledge/instructions/InstructionsView.tsx': 1,
    'knowledge/memory/Memory.tsx': 1, // the frame around the two folds, "Details" and "More numbers": an anatomy section would say "Details" a second time, in the terminal on screen
  },
  'layout.localChrome': {
    'agents/Overview.tsx': 1,
    'agents/Source.tsx': 1,
    'auto/workflows/Source.tsx': 1,
    'folders/FolderPage.tsx': 3,
    'folders/Repository.tsx': 1,
    'parts/Main.tsx': 1,
    'parts/Pane.tsx': 1,
  },
  'layout.looseFaqLink': {
    'auto/loops/Edit.tsx': 5,
    'auto/loops/List.tsx': 1,
    'auto/todos/Actions.tsx': 7,
    'settings/rules/Rules.tsx': 1,
  },
  'layout.marker': {
    'parts/Pane.tsx': 1,
  },
  'layout.screens': {
    'page.ts': 1,
    'tab.tsx': 2,
  },
  'layout.slot': {
    'agents/AgentsView.tsx': 3, // a value written directly in a slot that takes no text must be one the check can read; DetailPage.footer (the kit's sticky save bar) holds a raw <div>, the Tools save bar's portal target (a raw <div> in a detail-footer slot, which takes the one kit DetailFooter)
    'agents/List.tsx': 1, // the name cell's raw <span>: its mark and its line under the name are left out of a narrow list by `data-lead-dup`, which must sit on the page's own markup
    'agents/Tools.tsx': 1, // a tool's details are a kit Popover whose trigger is the info IconButton; Popover.trigger is not in the kit slot table (the same kit gap as computers/parts/Bits.tsx)
    'Allowance.tsx': 4, // cells: the unreadable server's note + Try again row, the phone list's usage-limit row, LaneReading's percent + meter row; the truncated-list sentence in toolbarNote
    'auto/loops/Edit.tsx overlay:ai-loops-new': 1, // Drawer.outcome holds ChangeOutcome, which renders a raw <div>
    'auto/loops/List.tsx': 2, // the Chat cell's <bdi> (a rich cell in a text slot, as agents/List.tsx) and a raw <bdi> cell from a same-file helper (:75)
    'auto/todos/List.tsx': 4,
    'auto/workflows/List.tsx': 1, // ListDetailPage.toolbar holds HeldCreates (ListDetailPage.toolbar is not in the kit slot table, as Runs.tsx)
    'auto/workflows/Runs.tsx': 2, // ListDetailPage.toolbar is not in the kit slot table; RunDetail renders a raw <div> into the detail pane
    'folders/FolderPage.tsx': 2,
    'folders/PRs.tsx': 4, // OutcomeBanner.known holds a held create's Known line (issue, pull); toolbarNote holds the "latest slice" sentence (issues, pulls)
    'folders/Repository.tsx': 4,
    'knowledge/memory/Detail.tsx': 2, // a value written directly in a slot that takes no text must be one the check can read
    'knowledge/memory/Library.tsx': 3, // a value written directly in a slot that takes no text must be one the check can read
    'knowledge/memory/Memory.tsx': 3,
    'knowledge/memory/Relations.tsx': 1, // a value written directly in a slot that takes no text must be one the check can read
    'knowledge/skills/Trust.tsx overlay:ai-skill-trust': 1, // Scoped to this overlay by its literal overlayId.
    'models/claude/Transfer.tsx': 1,
    'new/AgentPicker.tsx': 1, // Popover children as a function: the body needs the popover's close for Use agent and Cancel (kit slot table gap)
    'new/NewChat.tsx': 3,
    'new/NewChat.tsx overlay:ai.new.model': 1, // the kit's ChatModelDrawer takes the failed read's line, and is not in the kit slot table
    'parts/Accounts.tsx': 1,
    'parts/ChatList.tsx': 8, // a value written directly in a slot that takes no text must be one the check can read, and the agent sign-in box (app/AgentSignIn) sits in DataTable's empty slot for a signed-out agent; the kit has no empty-slot part for it; 7 -> 8: own markup in a kit place
    'parts/Conversation.tsx': 6, // a value written directly in a slot that takes no text must be one the check can read; ConversationView.signIn and ConversationView.owner (the Bot's link) are not in the kit slot table
    'parts/Default.tsx overlay:ai-default-model-impact': 3, // the confirm's body is a PanelSummary of the change's effects, its value is the impact head (label and count), and the model's speed marks stand beside it (SpeedBars)
    'parts/Pane.tsx': 1, // a value written directly in a slot that takes no text must be one the check can read
    'parts/Spending.tsx': 1,
    'parts/Summary.tsx': 1, // a value written directly in a slot that takes no text must be one the check can read
    'settings/connections/Mcp.tsx': 1, // The toolbar note explains why the server list waits.
    'settings/rules/Hooks.tsx': 1, // toolbarNote is the waiting reason, a conditional the check cannot read
    'settings/rules/Rules.tsx': 2, // toolbarNote (two tables) is the waiting or read-only reason, a conditional the check cannot read
    'view.tsx': 1, // SettingsPage.notice holds an <ErrorState>
  },
  'layout.state': {
    'agents/AgentsView.tsx': 1,
    'agents/List.tsx': 1, // the table's `empty` prop holds an EmptyState (the DataTable empty slot; the kit state renderer is a Section's)
    'agents/Source.tsx': 3,
    'agents/Tools.tsx': 4, // +1: the failed tools read (ComputerReads) replaces the content; no kit holder with state yet
    'auto/loops/List.tsx': 2,
    'auto/todos/List.tsx': 3,
    'auto/todos/Thread.tsx': 2,
    'auto/workflows/Graph.tsx': 1,
    'auto/workflows/List.tsx': 2,
    'auto/workflows/Runs.tsx': 2, // the All runs table's `empty` prop holds an EmptyState (the DataTable empty slot; the kit state renderer is a Section's); a run's steps that could not be read: ErrorState with Try again
    'auto/workflows/Source.tsx': 2,
    'folders/FolderPage.tsx': 5,
    'folders/PRs.tsx': 7,
    'folders/Repository.tsx': 6,
    'knowledge/instructions/InstructionsView.tsx': 2,
    'knowledge/memory/Detail.tsx': 3,
    'knowledge/memory/Library.tsx': 1,
    'knowledge/memory/Memory.tsx': 6,
    'knowledge/skills/Hub.tsx overlay:ai-skill-hub': 5, // Scoped to this overlay by its literal overlayId.
    'knowledge/skills/Import.tsx overlay:ai-skill-import': 4, // Scoped to this overlay by its literal overlayId.
    'knowledge/skills/List.tsx': 2,
    'models/claude/Transfer.tsx': 1,
    'new/NewChat.tsx': 1,
    'parts/Accounts.tsx': 2,
    'parts/ChatList.tsx': 1,
    'parts/Claude.tsx': 3,
    'parts/Connect.tsx': 2,
    'parts/Default.tsx': 3,
    'parts/EndpointStep.tsx overlay:ai-endpoint-edit-drawer': 2, // Scoped to this overlay by its literal overlayId.
    'parts/GptStep.tsx': 1,
    'parts/Spending.tsx': 1,
    'parts/Summary.tsx': 1,
    'tab.tsx': 1,
    'view.tsx': 2,
  },
  'layout.text': {
    'agents/AgentsView.tsx': 1,
    'agents/Source.tsx': 13,
    'agents/Tools.tsx': 4, // the tools fold's own text lines
    'Allowance.tsx': 1, // the phone list's limit name beside its reading (a <span> in the usage-limit row)
    'auto/todos/Card.tsx': 3, // a card's own lines: its number, what it waits for, and that finished work is there to check; a card is no kit row with a description slot
    'auto/todos/Thread.tsx': 4,
    'auto/workflows/Source.tsx': 17,
    'folders/Repository.tsx': 5,
    'knowledge/memory/Admin.tsx': 3,
    'knowledge/memory/Memory.tsx': 1,
    'knowledge/skills/Trust.tsx overlay:ai-skill-trust': 3, // Scoped to this overlay by its literal overlayId.
    'LaneReading.tsx': 1, // the limit's percent beside its meter
    'new/NewChat.tsx': 8,
    'parts/ChatList.tsx': 3, // the chat list's own text styling, until the kit has a part for it
    'parts/Conversation.tsx': 1,
    'parts/Main.tsx': 1,
    'parts/Summary.tsx': 1,
  },
  // layout:end
  // ui:begin (UI-standard debt, one row per file and scope. Lower or delete rows as sites are fixed; never add one.)
  'ui.kitClass': {
    'agents/Tools.tsx': 1,
    'new/AgentPicker.tsx': 2,
  },
  'ui.nativeTitle': {
    'folders/Repository.tsx': 2,
    'parts/ChatList.tsx': 1,
  },
  'ui.pageLook': {
    'agents/agents.module.css': 2,
    'agents/Source.module.css': 13,
    'agents/Tools.module.css': 2, // the tools fold's own head and title rules
    'auto/todos/List.module.css': 4,
    'auto/workflows/Source.module.css': 15,
    'folders/Repository.module.css': 8,
    'knowledge/memory/Admin.module.css': 2,
    'new/NewChat.module.css': 21, // the ways-to-start strip's own look (three cut-frame starter cards, selected bar and check, the agent picker); the Options and Runs-on rules, the picker footer's hairline (kit PopoverFooter) and the head's emblem (24 -> 21: the page head's own object) are gone
    'parts/Conversation.module.css': 1,
    'parts/Pane.module.css': 10,
    'parts/parts.module.css': 4,
    'settings/rules/Trust.module.css': 1,
  },
  'ui.rawControl': {
    'new/NewChat.tsx': 3,
  },
  // ui:end
};
