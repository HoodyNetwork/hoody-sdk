import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  'literal.hubText': {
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
    'launch/FindPane.tsx': 2,
    'launch/LaunchHold.tsx': 2,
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
  'layout.cssReach': {
    'launch/launch.module.css': 1,
  },
  'layout.cssType': {
    'launch/launch.module.css': 1,
  },
  'layout.explain': {
    // The coding agents' cards sit in the launcher's Coding agents section, where the explanation budget measures them;
    // the pane's region at its two render sites (Programs' drawer, the Board panel) is 238 characters.
    'github/Ready.tsx': 1,
    'launch/AppLauncher.tsx': 2,
    'launch/FindPane.tsx': 6,
    'launch/AppsSection.tsx overlay:apps-launch': 2,
    'launch/FindPane.tsx overlay:apps-launch': 6,
  },
  'layout.explainGap': {
    'github/GitHubPane.tsx': 24,
    'launch/AgentsPane.tsx': 2,
    'launch/AgentsPane.tsx overlay:apps-launch': 2,
    'launch/AppLauncher.tsx': 8,
    'launch/AppsSection.tsx': 1,
    'launch/FindPane.tsx': 5,
    'launch/RecentSection.tsx': 2,
    'launch/RecentSection.tsx overlay:apps-launch': 2,
    'launch/TileHold.tsx': 4,
    'launch/harness.tsx': 1, // the Verdict plate is a region of its own (its sentence, next and count lines)
    'launch/openWith/OpenWith.tsx': 5,
    'launch/AppsSection.tsx overlay:apps-launch': 4,
    'launch/Dialogs.tsx overlay:apps-dismiss': 3,
    'launch/Dialogs.tsx overlay:apps-share': 3,
    'launch/Dialogs.tsx overlay:apps-stop': 3,
    'launch/FindPane.tsx overlay:apps-launch': 5,
    'launch/openWith/OpenWith.tsx overlay:apps-open-with': 3,
    'parts/OptionsDrawer.tsx overlay:apps-options': 3,
  },
  'layout.heading': {
    'launch/AgentsPane.tsx': 1,
    'launch/openWith/OpenWith.tsx': 4,
    'parts/OptionsDrawer.tsx': 1,
  },
  'layout.landmark': {
    'launch/openWith/OpenWith.tsx': 4,
  },
  'layout.localChrome': {
    'launch/AgentsPane.tsx': 1,
    'launch/openWith/OpenWith.tsx': 1,
    'parts/OptionsDrawer.tsx': 1,
  },
  'layout.manifest': {
    'page.ts': 1,
  },
  'layout.screens': {
    'page.ts': 1,
  },
  'layout.slot': {
    'launch/AgentsPane.tsx': 1,
    'launch/AppsSection.tsx': 2, // a page-local wrapper in a slot is judged by what it renders
    'launch/FindPane.tsx': 6,
    'launch/RecentSection.tsx': 2, // a page-local wrapper in a slot is judged by what it renders
  },
  'layout.state': {
    'launch/AppsSection.tsx': 2,
    'launch/FindPane.tsx': 7,
    'view.tsx': 1,
  },
  'layout.text': {
    'github/GitHubPane.tsx': 3,
    'launch/AgentsPane.tsx': 2,
    'launch/AppLauncher.tsx': 5,
    'launch/FindPane.tsx': 7,
    'launch/LaunchHold.tsx': 2,
    'launch/openWith/OpenWith.tsx': 2,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'launch/AppsSection.tsx': 1,
  },
  'ui.kitClass': {
    'launch/AgentsPane.tsx': 1,
    'launch/FindPane.tsx': 2,
    'launch/LaunchHold.tsx': 2,
    'launch/RecentSection.tsx': 1,
  },
  'ui.nativeTitle': {
    'github/GitHubPane.tsx': 1,
    'launch/FindPane.tsx': 2,
  },
  'ui.pageLook': {
    'github/github.module.css': 9,
    'github/library.module.css': 1,
    'launch/launch.module.css': 19,
    'launch/openWith/openWith.module.css': 5,
    'parts/parts.module.css': 15,
  },
  // ui:end
};
