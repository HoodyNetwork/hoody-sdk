import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  'std.deepImport': {
    // Not exported from the kit's barrel; the row goes when these parts are.
    'away/AwayList.tsx': true, // fewNames, the names of a few computers in one line, and the face of a Bot
  },
  'literal.debt': {
    'parts/AskStrip.tsx': 1,
  },
  'literal.hubText': {
    'parts/NeedsYou.tsx': [1, 'the action label is one of this page\'s t(\'…\') strings (needsWords.ts useNeedAction; the named form, which holds a computer name, is asked for by the terminal part only)'],
  },
  'noarg.allowed': {
    'data.ts': { 'locked.dismiss()': 'locked.ts useLockedChange' },
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'parts/AskStrip.tsx': 3,
    'view.tsx': 4,
    'widgets/OrderList.tsx overlay:home-customize-drawer': 1,
    // stage/ and away/: the computers on top, the open one with its programs, and the lists: a layout no kit page has
    'away/AwayList.tsx': 2,
    'stage/Lists.tsx': 4,
    'stage/NewSite.tsx': 1,
    'stage/Programs.tsx': 2,
    'stage/Stage.tsx': 6,
  },
  'layout.cssGap': {
    'parts/home.module.css': 8,
    'parts/parts.module.css': 4, // 3 -> 4: own distances
    'away/away.module.css': 1,
    'stage/stage.module.css': 18, // where the computers, the middle and the side stand, on three widths
  },
  'layout.cssMargin': {
    'away/away.module.css': 1, // a row's plate reaches a little past its text
    'stage/stage.module.css': 6, // the computers stand on the card's edge
  },
  'layout.cssReach': {
    'stage/stage.module.css': 7,
  },
  'layout.cssType': {
    'stage/stage.module.css': 5,
  },
  'layout.explain': {
    'view.tsx': 4,
    // The middle's branches (why a computer shows no program, a new website, a program) are counted together; one shows at a time.
    // The new website's says who can open it, and that has to stand there before it is made.
    'stage/Stage.tsx': 5,
  },
  'layout.explainGap': {
    // Needs you and the setup panel: drawn by view.tsx through FullLead (each lead part written once for the default Hub
    // and a theme), whose map the rule does not follow, so it measures them as parts of their own (their join and map),
    // and counts FullLead's map in view.tsx instead.
    'parts/ShortcutsCard.tsx': 1,
    'parts/WidgetFrame.tsx': 1,
    // view.tsx (a theme's Home arrangement): 10 are the kit's <Composed> `arrangement` (7) and `blocks` (3) props,
    // ids and block nodes the rule does not know; 4 are FullLead's map
    // (Body's and Setup's lead parts, each walked twice), 2 the cards' map (Dashboard walked twice): HomePage draws Body
    // at two sites, bare under a theme and inside the page without one (one site would move the default page's
    // DashboardPage into Body and remount it when the load ends); the other 5 are as before (Needs you's join and map,
    // How Hoody fits together's key and capture, the viewAll prop). 21 -> 24: the map of the rows another page puts on
    // Home (QuietRows; the Feed's), drawn under the Ask box, or under Needs you on a theme's screen (Dashboard walked twice too).
    // 24 -> 28: the install offer (InstallApp, a program part loaded after the page, which the rule cannot open), 2 on the
    // setup screen and 2 on the dashboard. It was there before and no words are new: the first stood in the setup panel (its
    // one site, gone there), the second in the cards' map. Both are drawn last now, so that nothing is pushed down.
    // 28 -> 34: the stage's three parts (stage/), loaded after the page, which the rule cannot open, each walked twice
    'view.tsx': 34,
    'widgets/WidgetCard.tsx': 1,
    'parts/StartHere.tsx': 4, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'stage/NowLine.tsx': 1, // the sentence about all computers, joined from their states
    'stage/Stage.tsx': 12, // parts loaded on demand, the page's own nodes handed in, and a key chosen by the computer's state
  },
  'layout.heading': {
    'stage/NewSite.tsx': 1,
    'stage/Stage.tsx': 4,
    'parts/FitsTogether.tsx': 1,
    'parts/NeedsYou.tsx': 1,
  },
  'layout.landmark': {
    'parts/NeedsYou.tsx': 1,
    'stage/Stage.tsx': 1,
    'view.tsx': 4,
  },
  'layout.legacy': {
    'away/AwayList.tsx': 1,
    'stage/Lists.tsx': 2,
    'stage/Stage.tsx': 1,
  },
  'layout.localChrome': {
    'stage/NewSite.tsx': 1,
    'stage/Stage.tsx': 3,
    'parts/FitsTogether.tsx': 1,
    'parts/NeedsYou.tsx': 1,
    'view.tsx': 4,
  },
  'layout.screens': {
    'page.ts': 1,
  },
  'layout.slot': {
    'parts/EmptyRealm.tsx': 1, // a value written directly in a slot that takes no text must be one the check can read
    'parts/WidgetFrame.tsx': 1,
    'widgets/WidgetCard.tsx': 1,
    'parts/SetupPanel.tsx': 1, // own markup in a kit place
    'away/AwayList.tsx': 1, // Section.actions
    'stage/Lists.tsx': 2, // Section.actions
  },
  'layout.state': {
    'stage/Stage.tsx': 1, // the place of a Bot's question while its part loads
    'parts/EmptyRealm.tsx': 1,
    'view.tsx': 4,
  },
  'layout.text': {
    'widgets/UrlFrame.tsx': 1,
    'parts/AskStrip.tsx': 2,
    'parts/FitsTogether.tsx': 1,
    'parts/NeedsYou.tsx': 2,
    'parts/QuickActions.tsx': 2,
    'parts/RealmsCard.tsx': 2,
    'parts/SetupPanel.tsx': 1,
    'view.tsx': 1,
    'away/AwayList.tsx': 4,
    'stage/Lists.tsx': 6,
    'stage/NewSite.tsx': 1,
    'stage/Programs.tsx': 3,
    'stage/Stage.tsx': 6,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'view.tsx': 1,
    'widgets/WidgetCard.tsx': 1,
  },
  'ui.kitClass': {
    'parts/AskStrip.tsx': 2,
    'parts/QuickActions.tsx': 2,
    'view.tsx': 4, // 3 -> 4: with the stage the page is wider than the kit's column
    'away/AwayList.tsx': 1,
    'stage/Lists.tsx': 3,
    'stage/NowLine.tsx': 1,
    'stage/Programs.tsx': 1,
    'stage/Stage.tsx': 5,
  },
  'ui.pageLook': {
    'away/away.module.css': 16,
    'stage/stage.module.css': 53,
    'parts/home.module.css': 81, // 80 -> 81: the dot of a line that brings news (a Bot's report) has the info colour, beside the waiting line's own
    'parts/parts.module.css': 9, // 7 -> 9: a message on the page itself stands on the page's plate (--page-plate, --r-card), over the look's picture
    'widgets/widgets.module.css': 10,
  },
  'ui.rawControl': {
    'parts/AskStrip.tsx': 1,
    'parts/RealmsCard.tsx': 1,
    'stage/NewSite.tsx': 1,
    'view.tsx': 1,
    'widgets/OrderList.tsx overlay:home-customize-drawer': 1,
  },
  'ui.rawUrl': {
    'widgets/WidgetCard.tsx': 1,
  },
  // ui:end
};
