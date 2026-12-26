import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed. Delete the file when it is empty.
//
// The Feed is one card at a time on a stage of its own, with a line above and below it: not a list, a detail or a
// settings page, so the kit's page shapes do not carry it. Most rows are that stage. Its sheets are kit drawers.
export const allow: PageAllow = {
  'literal.hubText': {
    'parts/Lines.tsx': [1, 'Act, the small button of the line below the card: every caller hands it one of this page\'s own words, never a name'],
  },
  'noarg.allowed': {
    'parts/Begin.tsx': { 'create.dismiss()': 'data.ts useChange, not core\'s hook: its dismiss names every hold the notice shows; here only a refusal is let go of, which holds nothing' },
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'parts/Begin.tsx': 2,
    'parts/FeedCard.tsx': 7, // The answers of a card and the row below them.
    'parts/FirstDraft.tsx': 1, // new file: no action. The finished draft's button "Put in" is only drawn there, faint and inert.
    'parts/ImproveSheet.tsx overlay:feed-improve': 1, // Scoped to this overlay by its literal overlayId.
    'parts/Lines.tsx': 3,
    'parts/MapSheet.tsx': 1,
    'parts/NewCard.tsx': 1, // new file: the row below the answers, as in FeedCard.tsx
    'parts/OwnCard.tsx': 3, // 2 -> 3: "In my words" stands in its last row too, as on a question's card
    'parts/Panel.tsx': 1,
    'parts/Run.tsx': 1,
    'parts/SettingsBots.tsx': 1, // new file: "Choose Bots" stands below the Bots it is about
    'parts/Stage.tsx': 2,
    'parts/Start.tsx': 2, // Moved here from Begin.tsx: Start and Change below what the Feed starts with.
    'widget.tsx': 1,
  },
  'layout.cssGap': {
    'feed.module.css': 12, // The marks of a Feed's Bots beside its name, the parts of a card and of the stage: the kit has no part for them.
    'parts/First.module.css': 5, // new file: the sheet of the first draft, its lines and the mark of whoever asks at the line that comes
  },
  'layout.cssMargin': {
    // 12 -> 13: with little height the answers scroll, and the ring around the field needs room outside of them. 13 -> 14: the
    // rows under More in Settings keep the two columns of the rows above, where the fold would set them in. 14 -> 15: the space
    // between a Bot's mark and its name inside a sentence.
    'feed.module.css': 15,
    // new file: the line below the questions and what comes next stand at the end of their card and sheet, and on a phone the line
    // that says where the draft goes stands a little below the words.
    'parts/First.module.css': 3,
  },
  'layout.cssReach': {
    'feed.module.css': 2, // 1 -> 2: a Bot's mark inside a sentence and on a tab is as high as the words there
  },
  'layout.cssType': {
    'feed.module.css': 4, // The question on a card and the headings beside it, all from the kit's type tokens.
    'parts/First.module.css': 4, // new file: the title of the draft and its lines, wide and on a phone, from the same tokens
  },
  'layout.explain': {
    // What a Feed does stands under the page's title for all three questions; when the third answer made nothing, the card says why,
    // in the words the line below it already has. Before the third answer of the first Feed one short line says who can give the
    // Bots work from then on, and the draft says that it goes into the folder only by a press. Never all of them at once.
    'parts/Begin.tsx': 10,
    // The small i beside "Put it in" says where the file goes and what it replaces; closed until somebody asks for it.
    'parts/MadeSheet.tsx': 1,
    'parts/MadeSheet.tsx overlay:feed-made-open': 1, // Scoped to this overlay by its literal overlayId.
    'parts/OwnCard.tsx': 1,
    // Moved here from Begin.tsx: over Start stands what a Feed changes for the Bots (`start.work`), and below it who pays and the
    // limit a day, what a Feed can cost at most. The draft beside it says where it goes, as with the questions.
    'parts/Start.tsx': 8,
    'parts/What.tsx': 1, // new file: the sentence under the title, and what its small i holds
    'view.tsx': 10, // What this Feed does, on the page of one that is not started; and the sentences of Begin.tsx, which it draws.
  },
  'layout.explainGap': {
    'beside.tsx': 4, // new file: the same cards beside a Bot (Run.tsx), with the names of its Feeds, which the agent has
    'parts/AboutFields.tsx': 3,
    // The answers are names of what is on the computer, and the draft holds them: the rule cannot read either. Nor what the small i
    // beside the line about the Bots' work is about (Tips.tsx).
    'parts/Begin.tsx': 20,
    // 6 -> 18: the line of a stopped Feed is made in one place and drawn in two (Stands), so its words come as values the rule
    // cannot read. They are at most two lines at every width (feed.places.spec.ts).
    'parts/Lines.tsx': 18,
    'parts/MadeSheet.tsx': 4, // 3 -> 4: the subject of the small i beside "Put it in" (Tips.tsx)
    'parts/MadeSheet.tsx overlay:feed-made-open': 3, // Scoped to this overlay by its literal overlayId.
    'parts/MapSheet.tsx': 1,
    'parts/MapSheet.tsx overlay:feed-map': 1, // Scoped to this overlay by its literal overlayId.
    'parts/NewCard.tsx': 2, // new file: the day in "New since Friday" and the questions a draft calls open are read from the Feed
    'parts/OwnCard.tsx': 5, // 4 -> 5: a skipped question comes back with its own words and its answers, which the rule cannot read
    // Settings is three files now. Every row hands on how its last change ended (a spread), and the Bots and sign-ins come from
    // the agent, so the rule cannot count their words. 19 in one file before, and 7 fewer in view.tsx below.
    'parts/SettingsBots.tsx': 12,
    'parts/SettingsModels.tsx': 12,
    // 12 -> 14: when the quick checks of the day are used up, their row says when they work again, and the hour is the agent's.
    'parts/SettingsSheet.tsx': 14,
    'parts/Stage.tsx': 13,
    // Moved here from Begin.tsx: the line below Start, put together from what costs, who pays (PAYS) and the limit a day; and the
    // draft of this Feed, in the words of whoever made it.
    'parts/Start.tsx': 15,
    'parts/Tips.tsx': 2, // new file: what each small i of this page is about, a prop of the kit's InfoTip the rule does not know
    'parts/What.tsx': 5, // new file: the names of the Bots stand in the sentence, and the agent has them
    // The same sentence with the same names (What.tsx), handed to the head and to a phone's page; and Begin.tsx, which it draws.
    // 35 -> 37: the frame stands in the line of All realms, and what the small i of that line is about (Tips.tsx).
    'view.tsx': 37,
    'widget.tsx': 1,
  },
  'layout.landmark': {
    'parts/Panel.tsx': 1,
    'parts/Stage.tsx': 3,
  },
  'layout.legacy': {
    'parts/Lines.tsx': 1,
    'parts/Run.tsx': 1,
  },
  'layout.localChrome': {
    'parts/Panel.tsx': 1,
    'parts/Stage.tsx': 3,
  },
  'layout.prose': {
    'parts/MadeSheet.tsx': 1, // A thing the Feed made is a text to read in full, as it would look when used.
  },
  'layout.slot': {
    'parts/ImproveSheet.tsx overlay:feed-improve': 2, // Scoped to this overlay by its literal overlayId.
    'parts/LearnedSheet.tsx': 2,
    'parts/MadeSheet.tsx': 4,
    'parts/MapSheet.tsx': 3,
    'parts/Run.tsx': 1, // The small i about the three views stands behind their tabs.
    'parts/SettingsSheet.tsx': 1,
    'parts/SettingsSheet.tsx overlay:feed-delete': 1, // Scoped to this overlay by its literal overlayId.
  },
  'layout.state': {
    'beside.tsx': 2, // new file: this computer's Feeds could not be read, or whether it has any; beside a Bot there is no Section
    'parts/AboutFields.tsx': 1,
    'parts/Frame.tsx': 2, // Moved here from view.tsx, for the page and for the view beside a Bot: nothing to show, and being read.
    'parts/LearnedSheet.tsx': 1,
    'parts/MadeSheet.tsx': 5,
    'parts/MapSheet.tsx': 3,
    'parts/SettingsModels.tsx': 2, // Moved here from SettingsSheet.tsx: the sign-ins that are read, or could not be.
    'parts/Stage.tsx': 1,
    'view.tsx': 3,
  },
  'layout.text': {
    'beside.tsx': 1, // new file: what follows from it, under "This Bot is in no Feed"
    'parts/AboutFields.tsx': 1,
    'parts/Begin.tsx': 1, // What a Feed does, under the page's title.
    'parts/ComingCard.tsx': 1,
    'parts/FeedCard.tsx': 3,
    'parts/FirstDraft.tsx': 5, // new file: a draft is text to read, written and still faint; it says that it is an example, and where it goes
    'parts/LearnedSheet.tsx': 1,
    'parts/Lines.tsx': 4, // 3 -> 4: "not started" is drawn apart from the marks of the Bots, which stand there for the other Feeds
    'parts/MadeSheet.tsx': 5,
    'parts/NewCard.tsx': 2, // new file: since when, and what is on the draft, on the same lines as the words of a question
    'parts/OwnCard.tsx': 5,
    'parts/Run.tsx': 1,
    'parts/SettingsBots.tsx': 2, // These four stood in SettingsSheet.tsx, which had six.
    'parts/SettingsModels.tsx': 2,
    'parts/Stage.tsx': 7,
    'parts/Start.tsx': 2, // Moved here from Begin.tsx: the rule for the Bots over Start, beside its small i, and one sentence of what comes.
    'parts/What.tsx': 1, // new file: how many Bots, where their names are not known
    'view.tsx': 1, // All realms: how a realm's own Feeds show, one line over the whole page, which has no slot of the kit there
    'widget.tsx': 1,
  },
  'ui.actionTwice': {
    'parts/Lines.tsx': 1, // The made things stand in the menu always, and as a button only where the line has room for it.
  },
  'ui.kitClass': {
    'parts/FeedCard.tsx': 2,
    'parts/MadeSheet.tsx': 1,
    'parts/OwnCard.tsx': 1,
    'parts/What.tsx': 1, // new file: marks and words of the one link on a phone stand on one line
  },
  'ui.pageLook': {
    // The look of the stage and its card, drawn from the kit's tokens. 144 -> 145: the line between two groups of Settings.
    // 145 -> 153: a stopped Feed looks stopped, a dot, dark words and the kit's warning ground, in a line that no kit part has.
    // The notice stripe of that line changes sides in right-to-left. 154 -> 139: the drawings beside the first questions are gone.
    'feed.module.css': 139,
    'parts/First.module.css': 29, // new file: the sheet of the first draft and its last line, drawn from the kit's tokens as the stage is
  },
  // layout:end
};
