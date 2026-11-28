import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink. Delete the file when it is empty.
export const allow: PageAllow = {
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'parts/BrowserCard.tsx': 3,
  },
  'layout.cssGap': {
    'parts/Learn.module.css': 3,
  },
  'layout.explain': {
    'parts/ForgetReadAll.tsx': 1,
    'parts/Learn.tsx': 3,
    'view.tsx': 1,
  },
  'layout.explainGap': {
    'parts/Learn.tsx': 3,
    'view.tsx': 1,
  },
  'layout.legacy': {
    'parts/Inbox.tsx': 1,
    'parts/PageTabs.tsx': 1,
  },
  'layout.looseFaqLink': {
    'parts/BrowserCard.tsx': 2,
    'parts/Inbox.tsx': 1,
    'parts/Learn.tsx': 4,
  },
  'layout.manifest': {
    'page.ts': 2,
  },
  'layout.screens': {
    'page.ts': 1,
    'view.tsx': 1,
  },
  'layout.slot': {
    'parts/Inbox.tsx': 8,
    'widget.tsx': 1,
  },
  'layout.state': {
    'parts/Inbox.tsx': 2,
    'widget.tsx': 3,
  },
  'layout.text': {
    'parts/BrowserCard.tsx': 9,
    'parts/ForgetReadAll.tsx': 1,
    'parts/Inbox.tsx': 2,
    'parts/Learn.tsx': 3,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'parts/Inbox.tsx': 1,
  },
  'ui.badgeUnit': {
    'parts/PageTabs.tsx': 1,
  },
  'ui.kitClass': {
    'parts/Inbox.tsx': 1,
    'widget.tsx': 2,
  },
  'ui.pageLook': {
    'parts/Inbox.module.css': 8,
    'parts/Learn.module.css': 12,
    'widget.module.css': 2,
  },
  'ui.rawControl': {
    'parts/noticeBits.tsx': 1,
  },
  // ui:end
};
