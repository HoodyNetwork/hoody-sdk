// Outstanding conformance exceptions for this page. Paths start in the page folder.
import type { PageAllow } from '@app/conformance/allow';

/** Each count falls as its matching sites are fixed. */
export const allow: PageAllow = {
  'literal.debt': {
    'parts/Detail.tsx': 1,
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  // New.module.css: the New schedule window's own look, chosen by the owner: one box with its three answers, and the side on the Hoody grid
  'layout.cssGap': {
    'parts/New.module.css': 2,
  },
  'layout.cssReach': {
    'parts/New.module.css': 1, // the side's title is a kit Heading, as large as the first step below it asks for
  },
  'layout.cssType': {
    'parts/New.module.css': 3,
  },
  'layout.explain': {
    'parts/Detail.tsx': 1,
    'view.tsx': 1, // more text in one place than the rule allows
  },
  'layout.explainGap': {
    // the New schedule window's parts get their words from one form object (parts/newForm.ts), whose reads the rule does not follow
    'parts/New.tsx overlay:schedules-new': 15,
    'parts/NewParts.tsx overlay:schedules-new': 4,
    'parts/NameCell.tsx': 4,
    'parts/Editor.tsx': 4, // 2 -> 4: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    // the detail's ⋯ list comes from headerParts() (parts/RowActions.tsx), a call the menus reader cannot read entry by entry
    // 7 -> 8: whether a row offers Open chat or Open Bots is a spread of what the row's own chat says
    'view.tsx': 8, // 1 -> 7: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/Detail.tsx': 1, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
  },
  'layout.overlayId': {
    'parts/Editor.tsx': 1,
  },
  'layout.slot': {
    'parts/New.tsx overlay:schedules-new': 1, // the footer comes ready made from NewParts.tsx: the form's or, once saved, two buttons
    'parts/NewParts.tsx overlay:schedules-new': 2, // the When and AI chips open a kit Popover, whose trigger slot is not in the rule's table
    'parts/Detail.tsx': 2, // slot-direct-fail-closed: a value written directly in a slot that takes no text must be one the check can read
    'view.tsx': 13, // 8 -> 13: own markup in a kit place
  },
  'layout.state': {
    'parts/Detail.tsx': 2,
    'view.tsx': 2,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.nativeTitle': {
    'parts/NameCell.tsx': 2,
  },
  'ui.pageLook': {
    'parts/New.module.css': 25, // the box and the side's ground, road and first run: see layout.cssGap above
  },
  // ui:end
};
