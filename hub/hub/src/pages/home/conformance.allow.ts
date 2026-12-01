import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  'literal.debt': {
    'parts/AskStrip.tsx': 1,
    'view.tsx': 1,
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
    // 5: each state's one press under its text, in a plain box so the column does not stretch it; the fifth is Check
    // again once the page stopped checking on its own (WidgetActions would add a top margin the other four do not have).
    'parts/SetupPanel.tsx': 5,
    'view.tsx': 5,
    'widgets/OrderList.tsx overlay:home-customize-drawer': 1,
  },
  'layout.cssGap': {
    'parts/home.module.css': 11,
    'parts/parts.module.css': 5,
  },
  'layout.explain': {
    // 2: once the page stopped checking on its own, the hint says so and names the press to use, in place of
    // the time; the body shortens to its first sentence at the same time.
    'parts/SetupPanel.tsx': 2,
    'view.tsx': 4,
  },
  'layout.explainGap': {
    'parts/Welcome.tsx': 2,
    'parts/FirstSteps.tsx': 3,
    'parts/ShortcutsCard.tsx': 1,
    'parts/WidgetFrame.tsx': 1,
    'view.tsx': 7,
    'widgets/WidgetCard.tsx': 1,
  },
  'layout.heading': {
    'parts/FirstSteps.tsx': 2,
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
    'parts/FirstSteps.tsx': 1,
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
    'view.tsx': 1,
    'widgets/WidgetCard.tsx': 1,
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
    'parts/SetupPanel.tsx': 3,
    'view.tsx': 1,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'view.tsx': 1,
    'widgets/WidgetCard.tsx': 1,
  },
  'ui.kitClass': {
    'parts/AskStrip.tsx': 4,
    'parts/FirstSteps.tsx': 1,
    'parts/NeedsYou.tsx': 1,
    'parts/QuickActions.tsx': 2,
    'parts/SetupPanel.tsx': 1,
    'view.tsx': 4,
    'widgets/WidgetCard.tsx': 1,
  },
  'ui.pageLook': {
    'parts/home.module.css': 99,
    'parts/parts.module.css': 10,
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
