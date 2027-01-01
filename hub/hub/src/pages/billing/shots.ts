// Named screenshot states of the billing page (`bun run hub:shots --page billing`).
// Not typed against @app/shots.types; the runner reads its `act` steps (scripts/shots-lib ShotSpec).

const BUY = '?checkout=buy&plan=fam-plus';
// Extend rental of n12's rental (fixtures.ts EXT_N12).
const EXTEND = '?view=wallet&extend=7e0000000000000000000012';
const RESERVE = '?checkout=reserve&item=mkt_sin_m&days=30';
// Presses the button that buys. A purchase opens with its agreement ticked, so the box is left alone (a press would
// take the tick away and nothing would be sent). A payment for a server one has opens unticked: not for this one.
// The web's button says "Get Plus for", the terminal's "Buy Plus for".
const SEND = [{ click: 'role=dialog >> role=button[name=/^((Get|Buy) .+ for|Confirm and pay)/]' }] as const;
// The web has a closed list of locations, opened by what it says now; the terminal shows them all, and there the first press leaves
// Automatic as it is. Then Helsinki is picked. By text: a phone's list and the terminal's have no options.
const PLACES = { click: 'role=dialog >> text=/^Automatic/' } as const;
const PLACE = 'text=/Helsinki/';
const CHOOSE = [PLACES, { click: PLACE }, { waitFor: 'role=dialog >> text=/Helsinki/' }] as const;
// Ticks a reservation's auto-renew box.
const RENEW = { click: 'text=Renew automatically from my wallet' } as const;

// The pricing grid, the listings filter bar and checkout are also taken at 1350 (light, dark) and 390 dark.
export default [
  { name: 'buyer', state: 'buyer', realm: 'all', computer: false, path: '?view=plans' },
  { name: 'buyer-servers', state: 'buyer', realm: 'all', computer: false, path: '?view=servers' },
  { name: 'eligible-servers', state: 'eligible', realm: 'all', computer: false, path: '?view=servers' },
  { name: 'availability-unread-servers', state: 'availabilityUnread', realm: 'all', computer: false, path: '?view=servers' },
  { name: 'buyer-subscriptions', state: 'buyer', realm: 'all', computer: false, path: '?view=wallet#subscriptions', scrolled: true },
  { name: 'eligible-subscriptions', state: 'eligible', realm: 'all', computer: false, path: '?view=wallet#subscriptions', scrolled: true },
  { name: 'availability-unread-subscriptions', state: 'availabilityUnread', realm: 'all', computer: false, path: '?view=wallet#subscriptions', scrolled: true },
  { name: 'buyer-usage', state: 'buyer', realm: 'all', computer: false, path: '?view=wallet#usage', scrolled: true },
  { name: 'eligible-usage', state: 'eligible', realm: 'all', computer: false, path: '?view=wallet#usage', scrolled: true },
  { name: 'availability-unread-usage', state: 'availabilityUnread', realm: 'all', computer: false, path: '?view=wallet#usage', scrolled: true },
  { name: 'buyer-funds', state: 'buyer', realm: 'all', computer: false, path: '?sheet=funds' },
  { name: 'eligible-funds', state: 'eligible', realm: 'all', computer: false, path: '?sheet=funds' },
  { name: 'availability-unread-funds', state: 'availabilityUnread', realm: 'all', computer: false, path: '?sheet=funds' },
  { name: 'buyer-buy', state: 'buyer', realm: 'all', computer: false, path: '?checkout=buy&plan=fam-plus' },
  { name: 'eligible-buy', state: 'eligible', realm: 'all', computer: false, path: '?checkout=buy&plan=fam-plus' },
  { name: 'availability-unread-buy', state: 'availabilityUnread', realm: 'all', computer: false, path: '?checkout=buy&plan=fam-plus' },
  { name: 'eligible', state: 'eligible', realm: 'all', computer: false, path: '?view=plans' },
  { name: 'availability-unread', state: 'availabilityUnread', realm: 'all', computer: false, path: '?view=plans' },
  // The page as it opens: the header starts at the title, with no trail above it.
  { name: 'opens', extra: ['390-dark'] },
  { name: 'many', path: '?view=wallet' },
  { name: 'wallet-free', path: '?view=wallet', state: 'plans-free-only' },
  { name: 'wallet-dedicated', path: '?view=wallet', state: 'wallet-dedicated' },
  { name: 'wallet-dedicated-free', path: '?view=wallet', state: 'wallet-dedicated-free', extra: ['390-dark'] },
  { name: 'wallet-plan', path: '?view=wallet', state: 'wallet-plan' },
  { name: 'wallet-off-short', path: '?view=wallet', state: 'wallet-off-short', extra: ['390-dark'] },
  { name: 'wallet-due', path: '?view=wallet', state: 'wallet-due' },
  { name: 'wallet-unpaid', path: '?view=wallet', state: 'wallet-unpaid' },
  { name: 'wallet-rentals-error', path: '?view=wallet', state: 'wallet-rentals-error' },
  // A dedicated rental whose API reports auto-renew: off (the switch and Extend rental), on (the wallet date and price),
  // and a new price to accept.
  { name: 'wallet-renew-off', path: '?view=wallet', state: 'wallet-renew-off' },
  { name: 'wallet-renew-on', path: '?view=wallet', state: 'wallet-renew-on', extra: ['390-dark'] },
  { name: 'wallet-renew-confirm', path: '?view=wallet', state: 'wallet-renew-confirm' },
  { name: 'wallet-renew-paused', path: '?view=wallet', state: 'wallet-renew-paused' },
  // Turning on asks with the term and price the API reports (here its 90-day preview).
  { name: 'wallet-renew-on-ask', path: '?view=wallet', state: 'wallet-renew-off-90', act: [{ click: 'role=switch[name="Auto-renew for Tokyo Workshop"s]' }] },
  { name: 'empty', path: '?view=wallet', state: 'empty' },
  { name: 'loading', path: '?view=wallet', state: 'loading' },
  { name: 'error', path: '?view=wallet', state: 'error' },
  { name: 'partial', path: '?view=wallet', state: 'partial' },
  { name: 'busy-tones', path: '?view=wallet', state: 'busy-tones' },
  { name: 'long', path: '?view=wallet', state: 'long' },
  { name: 'many-rows', path: '?view=wallet', state: 'many26' },
  // Documents: billing details, the documents and Past purchases, and their recovery states.
  { name: 'documents', path: '?view=documents', extra: ['390-dark'] },
  // Every payment in and out of the wallet.
  { name: 'ai-usage', path: '?view=wallet&show=usage', extra: ['390-dark'] },
  { name: 'ai-usage-empty', path: '?view=wallet&show=usage', state: 'empty' },
  { name: 'codes', path: '?view=wallet&show=codes', state: 'codes', extra: ['390-dark'] },
  { name: 'codes-none', path: '?view=wallet&show=codes', state: 'codes-none' },
  { name: 'movements', path: '?view=wallet&show=movements', extra: ['390-dark'] },
  { name: 'movements-empty', path: '?view=wallet&show=movements', state: 'documents-empty' },
  { name: 'movements-error', path: '?view=wallet&show=movements', state: 'documents-error' },
  { name: 'documents-none', path: '?view=documents', state: 'documents-none' },
  { name: 'documents-denied', path: '?view=documents', state: 'documents-denied' },
  { name: 'documents-error', path: '?view=documents', state: 'documents-error' },
  { name: 'documents-empty', path: '?view=documents', state: 'documents-empty' },
  // A conflict shows only after a save meets a revision that moved: edit the city, save, wait for the comparison.
  {
    name: 'documents-conflict',
    path: '?view=documents',
    state: 'documents-conflict',
    act: [
      { click: 'role=button[name="Edit"s]' },
      { fill: 'role=dialog >> role=textbox[name=/^City/]', text: 'Porto' },
      { click: 'role=dialog >> role=button[name="Save"s]' },
      { waitFor: 'text=These details were changed somewhere else' },
    ],
  },
  // The render-unavailable band shows only after a download is asked for.
  {
    name: 'documents-pdf-unavailable',
    path: '?view=documents&docsel=dc0000000000000000000001',
    state: 'documents-pdf-unavailable',
    act: [{ click: 'role=dialog >> role=button[name="Download PDF"s]' }, { waitFor: 'text=The PDF cannot be made right now' }],
  },
  { name: 'documents-replaced', path: '?view=documents&docsel=dc0000000000000000000003' },
  { name: 'documents-details', path: '?view=documents&details=1', extra: ['390-dark'] },
  { name: 'banned', path: '?view=wallet', state: 'banned' },
  // The notice sits below the fold on a phone: clicking the text scrolls it into the shot. The click does nothing else:
  // in a terminal of 24 rows it scrolls the page, in one of 40 rows the notice is already in view and the page stays
  // as it was. noChange lets the terminal page gate take a frame the action did not change; it asserts nothing.
  { name: 'usage-forbidden', path: '?view=wallet', state: 'usage-forbidden', act: [{ click: "text=AI usage isn't shown for this sign-in." }], noChange: true },
  { name: 'wallet-loading', path: '?view=wallet', state: 'wallet-pending' },
  { name: 'wallet-referral', path: '?view=wallet', state: 'wallet-referral' },
  { name: 'wallet-owed', path: '?view=wallet', state: 'wallet-owed' },
  { name: 'wallet-referral-owed', path: '?view=wallet', state: 'wallet-referral-owed' },
  { name: 'wallet-long-amounts', path: '?view=wallet', state: 'wallet-long-amounts' },
  { name: 'return-received', state: 'return-received' },
  { name: 'return-processing', state: 'return-processing' },
  { name: 'return-failed', state: 'return-failed', act: [{ waitFor: 'text=The payment failed' }] },
  { name: 'funds', path: '?sheet=funds' },
  { name: 'funds-unknown', state: 'topup-unknown', path: '?sheet=funds', act: [{ click: 'Continue to payment' }] },
  { name: 'funds-balance-unread', state: 'widget-balance-error', path: '?sheet=funds' },
  // One method on offer: the method is a fact row, with nothing to choose.
  { name: 'funds-one-method', state: 'topup-card-only', path: '?sheet=funds' },
  // The request is out: the form is read-only and the line under the title says what is happening.
  { name: 'funds-sending', state: 'topup-sending', path: '?sheet=funds', act: [{ click: 'Continue to payment' }, { waitFor: 'text=Setting up your payment page' }] },
  // The payment page is next: a receipt of what was sent, and the footer's link for a page that did not open.
  { name: 'funds-leaving', path: '?sheet=funds', act: [{ click: 'Continue to payment' }, { waitFor: 'text=Awaiting payment' }] },
  {
    name: 'funds-leaving-crypto',
    state: 'topup-crypto',
    path: '?sheet=funds',
    act: [{ click: 'text=Choose the coin on the provider' }, { click: 'Continue to payment' }, { waitFor: 'text=Awaiting payment' }],
  },
  // The amount was refused as outside the method's range: the amount field says so, with no banner.
  { name: 'funds-range', state: 'topup-range', path: '?sheet=funds', act: [{ click: 'Continue to payment' }, { waitFor: "text=Outside this method's range" }] },
  // The drawer's own question (the page's FAQ behind it asks the same).
  { name: 'funds-why', path: '?sheet=funds', act: [{ click: 'role=dialog >> role=button[name="How does adding funds work?"]' }] },
  // The funds step of a checkout that is short: the wallet Ledger adds what the purchase still needs.
  { name: 'funds-from-checkout', state: 'wallet-short', path: BUY, act: [{ click: 'role=dialog >> role=button[name="Add funds"]' }, { waitFor: 'text=Still needed for' }] },
  // The drawer closed on an unknown top-up: the hold stays on the page as a band.
  {
    name: 'funds-held-band',
    state: 'topup-unknown',
    path: '?sheet=funds',
    act: [{ click: 'Continue to payment' }, { waitFor: 'text=Waiting to confirm your last request' }, { click: 'Close' }, { waitFor: 'text=top-up may have gone through' }],
  },
  // The header balance: plain, low before a renewal the wallet does not cover, a top-up not confirmed yet, and zero.
  { name: 'balance-plain', state: 'balance-plain' },
  { name: 'balance-low-renewal', state: 'balance-low-renewal' },
  {
    name: 'balance-pending',
    state: 'balance-pending',
    path: '?sheet=funds',
    act: [{ click: 'Continue to payment' }, { waitFor: 'text=Waiting to confirm your last request' }, { click: 'Close' }, { waitFor: 'text=Top-up pending' }],
  },
  { name: 'balance-zero', state: 'balance-zero' },
  { name: 'plans-suggested', path: '?plan=fam-pro', waitForText: 'Bare metal', extra: ['1350-light', '1350-dark', '390-dark'] },
  // Under the cards and the Bare metal band: the Compare plans table, then the lower sections. Clicking a
  // section's heading scrolls it into the shot; a heading does nothing else.
  { name: 'plans-compare', path: '?view=plans', act: [{ click: 'text=Compare plans' }] },
  { name: 'plans-more', act: [{ click: 'text=Free has useful limits' }] },
  { name: 'checkout-review', path: BUY, extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'checkout-quoting', state: 'quote-loading', path: BUY },
  { name: 'checkout-quote-error', state: 'quote-error', path: BUY },
  { name: 'checkout-short', state: 'wallet-short', path: BUY },
  // Referral credit: spent first on servers, so "can I pay" is general + Referral credit.
  { name: 'checkout-referral-covers', state: 'checkout-referral-covers', path: BUY },
  { name: 'checkout-referral-partial', state: 'checkout-referral-partial', path: BUY },
  { name: 'checkout-baremetal-setup', state: 'checkout-baremetal-setup', path: RESERVE },
  { name: 'checkout-limit', state: 'quote-limit', path: BUY },
  // Where the server goes: every location in view (a full one listed, off), and a refused location.
  { name: 'checkout-location', path: BUY, extra: ['390-dark'], act: [PLACES, { waitFor: PLACE }] },
  {
    name: 'checkout-location-refused',
    state: 'send-region-full',
    path: BUY,
    extra: ['390-dark'],
    act: [...CHOOSE, ...SEND, { waitFor: 'text=Nothing was charged' }],
  },
  { name: 'checkout-location-unread', state: 'regions-error', path: BUY },
  { name: 'checkout-location-full', state: 'regions-all-full', path: BUY, extra: ['390-dark'], act: [{ waitFor: 'text=No location has room right now' }] },
  // The review with a location chosen (the recap: where the server goes, above the price) and the receipt naming it.
  {
    name: 'checkout-location-chosen',
    path: BUY,
    extra: ['390-dark'],
    act: CHOOSE,
  },
  {
    name: 'checkout-location-done',
    path: BUY,
    act: [...CHOOSE, ...SEND, { waitFor: 'text=Paid until' }],
  },
  { name: 'checkout-upgrade', path: '?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=fam-pro' },
  { name: 'checkout-upgrade-choose', path: '?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01' },
  { name: 'checkout-pay', path: '?checkout=pay&sub=a1b2c3d4e5f60718293a4b02' },
  { name: 'checkout-rent', path: '?checkout=rent&item=mkt_sin_m&days=30' },
  { name: 'checkout-reserve', path: RESERVE },
  { name: 'checkout-charge-loading', state: 'send-slow', path: BUY, act: SEND },
  { name: 'checkout-done', path: BUY, act: SEND },
  { name: 'checkout-already', state: 'send-already', path: BUY, act: SEND },
  { name: 'checkout-setup-failed', state: 'send-setup-failed', path: BUY, act: SEND },
  { name: 'checkout-setup-failed-noref', state: 'send-setup-failed-noref', path: BUY, act: SEND },
  { name: 'checkout-unknown', state: 'send-unknown', path: BUY, act: SEND },
  { name: 'checkout-failed', state: 'send-failed', path: BUY, act: SEND },
  { name: 'checkout-requote', state: 'send-requote', path: BUY, act: SEND },
  { name: 'checkout-notsent', state: 'send-notsent', path: BUY, act: SEND },
  { name: 'checkout-reserve-unknown', state: 'send-unknown', path: RESERVE, act: SEND },
  // Auto-renew on a reservation: the box ticked (the renewal price after the first term), and the server asking to
  // confirm a renewal price that differs.
  { name: 'checkout-reserve-renew', path: RESERVE, act: [RENEW] },
  { name: 'checkout-reserve-renew-ask', state: 'send-renew-ask', path: RESERVE, act: [RENEW, ...SEND] },
  // The Bare metal view (the market list inside Billing): one shot per state of the list, the inspector and the reservations.
  { name: 'servers-many', path: '?view=servers', extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'servers-detail-stock', path: '?view=servers&sel=l01' },
  { name: 'servers-detail-term', path: '?view=servers&sel=l01&days=365', act: [{ hover: 'css=[role=radiogroup]' }] },
  { name: 'servers-detail-offer', path: '?view=servers&sel=o01' },
  { name: 'servers-detail-unbuyable', path: '?view=servers&sel=u01', extra: ['390-dark'] },
  { name: 'servers-detail-missing', path: '?view=servers&sel=missing', extra: ['390-dark'] },
  // A long place: the line under the inspector title fits one terminal line and the total stays on the first screen.
  { name: 'servers-detail-long-place', state: 'servers-long-place', path: '?view=servers&sel=o01' },
  { name: 'servers-detail-short', state: 'servers-balance-short', path: '?view=servers&sel=l03', extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'servers-balance-failed', state: 'servers-balance-failed', noOutcome: 'a read-only page: the state is a failed read, shown by its own band or state, not a saved change', path: '?view=servers' },
  { name: 'servers-filter-country', path: '?view=servers&country=DE', act: [{ hover: 'css=[class*="tableArea"]' }] },
  { name: 'servers-filter-sort', path: '?view=servers&kind=stock&price=..100&sort=from', act: [{ hover: 'css=[class*="tableArea"]' }] },
  { name: 'servers-no-match', path: '?view=servers&cores=32..&price=..25', waitForText: 'No servers match', extra: ['390-dark'] },
  { name: 'servers-loading', state: 'servers-loading', path: '?view=servers' },
  { name: 'servers-one-failed', state: 'servers-one-failed', noOutcome: 'a read-only page: the state is a failed read, shown by its own band or state, not a saved change', path: '?view=servers' },
  { name: 'servers-both-failed', state: 'servers-both-failed', act: [{ hover: 'css=[class*="tableArea"]' }], noOutcome: 'a read-only page: the state is a failed read, shown by its own band or state, not a saved change', path: '?view=servers' },
  { name: 'servers-empty', state: 'servers-empty', path: '?view=servers', waitForText: 'Nothing on sale right now', extra: ['390-dark'] },
  { name: 'servers-banned', state: 'servers-banned', path: '?view=servers' },
  { name: 'servers-balance-loading', state: 'servers-balance-loading', path: '?view=servers' },
  { name: 'servers-reservations', path: '?view=servers&tab=reservations' },
  { name: 'servers-res-loading', state: 'servers-res-loading', path: '?view=servers&tab=reservations' },
  { name: 'servers-res-empty', state: 'servers-res-empty', path: '?view=servers&tab=reservations' },
  { name: 'servers-res-error', state: 'servers-res-error', path: '?view=servers&tab=reservations', noOutcome: 'a read-only page: the state is a failed read, shown by its own band or state, not a saved change' },
  // Suspended with a listing in the URL: no inspector, no Add funds, no primary.
  { name: 'servers-banned-selected', state: 'servers-banned', path: '?view=servers&sel=l01' },
  // Billing terms. Plans: what the plans are for (Buy a new server, Upgrade a server), then the term row for a new
  // server (each longer term's badge says what it saves), each card's price for the term shown, a plan that does not
  // sell it on its own term; one term on sale draws no row.
  { name: 'plans-terms-monthly', state: 'plans-terms', waitForText: 'Paid monthly from your wallet', extra: ['768-dark', '390-dark'] },
  { name: 'plans-terms-yearly', state: 'plans-terms', path: '?term=12', waitForText: '$100.00 billed yearly', extra: ['1350-light', '1350-dark', '768-dark', '390-dark'] },
  { name: 'plans-terms-same', state: 'plans-terms-same', path: '?term=12', waitForText: 'billed yearly' },
  // One term on sale (yearly): no term row; every card on that term (brought into view on a phone).
  { name: 'plans-one-term', state: 'plans-one-term', waitForText: 'Bare metal', extra: ['390-dark'], act: [{ hover: 'text=$100.00 billed yearly' }] },
  // Upgrade a server: one server that can (the switch row names it), two (a Select in the row picks one, shown open), a
  // link to a server that cannot upgrade now (the band under the row says why), an account with its free server only
  // (Upgrade off; its reason shows on hover).
  { name: 'plans-upgrade-one', state: 'plans-one-server', path: '?sub=a1b2c3d4e5f60718293a4b01', waitForText: 'brief restart in place', extra: ['768-dark', '390-dark'] },
  { name: 'plans-upgrade-many', state: 'plans-terms', path: '?sub=a1b2c3d4e5f60718293a4b01', waitForText: 'brief restart in place', extra: ['768-dark', '390-dark'] },
  { name: 'plans-upgrade-many-open', state: 'plans-terms', path: '?sub=a1b2c3d4e5f60718293a4b01', act: [{ waitFor: 'role=button[name=/server to upgrade/i]' }, { click: 'role=button[name=/server to upgrade/i]' }, { waitFor: 'role=option[name=/Calm Falcon/]' }] },
  { name: 'plans-upgrade-blocked', state: 'plans-sub-held', path: '?sub=a1b2c3d4e5f60718293a4b01', waitForText: "can't be upgraded", extra: ['768-dark', '390-dark'] },
  { name: 'plans-free-only', state: 'plans-free-only', waitForText: 'Bare metal', extra: ['768-dark', '390-dark'] },
  { name: 'plans-free-only-why', state: 'plans-free-only', act: [{ waitFor: 'role=radio[name="Upgrade a server"]' }, { hover: 'role=radio[name="Upgrade a server"]' }, { waitFor: 'role=tooltip' }] },
  { name: 'plans-compare-yearly', state: 'plans-terms', path: '?term=12', act: [{ click: 'text=Compare plans' }] },
  // Buy a plan on each term: the term choice above the location, every amount from the quote of the term picked.
  // The wait reads the drawer's own term field: the page's FAQ answers say "billing term" too (hidden until opened).
  { name: 'checkout-buy-monthly', state: 'plans-terms', path: BUY, act: [{ waitFor: 'role=dialog >> text=Billing term' }] },
  { name: 'checkout-buy-yearly', state: 'plans-terms', path: `${BUY}&term=12`, waitForText: 'Savings', extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'checkout-buy-quarterly', state: 'checkout-terms-medium', path: '?checkout=buy&plan=fam-pro&term=3', waitForText: 'Savings' },
  { name: 'checkout-buy-yearly-medium', state: 'checkout-terms-medium', path: '?checkout=buy&plan=fam-pro&term=12', waitForText: 'Savings' },
  { name: 'checkout-term-refused', state: 'checkout-term-refused', path: `${BUY}&term=12`, act: [{ waitFor: 'text=Savings' }, ...SEND, { waitFor: 'text=no longer available' }] },
  { name: 'checkout-upgrade-fallback', state: 'checkout-upgrade-fallback', path: '?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=fam-pro' },
  { name: 'checkout-pay-term', state: 'checkout-pay-term', path: '?checkout=pay&sub=a1b2c3d4e5f60718293a4b02' },
  // Wallet: each subscription's next renewal (its charge and period, a switch or a fall back to monthly tagged).
  // Brought into view by a hover (on a phone the list is below the wallet): its prices, tags and dates.
  { name: 'subs-terms', state: 'subs-terms', path: '?view=wallet#subscriptions', scrolled: true, act: [{ hover: 'css=#subscriptions' }], extra: ['390-dark'] },
  // Renewals not paid, the computers still running: when they stop and what to do before it.
  { name: 'subs-stop-soon', state: 'subs-stop-soon', path: '?view=wallet#subscriptions', scrolled: true, act: [{ hover: 'css=#subscriptions' }], extra: ['390-dark'] },
  // The same day in Change billing term: the renewal is due now, so no "Charged now" row.
  { name: 'term-switch-due', state: 'subs-stop-soon', path: '?view=wallet&termSwitch=a1b2c3d4e5f60718293a4b01', act: [{ waitFor: 'role=dialog >> text=Billing term' }, { click: 'role=dialog >> text="Monthly"' }, { waitFor: 'role=dialog >> text=Renewal due now' }] },
  // The row whose term is no longer sold, brought into view (on a phone it is below the wallet).
  { name: 'subs-terms-fallback', state: 'subs-terms-fallback', path: '?view=wallet#subscriptions', scrolled: true, act: [{ hover: 'text=Monthly next' }] },
  // Change billing term: n12 is on yearly billing (it opens on its current term: one quiet line, no ledger); picking
  // Monthly shows what the switch changes. Singapore M has a switch to yearly scheduled.
  { name: 'term-switch', state: 'subs-terms', path: '?view=wallet&termSwitch=a1b2c3d4e5f60718293a4b01', act: [{ waitFor: 'role=dialog >> text=Billing term' }], extra: ['1350-dark', '390-dark'] },
  { name: 'term-switch-pick', state: 'subs-terms', path: '?view=wallet&termSwitch=a1b2c3d4e5f60718293a4b01', act: [{ waitFor: 'role=dialog >> text=Billing term' }, { click: 'role=dialog >> text="Monthly"' }, { waitFor: 'role=dialog >> text=Next renewal' }] },
  // The Scheduled mark sits beside its term (a radio on the web; the terminal's term Select shows it when opened).
  { name: 'term-switch-scheduled', state: 'term-switch-scheduled', path: '?view=wallet&termSwitch=a1b2c3d4e5f60718293a4b03', act: [{ waitFor: 'role=dialog >> text=Scheduled' }] },
  {
    name: 'term-switch-unknown',
    state: 'term-switch-unknown',
    path: '?view=wallet&termSwitch=a1b2c3d4e5f60718293a4b01',
    act: [{ waitFor: 'role=dialog >> text=Billing term' }, { click: 'role=dialog >> text="Monthly"' }, { waitFor: 'role=dialog >> text=Next renewal' }, { click: 'role=dialog >> role=button[name="Schedule switch"]' }, { waitFor: 'role=dialog >> text=may have gone through' }],
  },
  // Extend rental of n12 (its own price list: a month or a quarter; the wallet below it), over Wallet & usage. Done closes
  // the dialog with a toast.
  { name: 'extend', state: 'many', path: EXTEND, act: [{ waitFor: 'role=dialog >> role=radiogroup[name="Extend by"]' }], extra: ['390-dark'] },
  { name: 'extend-quarter', state: 'many', path: EXTEND, act: [{ waitFor: 'role=dialog >> role=radiogroup[name="Extend by"]' }, { click: 'role=dialog >> text="90 days"' }, { waitFor: 'role=dialog >> text=Extension, 90 days' }] },
  { name: 'extend-short', state: 'extend-short', path: EXTEND, act: [{ waitFor: 'role=dialog >> text=Short by' }] },
  { name: 'extend-hold', state: 'extend-hold', path: EXTEND, act: [{ waitFor: 'role=dialog >> text=This server is on hold' }] },
  { name: 'extend-noprice', state: 'extend-noprice', path: EXTEND, act: [{ waitFor: 'role=dialog >> text=Ask Support to extend it' }] },
  {
    name: 'extend-done',
    state: 'many',
    path: EXTEND,
    act: [{ waitFor: 'role=dialog >> role=radiogroup[name="Extend by"]' }, { click: 'role=dialog >> role=button[name="Extend rental"]' }, { waitFor: 'text=is now rented until' }],
  },
  {
    name: 'extend-unknown',
    state: 'extend-unknown',
    path: EXTEND,
    act: [{ waitFor: 'role=dialog >> role=radiogroup[name="Extend by"]' }, { click: 'role=dialog >> role=button[name="Extend rental"]' }, { waitFor: 'role=dialog >> text=may have gone through' }],
  },
  {
    name: 'extend-refused',
    state: 'extend-refused',
    path: EXTEND,
    act: [{ waitFor: 'role=dialog >> role=radiogroup[name="Extend by"]' }, { click: 'role=dialog >> role=button[name="Extend rental"]' }, { waitFor: 'role=dialog >> text=The price changed since you opened this' }],
  },
  { name: 'extend-de', path: EXTEND, lang: 'de', act: [{ waitFor: 'role=dialog >> role=radiogroup' }] },
  { name: 'extend-ar', path: EXTEND, lang: 'ar', act: [{ waitFor: 'role=dialog >> role=radiogroup' }] },
  // Long and right-to-left languages: German plans, French checkout, Arabic wallet.
  { name: 'plans-terms-yearly-de', state: 'plans-terms', path: '?term=12', lang: 'de', waitForText: 'Physischer Server' },
  { name: 'plans-terms-yearly-ar', state: 'plans-terms', path: '?term=12', lang: 'ar', waitForText: 'خادم مادي مخصص' },
  { name: 'checkout-buy-yearly-fr', state: 'plans-terms', path: `${BUY}&term=12`, lang: 'fr' },
  { name: 'term-switch-de', state: 'subs-terms', path: '?view=wallet&termSwitch=a1b2c3d4e5f60718293a4b01', lang: 'de' },
  { name: 'subs-terms-ar', state: 'subs-terms', path: '?view=wallet#subscriptions', scrolled: true, lang: 'ar', act: [{ hover: 'css=#subscriptions' }] },
];

// A billing-only server deliberately hides Support. server-request.spec.ts drives these shots in
// the whole Hub, using the same paths and the named Support fixtures for answers to a real press.
export const serverRequestShots = {
  widths: [1440, 390],
  themes: ['light', 'dark'],
  catalogue: [
    { name: 'servers-request-cards', path: '?view=servers', fx: 'servers-many' },
    { name: 'servers-request-table', path: '?view=servers&sort=from', fx: 'servers-many' },
    { name: 'servers-request-no-match', path: '?view=servers&cores=32..&price=..25', fx: 'servers-many' },
    { name: 'servers-request-empty', path: '?view=servers', fx: 'servers-empty' },
  ],
  unavailable: { name: 'servers-request-unavailable', path: '?view=servers&sel=u01' },
  drawer: { name: 'servers-request-drawer', path: '?view=servers&country=DE' },
  filled: 'servers-request-filled',
  sent: { name: 'servers-request-sent', click: 'Send request' },
  outcomes: [
    { name: 'servers-request-refusal', fx: 'quotaReached', click: 'Send request', words: 'most new tickets allowed today' },
    { name: 'servers-request-duplicate', fx: 'duplicate', click: 'Send request', words: 'You already sent this' },
    { name: 'servers-request-pending', fx: 'sendUnknown', click: 'Send request', words: 'Your message may have been sent' },
  ],
} as const;
