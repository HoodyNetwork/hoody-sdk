import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink. Delete the file when it is empty.
export const allow: PageAllow = {
  'literal.hubText': {
    'parts/GroupNote.tsx': [1, 'signIn.label: the kit\'s own Sign in word (useSignInAction), a fixed Hub string'],
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.explainGap': {
    'view.tsx': 2,
    'parts/NewNote.tsx': 1, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
  },
  'layout.overlayId': {
    'parts/NewNote.tsx': 2,
  },
  'layout.slot': {
    'parts/NoteDetail.tsx': 1, // a page-local wrapper in a slot is judged by what it renders
    'view.tsx': 4, // a value written directly in a slot that takes no text must be one the check can read; 1 -> 4: own markup in a kit place
  },
  'layout.state': {
    'parts/GroupNote.tsx': 1,
    'parts/NoteDetail.tsx': 1,
    'parts/NoteFrame.tsx': 1,
    'view.tsx': 1,
  },
  'layout.explain': {
    'parts/NewNote.tsx': 1, // more text in one place than the rule allows
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'view.tsx': 1,
  },
  // ui:end
};
