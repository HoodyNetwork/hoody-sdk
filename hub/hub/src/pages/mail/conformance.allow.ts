import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change.
// Delete the file when it is empty.
export const allow: PageAllow = {
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'parts/Reader.tsx': 1, // Grouped action controls rendered outside an ActionSpec slot.
  },
  'layout.explain': {
    'parts/Addresses.tsx overlay:mail-address-new': 1, // Combined guidance copy across the controls in this region.
    'parts/Compose.tsx overlay:mail-compose': 2, // Combined guidance copy across the controls in this region.
    'parts/domains/Summary.tsx': 1, // Combined guidance copy across the controls in this region.
    'parts/Hooks.tsx': 1, // Combined guidance copy across the controls in this region.
    'view.tsx': 2, // Combined guidance copy across the controls in this region.
  },
  'layout.explainGap': {
    'parts/Addresses.tsx overlay:mail-address-new': 1, // Dynamic or helper-composed text in this region is opaque to static counting.
    'parts/Addresses.tsx overlay:mail-mailbox-new': 1, // Dynamic or helper-composed text in this region is opaque to static counting.
    'parts/Addresses.tsx overlay:mail-subdomain': 1, // Dynamic or helper-composed text in this region is opaque to static counting.
    'parts/Compose.tsx overlay:mail-compose': 3, // Dynamic or helper-composed text in this region is opaque to static counting.
    'parts/domains/Summary.tsx': 2, // Dynamic or helper-composed text in this region is opaque to static counting.
    'view.tsx': 11, // Dynamic or helper-composed text in this region is opaque to static counting.
  },
  'layout.slot': {
    'parts/MailList.tsx': 3, // the three message-row cells: sender (name, address, +N, unread mark), subject line (subject, clip, snippet), time (thread count + time) are one flex span each so an ellipsis never cuts the count
  },
  'layout.state': {
    'widget.tsx': 4, // the Home widget body: the shell draws it inside its Widget, which the rule cannot see (as every page's widget)
  },
  'layout.text': {
    'parts/Reader.tsx': 1, // Inline status or supporting text rendered inside a bespoke layout element.
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'parts/Hooks.tsx': 1, // Action available in both the primary view or row and the contextual menu.
    'parts/Reader.tsx': 3, // Action available in both the primary view or row and the contextual menu.
  },
  'ui.kitClass': {
    'parts/Compose.tsx overlay:mail-compose': 2, // Kit component positioned via a page layout class.
    'parts/Reader.tsx': 4, // Kit component positioned via a page layout class.
    'view.tsx': 1, // Kit component positioned via a page layout class.
  },
  'ui.pageLook': {
    'parts/Compose.module.css': 2, // Page CSS applies theme surface, border, or type tokens to bespoke layout parts.
    'parts/MailList.module.css': 22, // Page CSS applies theme surface, border, or type tokens to bespoke layout parts.
    'parts/Reader.module.css': 20, // Page CSS applies theme surface, border, or type tokens to bespoke layout parts.
  },
  'ui.rawUrl': {
    'parts/MailList.tsx': 2, // Raw URL or endpoint string rendered directly as technical data.
  },
  // ui:end
};
