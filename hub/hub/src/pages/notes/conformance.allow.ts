import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink. Delete the file when it is empty.
export const allow: PageAllow = {
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'parts/NewNote.tsx': 1,
  },
  'layout.cssGap': {
    'parts/parts.module.css': 3,
  },
  'layout.explainGap': {
    'view.tsx': 2,
  },
  'layout.overlayId': {
    'parts/NewNote.tsx': 2,
  },
  'layout.screens': {
    'page.ts': 1,
  },
  'layout.slot': {
    'parts/NoteDetail.tsx': 2, // a page-local wrapper in a slot is judged by what it renders
    'view.tsx': 3, // a value written directly in a slot that takes no text must be one the check can read
  },
  'layout.state': {
    'parts/GroupNote.tsx': 1,
    'parts/NoteDetail.tsx': 6,
    'parts/NoteFrame.tsx': 1,
    'view.tsx': 1,
  },
  'layout.text': {
    'parts/GroupNote.tsx': 3,
    'parts/NoteDetail.tsx': 1,
    'parts/NoteFrame.tsx': 1,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'view.tsx': 1,
  },
  'ui.pageLook': {
    'parts/parts.module.css': 3,
  },
  // ui:end
};
