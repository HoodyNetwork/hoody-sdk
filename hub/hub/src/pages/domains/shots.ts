// Named screenshot states of the Domains page (`bun run hub:shots --page domains`). Every state renders its own case.
// A state named *loading* shows skeletons; *error* is a read that failed; *unknown* / *failed* perform their action.
import type { Shots } from '@app/shots.types';

export default [
  { name: 'many', waitForText: 'ada.dev' },
  { name: 'filtered', path: '?status=expired', waitForText: 'borealis.shop' },
  // The first row identifies page two even when the toolbar hides the total.
  { name: 'list-all', path: '?show=all&page=2', waitForText: 'agile-sparrow.net' },
  { name: 'no-match', path: '?q=zzzz', waitForText: 'Nothing matches' },
  { name: 'empty', state: 'empty', waitForText: 'No domains yet' },
  { name: 'error', state: 'error' },
  { name: 'loading', state: 'loading' },
  { name: 'access-key', state: 'accessKey', waitForText: 'Domains need your account' },
  // Find a domain: every answer a name can get, and one name's price.
  {
    name: 'find-results',
    path: '/new',
    act: [{ fill: 'role=textbox[name="Names"s]', text: 'ada-studio.com ada-labs.shop taken-name.com premium-name.dev slow-name.org my-hoody.com ada.unknownending bad_name.com' }, { click: 'role=button[name="Check"s]' }, { waitFor: 'text=Ending not offered' }],
    waitForText: 'Check up to 10 names at once',
  },
  { name: 'find-empty', path: '/new', waitForText: 'Check up to 10 names at once' },
  // A name typed alone: its first endings checked, most popular first, and Check more endings for the next ones.
  {
    name: 'find-bare',
    path: '/new',
    act: [{ fill: 'role=textbox[name="Names"s]', text: 'ada-studio' }, { click: 'role=button[name="Check"s]' }, { waitFor: 'text=Check more endings for the next ones' }],
    waitForText: 'Check up to 10 names at once',
  },
  // The names being checked: each shows at once, "Checking…" until its answer comes.
  {
    name: 'find-checking',
    state: 'checkSlow',
    path: '/new',
    act: [{ fill: 'role=textbox[name="Names"s]', text: 'ada-studio' }, { click: 'role=button[name="Check"s]' }, { waitFor: 'text=ada-studio.com' }],
    waitForText: 'Check up to 10 names at once',
  },
  {
    name: 'find-quote',
    path: '/new',
    act: [{ fill: 'role=textbox[name="Names"s]', text: 'ada-labs.shop' }, { click: 'role=button[name="Check"s]' }, { click: 'role=button[name="Buy"s]' }, { waitFor: 'text=Buy ada-labs.shop for $2.99' }],
    waitForText: 'Check up to 10 names at once',
  },
  {
    name: 'find-down',
    state: 'checkDown',
    path: '/new',
    act: [{ fill: 'role=textbox[name="Names"s]', text: 'ada-studio.com' }, { click: 'role=button[name="Check"s]' }, { waitFor: "text=Checking names isn't available right now" }],
    waitForText: 'Check up to 10 names at once',
  },
  // Buying: the checkout (a saved owner, a new owner, a short wallet, buying off), a lost answer held, and each order's end.
  { name: 'checkout', path: '/new?quote=ada-studio.com', waitForText: 'for $18.99' },
  { name: 'checkout-new-owner', state: 'empty', path: '/new?quote=ada-studio.com', waitForText: 'Save these details as a contact' },
  { name: 'checkout-wallet-short', state: 'walletShort', path: '/new?quote=ada-studio.com', waitForText: "Paid funds don't cover $18.99" },
  { name: 'checkout-sales-off', state: 'salesOff', path: '/new?quote=ada-studio.com', waitForText: 'Registering domains opens soon' },
  {
    name: 'checkout-held',
    state: 'writeUnknown',
    path: '/new?quote=ada-studio.com',
    act: [{ click: 'text=I accept the domain registration agreement.' }, { click: 'role=button[name=/^Buy .* for \\$18\\.99$/] >> visible=true' }, { waitFor: 'text=may have gone through' }],
    waitForText: 'for $18.99',
  },
  {
    name: 'order-done',
    path: '/new?quote=ada-studio.com',
    act: [{ click: 'text=I accept the domain registration agreement.' }, { click: 'role=button[name=/^Buy .* for \\$18\\.99$/] >> visible=true' }, { waitFor: 'text=is yours until' }],
    waitForText: 'for $18.99',
  },
  {
    name: 'order-waiting',
    path: '/new?quote=wait-for-it.com',
    act: [{ click: 'text=I accept the domain registration agreement.' }, { click: 'role=button[name=/^Buy .* for \\$18\\.99$/] >> visible=true' }, { waitFor: 'text=Some registries take a few minutes' }],
    waitForText: 'for $18.99',
  },
  {
    name: 'order-confirming',
    path: '/new?quote=confirm-me.com',
    act: [{ click: 'text=I accept the domain registration agreement.' }, { click: 'role=button[name=/^Buy .* for \\$18\\.99$/] >> visible=true' }, { waitFor: "text=We're confirming the result" }],
    waitForText: 'for $18.99',
  },
  {
    name: 'order-refused',
    path: '/new?quote=refused-name.com',
    act: [{ click: 'text=I accept the domain registration agreement.' }, { click: 'role=button[name=/^Buy .* for \\$18\\.99$/] >> visible=true' }, { waitFor: 'text=back in your wallet' }],
    waitForText: 'for $18.99',
  },
  { name: 'order-renewed', path: '/orders/e10000000000000000000384', waitForText: 'is renewed' },
  { name: 'prices', path: '/tlds', waitForText: '.app' },
  { name: 'contacts', path: '/contacts', waitForText: 'Acme client' },
  { name: 'contact-edit', path: '/contacts?contact=personal-0001', waitForText: 'Edit Personal' },
  { name: 'contact-new', path: '/contacts?contact=new', waitForText: 'Add a contact' },
  // One domain: the overview in several states, its DNS records and the point.
  // An ending that renews for 2 years at a time: the renewal price is the whole term's.
  { name: 'domain-renewal-term', path: '/lumen-labs.ai', waitForText: 'for 2 years' },
  { name: 'domain-overview', path: '/ada.dev', waitForText: 'Registration' },
  // Renewing: Renew now, in the grace period after expiry, the settings, switched off, and the domain's orders.
  { name: 'domain-renew', path: '/ada.dev?renewal=now', waitForText: 'Renew for $16.99' },
  { name: 'domain-renew-grace', path: '/borealis.shop?renewal=now', waitForText: 'The late renewal price' },
  { name: 'domain-renewal-settings', path: '/ada.dev?renewal=settings', waitForText: 'Renew this many days before it expires' },
  { name: 'domain-renewal-sales-off', state: 'salesOff', path: '/ada.dev', waitForText: 'Only turning auto-renew off works here' },
  { name: 'domain-expired', path: '/borealis.shop', waitForText: 'Renew it soon to keep it' },
  { name: 'domain-orders', path: '/ada.dev?tab=orders', waitForText: 'Renewal, 1 year' },
  // The owner email sent again, the owner and its address, moving away (lock and code) and the nameservers.
  { name: 'domain-verify-resent', path: '/acme-storefront.com', act: [{ click: 'Send it again' }, { waitFor: 'text=Sent again to' }], waitForText: 'Confirm the owner email' },
  { name: 'domain-owner-not-yet', path: '/ada.dev?owner=change', act: [{ click: 'text=The new owner accepts the domain registration agreement.' }, { fill: 'Your account password', text: 'example-password' }, { click: 'role=dialog >> role=button[name="Change owner"s] >> visible=true' }, { waitFor: 'text=Not available yet. You can update the address' }], waitForText: 'Change the owner of ada.dev' },
  { name: 'domain-owner-address', path: '/ada.dev?owner=address', act: [{ waitFor: 'role=textbox[name=/^Street address/]' }], waitForText: 'Address of the owner of ada.dev' },
  { name: 'domain-transfer', path: '/ada.dev?tab=transfer', waitForText: 'Move to another provider' },
  {
    name: 'domain-unlock-prohibited',
    path: '/acme-storefront.com?tab=transfer',
    act: [{ click: 'role=button[name="Unlock"s] >> visible=true' }, { click: 'css=:is([role=alertdialog],[role=dialog]) >> role=button[name="Unlock"s]' }, { waitFor: 'text=You can unlock it after' }],
    waitForText: 'Move to another provider',
  },
  { name: 'domain-unlock-confirm', path: '/ada.dev?tab=transfer', act: [{ click: 'role=button[name="Unlock"s] >> visible=true' }, { waitFor: 'text=Unlock ada.dev?' }], waitForText: 'Move to another provider' },
  { name: 'domain-transfer-code', path: '/ada.dev?tab=transfer&code=1', act: [{ fill: 'Your account password', text: 'example-password' }, { click: 'role=button[name="Show the code"s] >> visible=true' }, { waitFor: "text=Copy it now: it isn't shown again here" }], waitForText: 'Transfer code for ada.dev' },
  // A domain whose code Hoody gets on request: its WHOIS privacy switch, and the request asked for two days ago.
  { name: 'domain-privacy', state: 'byRequest', path: '/ada.dev?privacy=1', waitForText: 'WHOIS privacy for ada.dev' },
  { name: 'domain-transfer-request', state: 'byRequest', path: '/acme-storefront.com?tab=transfer', waitForText: "We'll email the code to the owner's address" },
  // Its last request could not be completed: said in one line, and a new one can be asked.
  { name: 'domain-transfer-request-refused', state: 'byRequest', path: '/granite-labs.net?tab=transfer', waitForText: "Couldn't be completed. You can ask again" },
  { name: 'domain-nameservers', path: '/granite-labs.net?nameservers=1', waitForText: 'Nameservers of granite-labs.net' },
  {
    name: 'domain-nameservers-manual',
    path: '/ada.dev?nameservers=1',
    act: [
      { click: 'text=Your own nameservers' }, { fill: 'role=textbox[name=/^Nameservers/]', text: 'ns1.example.net\nns2.example.net' },
      { click: 'role=dialog >> role=button[name="Save"s] >> visible=true' }, { click: 'role=button[name="Move"s] >> visible=true' }, { waitFor: 'text=Create these records at your DNS provider' },
    ],
    waitForText: 'Nameservers of ada.dev',
  },
  { name: 'domain-verify', path: '/acme-storefront.com', waitForText: 'Confirm the owner email' },
  { name: 'domain-registering', path: '/atlas-notes.org', waitForText: 'Details show once registration finishes' },
  { name: 'domain-held', path: '/ember-lab.com', waitForText: 'while we look into a report' },
  { name: 'domain-dns', path: '/ada.dev?tab=dns', waitForText: '_dmarc' },
  { name: 'domain-dns-text', path: '/ada.dev?tab=dns&records=text', waitForText: 'Edit records as text' },
  { name: 'domain-dns-add', path: '/ada.dev?tab=dns', act: [{ click: 'role=button[name="Add record"s]' }, { waitFor: 'text=Add a record' }], waitForText: '_dmarc' },
  { name: 'domain-dns-edit', path: '/ada.dev?tab=dns&record=apex-mx-0003', waitForText: 'DNS record for ada.dev.' },
  {
    name: 'domain-dns-stale',
    state: 'stale',
    path: '/ada.dev?tab=dns',
    // The drawer's own Add record (the toolbar's has the same name).
    act: [
      { click: 'role=button[name="Add record"s]' }, { fill: 'role=textbox[name="Name"s]', text: 'files' }, { fill: 'role=textbox[name="IPv4 address"s]', text: '192.0.2.21' },
      { click: 'role=dialog >> role=button[name="Add record"s]' }, { waitFor: 'text=changed since you opened this' },
    ],
    waitForText: '_dmarc',
  },
  {
    name: 'domain-dns-unknown',
    state: 'writeUnknown',
    path: '/ada.dev?tab=dns',
    waitForText: '_dmarc',
    act: [
      { click: 'role=button[name="Add record"s]' }, { fill: 'role=textbox[name="Name"s]', text: 'files' }, { fill: 'role=textbox[name="IPv4 address"s]', text: '192.0.2.21' },
      { click: 'role=dialog >> role=button[name="Add record"s]' }, { waitFor: 'text=may have gone through' },
    ],
  },
  // DNS changes switched off (limits says so): the list says it, Add record is off.
  { name: 'domain-dns-writes-off', state: 'writesOff', path: '/ada.dev?tab=dns', waitForText: 'switched off for now' },
  {
    name: 'domain-dns-replace-confirm',
    path: '/ada.dev?tab=dns&records=text',
    act: [
      { fill: 'role=textbox[name="Records"s]', text: '@ MX 10 mx1.example.net\n@ MX 20 mx2.example.net\napi A 192.0.2.10' },
      { click: 'role=button[name="Replace your records"s]' },
      { waitFor: 'text=Replace and delete' },
    ],
    waitForText: 'Edit records as text',
  },
  { name: 'domain-custom-dns', path: '/granite-labs.net?tab=dns', waitForText: 'your own nameservers' },
  { name: 'domain-point', path: '/ada.dev?tab=point', waitForText: 'Points to' },
  // The redirect of the domain itself offered (apex_redirect_enabled): the checkbox, and the @ records counted in the way.
  { name: 'domain-point-redirect', state: 'apexRedirect', path: '/ada.dev?tab=point', waitForText: 'Also send ada.dev to www.ada.dev' },
  { name: 'domain-point-conflict-redirect', state: 'apexRedirect', path: '/acme-storefront.com?tab=point', waitForText: 'in the way' },
  { name: 'domain-point-conflict', path: '/acme-storefront.com?tab=point', waitForText: 'in the way' },
  { name: 'domain-point-manual', path: '/granite-labs.net?tab=point', waitForText: 'with your DNS provider' },
  // Free addresses: the list in every state, none yet (here and beside no domain), a full plan, and each drawer.
  { name: 'addresses', state: 'addresses', path: '/addresses', waitForText: 'corner-bakery', extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'addresses-empty', state: 'addressesNone', path: '/addresses', waitForText: 'No free address yet' },
  { name: 'addresses-both', state: 'addressesNone', waitForText: 'No domains yet', extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'addresses-full', state: 'addressesFull', path: '/addresses', waitForText: 'corner-bakery' },
  { name: 'addresses-over', state: 'addressesOver', path: '/addresses', waitForText: 'They all keep working' },
  { name: 'addresses-error', state: 'addressesError', path: '/addresses' },
  { name: 'addresses-create', state: 'addresses', path: '/addresses?new=1', waitForText: 'is free', extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'addresses-create-taken', state: 'addresses', path: '/addresses?new=1', act: [{ fill: 'role=textbox[name="Name"s]', text: 'taken-shop' }, { waitFor: 'text=This name is already taken' }], waitForText: 'Get a free address' },
  { name: 'addresses-create-apps', state: 'addressesApps', path: '/addresses?new=1', act: [{ waitFor: 'role=dialog >> role=button[name=/node, port 3000/]' }, { click: 'role=dialog >> role=button[name=/node, port 3000/]' }, { waitFor: 'role=option[name=/streamlit/]' }], waitForText: 'Get a free address' },
  { name: 'addresses-create-port', state: 'addresses', path: '/addresses?new=1', act: [{ waitFor: 'role=dialog >> role=button[name=/node, port 3000/]' }, { click: 'role=dialog >> role=button[name=/node, port 3000/]' }, { click: 'role=option[name="Another app, by port"]' }, { fill: 'role=textbox[name="Port the app listens on"s]', text: '8501' }, { waitFor: 'text=A built-in program of the computer uses this port' }], waitForText: 'Get a free address' },
  { name: 'addresses-create-closed', state: 'addressesClosed', path: '/addresses?new=1', act: [{ waitFor: 'role=dialog >> text=No new addresses are possible right now' }], waitForText: 'Get a free address' },
  { name: 'addresses-no-new', state: 'addressesNoNew', path: '/addresses', waitForText: 'corner-bakery.link.example' },
  { name: 'addresses-switched-off', state: 'addressesOffHave', path: '/addresses', waitForText: 'corner-bakery.link.example', extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'address-switched-off', state: 'addressesOffHave', path: '/addresses?address=summer-menu.link.example', waitForText: 'It stays off until you turn it on', extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'address-live', state: 'addresses', path: '/addresses?address=corner-bakery.link.example', waitForText: 'This address', extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'address-ready-soon', state: 'addresses', path: '/addresses?address=still-river-falcon-42.link.example', waitForText: "as soon as it's ready" },
  { name: 'address-moving', state: 'addresses', path: '/addresses?address=team-dashboard.link.example', waitForText: 'Cancel the move' },
  { name: 'address-frozen', state: 'addresses', path: '/addresses?address=login-helper.link.example', waitForText: 'This address' },
  { name: 'address-off-confirm', state: 'addressesNoChanges', path: '/addresses?address=corner-bakery.link.example', act: [{ click: 'role=dialog >> role=button[name="Turn off"s]' }, { waitFor: 'text=with no changes left you can' }], waitForText: 'This address' },
] satisfies Shots;
