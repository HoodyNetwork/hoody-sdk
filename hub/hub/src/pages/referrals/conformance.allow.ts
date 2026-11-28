import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink. Delete the file when it is empty.
export const allow: PageAllow = {
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.explain': {
    // The Where you stand note and How you earn on the page.
    'parts/LevelLadder.tsx': 6,
    // The explain pass counts InfoTip text/tip/subject as visible prose.
    // Your links says what a code is, who can become a referral, how a link is remembered and who no code refers; the unavailable line names no cause.
    'parts/LinkCard.tsx': 8,
  },
  'layout.explainGap': {
    // Levels (and the preview with How it works) are PlanCards; the explain rule does not read PlanCard text props (kit gap).
    // How you earn is four PlanCards.
    'parts/LevelLadder.tsx': 21,
    // The explain pass counts InfoTip text/tip/subject as visible prose.
    'parts/LinkCard.tsx': 4,
    'parts/ReleaseConfirm.tsx': 2,
    // The first-use cards are PlanCards (Join, What you'll get / What you earn); the explain rule does not read PlanCard text props (kit gap).
    'view.tsx': 8,
  },
  'layout.looseFaqLink': {
    'parts/CreditCard.tsx': 2,
    'parts/FirstUse.tsx': 3,
    'parts/LevelLadder.tsx': 1,
  },
  'layout.slot': {
    'parts/FirstUse.tsx': 1, // a value written directly in a slot that takes no text must be one the check can read
  },
  'layout.state': {
    'view.tsx': 2,
  },
  'layout.text': {
    // The gone-state note (no more codes can be made now): one plain line where the form was.
    'parts/CodeForm.tsx': 1,
    'parts/LinkCard.tsx': 2,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.pageLook': {
    'parts/parts.module.css': 2,
  },
  // ui:end
};
