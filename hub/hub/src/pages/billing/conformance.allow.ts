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
    'parts/PlansSection.tsx': 2,
    'parts/SubscriptionsSection.tsx': 1,
  },
  'noarg.allowed': {
    'data.ts': { 'pm?.dismiss()': 'the purchase machine (commerce), not a core hook' },
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'parts/ReferralLines.tsx': 2, // known debt in the referral lines
    'parts/CheckoutDrawer.tsx': 2,
    'parts/FreeBadge.tsx': 1,
    'parts/SubscriptionsSection.tsx': 1,
    'parts/WalletRail.tsx': 1,
  },
  'layout.cssGap': {
    'parts/parts.module.css': 9,
    'servers/View.module.css': 1,
  },
  'layout.cssMargin': {
    'parts/FreeBadge.module.css': 1,
    'parts/parts.module.css': 2,
    'widget.module.css': 1,
  },
  'layout.cssReach': {
    'parts/parts.module.css': 2,
  },
  'layout.cssType': {
    'parts/parts.module.css': 5,
  },
  'layout.explain': {
    'parts/HeldTopUp.tsx overlay:billing-held-topup-forget': 1,
    'parts/HoldDismiss.tsx overlay:billing-hold-dismiss': 5, // its confirm is rendered from the term switch and extend rental dialogs too (one region per render site); the text is unchanged
    'parts/SubscriptionsSection.tsx overlay:billing-subscription-off': 1,
    'view.tsx': 4,
  },
  'layout.explainGap': {
    'parts/Bits.tsx': 1,
    'parts/CheckoutDrawer.tsx': 37, // kept until the anatomy rule reads Ledger regions; the Buy a plan plate (the note call, keepsFree) and the two Ledgers' total and attach props are kit props the rule does not read yet
    'parts/CheckoutDrawer.tsx overlay:billing-checkout-drawer': 3,
    'parts/CheckoutDrawer.tsx overlay:billing-checkout-rent-again': 2,
    'parts/ExtendDialog.tsx overlay:billing-extend-rental': 1, // the Ledger's attach (the shortfall sentence, as on the checkout) is passed through a spread, which the rule cannot read; read as a literal it would add the sentence to the on-hold note's region (over the budget)
    'parts/UsageSection.tsx': 3,
    'view.tsx': 4,
    'view.tsx overlay:billing-topup-drawer': 2,
    'widget.tsx': 1,
  },
  'layout.heading': {
    'parts/Bits.tsx': 1,
    'parts/CheckoutDrawer.tsx': 4,
    'parts/WalletRail.tsx': 2,
  },
  'layout.landmark': {
    'parts/Bits.tsx': 2,
    'parts/CheckoutDrawer.tsx': 2,
    'parts/WalletRail.tsx': 1,
  },
  'layout.localChrome': {
    'parts/Bits.tsx': 1,
    'parts/CheckoutDrawer.tsx': 3,
    'parts/WalletRail.tsx': 3,
  },
  'layout.looseFaqLink': {
    'parts/ReferralLines.tsx': 1, // known debt in the referral lines
    'parts/CheckoutDrawer.tsx': 1,
    'parts/PlansSection.tsx': 1,
    'parts/SubscriptionsSection.tsx': 1,
    'parts/UsageSection.tsx': 1,
  },
  'layout.screens': {
    'page.ts': 1,
  },
  'layout.slot': {
    'parts/Bits.tsx': 1, // debt until billing writes no value directly into a slot that takes no text: such a value must be one the check can read
    'parts/CheckoutDrawer.tsx': 8, // a value written directly in a slot that takes no text must be one the check can read
    'parts/CheckoutDrawer.tsx overlay:billing-checkout-rent-again': 1,
    'parts/FreeBadge.tsx': 2,
    'parts/HoldDismiss.tsx overlay:billing-hold-dismiss': 1,
    'parts/SubscriptionsSection.tsx': 8,
    'parts/SubscriptionsSection.tsx overlay:billing-subscription-off': 1,
    'parts/UsageSection.tsx': 9, // debt until those helpers return no raw markup: raw <span> and <Button> that same-file helpers return into DataTable cells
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
    'parts/ReferralLines.tsx': 2, // known debt in the referral lines
    'parts/Bands.tsx': 5,
    'parts/CheckoutDrawer.tsx': 14, // the receipt's paid-until line is a raw <p> like its neighbours (live count)
    'parts/CheckoutDrawer.tsx overlay:billing-checkout-rent-again': 1,
    'parts/FreeBadge.tsx': 1,
    'parts/Funds.tsx': 3,
    'parts/HeldTopUp.tsx': 6,
    'parts/HoldDismiss.tsx overlay:billing-hold-dismiss': 1,
    'parts/PlansSection.tsx': 1,
    'parts/SubscriptionsSection.tsx': 4,
    'parts/SubscriptionsSection.tsx overlay:billing-subscription-off': 2,
    'parts/UsageSection.tsx': 8,
    'parts/WalletRail.tsx': 3,
    'servers/parts/Detail.tsx': 1,
    'widget.tsx': 2,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'parts/SubscriptionsSection.tsx': 2,
  },
  'ui.kitClass': {
    'parts/SubscriptionsSection.tsx': 1,
  },
  'ui.nativeTitle': {
    'parts/Bits.tsx': 1,
    'parts/SubscriptionsSection.tsx': 1,
    'parts/UsageSection.tsx': 3,
    'servers/View.tsx': 1,
  },
  'ui.pageLook': {
    'parts/parts.module.css': 73,
    'servers/View.module.css': 3,
    'widget.module.css': 7,
  },
  // ui:end
};
