import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink. Delete the file when it is empty.
export const allow: PageAllow = {
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.explain': {
    // The Where you stand note and How you earn on the page.
    // The two closed explanations cover attribution and custom code rules.
    'parts/LinkCard.tsx': 8,
    'parts/LevelPath.tsx': 1, // more text in one place than the rule allows
  },
  'layout.explainGap': {
    // Levels (and the preview with How it works) are PlanCards; the explain rule does not read PlanCard text props (kit gap).
    // How you earn is four PlanCards.
    'parts/LevelLadder.tsx': 29, // 21 -> 29: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    // API-sized code lists, the availability response and per-code actions.
    'parts/LinkCard.tsx': 4, // 3 -> 4: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/ReleaseConfirm.tsx': 2,
    'parts/Counts.tsx': 1, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/CreditCard.tsx': 1, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
  },
  'layout.looseFaqLink': {
    'parts/CreditCard.tsx': 2,
    'parts/FirstUse.tsx': 3,
    'parts/LevelLadder.tsx': 1,
  },
  'layout.state': {
    'view.tsx': 1,
  },
  'layout.slot': {
    'parts/CodeForm.tsx': 1, // own markup in a kit place
    'parts/CodeList.tsx': 2, // own markup in a kit place
  },
  // layout:end
  'dataTable.noRefresh': {
    'parts/Monthly.tsx:26': 'the Refresh in the page header (view.tsx) reads the months again with everything else on the page, and it is there while this table is empty',
  },
};
