import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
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
  },
  'layout.cssGap': {
    'parts/home.module.css': 8,
    'parts/parts.module.css': 4, // 3 -> 4: own distances
  },
  'layout.explain': {
    'view.tsx': 4,
  },
  'layout.explainGap': {
    // Needs you and the setup panel: drawn by view.tsx through FullLead (each lead part written once for the default Hub
    // and a theme), whose map the rule does not follow, so it measures them as parts of their own (their join and map,
    // the panel's one site), and counts FullLead's map in view.tsx instead.
    'parts/NeedsYou.tsx': 2,
    'parts/SetupPanel.tsx': 1,
    'parts/ShortcutsCard.tsx': 1,
    'parts/WidgetFrame.tsx': 1,
    // view.tsx (a theme's Home arrangement): 10 are the kit's <Composed> `arrangement` (7) and `blocks` (3) props,
    // ids and block nodes the rule does not know; 4 are FullLead's map
    // (Body's and Setup's lead parts, each walked twice), 2 the cards' map (Dashboard walked twice): HomePage draws Body
    // at two sites, bare under a theme and inside the page without one (one site would move the default page's
    // DashboardPage into Body and remount it when the load ends); the other 5 are as before (Needs you's join and map,
    // How Hoody fits together's key and capture, the viewAll prop). 21 -> 22: the map of the rows another page puts under
    // Needs you (QuietRows; the Feed's), which is also the one site of parts/contributions.tsx.
    'view.tsx': 22,
    'parts/contributions.tsx': 1,
    'widgets/WidgetCard.tsx': 1,
    'parts/StartHere.tsx': 6, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
  },
  'layout.heading': {
    'parts/FitsTogether.tsx': 1,
    'parts/NeedsYou.tsx': 1,
  },
  'layout.landmark': {
    'parts/EmptyRealm.tsx': 1,
    'parts/NeedsYou.tsx': 1,
    'view.tsx': 4,
  },
  'layout.localChrome': {
    'parts/EmptyRealm.tsx': 1,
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
  },
  'layout.state': {
    'parts/Customize.tsx overlay:home-customize-drawer': 1,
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
    'view.tsx': 3,
  },
  'ui.pageLook': {
    'parts/home.module.css': 80,
    'parts/parts.module.css': 9, // 7 -> 9: a message on the page itself stands on the page's plate (--page-plate, --r-card), over the look's picture
    'widgets/widgets.module.css': 10,
  },
  'ui.rawControl': {
    'parts/AskStrip.tsx': 1,
    'parts/RealmsCard.tsx': 1,
    'view.tsx': 1,
    'widgets/OrderList.tsx overlay:home-customize-drawer': 1,
  },
  'ui.rawUrl': {
    'widgets/WidgetCard.tsx': 1,
  },
  // ui:end
};
