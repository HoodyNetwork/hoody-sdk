import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  'literal.hubText': {
    'github/GitHubPane.tsx': [1, 'hold.take.label: the kit\'s own takeOver word (useHoldWords), a fixed Hub string'],
    'launch/openWith/OpenWith.tsx': [2, 'Open with rows: a template\'s name from the reviewed table (templates.ts, fixed Hub strings), once; the In this browser actions: each label is the Files page\'s own t(\'action.*\') string (ReadActions browserOf)'],
  },
  'std.classicLink': {
    // Put on Board adds a tile through the Board's ?add= link (board/links boardAddPath, read by BoardView). The
    // classic Board view takes no add, so on a classic Board link the action does not exist: following it would open
    // the Board without the tile.
    'launch/AppsSection.tsx': 1,
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'github/GitHubPane.tsx': 2,
    'launch/AgentsPane.tsx': 1,
    'launch/AppLauncher.tsx': 7,
    'launch/FindPane.tsx': 3, // Grouped action controls rendered outside an ActionSpec slot.
    'launch/LaunchHold.tsx': 2,
    'launch/LaunchList.tsx': 1, // Grouped action controls rendered outside an ActionSpec slot.
    'launch/openWith/OpenWith.tsx': 7,
    'parts/SourceStrip.tsx': 1,
  },
  'layout.cssGap': {
    'github/github.module.css': 1,
    'launch/launch.module.css': 2,
    'launch/openWith/openWith.module.css': 1,
  },
  'layout.cssMargin': {
    'launch/launch.module.css': 2,
  },
  'layout.cssType': {
    'launch/launch.module.css': 2, // Page CSS applies typographic tokens to bespoke page chrome.
  },
  'layout.explain': {
    'github/Ready.tsx': 1,
    'launch/AppLauncher.tsx': 1,
    'launch/AppsSection.tsx overlay:apps-launch': 2,
    'launch/FindPane.tsx': 6,
    'launch/FindPane.tsx overlay:apps-launch': 6,
  },
  'layout.explainGap': {
    'github/GitHubPane.tsx': 24,
    'launch/AgentsPane.tsx': 2,
    'launch/AgentsPane.tsx overlay:apps-launch': 2,
    'launch/AppLauncher.tsx': 9, // Dynamic or helper-composed text in this region is opaque to static counting.
    'launch/AppsSection.tsx': 1,
    'launch/AppsSection.tsx overlay:apps-launch': 7, // Dynamic or helper-composed text in this region is opaque to static counting.
    'launch/Dialogs.tsx overlay:apps-dismiss': 4, // 3 -> 4: `t` comes in the launcher's own object, which the rule cannot trace; now reached from one more place
    'launch/Dialogs.tsx overlay:apps-share': 4, // 3 -> 4: as apps-dismiss
    'launch/Dialogs.tsx overlay:apps-stop': 4, // 3 -> 4: as apps-dismiss
    'launch/FindPane.tsx': 5,
    'launch/FindPane.tsx overlay:apps-launch': 5,
    'launch/FindPane.tsx overlay:apps-launch-details': 2, // Dynamic or helper-composed text in this region is opaque to static counting.
    'launch/harness.tsx': 1, // the Verdict plate is a region of its own (its sentence, next and count lines)
    'launch/LaunchList.tsx': 2, // Dynamic or helper-composed text in this region is opaque to static counting.
    'launch/openWith/OpenWith.tsx': 5,
    'launch/openWith/OpenWith.tsx overlay:apps-open-with': 3,
    'launch/RecentSection.tsx': 2,
    'launch/RecentSection.tsx overlay:apps-launch': 2,
    'launch/TileHold.tsx': 4,
    'parts/OptionsDrawer.tsx overlay:apps-options': 4, // 3 -> 4: the fields come from useOptionsForm, a property the rule does not follow; now reached from one more place
    'searchFind.ts': 1, // the finds are worked out in a useMemo, a call the rule does not measure; its only text is "Open an app: NAME"
  },
  'layout.heading': {
    'launch/AgentsPane.tsx': 1,
    'parts/OptionsDrawer.tsx': 1,
  },
  'layout.localChrome': {
    'launch/AgentsPane.tsx': 1,
    'parts/OptionsDrawer.tsx': 1,
  },
  'layout.manifest': {
    'page.ts': 1,
  },
  'layout.screens': {
    'page.ts': 1,
  },
  'layout.slot': {
    'launch/AgentsPane.tsx': 2, // PickCard mark from the launcher's cards.mark() callback (opaque to the check); the table End cell is LaunchEnd (state pill + frameless ⋯ in one span)
    'launch/AppsSection.tsx': 1, // RowPrimary links directly to the program when it is ready
    'launch/FindPane.tsx': 6, // 2 PickCard marks from cards.letter()/cards.mark() callbacks; the Sources Popover trigger (a kit Button); a <bdi> around a sender-written app name and a <bdi> summary line (bidi isolation); the LaunchEnd cell
    'launch/RecentSection.tsx': 3, // a page-local wrapper in a slot is judged by what it renders
  },
  'layout.state': {
    'launch/AppsSection.tsx': 2,
    'launch/FindPane.tsx': 7,
    'view.tsx': 1,
  },
  'layout.text': {
    'github/GitHubPane.tsx': 3,
    'launch/AgentsPane.tsx': 2,
    'launch/AppLauncher.tsx': 2,
    'launch/FindPane.tsx': 4,
    'launch/LaunchHold.tsx': 1,
    'launch/openWith/OpenWith.tsx': 2,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'launch/AppsSection.tsx': 1,
  },
  'ui.kitClass': {
    'launch/AgentsPane.tsx': 1,
    'launch/FindPane.tsx': 3, // Kit component positioned via a page layout class.
    'launch/LaunchList.tsx': 1, // Kit component positioned via a page layout class.
    'launch/RecentSection.tsx': 1,
  },
  'ui.pageLook': {
    'github/github.module.css': 7,
    'github/library.module.css': 1,
    'launch/launch.module.css': 22, // Page CSS applies theme surface, border, or type tokens to bespoke layout parts.
    'launch/openWith/openWith.module.css': 3,
    'parts/parts.module.css': 12,
  },
  // ui:end
};
