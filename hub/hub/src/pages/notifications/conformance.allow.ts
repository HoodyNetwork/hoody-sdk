import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink. Delete the file when it is empty.
export const allow: PageAllow = {
  'std.deepImport': {
    // Not exported from the kit's barrel; a row goes when its part is.
    'computerNotices.ts': true, // the type that says who has answered
    'parts/Inbox.tsx': true, // who has answered, the line that says it, and the page's lead
    'bell.tsx': true, // the lamp on a row's sign, and the cut of an id in a title; ends with the kit form of these rows
    'parts/noticeBits.tsx': true, // the same lamp on the page's rows, and the card; ends with the kit form of these rows
    'parts/BotReportRows.tsx': true, // a Bot's face; ends with the kit form of these rows
    'rowDetail.ts': true, // what holds an id, and its cut, as the kit's links cut it; the kit's pure entry cannot offer it yet
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.explain': {
    'parts/Learn.tsx': 3, // the rule cannot follow a lazy component (Learn and Notices are lazy chunks in a Suspense, as ai/tab.tsx's screens), so their files count as roots of their own
  },
  'layout.explainGap': {
    'parts/Learn.tsx': 3,
    'parts/noticeBits.tsx': 1, // the rule cannot follow a lazy component (Learn and Notices are lazy chunks in a Suspense, as ai/tab.tsx's screens), so their files count as roots of their own
    'view.tsx': 3, // the rule cannot follow a lazy component (Learn and Notices are lazy chunks in a Suspense, as ai/tab.tsx's screens), so their files count as roots of their own
  },
  'layout.looseFaqLink': {
    'parts/BrowserCard.tsx': 2,
    'parts/Inbox.tsx': 1,
    'parts/Learn.tsx': 5, // the rule cannot follow a lazy component (Learn and Notices are lazy chunks in a Suspense, as ai/tab.tsx's screens), so their files count as roots of their own
  },
  'layout.slot': {
    'parts/Inbox.tsx': 5, // 4 -> 5: own markup in a kit place
    'widget.tsx': 1,
  },
  'layout.state': {
    'parts/Inbox.tsx': 1,
    'view.tsx': 1, // the Suspense fallback of the lazy Learn and Notices chunks is the kit Skeleton (no Section holds a page's chunk load)
    'widget.tsx': 3,
  },
  'layout.text': {
    'parts/ForgetReadAll.tsx': 1,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.kitClass': {
    'widget.tsx': 1,
  },
  'ui.pageLook': {
    'parts/Inbox.module.css': 2,
    'parts/Learn.module.css': 2,
    'widget.module.css': 1,
  },
  'ui.rawControl': {
    'parts/noticeBits.tsx': 1,
  },
  // ui:end
};
