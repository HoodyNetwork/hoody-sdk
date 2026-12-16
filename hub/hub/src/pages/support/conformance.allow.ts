import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of the Support page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change.
export const allow: PageAllow = {
  // layout:begin (page-anatomy debt, one row per file and scope. Lower or delete rows as sites are fixed; never add one.)
  'layout.explainGap': {
    'count.ts': 1,
    'parts/NewTicket.tsx overlay:support-new': 2,
    'view.tsx': 1,
  },
  'layout.slot': {
    'view.tsx': 2,
  },
  'layout.state': {
    'parts/Thread.tsx': 5,
  },
  'layout.text': {
    'parts/Message.tsx': 1,
  },
  'ui.pageLook': {
    'parts/parts.module.css': 7,
  },
  // layout:end
};
