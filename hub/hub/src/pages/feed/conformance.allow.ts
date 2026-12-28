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
    'parts/BotLine.tsx': 1, // new file: Undo in the line of the Bot, with the ring that shows how long it is still there
    'parts/FeedCard.tsx': 7, // The answers of a card and the row below them.
    'parts/ImproveSheet.tsx': 1, // The ready-made wishes. No longer scoped to its overlay: beside a Bot on a phone the same view stands in the card's place.
    'parts/Lines.tsx': 2,
    'parts/MapSheet.tsx': 1,
    // new file: the answers of a card, the row below them, and the row that sends one's own words. 6 -> 8: a question back has its
    // field open from the start, with a row of its own; and "Ignore" stands beside "Next" at the end of the last row.
    'parts/OneCard.tsx': 8,
    'parts/Panel.tsx': 1,
    'parts/Run.tsx': 4, // 1 -> 4: the head is one row on a computer and two beside a Bot or on a phone, and the end of the cards beside a Bot leads to the whole Feed
    'parts/SettingsBots.tsx': 1, // new file: "Choose Bots" stands below the Bots it is about
    'parts/Start.tsx': 2, // Moved here from Begin.tsx: Start and Change below what the Feed starts with.
    'view.tsx': 1, // "Back to Support desk": one line over the whole page, which has no slot of the kit there (as the line of All realms)
  },
  'layout.cssGap': {
    'feed.module.css': 6, // The marks of a Feed's Bots beside its name, the parts of a card and of the stage: the kit has no part for them.
    'parts/First.module.css': 4, // new file: the sheet of the first draft, its lines and the mark of whoever asks at the line that comes
    'parts/Run.module.css': 3, // new file: the line of the Bot, the head of the page and the end of the row of cards
  },
  'layout.cssMargin': {
    // 12 -> 13: with little height the answers scroll, and the ring around the field needs room outside of them. 13 -> 14: the
    // rows under More in Settings keep the two columns of the rows above, where the fold would set them in. 14 -> 15: the space
    // between a Bot's mark and its name inside a sentence. 15 -> 12: the cards of the running Feed have a stylesheet of their own.
    'feed.module.css': 12,
    // new file: the line below the questions and what comes next stand at the end of their card and sheet.
    'parts/First.module.css': 2,
    // new file: the real thing stands a little below the words it belongs to, and an opened page fills its drawer to the edges.
    // 2 -> 4: so does the picture of a web page, which stops above the links listed under it; and the line that says what "Later" and
    // "Ignore" do stands close under the two.
    'parts/Run.module.css': 4,
  },
  'layout.cssReach': {
    'feed.module.css': 1, // 1 -> 2: a Bot's mark inside a sentence and on a tab is as high as the words there. 2 -> 1: the tabs over the card are gone
    'parts/Run.module.css': 4, // new file: an answer fills its field of the card, with one, two and four of them, and when they are versions of a text
  },
  'layout.cssType': {
    'feed.module.css': 4, // The question on a card and the headings beside it, all from the kit's type tokens.
    'parts/First.module.css': 4, // new file: the title of the draft and its lines, wide and on a phone, from the same tokens
    'parts/Run.module.css': 5, // new file: the question on a card, its answers and the words at the end, all from the kit's type tokens
  },
  'layout.explain': {
    // What a Feed does stands under the page's title for all three questions; when the third answer made nothing, the card says why,
    // in the words the line below it already has. Before the third answer of the first Feed one short line says who can give the
    // Bots work from then on. Over Start stands what a Feed changes for the Bots (`start.work`), and below it who pays and the limit a
    // day. Never all of them at once. These sentences are in Begin.tsx and Start.tsx (18 there before), which two places draw: the page
    // and the panel beside a Bot, so the rule counts them in both. 9 -> 14: only where the agent is not signed in, what that is for and
    // the kit's own sentence about the sign-in (BotWaits.tsx), in place of the card's refusal; and below what a Feed costs, that its
    // model is not the Bot's.
    'beside.tsx': 14,
    // The small i beside "Put it in" says where the file goes and what it replaces; closed until somebody asks for it.
    'parts/MadeSheet.tsx': 1,
    'parts/MadeSheet.tsx overlay:feed-made-open': 1, // Scoped to this overlay by its literal overlayId.
    // new file: what became of an answer, each only where it applies: that the file has changed again, that its address does not answer,
    // where the file lies, and which answer it came of. Several can stand on one finished card. What a draft is made from is folded.
    'parts/OneCard.tsx': 2,
    'parts/What.tsx': 2, // new file: the sentence under the title, and what its small i holds. 1 -> 2: beside a Bot its short form is words, not a link away from the chat
    'parts/SettingsBots.tsx': 12, // the same sign-in (BotWaits.tsx) below the Bots, only after the agent refused one because it is not signed in
    'view.tsx': 14, // What this Feed does, on the page of one that is not started; and the sentences of Begin.tsx, which it draws. 9 -> 14: as in beside.tsx
  },
  'layout.explainGap': {
    // The same cards beside a Bot (Run.tsx), with the names of its Feeds, which the agent has. 4 -> 37: the questions of a new Feed, its
    // Start and its Settings are drawn in here too, not only on the page. The rows of what they share went to the two places that
    // draw it: Begin.tsx 20, Start.tsx 15, AboutFields.tsx 3, and 4 each of SettingsBots.tsx and SettingsModels.tsx; 84 before, 77 now.
    // Of those: the answers are names of what is on the computer, and the draft holds them; what the small i beside the line about
    // the Bots' work is about (Tips.tsx); the line below Start, put together from what costs, who pays (PAYS) and the limit a day.
    'beside.tsx': 36,
    // new file: what the Bot did with an answer, in its own words; the line is cut after two lines. 7 -> 8: with the name of what is ready.
    'parts/BotLine.tsx': 8,
    'parts/EarlierSheet.tsx': 2, // new file: the cards that were answered, each with its question and the answer
    'parts/EarlierSheet.tsx overlay:feed-earlier': 1, // Scoped to this overlay by its literal overlayId.
    // 6 -> 18: the line of a stopped Feed is made in one place and drawn in two (Stands), so its words come as values the rule
    // cannot read. They are at most two lines at every width (feed.places.spec.ts). 18 -> 12: the cards have a line of their own.
    'parts/Lines.tsx': 12,
    'parts/LookSheet.tsx': 17, // new file: a thing the Bot made, opened large, with its title and the answers of its card
    'parts/MadeSheet.tsx': 4, // 3 -> 4: the subject of the small i beside "Put it in" (Tips.tsx)
    'parts/MadeSheet.tsx overlay:feed-made-open': 3, // Scoped to this overlay by its literal overlayId.
    'parts/MapSheet.tsx': 1,
    'parts/MapSheet.tsx overlay:feed-map': 1, // Scoped to this overlay by its literal overlayId.
    // new file: a question, its answers and the thing it is about, all from the agent. 12 -> 16: a finished card says what the Bot
    // needs, where the file lies and which answer it came of, all in the agent's words.
    'parts/OneCard.tsx': 16,
    // Settings is three files now. Every row hands on how its last change ended (a spread), and the Bots and sign-ins come from
    // the agent, so the rule cannot count their words. 19 in one file before, and 7 fewer in view.tsx below.
    'parts/SettingsBots.tsx': 8,
    'parts/SettingsModels.tsx': 8,
    // Among them two of the quick checks: used up for the day, their row says when they work again, and the hour is the agent's.
    'parts/SettingsSheet.tsx': 10,
    'parts/Tips.tsx': 1, // new file: what each small i of this page is about, a prop of the kit's InfoTip the rule does not know
    'parts/Waiting.tsx': 4, // new file: what is being made and the sheet so far, both from the agent
    'parts/What.tsx': 6, // new file: the names of the Bots stand in the sentence, and the agent has them. 5 -> 6: its short form, as a link and as words
    // The same sentence with the same names (What.tsx), handed to the head and to a phone's page; and Begin.tsx, which it draws.
    // 35 -> 37: the frame stands in the line of All realms, and what the small i of that line is about (Tips.tsx).
    // 37 -> 40: the page stands in one line more, "Back to Support desk", with the name of the Bot it was opened beside.
    'view.tsx': 39,
  },
  'layout.landmark': {
    'parts/Panel.tsx': 1,
  },
  'layout.legacy': {
    'parts/Lines.tsx': 1,
  },
  'layout.localChrome': {
    'parts/Panel.tsx': 1,
  },
  'layout.prose': {
    'parts/MadeSheet.tsx': 1, // A thing the Feed made is a text to read in full, as it would look when used.
  },
  'layout.slot': {
    'parts/EarlierSheet.tsx': 1, // new file: "1 needs you" beside the close button, while the sheet covers the page's own top (sheetFocus.ts)
    'parts/ImproveSheet.tsx': 2, // The same two as before; see layout.actionRow.
    'parts/LearnedSheet.tsx': 2,
    'parts/MadeSheet.tsx': 4,
    'parts/MapSheet.tsx': 3,
    'parts/SettingsSheet.tsx': 1,
    'parts/SettingsSheet.tsx overlay:feed-delete': 1, // Scoped to this overlay by its literal overlayId.
  },
  'layout.state': {
    'beside.tsx': 2, // new file: this computer's Feeds could not be read, or whether it has any; beside a Bot there is no Section
    'parts/AboutFields.tsx': 1,
    'parts/DraftFrame.tsx': 1, // new file: the picture of a web page draft is being made, inside a card that already stands
    'parts/EarlierSheet.tsx': 1, // new file: no card was answered yet
    'parts/Frame.tsx': 2, // Moved here from view.tsx, for the page and for the view beside a Bot: nothing to show, and being read.
    'parts/LearnedSheet.tsx': 1,
    // new file: the thing that was opened is being read, or could not be. Scoped to these overlays by their literal overlayId.
    'parts/LookSheet.tsx overlay:feed-look': 2,
    'parts/LookSheet.tsx overlay:feed-outcome': 1,
    'parts/MadeSheet.tsx': 5,
    'parts/MapSheet.tsx': 3,
    'parts/SettingsModels.tsx': 2, // Moved here from SettingsSheet.tsx: the sign-ins that are read, or could not be.
    'view.tsx': 4, // 3 -> 4: the second read of a list that does not hold the Feed of the address failed, said as the first one's failure
  },
  'layout.text': {
    'beside.tsx': 1, // new file: what follows from it, under "This Bot is in no Feed"
    'parts/AboutFields.tsx': 1,
    'parts/Begin.tsx': 1, // What a Feed does, under the page's title.
    'parts/FeedCard.tsx': 3,
    'parts/FirstDraft.tsx': 4, // new file: a draft is text to read, written and still faint; it says that it is an example
    'parts/Lines.tsx': 4, // 3 -> 4: "not started" is drawn apart from the marks of the Bots, which stand there for the other Feeds
    'parts/LookSheet.tsx overlay:feed-outcome': 1, // new file: the thing could not be read. Scoped to this overlay by its literal overlayId.
    'parts/MadeSheet.tsx': 5,
    // new file: a sheet that was changed again, and an address that does not answer. 2 -> 7: that this is your Bot, what the Bot needs,
    // where the file lies, where a card comes from, and what "Later" and "Ignore" do.
    'parts/OneCard.tsx': 7,
    'parts/Real.tsx': 1, // new file: "Show all" under a text that is cut, inside the button that opens it
    'parts/Run.tsx': 3, // 1 -> 2: at the end of the cards stands what is done and what comes next. 2 -> 3: what a Feed is, one line under its title
    'parts/SettingsBots.tsx': 2, // These four stood in SettingsSheet.tsx, which had six.
    'parts/SettingsModels.tsx': 2,
    // Moved here from Begin.tsx: the rule for the Bots over Start, beside its small i, and one sentence of what comes. 2 -> 3: the line of what a
    // Feed costs also says that its model is not the Bot's, and is put together in the place.
    'parts/Start.tsx': 3,
    'parts/Waiting.tsx': 1, // new file: "your Bot" beside its name, as on every card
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
    'parts/OneCard.tsx': 4, // new file: an answer is as wide and as high as its field of the card
    'parts/What.tsx': 1, // new file: marks and words of the one link on a phone stand on one line
  },
  'ui.pageLook': {
    // The look of the stage and its card, drawn from the kit's tokens. 144 -> 145: the line between two groups of Settings.
    // 145 -> 153: a stopped Feed looks stopped, a dot, dark words and the kit's warning ground, in a line that no kit part has.
    // The notice stripe of that line changes sides in right-to-left. 154 -> 139: the drawings beside the first questions are gone.
    // 139 -> 141: in the row on Home the words that say what a press opens look like a link; the link is the whole row, the kit's.
    // 141 -> 142: the kit's own field is two lines high while a keyboard leaves little of the page. 142 -> 86: the stage is gone.
    'feed.module.css': 86,
    'parts/First.module.css': 24, // new file: the sheet of the first draft, drawn from the kit's tokens as the stage is
    // new file: the row of cards, the line of the Bot and the real things on a card, drawn from the kit's tokens as the stage is; and
    // the soft shadow where a frame cuts a sheet of paper. 73 -> 88: the line under the title, the finished things in a row while the
    // next card is being made, the answers that are versions of a text, and the line about "Later" and "Ignore".
    'parts/Run.module.css': 88,
  },
  // layout:end
};
