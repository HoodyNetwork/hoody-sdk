import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  'literal.debt': {
    'parts/CodeSheet.tsx': 1,
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.cssGap': {
    'parts/Rules.module.css': 1,
  },
  'layout.explain': {
    'parts/CodeSheet.tsx overlay:account-code-sheet': 3,
    'parts/NameSheet.tsx overlay:account-name-sheet': 1,
    'parts/ProfileSection.tsx': 3,
    'parts/SetupSheet.tsx overlay:account-setup-sheet': 4,
    'parts/WipeSection.tsx overlay:account-wipe-confirm': 2,
  },
  'layout.explainGap': {
    'parts/PasswordSheet.tsx overlay:account-password-sheet': 1,
    'parts/ProfileFacts.tsx': 6, // the account's own values (name, date, id) in setting rows: read from data, no explanation
    'parts/ProfileSection.tsx': 3,
    'parts/SetupSheet.tsx overlay:account-setup-sheet': 1,
    'parts/WipeSection.tsx overlay:account-wipe-confirm': 1,
    'view.tsx': 1,
  },
  'layout.screens': {
    'page.ts': 1,
  },
  'layout.slot': {
    'parts/HistorySection.tsx': 1,
    // 3: the terminal's key cell lays the key type and its tail out as two words (a Row), so the table check reads
    // "…AcctKey1" as one shortened id, not as words cut in the middle; the web's cell is unchanged.
    'parts/KeysSection.tsx': 3,
    'parts/ProfileSection.tsx': 1,
    'parts/SessionsSection.tsx': 1,
    'view.tsx': 2,
  },
  'layout.state': {
    'parts/HistorySection.tsx': 2,
    'parts/KeysSection.tsx': 1,
    'parts/ProfileSection.tsx': 2,
    'parts/SessionsSection.tsx': 2,
    'parts/TwoFactorSection.tsx': 1,
  },
  'layout.text': {
    'parts/DismissNote.tsx': 1,
    'parts/WipeSection.tsx': 1,
    'parts/WipeSection.tsx overlay:account-wipe-confirm': 1,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.computerList': {
    'parts/KeysSection.tsx': 1,
  },
  'ui.pageLook': {
    'parts/Wipe.module.css': 3,
  },
  'ui.rawControl': {
    'parts/CodeSheet.tsx overlay:account-code-sheet': 1,
    'parts/EmailSheet.tsx overlay:account-email-sheet': 1,
    'parts/LockSheet.tsx overlay:account-lock-sheet': 1,
    'parts/NameSheet.tsx overlay:account-name-sheet': 1,
    'parts/PasswordSheet.tsx overlay:account-password-sheet': 1,
    'parts/SetupSheet.tsx overlay:account-setup-sheet': 2,
  },
  // ui:end
};
