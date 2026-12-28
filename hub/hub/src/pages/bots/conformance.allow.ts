import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  'literal.hubText': {
    'parts/Bits.tsx': [1, 'DrawerFooter submitLabel, always a fixed t() string'],
  },
  'dataTable.noRefresh': {
    'ready/Choose.tsx:143':'the ready-made Bots are part of the Hub itself (catalogue.gen.json): nothing is read, so there is nothing to reload',
    'ready/List.tsx:77':'the ready-made Bots are part of the Hub itself (catalogue.gen.json): nothing is read, so there is nothing to reload',
  },
  'noarg.allowed': {
    'data.ts': { 'locked.dismiss()': 'locked.ts useLockedChange' },
    'parts/AutoApprove.tsx': { 'save.dismiss()': 'bots useChange: locked.ts' },
    'parts/ChatAppsTab.tsx': { 'change.dismiss()': 'bots useChange: locked.ts', 'pause.dismiss()': 'bots useChange: locked.ts' },
    'parts/GateCard.tsx': { 'change.dismiss()': 'bots useChange: locked.ts' },
    'parts/HelperThink.tsx': { 'save.dismiss()': 'bots useChange: locked.ts' },
    'parts/LinkDrawers.tsx': { 'act.dismiss()': 'bots useChange: locked.ts', 'patch.dismiss()': 'bots useChange: locked.ts', 'repoint.dismiss()': 'bots useChange: locked.ts', 'create.dismiss()': 'bots useChange: locked.ts' },
    'parts/LinkTab.tsx': { 'p.patch.dismiss()': 'bots useChange: locked.ts', 'p.panic.dismiss()': 'bots useChange: locked.ts', 'p.rotate.dismiss()': 'bots useChange: locked.ts', 'p.keyChange.dismiss()': 'bots useChange: locked.ts', 'p.revokeAll.dismiss()': 'bots useChange: locked.ts' },
    'parts/link/KeyAccess.tsx': { 'change.dismiss()': 'bots useChange: locked.ts' },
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
    'parts/BackToFeed.tsx': 1, // "Back to the Feed": one line above the Bot's own header, there only for a Bot the Feed opened
    'parts/Bits.tsx': 1,
    'parts/ChatAppsTab.tsx overlay:bots-chat-apps-drawer': 1, // the add flow's Back and Connect pair in its open step's foot
    'parts/ChatPeople.tsx overlay:bots-chat-apps-drawer': 2, // the issued code sits in its step row
    'parts/KeyShare.tsx': 1, // the address and its Copy are one CopyField
    'parts/link/LinkSetup.tsx': 1, // Grouped action controls rendered outside an ActionSpec slot.
    'parts/LinkTab.tsx': 3, // the new key's block, and an address on a phone: its copy beside its name, and what else can be done with it under its fold
    'parts/WorkTab.tsx': 3,
    'tile.tsx': 1,
    'view.tsx': 1, // Grouped action controls rendered outside an ActionSpec slot.
  },
  'layout.cssGap': {
    'parts/KeyShare.module.css': 1,
    'parts/files.module.css': 1, // the Files tab's two columns on a wide pane, at the kit's own gap between sections; the kit has no layout of two unequal columns
    'parts/pane.module.css': 11, // Page CSS sets grid or flex spacing for its bespoke layout; the header's facts in one run
    'parts/Team.module.css': 1, // Page CSS sets grid or flex spacing for its bespoke layout.
    'parts/link.module.css': 2, // the address with its copy and notes; an open address's few presses on a phone
    'ready/Ready.module.css': 2, // two grids side by side take over the gap of the column they stand in (gap: inherit), so it is the kit's own step
  },
  'layout.cssMargin': {
    // 8 -> 10: Details and the Feed are the pane's right part, not a box in it: they take back the pane body's padding on three sides
    // 10 -> 11: on a phone the Feed's own edge is the page's, so its tab takes back the page's
    'parts/pane.module.css': 11, // pane margins the kit layout does not set yet; the header's facts give back the unseen room of their touch size
    'parts/Team.module.css': 4, // Page CSS aligns elements within its custom layout grid.
    'parts/link.module.css': 3, // a phone address: its fold and its copy share one line, and the open part starts at the row's own edge
    'ready/Choose.module.css': 3, // the room beside a row's picture; in a narrow panel the Bot stands in the room a message keeps under it; the facts' distance from the chat
  },
  'layout.cssReach': {
    'parts/link.module.css': 2, // Page CSS styles nested slots inside a kit container.
    'parts/pane.module.css': 7, // Page CSS styles nested slots inside a kit container.
    'ready/Ready.module.css': 1, // two Sections side by side drop the kit's margin between Sections below each other
  },
  'layout.cssType': {
    'parts/pane.module.css': 1,
  },
  'layout.drawerOl': {
    'parts/ArchiveDrawer.tsx overlay:bots-archive-drawer': 1,
  },
  'layout.explain': {
    'parts/ChatAppsTab.tsx overlay:bots-chat-apps-drawer': 3, // the add flow's connect step (the agent's steps, the paste row, the secret fields' promises and its foot line, 173 characters) and its Options fold (name help and the webhook choice's help, 232 characters)
    'parts/ChatFlow.tsx overlay:bots-chat-apps-drawer': 6, // the rule reads StepList item text and notes and Why answers: the Setup Track owner steps and the add-people StepLists count here
    'parts/ChatPeople.tsx overlay:bots-chat-apps-drawer': 1, // the People section: its three one-line invite steps with the notices under them (200 characters)
    'parts/ChatPeople.tsx overlay:bots-people-add': 1, // the role cards' one-line helps and the first-owner band under them (162 characters)
    'parts/ChatPeople.tsx overlay:bots-people-edit': 1, // the owner lines are Bands attached to the Owner switch
    'parts/ChatPeople.tsx overlay:bots-people-remove': 2,
    'parts/LinkDrawers.tsx overlay:bots-give-link-drawer': 1, // the name field's help with the address plate's next line
    'parts/LinkDrawers.tsx overlay:bots-link-key-drawer': 5,
    'parts/LinkTab.tsx': 8, // Combined guidance copy across the controls in this region.
    'parts/MessageTask.tsx overlay:bots-message-task-drawer': 3,
    // 1 -> 2: Allow everything's help, while off, names what still asks, that rules can allow it, that other commands run
    // without asking, and where to change it later (allow.newOff with allow.laterOff, 198 characters): it may not promise more
    // 2 -> 3: the line that no other address came (newBot.noOtherLink) shows only after a press on "Suggest another address" that brought none
    'parts/NewBotDrawer.tsx': 3, // the Public link switch's help says both the address the link gets and who can use it (anyone with the key; its secret appears once)
    // 5 -> 7: Instructions stands open in the form, so its help line ("You can change the model, ... later in
    // the Bot's settings", 91 characters) counts in the drawer's region; under More options it was a region of its own
    // 7 -> 6: the accounts, the small model and "sign in later" are gone from the form; the helpers' checkbox adds its one line
    // 6 -> 7: the footer says "Allow everything is on" (22 characters, 594 -> 616): the switch is on from the start and mostly
    // out of sight at the form's end, while Create Bot always shows; to be cut back in the next version
    'parts/NewBotDrawer.tsx overlay:bots-new-bot-drawer': 7, // one help line per row, the two switches within one budget; left: the drawer's own region (outcome banners, the Instructions help)
    'parts/Peers.tsx': 1, // Combined guidance copy across the controls in this region.
    'parts/RailDrawer.tsx': 1, // the helper model and effort pickers' field help in the Helpers settings (178 characters)
    // 3 -> 4: Behaviour's Allow everything switch says what it allows and what still asks you (allow.settingOn with
    // allow.scope, 161 characters): its words may not claim more than it does
    // 4 -> 5: each page of the drawer opens with what it is for; the rule adds up the opening lines of all of them, and only
    // one page is ever shown
    'parts/SettingsDrawer.tsx overlay:bots-settings-drawer': 5, // Combined guidance copy across the controls in this region.
    // 1 -> 3: one region, "Which model do they use?", counted at three places. The rule adds up lines that never stand together
    // (helpers.cheaper or helpers.cheaperPick, then workers.applies). On screen: 127 characters while they follow the Bot, 178
    // with a model of their own, 237 only between checking the box again and saving
    'parts/WorkersSettings.tsx overlay:bots-settings-drawer': 3,
    'ready/AddDrawer.tsx overlay:bots-ready-add': 9, // one help line per field, as New Bot: where the Bot goes, its folder, the second computer, why the model is another one than proposed; 4 -> 8: the shared sign-in box (app/AgentSignIn) stands above Add while the agent is signed out, with its own words; 8 -> 9: its sentence for an agent that can't confirm its sign-in is 20 characters longer, one shows at a time
    // 5 -> 2: counted on the joined page; the panel of the tasks at work opens from the conversation's line, no longer from the dock
    // 2 -> 3: the longest of the composer's notes about a waiting step now also says that the Bot can ask again, "Not sent: an approval
    // is waiting. If you send again, that step won't run. The Bot can ask again." (96 characters, was 81); one of these notes shows at a time
    'view.tsx': 3, // 4 -> 5: the composer's note when a request waits says what a message does to it, "If you write now, the waiting step won't run. The Bot can ask again." (68 characters, was 38), so one more site crosses the budget; the Activity composer's field help joins the pane's explanation (a kit gap); sibling conditionals on exclusive conditions count once (the longest); 3, not 1: the Bot ⋯ items an agent too old turns off each say why (every off item says why, the kit's menu rule), counted with the region, as on keys; 4: the Tasks tab says its rows may be out of date beside a Stop's unconfirmed outcome (both true at once, neither hides the other)
    'parts/PeersAllow.tsx overlay:bots-peers-allow-drawer': 1, // more text in one place than the rule allows
  },
  'layout.explainGap': {
    // 3 -> 4: the log's rows are drawn in parts (LogPart), a component of its own: its map over the thread's messages, which are no page text
    'parts/ActivityTab.tsx': 4, // the live line's words come from the task counts and its parts from LiveLine's hook, which the rule cannot follow
    'parts/BackgroundWork.tsx': 3, // the panel of the tasks at work: its lines are built from the task counts (a call, a prop and a destructured name)
    'parts/ActivityTab.tsx overlay:bots-details-drawer': 1, // Dynamic or helper-composed text in this region is opaque to static counting.
    'parts/ArchiveDrawer.tsx overlay:bots-archive-drawer': 1, // archive rows drawn by the Activity log's LogItem
    'parts/Bits.tsx': 1,
    'parts/ChatAppsTab.tsx': 4, // drawn in a lazy chunk (Bots performance), which the rule reads as its own root; one line per app that can still be set up and per group that asks, each a StateRow
    'parts/ChatAppsTab.tsx overlay:bots-chat-apps-drawer': 1, // the add flow's StepList groups are built from the agent's own steps (a filter and a map the rule cannot read)
    'parts/ChatChats.tsx overlay:bots-chats-settings': 3, // drawn in a lazy chunk (Bots performance); the rule reads the chunk as its own root and counts what it cannot follow there
    'parts/ChatFlow.tsx overlay:bots-chat-apps-drawer': 1, // StepList groups and Why are read; the one left is withParts' map over data of unknown size
    'parts/ChatPeople.tsx overlay:bots-people-add': 1, // Add's primaryDisabled reason is chosen by a condition chain the rule does not read
    'parts/ChatPeople.tsx overlay:bots-people-edit': 1,
    // 8 -> 9, 5 -> 6: the switch rows pass their "back to default" in the same reset prop as the drawer's other rows
    'parts/ChatSettings.tsx overlay:bots-chat-settings-bot': 9, // six of them: the reset cell's label, which the rule does not read in the SettingRow reset prop
    'parts/ChatSettings.tsx overlay:bots-chats-settings': 6, // drawn in a lazy chunk (Bots performance); the rule reads the chunk as its own root and counts what it cannot follow there
    'parts/BotAsk.tsx': 2, // the card outside this page (Home): its request is the agent's words. The rule reads GateCard.tsx through it now, so that file's own row (3) is gone
    'parts/LinkDoor.tsx overlay:bots-link-door-drawer': 1, // Dynamic or helper-composed text in this region is opaque to static counting.
    'parts/LinkDrawers.tsx overlay:bots-give-link-drawer': 1,
    'parts/LinkDrawers.tsx overlay:bots-link-key-drawer': 3, // drawn in a lazy chunk (Bots performance); the rule reads the chunk as its own root and counts what it cannot follow there (the key's QR matrix props)
    'parts/LinkTab.tsx': 12, // explanation gaps the rule does not read yet; a key's and an address's StateRow say their facts in props
    // 12 -> 15: the picked row is handed the step its sign-in is at from the shared hook usePlanStep, which the rule cannot follow; how hard the Bot
    // and its helpers think (the model list's and the helpers' `think` prop: levels and what a pick does, no text); the sentence for a refused level, a call
    // 15 -> 16: the helpers' list hands its row the same step (its `under` prop, no text)
    // 16 -> 17: the computer field's line while a computer made from here starts (`waits`, one sentence of the computers page)
    'parts/NewBotDrawer.tsx overlay:bots-new-bot-drawer': 17, // Dynamic or helper-composed text in this region is opaque to static counting.
    'parts/InFeed.tsx': 1, // why there are no cards is said in one place, with the words each case hands it
    'parts/Peers.tsx': 4, // the change notices: one per change still shown (a list of the session's changes), each in its own words, which the rule cannot read through the map; 1 -> 4: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/PeersAllow.tsx overlay:bots-peers-allow-drawer': 4, // the pairing's progress: RuleChecklist rows are the step names (peers.step.*), which the rule does not read in its rules prop; 1 -> 4: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/RailDrawer.tsx': 7, // the Settings and Chat apps drawers are lazy chunks, read as their own roots; the settings drawer footer's submitDisabled reads the Behaviour text checks, which the rule counts as text; the Setup Verdict and Track (segments, count, next, the sentence call, the steps map), the add flow's Track step why and foot, and SecretInput promises are kit props the rule does not read yet
    'parts/SettingsDrawer.tsx overlay:bots-settings-drawer': 6, // the model list's draft, rules, leave, under and think props, and one property read, which the rule cannot read
    'parts/TaskAskCard.tsx': 13, // read as its own root, as GateCard.tsx: the request of a task's live conversation (the agent's words), and the one line why it cannot be answered here, at the four places that say it
    'parts/Team.tsx': 4, // Dynamic or helper-composed text in this region is opaque to static counting.
    'parts/WorkersSettings.tsx overlay:bots-settings-drawer': 1, // the agents block gets its props as a spread, which the rule cannot read
    // 10 -> 14: the note beside Add goes through besideAdd, which puts the sentence about programs that run without asking above it; the
    // shared sign-in box (app/AgentSignIn) in that note then lies one call deeper than the rule follows, at four places
    // 14 -> 15: the model list is New Bot's panel, which takes the model as a draft too (an id, no text)
    // 15 -> 16: the sentence for a refused thinking level is a call (levelRefused)
    // 16 -> 19: Claude Code's update where a Bot was refused as too old gets the computer's address (PlanSignIn `target`, no text), read at three places
    // 19 -> 20: the computer field's line while a computer made from here starts (`waits`, one sentence of the computers page)
    'ready/AddDrawer.tsx overlay:bots-ready-add': 20, // Claude's own sign-in in the model list: the chooser's planSignIn prop (a realm, a component and a yes or no, no text), and the chosen model's name, which comes from one of two calls; the questions stand in two groups, the needed ones and those that can wait (ready/Questions.tsx), so two maps; the questions (a map over the entry's own), the model's name and its words, the model chooser's accountRealm, the way to Computers only where that page is served; the Track's open step and each step's state, which are ids and no text
    'ready/BotPage.tsx': 5, // the example is a kit ThreadItem: its time prop and the entry's own text, which the rule cannot read; 2 -> 5: the page's lists and both groups of its steps are made from the Bot's entry
    'ready/Details.tsx': 1, // each fold makes its text only while open (children as a function)
    'ready/Ready.tsx': 4, // 1 -> 4: the panel beside the list (ready/Chosen.tsx): the example of every Bot, a map over the catalogue, each a kit ThreadItem with its time prop; the page of one Bot is a component the rule cannot follow
    'ready/Ways.tsx': 3, // the first Bots on the page without a Bot: a map over the catalogue, each card's line and note from its entry
    'tile.tsx': 2, // LiveReply's model text and the kit Composer notes/attachments props the rule cannot read (kit gap)
    // 27 -> 28: the ready-made Bots (ready/Ready.tsx) are a lazy chunk of their own
    // 22 -> 26: the background line above the message bar (parts/BackgroundWork) says words built from the task counts (a call
    // the rule does not measure), shown as a Popover trigger and in a Tooltip's lines (props the rule does not know), and its
    // status region speaks them (a state the rule cannot read)
    // 28 -> 24: counted on the joined page (a copy without the other pages' files counts more)
    // 22 -> 23: the same view beside the conversation
    // 24 -> 25: the Files tab is a lazy chunk of its own, as Chat apps
    // 25 -> 24: why the files hold Send back is a value the message box is handed, no call any more
    // 24 -> 25: the Feed's view stands in a tab of its own too
    'view.tsx': 25, // the rule cannot follow a lazy component (as ai/tab.tsx's lazy screens), and New Bot, the pane's drawers, Chat apps and Bot-to-Bot are lazy chunks, each in a Suspense; the ⋯ menu is read entry by entry (anatomy menus: DetailHeader), and its two spreads (BotPane settingsDetails.entries, goes) are unreadable entries; the waiting card's text is read where ActivityTab draws it and where the gate prop is passed; the voice mark on a spoken row is plain text in the row's time span; LiveReply's model text and kit Composer props the rule cannot read (kit gap)
    'widget.tsx': 1,
    // 2 -> 3: under a finished task the names of up to three files it shared (MadeOf.tsx: a list over data)
    'parts/TaskRow.tsx': 3, // StateRow's facts and why: what the task does or waits on, one line of data each
    'parts/FileRow.tsx': 1, // StateRow's facts: the file's kind, task, time and computer, data each
    'parts/FilesByTask.tsx': 2, // drawn in a lazy chunk, read as its own root: tasks and their files are lists over data, and a task's line joins its time and computer
    'parts/FilesTab.tsx': 1, // drawn in a lazy chunk, read as its own root: the section's state while it loads or failed
    'parts/Peers.tsx overlay:bots-peers-messaging-on': 1, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
  },
  'layout.heading': {
    'parts/ActivityTab.tsx': 1, // the archive's heading (the Details rail's groups are kit SubSections)
  },
  'layout.landmark': {
    'parts/ActivityTab.tsx': 2, // Semantic landmark wrapping a bespoke multi-part panel.
    'parts/ChatAppsTab.tsx overlay:bots-chat-apps-drawer': 3,
    'parts/InFeed.tsx': 1, // new file: the Feed stands in the place of Details, in the same frame as in ActivityTab.tsx
  },
  'layout.legacy': {
    'parts/BotAsk.tsx': 1, // the kit's Panel around what was decided
    'parts/BotPane.tsx': 1,
  },
  'layout.localChrome': {
    'parts/ActivityTab.tsx': 2,
    'parts/ChatAppsTab.tsx': 1,
    'parts/InFeed.tsx': 1, // new file: that frame (FeedPanel)
    'ready/BotPage.tsx': 1, // Fact: a kit SubSection with one quiet list and its note, the same for the costs, what the Bot may touch and what it is told not to do
  },
  'layout.looseFaqLink': {
    'view.tsx': 1,
  },
  'layout.marker': {
    'parts/LinkTab.tsx': 1,
  },
  'layout.slot': {
    'parts/ActivityTab.tsx': 2, // 1 -> 2: the live line's end holds the card about its task (TaskAbout, an InfoTip) before Stop; ActivityLine.mark holds the Bot's own picture (BotMark, a page part, decoration only); the slot table admits kit parts only
    // the background line's Popover.trigger, a kit StatusToggle (as computers Bits.tsx); allowed while the kit slot table
    // lacks Popover.trigger
    'parts/BackgroundWork.tsx': 1,
    'parts/BotPane.tsx': 4, // a value written directly in a slot that takes no text must be one the check can read; the header's facts stand in one run, so they wrap together
    'parts/ChatAppsTab.tsx': 2, // a value written directly in a slot that takes no text must be one the check can read
    'parts/ChatAppsTab.tsx overlay:bots-chat-apps-drawer': 1,
    'parts/ChatChats.tsx overlay:bots-chat-apps-drawer': 2, // the chat row's list cell: name with its state pill on line 1, then the meta, request and read lines (a div; the kit list cell has no head-plus-lines part); 1 -> 2: own markup in a kit place
    'parts/ChatPeople.tsx overlay:bots-chat-apps-drawer': 1, // the notices condition: a value written directly in a slot that takes no text must be one the check can read
    'parts/ChatSettings.tsx': 1, // the push-events tick boxes (up to a dozen) fold into a Disclosure inside their SettingRow; the field slot has no fold
    'parts/InFeed.tsx': 1, // the place in the side's head where the Feed's own view puts its menu, empty until then
    'parts/LinkDrawers.tsx overlay:bots-give-link-drawer': 1,
    'parts/LinkDrawers.tsx overlay:bots-link-key-drawer': 2, // Drawer.footer's two branches each pass DrawerFooter (raw div)
    'parts/LinkDrawers.tsx overlay:bots-link-limits-drawer': 1,
    'parts/LinkDrawers.tsx overlay:bots-link-repoint-drawer': 1,
    'parts/link/KeyAccess.tsx overlay:bots-link-keys-choose': 1, // Drawer.footer passes DrawerFooter (raw div), as the page's other drawers
    'parts/LinkTab.tsx': 7, // a value written directly in a slot that takes no text must be one the check can read; an address has its use beside its name
    'parts/MessageTask.tsx overlay:bots-message-task-drawer': 1,
    'parts/NewBotDrawer.tsx': 1, // the Public link help holds two lines (the address, then who can use it), each in its own span so each reads whole
    'parts/NewBotDrawer.tsx overlay:bots-new-bot-drawer': 2, // Drawer.footer's two branches each pass DrawerFooter (raw div)
    'parts/Peers.tsx': 1, // the change notices: a list over the session's changes, which the check cannot read
    'parts/Say.tsx': 3, // a value written directly in a slot that takes no text must be one the check can read
    'parts/FileRow.tsx': 1, // the row's name stands in a span the picture's read watches: it starts once the row comes near the screen
    'parts/FilesByTask.tsx': 2, // the section's notices are two, each there or not; a tile's name is a bdi (a file's name keeps its own direction) in the link or press that opens it
    'parts/FilesTab.tsx': 4, // the notices of the first visit and of a list; a row's cell is a StateRow with its state only where it has one; a table's name cell, as a tile's name
    'parts/WorkTab.tsx': 1, // a finished task's row stacks the names of its files over the line of a download that failed (MadeOf.tsx)
    'parts/TaskAbout.tsx': 1, // InfoTip.mark is a kit Icon (the info mark of a helper's card); the slot table has no InfoTip entry
    'parts/SettingsDrawer.tsx overlay:bots-settings-drawer': 2, // OutcomeBanner.body's two branches each hold a TextButton
    'ready/AddDrawer.tsx overlay:bots-ready-add': 1, // Drawer.footer passes DrawerFooter (raw div), as New Bot
    'ready/Choose.tsx': 2, // a row's cell: the Bot's picture in a box of one size, so all names start on one line, and on a phone the line that says what the Bot needs
    'view.tsx': 12, // a value written directly in a slot that takes no text must be one the check can read; the web rail's line (a cut sentence, then the chat apps' marks at its end; a kit gap: no cell part cuts a sentence beside whole marks)
    'widget.tsx': 1,
    'ready/Ways.tsx': 1, // PickCard.mark holds the Bot's own picture (BotMark, a page part, decoration only); the slot takes a letter or a computer's mark
    'parts/link/LinkSetup.tsx': 1, // the Bot's own address is the row's name: left to right in every language
    'parts/Peers.tsx overlay:bots-peers-messaging-on': 1, // own markup in a kit place
  },
  'layout.state': {
    'parts/ActivityTab.tsx': 3,
    'parts/ArchiveDrawer.tsx overlay:bots-archive-drawer': 3, // loading/failed/empty as the Activity log draws them
    'parts/BotAsk.tsx': 2, // one question's read: loading and failed, in the card's own place
    'parts/BotPane.tsx': 3,
    'parts/ChatAppsTab.tsx': 1,
    'parts/ChatPeople.tsx overlay:bots-chat-apps-drawer': 1, // Inline loading, empty, or error state managed inside this view.
    'parts/FilesTab.tsx': 1, // the first visit: a drawing, one thing to ask for and the button that writes it into the message box; the state renderer's empty line has no place for the example
    'parts/InFeed.tsx': 3, // the moment until the Feed's view is loaded, a list that cannot be read, and the one place that says why there are no cards: the tab holds another page's view, no Section
    'parts/LinkDrawers.tsx overlay:bots-link-repoint-drawer': 1, // Inline loading, empty, or error state managed inside this view.
    'parts/LinkTab.tsx': 1, // a DataTable's own empty state in a Section that takes a state
    'parts/WorkTab.tsx': 1,
    'tile.tsx': 4,
    'view.tsx': 7,
    'widget.tsx': 4, // +1: the failed Bots read with no rows (ComputerReads) replaces the content; no kit holder with state yet
  },
  'layout.text': {
    'parts/ActivityTab.tsx': 8, // the activity headings and row labels
    'parts/ChatAppsTab.tsx': 1, // the add flow's presses sit in the step feet
    'parts/ChatFlow.tsx overlay:bots-chat-apps-drawer': 2, // the owner and invite steps are StepLists
    // new file: the row "Feed" under Access in Details, drawn as the rows beside it in ActivityTab.tsx (2), and the header button's
    // sign, word and number in one row
    'parts/InFeed.tsx': 2,
    'parts/KeyShare.tsx': 1, // the address row and the warning are a kit CopyField and Notice
    'parts/LinkTab.tsx': 2, // Inline status or supporting text rendered inside a bespoke layout element.
    'parts/MessageTask.tsx overlay:bots-message-task-drawer': 1,
    // 1 -> 2: the line that no other address came, a status in its own span, only after a press that brought none
    'parts/NewBotDrawer.tsx': 2, // the Public link help's second line (who can use the link) in its own span
    'parts/WorkTab.tsx': 2,
    'ready/BotPage.tsx': 2, // 1 -> 2: lines in the note of a step: the Bot's own questions, one to a line in full ink, and how often it writes by itself
    'view.tsx': 1, // the note under a Start band another page holds: its sentence with the kit HeldFromLink
    'parts/Peers.tsx overlay:bots-peers-messaging-on': 1, // text in an own element of the page
    'parts/Team.tsx': 3, // text in an own element of the page
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'parts/BotPane.tsx': 2, // Action available in both the primary view or row and the contextual menu; Give it a link is in the menu only where a phone's header has no button for it
    'parts/ChatAppsTab.tsx': 2, // Action available in both the primary view or row and the contextual menu.
    'parts/LinkTab.tsx': 5, // Action available in both the primary view or row and the contextual menu; on a phone an address's presses stand under its fold, on a wide page in its row menu, never both
  },
  'ui.computerList': {
    'parts/LinkDrawers.tsx overlay:bots-link-repoint-drawer': 1,
    'parts/SettingsDrawer.tsx': 1,
  },
  'ui.kitClass': {
    'parts/ActivityTab.tsx': 2, // Activity tab sites the kit does not cover yet
    'parts/BotPane.tsx': 2,
    'parts/ChatSettings.tsx': 1, // the push-events CheckboxGroup lays its boxes in a grid of columns (checkGrid); the kit group has no column layout prop
    'parts/InFeed.tsx': 1, // new file: the Band over the chat box keeps its button beside the words on a phone
    'parts/link/LinkSetup.tsx': 1, // Kit component positioned via a page layout class.
    'parts/Team.tsx': 2, // Kit component positioned via a page layout class.
    'ready/Chosen.tsx': 1, // the facts keep their distance from the chat above them
    'view.tsx': 1, // the Computer cell's class is on its own span
  },
  'ui.nativeTitle': {
    'parts/Team.tsx': 3, // Native title attribute exposing full truncated text on hover.
  },
  'layout.prose': {
    'parts/TaskReport.tsx': 1, // a task's report is the helper's own written text (lists, code, headings), read as a Bot's reply is
  },
  'ui.pageLook': {
    'parts/taskReport.module.css': 1, // the soft end of a folded report's words (a mask, as kit Tabs fades its overflow); the kit has no folded text
    'parts/KeyShare.module.css': 2,
    'parts/link.module.css': 27, // Page CSS applies theme surface, border, or type tokens to bespoke layout parts.
    'parts/newbot/newbot.module.css': 1, // the corner of Hoody's own Bot sign in the head of New Bot, a mark (--r-0)
    // 60 -> 62: the kit's hazard stripe turned for right-to-left on the warning row and the paused team card (two lines, one
    // older line gone), and the focus frame of the waiting approval card, which the thread's scroll box cuts off otherwise
    // 62 -> 66: "Back to the Feed" stays at the top of a phone's screen over the Bot's header (.fromFeed: layer, ground, height)
    // 74 -> 77: the Feed fills its frame, so the frame's focus ring lies inside it (2), and its title stands on the edge of its card (1)
    // 77 -> 78: the Feed's tab on a phone goes by the pane's inset
    'parts/pane.module.css': 78, // the web rail's whole-or-nothing phrase box (railWhole); the team cards and rail (their activity strip and status track); the pane body hands its contents --pane-inset 0 as the kit DetailBody does (DetailBody would also drop every tab Section a heading level); the header's facts and the card heads take the touch and button sizes
    'parts/Team.module.css': 15, // Page CSS applies theme surface, border, or type tokens to bespoke layout parts.
    'ready/Choose.module.css': 2, // the chat in the panel lies on the page's ground with the card's corner
    'ready/Ready.module.css': 3, // the chat on a Bot's page lies on the page's ground with the card's corner (2); a Bot's own question in full ink (1)
    'tile.module.css': 1,
  },
  'ui.rawUrl': {
    'parts/link/LinkSetup.tsx': 1, // the Bot's own address, with its Copy beside it: it opens nothing without a key, so it is not a link
  },
  'ui.rawControl': {
    'parts/BotPane.tsx': 1, // Native button or control used for a bespoke interactive card or tile.
    'parts/NewBotDrawer.tsx overlay:bots-new-bot-drawer': 1,
  },
  // ui:end
};
