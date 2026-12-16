import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink. Delete the file when it is empty.
export const allow: PageAllow = {
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.explain': {
    // The Where you stand note and How you earn on the page.
    // The two closed explanations cover attribution and custom code rules.
    'parts/LinkCard.tsx': 8,
  },
  'layout.explainGap': {
    // Levels (and the preview with How it works) are PlanCards; the explain rule does not read PlanCard text props (kit gap).
    // How you earn is four PlanCards.
    'parts/LevelLadder.tsx': 21,
    // API-sized code lists, the availability response and per-code actions.
    'parts/LinkCard.tsx': 3,
    'parts/ReleaseConfirm.tsx': 2,
  },
  'layout.looseFaqLink': {
    'parts/CreditCard.tsx': 2,
    'parts/FirstUse.tsx': 3,
    'parts/LevelLadder.tsx': 1,
  },
  'layout.state': {
    'view.tsx': 1,
  },
  // layout:end
};
