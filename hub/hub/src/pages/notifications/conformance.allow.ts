import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink. Delete the file when it is empty.
export const allow: PageAllow = {
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.explain': {
    'parts/Learn.tsx': 3, // the rule cannot follow a lazy component (Learn and Notices are lazy chunks in a Suspense, as ai/tab.tsx's screens), so their files count as roots of their own
    'parts/NoticeDrawer.tsx overlay:notifications-notice': 4, // the rule cannot follow a lazy component (Learn and Notices are lazy chunks in a Suspense, as ai/tab.tsx's screens), so their files count as roots of their own
  },
  'layout.explainGap': {
    'parts/Learn.tsx': 3,
    'parts/NoticeDrawer.tsx overlay:notifications-notice': 2, // the rule cannot follow a lazy component (Learn and Notices are lazy chunks in a Suspense, as ai/tab.tsx's screens), so their files count as roots of their own
    'parts/noticeBits.tsx': 1, // the rule cannot follow a lazy component (Learn and Notices are lazy chunks in a Suspense, as ai/tab.tsx's screens), so their files count as roots of their own
    'view.tsx': 3, // the rule cannot follow a lazy component (Learn and Notices are lazy chunks in a Suspense, as ai/tab.tsx's screens), so their files count as roots of their own
  },
  'layout.looseFaqLink': {
    'parts/BrowserCard.tsx': 2,
    'parts/Inbox.tsx': 1,
    'parts/Learn.tsx': 5, // the rule cannot follow a lazy component (Learn and Notices are lazy chunks in a Suspense, as ai/tab.tsx's screens), so their files count as roots of their own
  },
  'layout.slot': {
    'parts/Inbox.tsx': 7,
    'parts/Notices.tsx': 1, // the rule cannot follow a lazy component (Learn and Notices are lazy chunks in a Suspense, as ai/tab.tsx's screens), so their files count as roots of their own
    'widget.tsx': 1,
  },
  'layout.state': {
    'parts/Inbox.tsx': 2,
    'view.tsx': 1, // the Suspense fallback of the lazy Learn and Notices chunks is the kit Skeleton (no Section holds a page's chunk load)
    'widget.tsx': 3,
  },
  'layout.text': {
    'parts/ForgetReadAll.tsx': 1,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.kitClass': {
    'widget.tsx': 2,
  },
  'ui.pageLook': {
    'parts/Inbox.module.css': 4,
    'parts/Learn.module.css': 5,
    'widget.module.css': 2,
  },
  'ui.rawControl': {
    'parts/noticeBits.tsx': 1,
  },
  // ui:end
};
