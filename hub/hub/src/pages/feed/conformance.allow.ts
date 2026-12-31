import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed. Delete the file when it is empty.
//
// The Feed measures one scroll stop per card. The Bot and previews stand beside the cards on a wide page.
// Most rows are for that stage. Its sheets are kit drawers.
export const allow: PageAllow = {
  // The parts of the kit that are not in its barrel: the lead of a page, the mark of a Bot and the start page that is tried out.
  'std.deepImport': {
    'parts/Bots.tsx': true, // @kit/chat/Figure, @kit/controls/PressWords and @kit/look: the face of a Bot, the press without a look of its own, and the word for its state
    'parts/Example.tsx': true, // @kit/steps/StartPage and TryCard: the card one can try out
    'parts/Run.tsx': true, // @kit/look: PageLead, Rows and ThingRow
    'view.tsx': true, // @kit/look: PageLead
  },
  'std.pageLink': {
    'parts/Bots.tsx': 1, // "New Bot" for whoever has none: a page of this same Hub, on the computer the Feed is on
  },
  'literal.hubText': {
    'parts/Begin.tsx': [2, 'the button that shows the example, once on a phone and once on a wide page: its word is from Example.strings.en.json, never a name'],
    'view.tsx': [2, 'the way back from the example and its Start: both words are from Example.strings.en.json, never a name'],
    'parts/Lines.tsx': [1, 'Act, the small button of the line below the card: every caller hands it one of this page\'s own words, never a name'],
  },
  'noarg.allowed': {
    'parts/Begin.tsx': { 'create.dismiss()': 'data.ts useChange, not core\'s hook: its dismiss names every hold the notice shows; here only a refusal is let go of, which holds nothing' },
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'parts/Begin.tsx': 4, // 2 -> 4: "See an example" stands in the caption on a phone, and in the row at the foot on a wide page
    // new file: the Bots lead the page. The row of the next Bot, the head of what was made with "All" and its folder, "Open" where the
    // list could not be read, the strip on a phone and the line under the large draft.
    'parts/Bots.tsx': 7,
    'parts/BotLine.tsx': 1, // new file: Undo in the line of the Bot, with the ring that shows how long it is still there
    'parts/FeedCard.tsx': 8, // The answers of a card and the row below them. 7 -> 8: the first question has its field open, with "Next" beside it
    'parts/ImproveSheet.tsx': 1, // The ready-made wishes. No longer scoped to its overlay: beside a Bot on a phone the same view stands in the card's place.
    'parts/Lines.tsx': 2,
    'parts/MapSheet.tsx': 1,
    // new file: the answers of a card, the row below them, and the row that sends one's own words. 6 -> 8: a question back has its
    // field open from the start, with a row of its own; and "Ignore" stands beside "Next" at the end of the last row. 8 -> 9: the
    // small i beside the Bot's name holds what the question was made from.
    'parts/OneCard.tsx': 9,
    'parts/Panel.tsx': 1,
    'parts/Real.tsx': 1, // new: the whole picture of a version is what one presses to open it
    'parts/Run.tsx': 5, // 3 -> 5: the line about the Bot has the way to its chat, and the Map stands beside the name of the Feed where there is little width. 1 -> 4: the head is one row on a computer and two beside a Bot or on a phone, and the end of the cards beside a Bot leads to the whole Feed. 4 -> 3: one row less in the head
    'parts/SettingsBots.tsx': 1, // new file: "Choose Bots" stands below the Bots it is about
    'parts/Start.tsx': 2, // Moved here from Begin.tsx: Start and Change below what the Feed starts with.
    'view.tsx': 1, // "Back to Support desk": one line over the whole page, which has no slot of the kit there (as the line of All realms)
  },
  'layout.cssGap': {
    'parts/Bots.module.css': 12, // new file: the row of Bots, the open one with its question and what was made, and the strip on a phone: the kit has no such stage
    'feed.module.css': 6, // The marks of a Feed's Bots beside its name, the parts of a card and of the stage: the kit has no part for them.
    'parts/First.module.css': 3, // new file: the sheet of the first draft, its lines and the mark of whoever asks at the line that comes
    'parts/Run.module.css': 3, // new file: the line of the Bot, the head of the page and the end of the row of cards
  },
  'layout.cssMargin': {
    'parts/Bots.module.css': 3, // new file: the space under the row of Bots, in both its forms, and the open Bot's place over the line of its panel, so the two are one piece
    // 12 -> 13: with little height the answers scroll, and the ring around the field needs room outside of them. 13 -> 14: the
    // rows under More in Settings keep the two columns of the rows above, where the fold would set them in. 14 -> 15: the space
    // between a Bot's mark and its name inside a sentence. 15 -> 12: the cards of the running Feed have a stylesheet of their own.
    'feed.module.css': 12,
    // new file: the line below the questions stands at the end of its card.
    'parts/First.module.css': 1,
    // new file: the real thing stands a little below the words it belongs to, and an opened page fills its drawer to the edges.
    // 2 -> 4: so does the picture of a web page, which stops above the links listed under it; and the line that says what "Later" and
    // "Ignore" do stands close under the two.
    'parts/Run.module.css': 4,
  },
  'layout.cssReach': {
    'parts/Bots.module.css': 3, // new file: the panel's corner under the first and the last place, where the open Bot stands right over it, and the sign in a small draft
    'feed.module.css': 1, // 1 -> 2: a Bot's mark inside a sentence and on a tab is as high as the words there. 2 -> 1: the tabs over the card are gone
    'parts/Run.module.css': 4, // new file: an answer fills its field of the card, with one, two and four of them, and when they are versions of a text
  },
  'layout.cssType': {
    'parts/Bots.module.css': 3, // new file: the question of the open Bot and the titles beside it, all from the kit's type tokens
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
    // model is not the Bot's. 14 -> 13: the sentence under the title no longer says that only the person puts files into the folder.
    // 13 -> 14: what goes with a Feed that is started over, in the question before it. 14 -> 16: the sentence before the third answer, and
    // that no sign-in is ready, stand below the question on a phone and at the foot on a wide page. One of the two places shows them, and
    // the rule counts both.
    // 16 -> 19: Begin.tsx can draw the example too; beside a Bot it never does, and the rule cannot see that.
    'beside.tsx': 19, // 28 December 2026. May only fall: one shared part for that line, drawn in both places, counts once.
    // The small i beside "Put it in" says where the file goes and what it replaces; closed until somebody asks for it.
    'parts/MadeSheet.tsx': 1,
    'parts/MadeSheet.tsx overlay:feed-made-open': 1, // Scoped to this overlay by its literal overlayId.
    // new file: what became of an answer, each only where it applies: that the file has changed again, that its address does not answer,
    // where the file lies, and which answer it came of. Several can stand on one finished card. What a draft is made from is folded.
    'parts/OneCard.tsx': 2,
    'parts/What.tsx': 2, // new file: the sentence under the title, and what its small i holds. 1 -> 2: beside a Bot its short form is words, not a link away from the chat
    'parts/SettingsBots.tsx': 12, // the same sign-in (BotWaits.tsx) below the Bots, only after the agent refused one because it is not signed in
    // What this Feed does, on the page of one that is not started; and the sentences of Begin.tsx, which it draws. As in beside.tsx.
    // 16 -> 20: the example, which says that it is one, is drawn where nothing is written yet.
    'view.tsx': 20, // 28 December 2026. May only fall, with the row of beside.tsx.
  },
  'layout.explainGap': {
    // The same cards beside a Bot (Run.tsx), with the names of its Feeds, which the agent has. 4 -> 37: the questions of a new Feed, its
    // Start and its Settings are drawn in here too, not only on the page. The rows of what they share went to the two places that
    // draw it: Begin.tsx 20, Start.tsx 15, AboutFields.tsx 3, and 4 each of SettingsBots.tsx and SettingsModels.tsx; 84 before, 77 now.
    // Of those: the answers are names of what is on the computer, and the draft holds them; what the small i beside the line about
    // the Bots' work is about (Tips.tsx); the line below Start, put together from what costs, who pays (PAYS) and the limit a day.
    // 36 -> 49: the menu of every Feed and of every new one opens in here too, with their names in its questions (useFeedMenu).
    // 49 -> 50: the small i beside the line about the Bots' work, counted in both places that line can stand (Begin.tsx).
    // 50 -> 90: the example (Example.tsx) and the choice of the Bot (Bots.tsx), which Begin.tsx draws only on the Feed's own page, and
    // the realms to pick from in the kit's sentence about the sign-in (app/AgentSignIn.tsx).
    'beside.tsx': 90, // 28 December 2026. May only fall: that line as one shared part counts once.
    // new file: what the Bot did with an answer, in its own words; the line is cut after two lines. 7 -> 8: with the name of what is ready.
    // 8 -> 9: also the words of a Feed that stands still and what follows from them, in the same line.
    'parts/BotLine.tsx': 9,
    // new file: the names of the Bots, what each asks, and the titles of what was made, all from the agent.
    'parts/Bots.tsx': 18,
    // new file: the made-up questions and the page they change, handed to the kit's card as values; all of them are the Hub's own words.
    'parts/Example.tsx': 10,
    'parts/EarlierSheet.tsx': 2, // new file: the cards that were answered, each with its question and the answer
    'parts/EarlierSheet.tsx overlay:feed-earlier': 1, // Scoped to this overlay by its literal overlayId.
    // 6 -> 18: the line of a stopped Feed is made in one place and drawn in two (Stands), so its words come as values the rule
    // cannot read. They are at most two lines at every width (feed.places.spec.ts). 18 -> 12: the cards have a line of their own.
    // 12 -> 13: the menu of a tab, with the name of its Feed.
    'parts/Lines.tsx': 13,
    // new file: a thing the Bot made, opened large, with its title and the answers of its card. 17 -> 21: also one of its versions (VersionSheet).
    'parts/LookSheet.tsx': 21,
    'parts/MadeSheet.tsx': 4, // 3 -> 4: the subject of the small i beside "Put it in" (Tips.tsx)
    'parts/MadeSheet.tsx overlay:feed-made-open': 3, // Scoped to this overlay by its literal overlayId.
    'parts/MapSheet.tsx': 1,
    'parts/MapSheet.tsx overlay:feed-map': 1, // Scoped to this overlay by its literal overlayId.
    // new file: a question, its answers and the thing it is about, all from the agent. 12 -> 16: a finished card says what the Bot
    // needs, where the file lies and which answer it came of, all in the agent's words. 16 -> 22: which answer a card came of, what it is
    // about and why it was made are one short line, or behind the small i beside the Bot's name.
    'parts/OneCard.tsx': 22,
    'parts/Run.tsx': 3, // new: the cards below the one on the screen show their Bot and their question, one line each (Preview)
    // Settings is three files now. Every row hands on how its last change ended (a spread), and the Bots and sign-ins come from
    // the agent, so the rule cannot count their words. 19 in one file before, and 7 fewer in view.tsx below.
    // 8 -> 10: the realms to pick from, in the shared sentence about the sign-in (app/AgentSignIn.tsx).
    'parts/SettingsBots.tsx': 10,
    'parts/SettingsModels.tsx': 8,
    // Among them two of the quick checks: used up for the day, their row says when they work again, and the hour is the agent's.
    'parts/SettingsSheet.tsx': 10,
    'parts/Tips.tsx': 1, // new file: what each small i of this page is about, a prop of the kit's InfoTip the rule does not know
    'parts/Waiting.tsx': 3, // new file: what is being made and the sheet so far, both from the agent
    'parts/What.tsx': 6, // new file: the names of the Bots stand in the sentence, and the agent has them. 5 -> 6: its short form, as a link and as words
    // The same sentence with the same names (What.tsx), handed to the head and to a phone's page; and Begin.tsx, which it draws.
    // 35 -> 37: the frame stands in the line of All realms, and what the small i of that line is about (Tips.tsx).
    // 37 -> 40: the page stands in one line more, "Back to Support desk", with the name of the Bot it was opened beside. 39 -> 53: as in beside.tsx
    // 53 -> 76: the example and the choice of the Bot, which Begin.tsx draws, and the realms to pick from.
    'view.tsx': 76, // 28 December 2026. May only fall, with the row of beside.tsx.
  },
  'layout.heading': {
    'parts/Bots.tsx': 1, // new file: "Made from your answers" over the right half, beside the question on the left
  },
  'layout.landmark': {
    'parts/Bots.tsx': 3, // new file: the other places of the open Bot, and what was made, on a wide page and as a strip on a phone
    'parts/Panel.tsx': 1,
  },
  'layout.legacy': {
    'parts/Lines.tsx': 1,
  },
  'layout.localChrome': {
    'parts/Bots.tsx': 3, // the same three: a stage of its own that no kit layout has, the form the owner chose on 30 December 2026
    'parts/Panel.tsx': 1,
  },
  'layout.prose': {
    'parts/MadeSheet.tsx': 1, // A thing the Feed made is a text to read in full, as it would look when used.
  },
  'layout.slot': {
    'view.tsx': 1, // the line under the title over the example holds the mark "Beta" beside its words
    'parts/EarlierSheet.tsx': 1, // new file: "1 needs you" beside the close button, while the sheet covers the page's own top (sheetFocus.ts)
    'parts/ImproveSheet.tsx': 2, // The same two as before; see layout.actionRow.
    'parts/LearnedSheet.tsx': 2,
    'parts/LookSheet.tsx': 1, // new: the answer that belongs to a version, at the foot of that version, opened large
    'parts/MadeSheet.tsx': 4,
    'parts/MapSheet.tsx': 3,
    'parts/SettingsSheet.tsx': 1,
  },
  'layout.state': {
    'parts/Bots.tsx': 2, // new file: the large draft is being read, or could not be, inside its frame; the question beside it stays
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
    'parts/Bots.tsx': 6, // new file: what stands in the place of a Bot nobody has yet, which Bot asks next, and that nothing was made yet or could not be read
    'beside.tsx': 1, // new file: what follows from it, under "This Bot is in no Feed"
    'parts/AboutFields.tsx': 1,
    'parts/FeedCard.tsx': 3,
    'parts/FirstDraft.tsx': 5, // new file: a draft is text to read, written and still faint; it says that it is an example. 4 -> 5: or that nothing is chosen yet
    'parts/Lines.tsx': 3, // 4 -> 3: the tab of a new Feed without an answer says what to do, with no "not started" beside it
    'parts/LookSheet.tsx overlay:feed-outcome': 1, // new file: the thing could not be read. Scoped to this overlay by its literal overlayId.
    'parts/MadeSheet.tsx': 5,
    // new file: a sheet that was changed again, and an address that does not answer. 2 -> 7: that this is your Bot, what the Bot needs,
    // where the file lies, where a card comes from, and what "Later" and "Ignore" do.
    'parts/OneCard.tsx': 7,
    'parts/Real.tsx': 1, // new file: "Show all" under a text that is cut, inside the button that opens it
    'parts/Run.tsx': 4, // 1 -> 2: at the end of the cards stands what is done and what comes next. 2 -> 3: what a Feed is, one line under its title. 3 -> 4: how many cards wait behind the two rows
    'parts/SettingsBots.tsx': 2, // These four stood in SettingsSheet.tsx, which had six.
    'parts/SettingsModels.tsx': 2,
    'parts/Start.tsx': 1, // Moved here from Begin.tsx: the rule for the Bots over Start, beside its small i. 3 -> 1: the rest is folded
    'parts/Waiting.tsx': 1, // new file: "your Bot" beside its name, as on every card
    'parts/What.tsx': 1, // new file: how many Bots, where their names are not known
    'view.tsx': 1, // All realms: how a realm's own Feeds show, one line over the whole page, which has no slot of the kit there
    'widget.tsx': 1,
  },
  'ui.actionTwice': {
    'parts/Lines.tsx': 1, // The made things stand in the menu always, and as a button only where the line has room for it.
  },
  'ui.kitClass': {
    'parts/Bots.tsx': 4, // new file: the same places, pressed whole: PressWords takes its look from the class it is given
    'parts/FeedCard.tsx': 2,
    'parts/MadeSheet.tsx': 1,
    'parts/OneCard.tsx': 4, // new file: an answer is as wide and as high as its field of the card
    'parts/Real.tsx': 1, // new: the press that opens a version lies over its whole picture
    'parts/What.tsx': 1, // new file: marks and words of the one link on a phone stand on one line
  },
  'ui.pageLook': {
    // new file: the row of Bots, the open one as one piece with its panel, and the drafts beside the question, drawn from the kit's tokens.
    'parts/Bots.module.css': 62,
    // The stage of a running card had no row. 64 -> 65: a card with long words is as high as it needs (useCardRoom.ts).
    'parts/Desk.module.css': 65,
    // The look of the stage and its card, drawn from the kit's tokens. 144 -> 145: the line between two groups of Settings.
    // 145 -> 153: a stopped Feed looks stopped, a dot, dark words and the kit's warning ground, in a line that no kit part has.
    // The notice stripe of that line changes sides in right-to-left. 154 -> 139: the drawings beside the first questions are gone.
    // 139 -> 141: in the row on Home the words that say what a press opens look like a link; the link is the whole row, the kit's.
    // 141 -> 142: the kit's own field is two lines high while a keyboard leaves little of the page. 142 -> 86: the stage is gone.
    // 86 -> 90: the open field of the first question and the line "Or start with one of these".
    'feed.module.css': 89,
    // The first draft sits directly on the page beside the question.
    'parts/First.module.css': 24,
    // new file: the row of cards, the line of the Bot and the real things on a card, drawn from the kit's tokens as the stage is; and
    // the soft shadow where a frame cuts a sheet of paper. 73 -> 88: the line under the title, the finished things in a row while the
    // next card is being made, the answers that are versions of a text, and the line about "Later" and "Ignore". 88 -> 102: the calmer
    // card, on a phone in larger letters, with what is made on a sheet of its own and one quiet line for the Bot.
    // 102 -> 107: a bright page in the dark has a dark margin and less light; the end of the row is smaller where it is tight.
    'parts/Run.module.css': 107,
  },
  // layout:end
};
