import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  'literal.debt': {
    // New script flow: the paused flow's Show <computer> / Use <computer> instead (2):
    // a computer name and a route in a button label; allowed until Button takes `literal`.
    'new/Flow.tsx': 2,
  },
  'noarg.allowed': {
    'parts/TestTab.tsx': { 'send.settle()': 'scripts useChange: this is the local settle of useChange (pages/scripts/parts/ops.ts:166-171: live=false, active=null, shown=[], setSt({ scope, out: null })), which calls no core hook, so it frees no core hold; the shown run hold is freed in core by run.dismiss(shown hold) (dismissOne with its hold) just before it' },
    'parts/useAsk.ts': { 'ch.settle()': 'scripts useChange: this is the local settle of useChange (pages/scripts/parts/ops.ts, settle: live=false, active=null, shown=[], setSt({ scope, out: null })), which calls no core hook; an ask is not a core change: its unsettled state is the writer run of its place (writer.ts runs), which ends only by a read of its own turn (the settle follows a check that ended) or by discardRun in force()' },
    'parts/useEditor.ts': { 'save.settle()': 'scripts useChange: this is the local settle of useChange (pages/scripts/parts/ops.ts:166-171: live=false, active=null, shown=[], setSt({ scope, out: null })), which calls no core hook, so it frees no core hold; the shown holds are freed by name in save.force() and settle(vars, hold)' },
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    // New script wizard: kept until the wizard moves onto kit anatomy (its three dialogs are named).
    'new/Flow.tsx': 1,
    'parts/AiDrawer.tsx': 1,
    'parts/Bits.tsx': 1,
    'parts/Building.tsx': 2,
    'parts/DeletedDrawer.tsx': 1,
    'parts/Folder.tsx': 1,
    'parts/OverviewTab.tsx': 1,
    'parts/ScriptAddress.tsx': 1,
    'parts/TestTab.tsx': 3,
  },
  'layout.cssGap': {
    'new/Flow.module.css': 4,
    'parts/Building.module.css': 1,
    'parts/parts.module.css': 15,
  },
  'layout.cssMargin': {
    // New script wizard: kept until the wizard moves onto kit anatomy (its three dialogs are named).
    'new/Flow.module.css': 1,
    'parts/Building.module.css': 1,
    'parts/parts.module.css': 3,
  },
  'layout.cssReach': {
    'parts/parts.module.css': 1,
  },
  'layout.cssType': {
    // New script wizard: kept until the wizard moves onto kit anatomy (its three dialogs are named).
    'new/Flow.module.css': 1,
  },
  'layout.explain': {
    'new/StepBuild.tsx': 1,
    'new/StepWhere.tsx': 5,
    // The idea way's sign-in is the shared box (app/AgentSignIn, place "own") with this page's need sentence; the box's own words (need, hint, notes) count as one region of this wrapper (322 characters). The kit has no part for it (same box as pages/ai/parts/ChatList.tsx).
    'parts/AgentSignIn.tsx': 3,
    // Try again's loading and no-code reasons (the failed-read rule keeps them apart).
    'parts/AiDrawer.tsx': 6,
    'parts/Building.tsx': 1,
    'parts/MagicPanel.tsx': 3,
    'parts/OverviewTab.tsx': 2,
    'parts/SettingsTab.tsx': 3,
    'view.tsx': 3,
  },
  'layout.explainGap': {
    'new/Flow.tsx': 2, // the rail is a kit Facts sheet
    'new/StepBuild.tsx': 2,
    // Make it live's sign-in slot (p.signIn, as StepWhere's): the rule does not follow a node passed as a property.
    'new/StepLive.tsx': 2,
    // Each settings category is its own SubSection region, so the rule sees the per-category field map once more; same text, kit gap.
    'new/StepSettings.tsx': 4,
    'new/StepWhere.tsx': 2,
    'new/StepWrite.tsx': 1,
    // The shared box's result and note are variables assigned in branches (app/AgentSignIn.tsx), read through the IdeaSignIn wrapper.
    'parts/AgentSignIn.tsx': 2,
    'parts/AiDrawer.tsx': 4,
    'parts/Building.tsx': 2,
    'parts/DeletedDrawer.tsx': 1,
    'parts/MagicPanel.tsx': 4, // one titled SettingGroup per category
    'parts/OverviewTab.tsx': 2, // the Schedule card is a kit Section (Facts, head actions)
    // The rule does not read the kit's SettingRow `reveal` (the Add a value… editor) and reads a data-named group row (a secret's name) as a captured value; the same file's explain, legacy, text, actionRow, looseFaqLink and kitClass rows fall.
    'parts/SettingsTab.tsx': 3,
    'parts/TestTab.tsx': 1,
    'view.tsx': 2,
  },
  'layout.heading': {
    // New script wizard: kept until the wizard moves onto kit anatomy (its three dialogs are named).
    'new/Flow.tsx': 1,
  },
  'layout.landmark': {
    // New script wizard: kept until the wizard moves onto kit anatomy (its three dialogs are named).
    'new/Flow.tsx': 1,
    'parts/Building.tsx': 2,
    'parts/CodeTab.tsx': 1,
  },
  'layout.legacy': {
    'parts/AiDrawer.tsx': 1,
    'parts/CodeTab.tsx': 1,
    'parts/MagicPanel.tsx': 4,
    'parts/OverviewTab.tsx': 4, // the schedule Panel is a kit Section
    'parts/SettingsTab.tsx': 1,
    'parts/TestTab.tsx': 3,
  },
  'layout.localChrome': {
    // New script wizard: kept until the wizard moves onto kit anatomy (its three dialogs are named).
    'new/Flow.tsx': 1,
    'parts/Building.tsx': 1,
    'parts/CodeTab.tsx': 1,
  },
  'layout.overlayId': {
    'parts/AiDrawer.tsx': 1,
    'parts/Bits.tsx': 1,
    'parts/Building.tsx': 2,
    'parts/DeletedDrawer.tsx': 1,
    'parts/MagicPanel.tsx': 1,
    'parts/OverviewTab.tsx': 1,
    'parts/SettingsTab.tsx': 1,
    'parts/TestTab.tsx': 1,
    'parts/VersionPreview.tsx': 1,
  },
  'layout.screens': {
    'page.ts': 1,
    'view.tsx': 1,
  },
  'layout.slot': {
    // New script wizard: kept until the wizard moves onto kit anatomy (its three dialogs are named).
    // The WizardFooter in WizardPage.footer is the registered wizard-footer (left: the summary <div>, the primary variable).
    // The flow aside is a side-card slot, which admits the AnatomySection ScriptCard draws.
    'new/Flow.tsx': 1,
    // A refusal's OutcomeBanner body is its title sentence plus an optional extra sentence, two raw <span>s in the banner's inline-text body slot (the kit has no outcome body yet).
    'new/StepLive.tsx': 1,
    'parts/Detail.tsx': 1,
    'parts/List.tsx': 9, // the computer cell writes a kit Link (or the name) straight in
    'parts/OverviewTab.tsx': 2,
    'view.tsx': 3, // the pane slots read raw <div> markup in the list and detail panes; <HeldWrites> in the banner slot renders its OutcomeBanners through .map, which the wrapper walk cannot read
  },
  'layout.state': {
    // New script wizard: kept until the wizard moves onto kit anatomy (its three dialogs are named).
    'new/Flow.tsx': 3,
    // The Script settings Disclosure's loading and failed bodies (schema, then the header read with its own title); Disclosure has no state renderer and a SubSection would repeat its title (the kit has no disclosure state yet).
    'new/StepSettings.tsx': 4,
    'parts/AiDrawer.tsx': 1,
    'parts/Building.tsx': 1,
    'parts/CodeTab.tsx': 4,
    'parts/DeletedDrawer.tsx': 1,
    'parts/Detail.tsx': 1,
    'parts/List.tsx': 1,
    'parts/MagicPanel.tsx': 3,
    'parts/OverviewTab.tsx': 4,
    'parts/SettingsTab.tsx': 1,
    'parts/TestTab.tsx': 3,
    'parts/VersionPreview.tsx': 2,
    'view.tsx': 1,
  },
  'layout.stateMissing': {
    // The build's progress list is display only (the answer decides) and carries its own read words (the live line, the partial note); the kit has no state for a streamed log.
    'new/StepBuild.tsx': 1,
  },
  'layout.text': {
    // New script wizard: kept until the wizard moves onto kit anatomy (its three dialogs are named).
    // The build's own state lines: the one polite live line, partial/elapsed/slow notes and the written script's summary; the end outcome sentences are in the kit Verdict; the kit has no live line yet.
    'new/StepBuild.tsx': 3,
    // The deploy's own state lines (sending, another tab, held: refused/key unseen/check answer, discarded, the link's state, the refusal body spans); unknown-outcome lines keep their words (the kit has no live line yet).
    'new/StepLive.tsx': 9,
    // The no-settings-list sentence (magic.noSchemaBody) sits in the Script settings Disclosure, which has no note or state place for a body sentence.
    'new/StepSettings.tsx': 1,
    // Each idea card's name and body (the kit has no choice cards yet); the Examples label is kit SuggestionActions' own.
    'new/StepWhat.tsx': 2,
    // The On <computer> sentence when there is one computer (the kit has no fact line yet).
    'new/StepWhere.tsx': 1,
    'parts/AgentSignIn.tsx': 1,
    'parts/AiDrawer.tsx': 2,
    'parts/Building.tsx': 2,
    'parts/DeletedDrawer.tsx': 1,
    'parts/Detail.tsx': 1,
    'parts/Folder.tsx': 1,
    'parts/LinkName.tsx': 1,
    'parts/List.tsx': 5, // the Runs cell's words come from schedText
    'parts/ScriptAddress.tsx': 2,
    'parts/SettingsTab.tsx': 2,
    'parts/TestTab.tsx': 4,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'parts/Detail.tsx': 1,
  },
  'ui.folderField': {
    'parts/Folder.tsx': 1,
  },
  'ui.kitClass': {
    'new/StepBuild.tsx': 1,
    'new/StepCheck.tsx': 2,
    'new/StepWrite.tsx': 1,
    'parts/CodeTab.tsx': 1,
    'parts/Folder.tsx': 2,
    'parts/ScriptAddress.tsx': 1,
    'parts/TestTab.tsx': 5,
  },
  'ui.nativeTitle': {
    'parts/Building.tsx': 1,
    'parts/Detail.tsx': 1,
    'parts/Folder.tsx': 1,
    'parts/List.tsx': 3,
  },
  'ui.pageLook': {
    'new/Flow.module.css': 26,
    'parts/Building.module.css': 14,
    'parts/parts.module.css': 39,
  },
  'ui.rawControl': {
    // The idea radios and the three way cards, no hand-rolled copy (the kit has no choice cards yet).
    'new/StepWhat.tsx': 3,
  },
  'ui.rawUrl': {
    'parts/ScriptAddress.tsx': 1,
  },
  // ui:end
};
