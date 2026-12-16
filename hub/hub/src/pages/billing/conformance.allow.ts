import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  'std.deepImport': {
    'logic.ts': true,
    'settle.ts': true,
  },
  'literal.debt': {
    'parts/CheckoutDrawer.tsx': 1,
    'parts/Funds.tsx': 1,
  },
  'noarg.allowed': {
    'data.ts': { 'pm?.dismiss()': 'the purchase machine (commerce), not a core hook' },
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'parts/FreeBadge.tsx': 1,
  },
  'layout.cssGap': {
    'parts/parts.module.css': 5,
    'servers/View.module.css': 1,
  },
  'layout.cssMargin': {
    'parts/FreeBadge.module.css': 1,
  },
  'layout.explain': {
    'parts/HeldTopUp.tsx overlay:billing-held-topup-forget': 1,
    'view.tsx': 4,
  },
  'layout.explainGap': {
    'parts/CheckoutDrawer.tsx': 33, // kept until the anatomy rule reads Ledger regions; the Buy a plan plate (the note call, keepsFree) and the Ledger total/attach props are kit props the rule does not read yet
    'parts/CheckoutDrawer.tsx overlay:billing-checkout-drawer': 3,
    'parts/CheckoutDrawer.tsx overlay:billing-checkout-rent-again': 1,
    'parts/UsageSection.tsx': 2,
    'view.tsx': 4,
    'view.tsx overlay:billing-topup-drawer': 2,
    'widget.tsx': 1,
  },
  'layout.heading': {
    'parts/Bits.tsx': 1,
    'parts/WalletRail.tsx': 2,
  },
  'layout.landmark': {
    'parts/Bits.tsx': 2,
    'parts/WalletRail.tsx': 1,
  },
  'layout.localChrome': {
    'parts/Bits.tsx': 1,
    'parts/WalletRail.tsx': 2,
  },
  'layout.looseFaqLink': {
    'parts/ReferralLines.tsx': 1, // known debt in the referral lines
    'parts/CheckoutDrawer.tsx': 1,
    'parts/SubscriptionsSection.tsx': 1,
    'parts/UsageSection.tsx': 1,
  },
  'layout.screens': {
    'page.ts': 1,
  },
  'layout.slot': {
    'parts/Bits.tsx': 1, // debt until billing writes no value directly into a slot that takes no text: such a value must be one the check can read
    'parts/CheckoutDrawer.tsx': 5, // a value written directly in a slot that takes no text must be one the check can read
    'parts/FreeBadge.tsx': 2,
    'parts/SubscriptionsSection.tsx': 3,
    'parts/UsageSection.tsx': 6, // debt until those helpers return no raw markup: raw <span> and <Button> that same-file helpers return into DataTable cells
    'servers/View.tsx': 4, // debt until withOverview returns no raw markup: withOverview's raw <div> (filling the list pane), which the detector reads through the call
    'servers/parts/Detail.tsx': 1,
    'view.tsx': 1,
    'view.tsx overlay:billing-topup-drawer': 1, // debt until billing writes no value directly into a slot that takes no text: such a value must be one the check can read
    'widget.tsx': 1,
  },
  'layout.state': {
    'parts/CheckoutDrawer.tsx': 13,
    'parts/ExtendDialog.tsx': 4, // the dialog's own Skeleton, ErrorState and EmptyState for the rentals read and a rental with nothing to extend: a dialog holds no Section state (as the term switch dialog)
    'parts/Funds.tsx': 3,
    'parts/PlansSection.tsx': 3,
    'parts/SubscriptionsSection.tsx': 1,
    'parts/TermSwitchDialog.tsx': 5, // the dialog's own Skeleton, ErrorState and EmptyState for the subscriptions read and the switch quote: a dialog holds no Section state
    'parts/UsageSection.tsx': 3,
    'parts/WalletRail.tsx': 2,
    'servers/View.tsx': 6,
    'widget.tsx': 8,
  },
  'layout.text': {
    'parts/Bands.tsx': 4,
    'parts/CheckoutDrawer.tsx': 4,
    'parts/FreeBadge.tsx': 1,
    'parts/Funds.tsx': 2,
    'parts/HeldTopUp.tsx': 3,
    'parts/UsageSection.tsx': 6,
    'servers/parts/Detail.tsx': 1,
    'widget.tsx': 1,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.nativeTitle': {
    'parts/UsageSection.tsx': 2,
  },
  'ui.pageLook': {
    'parts/parts.module.css': 27,
    'servers/View.module.css': 3,
    'widget.module.css': 3,
  },
  // ui:end
};
