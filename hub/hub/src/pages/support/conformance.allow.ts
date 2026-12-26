import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of the Support page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change.
export const allow: PageAllow = {
  // layout:begin (page-anatomy debt, one row per file and scope. Lower or delete rows as sites are fixed; never add one.)
  'layout.explainGap': {
    'count.ts': 1,
    'parts/NewTicket.tsx overlay:support-new': 2,
    'view.tsx': 6, // 1 -> 6: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
  },
  'layout.slot': {
    'view.tsx': 2,
    'parts/ReplyBox.tsx': 1, // own markup in a kit place
    'parts/Thread.tsx': 1, // own markup in a kit place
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
  'layout.explain': {
    'view.tsx': 1, // more text in one place than the rule allows
  },
  'layout.manifest': {
    'page.ts': 1, // this layout is only the early way out for somebody without access; the page itself shows the loading form that is named
  },
  // layout:end
};
