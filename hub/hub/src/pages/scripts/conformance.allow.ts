// Outstanding conformance exceptions for this page. Paths start in the page folder.
import type { PageAllow } from '@app/conformance/allow';

/** Each count falls as its matching sites are fixed. */
export const allow: PageAllow = {
  'noarg.allowed': {
    'parts/TestTab.tsx': { 'send.settle()': 'scripts useChange: this is the local settle of useChange (pages/scripts/parts/ops.ts:166-171: live=false, active=null, shown=[], setSt({ scope, out: null })), which calls no core hook, so it frees no core hold; the shown run hold is freed in core by run.dismiss(shown hold) (dismissOne with its hold) just before it' },
    'parts/useAsk.ts': { 'ch.settle()': 'scripts useChange: this is the local settle of useChange (pages/scripts/parts/ops.ts, settle: live=false, active=null, shown=[], setSt({ scope, out: null })), which calls no core hook; an ask is not a core change: its unsettled state is the writer run of its place (writer.ts runs), which ends only by a read of its own turn (the settle follows a check that ended) or by discardRun in force()' },
    'parts/useEditor.ts': { 'save.settle()': 'scripts useChange: this is the local settle of useChange (pages/scripts/parts/ops.ts:166-171: live=false, active=null, shown=[], setSt({ scope, out: null })), which calls no core hook, so it frees no core hold; the shown holds are freed by name in save.force() and settle(vars, hold)' },
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'parts/Bits.tsx': 1,
    'parts/Building.tsx': 1, // the button that folds a build's steps, beside its name
    'parts/DeletedDrawer.tsx overlay:scripts-deleted': 1,
    'parts/OverviewTab.tsx': 1,
    'parts/ScriptAddress.tsx': 1,
    'parts/TestTab.tsx': 1,
  },
  'layout.cssGap': {
    'new/Flow.module.css': 2,
    'parts/Building.module.css': 1,
    'parts/parts.module.css': 7, // own distances
  },
  'layout.cssMargin': {
    // New script wizard: kept until the wizard moves onto kit anatomy (its three dialogs are named).
    'new/Flow.module.css': 1,
  },
  'layout.explain': {
    'new/StepBuild.tsx': 1,
    'new/StepWhere.tsx': 5,
    // The idea way's sign-in is the shared box (app/AgentSignIn, place "own") with this page's need sentence; the box's own words (need, hint, notes) count as one region of this wrapper (322 characters). The kit has no part for it (same box as pages/ai/parts/ChatList.tsx).
    'parts/AgentSignIn.tsx': 2,
    // Try again's loading and no-code reasons (the failed-read rule keeps them apart).
    'parts/AiDrawer.tsx overlay:scripts-ai': 6, // 5 -> 6: the shared sign-in box's sentence for an agent that can't confirm its sign-in (app/AgentSignIn), one shows at a time
    'parts/OverviewTab.tsx overlay:scripts-link-name': 2,
    'parts/SettingsTab.tsx': 3,
    'view.tsx': 3,
  },
  'layout.explainGap': {
    'new/Flow.tsx': 2, // the rail is a kit Facts sheet
    // 28 December 2026, five places more in this list (StepBuild 2 -> 3, StepWhat 0 -> 1, AiDrawer 3 -> 4, StepCheck 1 -> 3): the line with the
    // script writer's model and thinking (parts/WriterModel.tsx) is handed to the kit's StartModel as one object, which the rule cannot read.
    'new/StepBuild.tsx': 3,
    'new/StepWhat.tsx': 1,
    // Make it live's sign-in slot (p.signIn, as StepWhere's): the rule does not follow a node passed as a property.
    'new/StepLive.tsx': 4, // 2 -> 4: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    // Each settings category is its own SubSection region, so the rule sees the per-category field map once more; same text, kit gap.
    'new/StepSettings.tsx': 4,
    'new/StepWhere.tsx': 4, // 2 -> 3: text the rule cannot read here (a list over data, a prop, a key chosen at run time); 3 -> 4: the computer field's line while a computer made from here starts
    'new/StepWrite.tsx': 1,
    'parts/AiDrawer.tsx overlay:scripts-ai': 4,
    'parts/DeletedDrawer.tsx overlay:scripts-deleted': 1,
    'parts/MagicPanel.tsx': 4, // one titled SettingGroup per category
    'parts/OverviewTab.tsx': 3, // the Schedule card is a kit Section (Facts, head actions); 2 -> 3: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    // The rule does not read the kit's SettingRow `reveal` (the Add a value… editor) and reads a data-named group row (a secret's name) as a captured value; the same file's explain, legacy, text, actionRow, looseFaqLink and kitClass rows fall.
    'parts/SettingsTab.tsx': 2,
    'parts/SettingsTab.tsx overlay:scripts-delete': 1, // the delete confirmation's busy prop
    'parts/TestTab.tsx overlay:scripts-test-send-again': 1,
    'view.tsx': 4, // 2 -> 4: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'new/StepCheck.tsx': 3, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
  },
  'layout.landmark': {
    // Building's region (named, tested by role) and the Code tab's Versions aside (a named complementary landmark, tested by role).
    'parts/Building.tsx': 2,
    'parts/CodeTab.tsx': 1,
  },
  'layout.legacy': {
    // The assistant's proposal stays a Section: it is a heading one level under the drawer title (aidrawer.footer.test pins
    // an h3); a SubSection in a Drawer body draws an h2 until the kit offers a deeper level.
    'parts/AiDrawer.tsx overlay:scripts-ai': 1,
  },
  'layout.localChrome': {
    'parts/Building.tsx': 1,
    'parts/CodeTab.tsx': 1,
  },
  'layout.screens': {
    'page.ts': 1,
    'view.tsx': 1,
  },
  'layout.slot': {
    'new/StepWhere.tsx': 1, // Switch.description holds two plain sentences: what the link is, and who can open it
    // New script wizard: kept until the wizard moves onto kit anatomy (its three dialogs are named).
    // The WizardFooter in WizardPage.footer is the registered wizard-footer (left: the summary <div>, the primary variable).
    // The flow aside is a side-card slot, which admits the AnatomySection ScriptCard draws.
    'new/Flow.tsx': 1,
    // A refusal's OutcomeBanner body is its title sentence plus an optional extra sentence, two raw <span>s in the banner's inline-text body slot (the kit has no outcome body yet).
    'new/StepLive.tsx': 1,
    'parts/List.tsx': 9, // the computer cell writes a kit Link (or the name) straight in
    'view.tsx': 3, // the pane slots read raw <div> markup in the list and detail panes; <HeldWrites> in the banner slot renders its OutcomeBanners through .map, which the wrapper walk cannot read
    'parts/OverviewTab.tsx overlay:scripts-link-name': 1, // own markup in a kit place
  },
  'layout.state': {
    // New script wizard: kept until the wizard moves onto kit anatomy (its three dialogs are named).
    'new/Flow.tsx': 3,
    // The Script settings Disclosure's loading and failed bodies (schema, then the header read with its own title); Disclosure has no state renderer and a SubSection would repeat its title (the kit has no disclosure state yet).
    'new/StepSettings.tsx': 4,
    'parts/AiDrawer.tsx overlay:scripts-ai': 1,
    'parts/Building.tsx': 1,
    'parts/CodeTab.tsx': 4,
    'parts/DeletedDrawer.tsx overlay:scripts-deleted': 2, // 1 -> 2: a failed read says so, never "Nothing deleted lately"
    'parts/Detail.tsx': 1,
    'parts/List.tsx': 1,
    'parts/MagicPanel.tsx': 3,
    'parts/OverviewTab.tsx': 5, // 4 -> 5: a failed read of the calls says so, never "no calls"
    'parts/SettingsTab.tsx': 3, // 1 -> 3: the secret names' loading and failed states, never "no secret values"
    'parts/TestTab.tsx': 3,
    'parts/VersionPreview.tsx overlay:scripts-version-preview': 2,
    'view.tsx': 2, // +1: the failed scripts reads (ComputerReads) replace the content; no kit holder with state yet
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
    'parts/AgentSignIn.tsx': 1,
    'parts/AiDrawer.tsx overlay:scripts-ai': 2,
    'parts/Building.tsx': 1,
    'parts/Detail.tsx': 1,
    'parts/List.tsx': 6, // the Runs cell's words come from schedText; 5 -> 6: text in an own element of the page
    'parts/SettingsTab.tsx': 2,
    'parts/Folder.tsx': 1, // text in an own element of the page
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.folderField': {
    'parts/Folder.tsx': 1,
  },
  'ui.pageLook': {
    'new/Flow.module.css': 22,
    'parts/Building.module.css': 8,
    'parts/parts.module.css': 16,
  },
  'ui.rawControl': {
    // The three way cards: each acts on press (Write it goes on to Where), so they are buttons, not a radio group.
    'new/StepWhat.tsx': 1,
  },
  'ui.rawUrl': {
    'parts/ScriptAddress.tsx': 1,
  },
  // ui:end
};
